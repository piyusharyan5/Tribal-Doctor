import { firebaseConfig } from "./firebase-config.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged }
  from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { getFirestore, collection, doc, getDoc, getDocs, setDoc, updateDoc, serverTimestamp }
  from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

const $ = (s) => document.querySelector(s);
const loginPage = $("[data-login]") !== null;
const needs = $("[data-private]")?.dataset.private; // "student", "teacher" or nothing
const say = (text) => { if ($("#login-msg")) $("#login-msg").textContent = text; };
const unlock = () => document.documentElement.classList.remove("td-locked");

function goToLogin(keepPage) {
  const here = location.pathname.split("/").pop() + location.search + location.hash;
  location.replace("login.html" + (keepPage && here ? "?next=" + encodeURIComponent(here) : ""));
}

// After login, only ever return to a page of this site.
function destination(role) {
  const next = new URLSearchParams(location.search).get("next") || "";
  return /^[a-z0-9-]+\.html([?#][^\\]*)?$/i.test(next) && !next.startsWith("login.html") ? next : role + ".html";
}

// Who is this? Teachers are whoever is listed in the "teachers" collection.
async function profile(db, user) {
  if ((await getDoc(doc(db, "teachers", user.email))).exists()) return { role: "teacher" };
  const snap = await getDoc(doc(db, "students", user.uid));
  if (!snap.exists()) return { role: "new" };
  return { ...snap.data(), role: snap.data().blocked ? "blocked" : "student" };
}

function start() {
  const app = initializeApp(firebaseConfig);
  const auth = getAuth(app);
  const db = getFirestore(app);
  let wanted = null; // which button was pressed
  let leaving = false;

  const logout = async () => {
    leaving = true;
    await signOut(auth);
    location.replace("login.html");
  };

  document.querySelectorAll("[data-login]").forEach((button) =>
    button.addEventListener("click", async () => {
      wanted = button.dataset.login;
      say("");
      try {
        const google = new GoogleAuthProvider();
        google.setCustomParameters({ prompt: "select_account" });
        await signInWithPopup(auth, google);
      } catch (e) {
        say(e.code === "auth/popup-closed-by-user" ? "Sign-in was cancelled." : "Sign-in failed: " + (e.code || e.message));
      }
    }),
  );

  onAuthStateChanged(auth, async (user) => {
    if (leaving) return;
    if (!user) {
      if (!loginPage) return goToLogin(true);
      if ($("#register")) $("#register").hidden = true;
      return;
    }
    try {
      const me = await profile(db, user);
      if (loginPage) return await onLogin(user, me);
      if (me.role === "new" || me.role === "blocked") return goToLogin(false);
      if (needs && me.role !== needs) return location.replace(me.role + ".html");
      await showPage(user, me);
    } catch (e) {
      const text = "Could not check your account (" + (e.code || e.message) + "). Are the Firestore rules published?";
      if (loginPage) say(text);
      else if ($("#who")) { $("#who").textContent = text; unlock(); }
      else goToLogin(true);
    }
  });

  async function onLogin(user, me) {
    if (wanted === "teacher" && me.role !== "teacher") {
      await signOut(auth);
      return say(user.email + " is not registered as a teacher. Ask the site admin to add this email.");
    }
    if (me.role === "blocked") {
      await signOut(auth);
      return say("This account has been blocked. Speak to your teacher.");
    }
    if (me.role !== "new") return location.replace(destination(me.role));

    // First visit: a student gives a roll number once.
    const form = $("#register");
    form.hidden = false;
    $("#register-who").textContent = "Signed in as " + user.email;
    $("#cancel").onclick = async () => { await signOut(auth); say(""); };
    form.onsubmit = async (e) => {
      e.preventDefault();
      const rollNo = new FormData(form).get("rollNo").trim();
      if (!rollNo) return say("Enter your roll number.");
      try {
        await setDoc(doc(db, "students", user.uid), {
          name: (user.displayName || user.email).slice(0, 100),
          email: user.email,
          rollNo,
          createdAt: serverTimestamp(),
        });
        location.replace(destination("student"));
      } catch (err) {
        say("Could not create your account: " + (err.code || err.message));
      }
    };
  }

  async function showPage(user, me) {
    // The "Log in" links become a link to the person's own panel.
    document.querySelectorAll('a[href="login.html"]').forEach((a) => {
      a.href = me.role + ".html";
      (a.querySelector("span") || a).textContent = "My panel";
    });
    if ($("#who")) $("#who").textContent = (user.displayName || user.email) + " (" + (me.rollNo || user.email) + ")";
    if ($("#logout")) $("#logout").addEventListener("click", logout);
    if ($("[data-private]")) $("[data-private]").hidden = false;
    unlock();
    if (needs === "teacher") await listStudents();
  }

  async function listStudents() {
    const rows = (await getDocs(collection(db, "students"))).docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => a.rollNo.localeCompare(b.rollNo, undefined, { numeric: true }));
    $("#count").textContent = rows.length ? rows.length + " registered" : "No students have signed up yet.";
    $("#list").replaceChildren(...rows.map((s) => {
      const tr = document.createElement("tr");
      [s.rollNo, s.name, s.email, s.blocked ? "Blocked" : "Active"].forEach((v) => (tr.insertCell().textContent = v));
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = s.blocked ? "Unblock" : "Block";
      button.onclick = async () => {
        if (!s.blocked && !confirm("Block " + s.name + " (" + s.rollNo + ")?")) return;
        try {
          await updateDoc(doc(db, "students", s.id), { blocked: !s.blocked });
          await listStudents();
        } catch (e) {
          alert(e.message);
        }
      };
      tr.insertCell().append(button);
      return tr;
    }));
  }
}

if (!firebaseConfig.apiKey.startsWith("PASTE")) start();
else if (loginPage) say("Firebase is not set up yet. Paste your config into firebase-config.js.");
else goToLogin(false);
