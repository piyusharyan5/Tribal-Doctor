import { firebaseConfig } from "./firebase-config.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getAuth, GoogleAuthProvider, GithubAuthProvider, signInWithPopup, signOut, onAuthStateChanged,
  createUserWithEmailAndPassword, signInWithEmailAndPassword, sendEmailVerification, sendPasswordResetEmail }
  from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { getFirestore, collection, doc, getDoc, getDocs, setDoc, updateDoc, serverTimestamp }
  from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

const $ = (s) => document.querySelector(s);
const loginPage = $("#email-form") !== null;
const needs = $("[data-private]")?.dataset.private; // "student", "teacher" or nothing
const say = (text) => { if ($("#login-msg")) $("#login-msg").textContent = text; };
const unlock = () => document.documentElement.classList.remove("td-locked");

function goToLogin(keepPage) {
  const here = location.pathname.split("/").pop() + location.search + location.hash;
  location.replace("login.html" + (keepPage && here ? "?next=" + encodeURIComponent(here) : ""));
}

// What each profile box accepts. firestore.rules checks the same things.
const FIELDS = {
  name: [/^\p{L}[\p{L}\p{M} .'-]{2,59}$/u, "Enter your name using letters only (at least 3)."],
  rollNo: [/^[0-9]{1,15}$/, "Roll number must be digits only."],
  semester: [/^[1-8]$/, "Choose your semester."],
  college: [/^\p{L}[\p{L}\p{M} .,'&()-]{2,99}$/u, "Enter the college name without numbers or symbols."],
};

function check(input) {
  const value = input.value.trim().replace(/\s+/g, " ");
  const [pattern, message] = FIELDS[input.name];
  const ok = pattern.test(value);
  const note = $('[data-for="' + input.name + '"]');
  note.textContent = ok ? note.dataset.hint : message;
  input.setAttribute("aria-invalid", String(!ok));
  return ok ? value : null;
}

// Firestore can wait for ever if the database is missing or unreachable.
const inTime = (work) => Promise.race([work, new Promise((_, fail) =>
  setTimeout(() => fail(new Error("the database did not respond")), 10000))]);

// After login, only ever return to a page of this site.
function destination(role) {
  const next = new URLSearchParams(location.search).get("next") || "";
  return /^[a-z0-9-]+\.html([?#][^\\]*)?$/i.test(next) && !next.startsWith("login.html") ? next : role + ".html";
}

const PROBLEMS = {
  "auth/email-already-in-use": "This email already has an account. Choose Log in instead.",
  "auth/invalid-credential": "Wrong email or password.",
  "auth/invalid-email": "Enter a valid email address.",
  "auth/weak-password": "Choose a stronger password.",
  "auth/too-many-requests": "Too many attempts. Wait a few minutes and try again.",
  "auth/popup-closed-by-user": "Sign-in was cancelled.",
  "auth/account-exists-with-different-credential": "This email is already registered another way. Use that method to log in.",
  "auth/operation-not-allowed": "This sign-in method is not enabled in Firebase yet.",
};
const problem = (e) => PROBLEMS[e.code] || "Sign-in failed: " + (e.code || e.message);
let view = "student"; // which side of the login page is showing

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
  const db = getFirestore(app, "tribaldoctor");
  let wanted = null; // the view the person signed in from
  let leaving = false;

  const logout = async () => {
    leaving = true;
    await signOut(auth);
    location.replace("login.html");
  };

  async function attempt(waiting, work) {
    wanted = view;
    say(waiting);
    try {
      const result = await work();
      if (result) handle(result.user); // also covers an account that was already signed in
    } catch (e) {
      say(problem(e));
    }
  }

  if (loginPage) {
    const form = $("#email-form");
    let signingUp = true;

    form.onsubmit = (e) => {
      e.preventDefault();
      const email = form.elements.email.value.trim();
      const password = form.elements.password.value;
      attempt(signingUp ? "Creating your account…" : "Logging in…", () =>
        (signingUp ? createUserWithEmailAndPassword : signInWithEmailAndPassword)(auth, email, password));
    };

    $("#mode").onclick = () => {
      signingUp = !signingUp;
      $("#email-submit").textContent = signingUp ? "Sign up with email" : "Log in with email";
      $("#mode").textContent = signingUp ? "Already have an account? Log in" : "New here? Sign up";
      $("#forgot").hidden = signingUp;
      // old accounts may have shorter passwords than new ones must have
      form.elements.password.minLength = signingUp ? 8 : 6;
      form.elements.password.autocomplete = signingUp ? "new-password" : "current-password";
      say("");
    };

    $("#forgot").onclick = async () => {
      const email = form.elements.email.value.trim();
      if (!email) return say("Type your email above first.");
      try {
        await sendPasswordResetEmail(auth, email);
        say("If that email has an account, a reset link has been sent.");
      } catch (e) {
        say(problem(e));
      }
    };

    document.querySelectorAll("[data-provider]").forEach((button) =>
      button.addEventListener("click", () => {
        const github = button.dataset.provider === "github";
        const provider = github ? new GithubAuthProvider() : new GoogleAuthProvider();
        if (github) provider.addScope("user:email");
        else provider.setCustomParameters({ prompt: "select_account" });
        attempt("Waiting for sign-in…", () => signInWithPopup(auth, provider));
      }),
    );

    $("#verified").onclick = async () => {
      try {
        await auth.currentUser.reload();
        if (!auth.currentUser.emailVerified) return say("Not verified yet. Open the link in the email, then press this again.");
        await auth.currentUser.getIdToken(true); // the database must see the new status
        handle(auth.currentUser);
      } catch (e) {
        say(problem(e));
      }
    };
    $("#resend").onclick = () => sendLink(auth.currentUser);
    $("#other").onclick = async () => {
      await signOut(auth);
      $("#verify").hidden = true;
      $("#roles").hidden = false;
      say("");
    };
  }

  async function sendLink(user) {
    try {
      await sendEmailVerification(user);
      say("Verification link sent. Check your inbox and spam folder.");
    } catch (e) {
      say(problem(e));
    }
  }

  // The database only accepts a proven email address.
  function askToVerify(user) {
    if (!user.email) {
      signOut(auth);
      return say("Your account did not share an email address. Use email or Google instead.");
    }
    $("#roles").hidden = true;
    $("#verify").hidden = false;
    $("#verify-who").textContent = "We need to confirm " + user.email + " belongs to you.";
    const key = "td-link-" + user.uid; // send automatically only once
    if (sessionStorage.getItem(key)) return; // keep the message that is showing
    say("");
    sessionStorage.setItem(key, "1");
    sendLink(user);
  }

  let checking = null; // the account being checked right now

  onAuthStateChanged(auth, handle);

  async function handle(user) {
    if (leaving || (user && checking === user.uid)) return;
    if (!user) {
      if (!loginPage) return goToLogin(true);
      if ($("#register")) $("#register").hidden = true;
      return;
    }
    if (!user.emailVerified) return loginPage ? askToVerify(user) : goToLogin(false);
    checking = user.uid;
    try {
      if (loginPage) say("Checking your account…");
      const me = await inTime(profile(db, user));
      if (loginPage) return await onLogin(user, me);
      if (me.role === "new" || me.role === "blocked") return goToLogin(false);
      if (needs && me.role !== needs) return location.replace(me.role + ".html");
      await showPage(user, me);
    } catch (e) {
      const text = "Could not check your account (" + (e.code || e.message) + "). Are the Firestore rules published?";
      if (loginPage) say(text);
      else if ($("#who")) { $("#who").textContent = text; unlock(); }
      else goToLogin(true);
    } finally {
      checking = null;
    }
  }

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

    // First visit: the profile builder.
    const form = $("#register");
    say("");
    $("#verify").hidden = true;
    $("#roles").hidden = true;
    form.hidden = false;
    if (!form.elements.name.value) form.elements.name.value = user.displayName || "";
    $("#register-who").textContent = "Signed in as " + user.email;
    $("#cancel").onclick = async () => { await signOut(auth); form.reset(); $("#roles").hidden = false; say(""); };
    const inputs = Object.keys(FIELDS).map((key) => form.elements[key]);
    inputs.forEach((input) => {
      input.oninput = () => {
        if (input.name === "rollNo") input.value = input.value.replace(/[^0-9]/g, "");
        if (input.hasAttribute("aria-invalid")) check(input);
      };
      input.onchange = () => check(input);
    });
    form.onsubmit = async (e) => {
      e.preventDefault();
      const values = inputs.map(check);
      if (values.includes(null)) {
        inputs[values.indexOf(null)].focus();
        return say("Correct the boxes marked in red.");
      }
      const data = Object.fromEntries(inputs.map((input, i) => [input.name, values[i]]));
      say("Saving your profile…");
      try {
        await inTime(setDoc(doc(db, "students", user.uid), {
          ...data,
          email: user.email,
          createdAt: serverTimestamp(),
        }));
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
    if ($("#who")) $("#who").textContent = (me.name || user.displayName || user.email) + " (" + (me.rollNo || user.email) + ")";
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
      [s.rollNo, s.name, s.semester || "", s.college || "", s.email, s.blocked ? "Blocked" : "Active"].forEach((v) => (tr.insertCell().textContent = v));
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

// Student view first; the switch shows the teacher view.
document.querySelectorAll("[data-view]").forEach((tab) =>
  tab.addEventListener("click", () => {
    view = tab.dataset.view;
    document.querySelectorAll("[data-view]").forEach((t) => t.setAttribute("aria-pressed", String(t === tab)));
    document.querySelectorAll("[data-panel]").forEach((p) => (p.hidden = p.dataset.panel !== view));
    document.body.classList.toggle("teacher-view", view === "teacher");
    say("");
  }),
);

// Sent here from a private page: say why.
if (loginPage && new URLSearchParams(location.search).has("next")) say("⚠ Please log in first to open that page.");

if (!firebaseConfig.apiKey.startsWith("PASTE")) start();
else if (loginPage) say("Firebase is not set up yet. Paste your config into firebase-config.js.");
else goToLogin(false);
