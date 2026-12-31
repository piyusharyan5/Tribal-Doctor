"""Teacher and student logins, plus safe serving of the website.

Run from the backend folder:
    python portal.py add-teacher <username> "<full name>"
    uvicorn main:app          (whole app)   or   uvicorn portal:app   (logins + site only)
"""
import getpass
import hashlib
import hmac
import os
import re
import secrets
import sqlite3
import sys
import time
from contextlib import closing
from pathlib import Path

from starlette.applications import Starlette
from starlette.concurrency import run_in_threadpool
from starlette.responses import FileResponse, JSONResponse, PlainTextResponse
from starlette.routing import Route

ROOT = Path(__file__).resolve().parent.parent
DB_PATH = os.getenv("PORTAL_DB") or str(Path(__file__).resolve().parent / "portal.db")
COOKIE = "td_session"
SESSION_SECONDS = 8 * 60 * 60
MAX_FAILS, LOCK_SECONDS = 5, 15 * 60
MIN_PASSWORD = 8
USERNAME = re.compile(r"^[a-z0-9._/-]{3,40}$")
fails = {}  # (ip, username) -> [count, first_failure_time]


def db():
    con = sqlite3.connect(DB_PATH)
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA foreign_keys = ON")
    con.executescript("""
      CREATE TABLE IF NOT EXISTS users(
        id INTEGER PRIMARY KEY, username TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
        role TEXT NOT NULL CHECK(role IN ('teacher','student')),
        salt BLOB NOT NULL, hash BLOB NOT NULL, must_change INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE IF NOT EXISTS sessions(
        token TEXT PRIMARY KEY, expires INTEGER NOT NULL,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE);
    """)
    return con


def pw_hash(password, salt):
    return hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1)


def add_user(username, name, role, password, must_change):
    salt = secrets.token_bytes(16)
    with closing(db()) as con, con:
        con.execute("INSERT INTO users(username,name,role,salt,hash,must_change) VALUES(?,?,?,?,?,?)",
                    (username, name, role, salt, pw_hash(password, salt), int(must_change)))


def set_password(user_id, password, must_change):
    salt = secrets.token_bytes(16)
    with closing(db()) as con, con:
        con.execute("UPDATE users SET salt=?, hash=?, must_change=? WHERE id=?",
                    (salt, pw_hash(password, salt), int(must_change), user_id))
        con.execute("DELETE FROM sessions WHERE user_id=?", (user_id,))


def check_password(username, password):
    with closing(db()) as con:
        u = con.execute("SELECT * FROM users WHERE username=?", (username,)).fetchone()
    salt = u["salt"] if u else b"0" * 16  # same work whether or not the user exists
    ok = hmac.compare_digest(pw_hash(password, salt), u["hash"] if u else b"")
    return u if ok else None


def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()


def current_user(request):
    token = request.cookies.get(COOKIE)
    if not token:
        return None
    with closing(db()) as con:
        return con.execute(
            "SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND s.expires>?",
            (digest(token), int(time.time()))).fetchone()


def start_session(request, response, user_id):
    token = secrets.token_urlsafe(32)
    with closing(db()) as con, con:
        con.execute("DELETE FROM sessions WHERE expires<=?", (int(time.time()),))
        con.execute("INSERT INTO sessions(token,expires,user_id) VALUES(?,?,?)",
                    (digest(token), int(time.time()) + SESSION_SECONDS, user_id))
    response.set_cookie(COOKIE, token, max_age=SESSION_SECONDS, httponly=True,
                        samesite="lax", secure=request.url.scheme == "https", path="/")
    return response


def public(u):
    return {"id": u["id"], "username": u["username"], "name": u["name"],
            "role": u["role"], "must_change": bool(u["must_change"])}


def error(message, status=400):
    return JSONResponse({"error": message}, status_code=status)


async def body(request):
    # JSON only: a form on another website cannot send this without permission.
    if not request.headers.get("content-type", "").startswith("application/json"):
        return None
    try:
        data = await request.json()
    except ValueError:
        return None
    return {k: v for k, v in data.items() if isinstance(v, str)} if isinstance(data, dict) else None


async def login(request):
    data = await body(request)
    if data is None:
        return error("Bad request.")
    username = data.get("username", "").strip().lower()
    key = (request.client.host if request.client else "", username)
    count, since = fails.get(key, (0, 0))
    if count >= MAX_FAILS and time.time() - since < LOCK_SECONDS:
        return error("Too many wrong attempts. Try again in 15 minutes.", 429)
    user = await run_in_threadpool(check_password, username, data.get("password", "")[:200])
    if not user or user["role"] != data.get("role"):
        if time.time() - since >= LOCK_SECONDS:
            count, since = 0, time.time()
        fails[key] = (count + 1, since)
        return error("Wrong username or password for this panel.", 401)
    fails.pop(key, None)
    return start_session(request, JSONResponse(public(user)), user["id"])


async def logout(request):
    if await body(request) is None:
        return error("Bad request.")
    token = request.cookies.get(COOKIE)
    if token:
        with closing(db()) as con, con:
            con.execute("DELETE FROM sessions WHERE token=?", (digest(token),))
    response = JSONResponse({"ok": True})
    response.delete_cookie(COOKIE, path="/")
    return response


async def me(request):
    u = current_user(request)
    return JSONResponse(public(u)) if u else error("Not logged in.", 401)


async def change_password(request):
    u, data = current_user(request), await body(request)
    if not u:
        return error("Not logged in.", 401)
    if data is None:
        return error("Bad request.")
    new = data.get("new", "")
    if not MIN_PASSWORD <= len(new) <= 200:
        return error(f"Use at least {MIN_PASSWORD} characters.")
    if not await run_in_threadpool(check_password, u["username"], data.get("old", "")[:200]):
        return error("Current password is wrong.", 403)
    await run_in_threadpool(set_password, u["id"], new, False)
    return start_session(request, JSONResponse({"ok": True}), u["id"])


def teacher_only(handler):
    async def wrapped(request):
        u = current_user(request)
        if not u:
            return error("Not logged in.", 401)
        if u["role"] != "teacher":
            return error("Teachers only.", 403)
        data = None
        if request.method != "GET":
            data = await body(request)
            if data is None:
                return error("Bad request.")
        return await handler(request, data)
    return wrapped


@teacher_only
async def students(request, data):
    if request.method == "GET":
        with closing(db()) as con:
            rows = con.execute("SELECT * FROM users WHERE role='student' ORDER BY username").fetchall()
        return JSONResponse([public(r) for r in rows])
    username = data.get("username", "").strip().lower()
    name = data.get("name", "").strip()
    if not USERNAME.match(username):
        return error("Roll number: 3 to 40 letters, numbers or . _ / -")
    if not 2 <= len(name) <= 80:
        return error("Enter the student's name.")
    password = secrets.token_urlsafe(9)
    try:
        await run_in_threadpool(add_user, username, name, "student", password, True)
    except sqlite3.IntegrityError:
        return error("That roll number already has an account.", 409)
    return JSONResponse({"username": username, "password": password}, status_code=201)


@teacher_only
async def student(request, data):
    with closing(db()) as con:
        u = con.execute("SELECT * FROM users WHERE id=? AND role='student'",
                        (request.path_params["id"],)).fetchone()
    if not u:
        return error("No such student.", 404)
    if request.method == "DELETE":
        with closing(db()) as con, con:
            con.execute("DELETE FROM users WHERE id=?", (u["id"],))
        return JSONResponse({"ok": True})
    password = secrets.token_urlsafe(9)
    await run_in_threadpool(set_password, u["id"], password, True)
    return JSONResponse({"username": u["username"], "password": password})


# Only these may be downloaded. Never serve backend/, dot files or the database.
PUBLIC_DIRS = {"assets", "images", "data"}
PUBLIC_TYPES = {".html", ".css", ".js", ".json", ".png", ".jpg", ".jpeg", ".webp", ".gif",
                ".svg", ".ico", ".woff", ".woff2", ".mp4", ".webm"}


async def site(request):
    path = request.path_params.get("path") or "index.html"
    parts = path.split("/")
    target = (ROOT / path).resolve()
    if (any(p.startswith(".") or "\\" in p for p in parts)
            or (len(parts) > 1 and parts[0] not in PUBLIC_DIRS)
            or target.suffix.lower() not in PUBLIC_TYPES
            or not target.is_relative_to(ROOT) or not target.is_file()):
        return PlainTextResponse("Not found", status_code=404)
    return FileResponse(target)


app = Starlette(routes=[
    Route("/api/login", login, methods=["POST"]),
    Route("/api/logout", logout, methods=["POST"]),
    Route("/api/me", me),
    Route("/api/password", change_password, methods=["POST"]),
    Route("/api/students", students, methods=["GET", "POST"]),
    Route("/api/students/{id:int}", student, methods=["POST", "DELETE"]),
    Route("/{path:path}", site),
])


if __name__ == "__main__":
    if len(sys.argv) != 4 or sys.argv[1] != "add-teacher":
        sys.exit('Usage: python portal.py add-teacher <username> "<full name>"')
    username = sys.argv[2].strip().lower()
    if not USERNAME.match(username):
        sys.exit("Username: 3 to 40 letters, numbers or . _ / -")
    password = getpass.getpass("New password: ")
    if len(password) < MIN_PASSWORD or password != getpass.getpass("Repeat it: "):
        sys.exit(f"Passwords must match and have at least {MIN_PASSWORD} characters.")
    try:
        add_user(username, sys.argv[3].strip(), "teacher", password, False)
    except sqlite3.IntegrityError:
        sys.exit("That username already exists.")
    print("Teacher account created.")
