// Student and teacher panels: profile, picture, preferences and the class list.
const $ = (s) => document.querySelector(s);

const FIELDS = {
  name: [/^\p{L}[\p{L}\p{M} .'-]{2,59}$/u, "Name: letters only, at least 3."],
  college: [/^\p{L}[\p{L}\p{M} .,'&()-]{2,99}$/u, "College: no numbers or symbols."],
};
const ROMAN = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII"];

export async function open({ db, user, me, collection, doc, getDoc, getDocs, setDoc, updateDoc }) {
  const teacher = me.role === "teacher";
  const form = $("#editor");
  const say = (text) => ($("#panel-msg").textContent = text);
  let profile = {};
  let photo = "";

  try {
    const snap = await getDoc(doc(db, "profiles", user.uid));
    if (snap.exists()) profile = snap.data();
  } catch (e) {
    say("Profile settings are unavailable (" + (e.code || e.message) + "). Publish the latest firestore.rules.");
  }

  // Students keep name, semester and college in their student record.
  const person = () => ({
    name: (teacher ? profile.name : me.name) || user.displayName || user.email.split("@")[0],
    college: (teacher ? profile.college : me.college) || "",
    semester: me.semester || "",
  });

  function picture(element, src, name) {
    element.textContent = "";
    if (src && src.startsWith("data:image/jpeg;base64,")) {
      const img = document.createElement("img");
      img.src = src;
      img.alt = "";
      element.append(img);
    } else {
      element.textContent = name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
    }
  }

  function show() {
    const p = person();
    const hour = new Date().getHours();
    $("#greeting").textContent = (hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening") + ", " + p.name.split(" ")[0];
    $("#details").textContent = (teacher
      ? ["Teacher", p.college, user.email]
      : [me.rollNo && "Roll " + me.rollNo, p.semester && "Semester " + p.semester, p.college]
    ).filter(Boolean).join("  ·  ");
    $("#bio").textContent = profile.bio || "Add a few words about yourself from Edit profile.";
    picture($("#avatar"), profile.photo, p.name);
    $("#panel").dataset.accent = profile.theme || "forest";

    const leaves = profile.leaves === false ? "off" : "on";
    try { localStorage.setItem("td-leaves", leaves); } catch (e) { /* private window */ }
    document.documentElement.classList.toggle("td-no-leaves", leaves === "off");

    if ($("#continue") && p.semester) {
      $("#continue").href = "semester" + p.semester + ".html";
      $("#continue strong").textContent = "Semester " + ROMAN[p.semester];
    }
  }

  // ---- editing ----
  $("#edit").onclick = () => {
    const p = person();
    form.elements.name.value = p.name;
    form.elements.college.value = p.college;
    form.elements.bio.value = profile.bio || "";
    form.elements.theme.value = profile.theme || "forest";
    form.elements.leaves.checked = profile.leaves !== false;
    if (!teacher) form.elements.semester.value = p.semester;
    photo = profile.photo || "";
    picture($("#preview"), photo, p.name);
    form.hidden = false;
    say("");
    form.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  $("#close").onclick = () => (form.hidden = true);
  $("#remove-photo").onclick = () => {
    photo = "";
    picture($("#preview"), "", person().name);
  };

  // Shrink the picture to a small square so it fits in the database.
  $("#photo").onchange = async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 8e6) return say("Choose a picture under 8 MB.");
    try {
      const image = await createImageBitmap(file);
      const side = Math.min(image.width, image.height);
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 192;
      const paint = canvas.getContext("2d");
      paint.fillStyle = "#fff";
      paint.fillRect(0, 0, 192, 192);
      paint.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 192, 192);
      photo = canvas.toDataURL("image/jpeg", 0.82);
      picture($("#preview"), photo, person().name);
      say("Picture ready. Press Save changes.");
    } catch (err) {
      say("That file could not be read as a picture.");
    }
  };

  form.onsubmit = async (e) => {
    e.preventDefault();
    const value = (key) => form.elements[key].value.trim().replace(/\s+/g, " ");
    for (const key of ["name", "college"]) {
      const optional = teacher && key === "college" && !value(key);
      if (!optional && !FIELDS[key][0].test(value(key))) return say(FIELDS[key][1]);
    }
    const next = { photo, bio: form.elements.bio.value.trim(), theme: value("theme"), leaves: form.elements.leaves.checked };
    if (teacher) Object.assign(next, { name: value("name"), college: value("college") });
    say("Saving…");
    try {
      if (!teacher) {
        const record = { name: value("name"), semester: value("semester"), college: value("college") };
        await updateDoc(doc(db, "students", user.uid), record);
        Object.assign(me, record);
      }
      await setDoc(doc(db, "profiles", user.uid), next);
      profile = next;
      form.hidden = true;
      show();
      say("Saved.");
    } catch (err) {
      say("Could not save (" + (err.code || err.message) + "). Are the latest rules published?");
    }
  };

  // ---- class list (teachers) ----
  let students = [];
  let photos = {};

  function list() {
    const wanted = $("#search").value.trim().toLowerCase();
    const found = students.filter((s) => [s.name, s.rollNo, s.college, s.email].join(" ").toLowerCase().includes(wanted));
    $("#count").textContent = students.length ? found.length + " of " + students.length + " shown" : "No students have signed up yet.";
    $("#list").replaceChildren(...found.map((s) => {
      const tr = document.createElement("tr");
      const face = document.createElement("span");
      face.className = "avatar small";
      picture(face, photos[s.id], s.name);
      tr.insertCell().append(face);
      [s.rollNo, s.name, s.semester || "", s.college || "", s.email, s.blocked ? "Blocked" : "Active"].forEach((v, n) => {
        const cell = tr.insertCell();
        cell.textContent = v;
        cell.dataset.label = ["Roll number", "Name", "Semester", "College", "Email", "Status"][n];
      });
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = s.blocked ? "Unblock" : "Block";
      button.onclick = async () => {
        if (!s.blocked && !confirm("Block " + s.name + " (" + s.rollNo + ")?")) return;
        try {
          await updateDoc(doc(db, "students", s.id), { blocked: !s.blocked });
          await load();
        } catch (e) {
          alert(e.message);
        }
      };
      tr.insertCell().append(button);
      return tr;
    }));
  }

  async function load() {
    students = (await getDocs(collection(db, "students"))).docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => a.rollNo.localeCompare(b.rollNo, undefined, { numeric: true }));
    try {
      photos = Object.fromEntries((await getDocs(collection(db, "profiles"))).docs.map((d) => [d.id, d.data().photo]));
    } catch (e) {
      photos = {}; // the list still works without pictures
    }
    const blocked = students.filter((s) => s.blocked).length;
    $("#total").textContent = students.length;
    $("#active").textContent = students.length - blocked;
    $("#blocked").textContent = blocked;
    list();
  }

  show();
  if (teacher) {
    $("#search").oninput = list;
    await load();
  }
}
