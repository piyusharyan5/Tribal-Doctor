"""Serves the website safely. Logins are handled by Firebase (see SETUP-LOGIN.md).

Run from the backend folder:
    uvicorn main:app          (whole app)   or   uvicorn portal:app   (site only)
"""
from pathlib import Path

from starlette.applications import Starlette
from starlette.responses import FileResponse, PlainTextResponse
from starlette.routing import Route

ROOT = Path(__file__).resolve().parent.parent


# Only these may be downloaded. Never serve backend/, dot files or the database.
PUBLIC_DIRS = {"assets", "images", "data", "lost"}
PUBLIC_TYPES = {".html", ".css", ".js", ".json", ".png", ".jpg", ".jpeg", ".webp", ".gif",
                ".svg", ".ico", ".woff", ".woff2", ".mp4", ".webm", ".mp3"}


async def site(request):
    path = request.path_params.get("path") or "index.html"
    parts = path.split("/")
    target = (ROOT / path).resolve()
    if (any(p.startswith(".") or "\\" in p for p in parts)
            or (len(parts) > 1 and parts[0] not in PUBLIC_DIRS)
            or target.suffix.lower() not in PUBLIC_TYPES
            or not target.is_relative_to(ROOT) or not target.is_file()):
                return PlainTextResponse("Not found", status_code=404)
    return FileResponse(target, headers={"Cache-Control": "no-cache"})


app = Starlette(routes=[Route("/{path:path}", site)])