// Field register: students record plant knowledge with consent, teachers approve it.
import { collection, doc, addDoc, getDocs, updateDoc, deleteDoc, query, where, serverTimestamp }
  from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

const $ = (s) => document.querySelector(s);
const el = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls || "", textContent: text ?? "" });
const LABEL = { pending: "Waiting for teacher", approved: "Approved", rejected: "Sent back" };

export async function open({ db, user, me }) {
  const teacher = me.role === "teacher";
  const form = $("#entry");
  const say = (text) => ($("#msg").textContent = text);
  const records = collection(db, "register");
  let published = [];
  let rows = [], filter = teacher ? "pending" : "all";

  function button(text, work) {
    const b = el("button", "", text);
    b.type = "button";
    b.onclick = async () => {
      b.disabled = true;
      try { await work(); await load(); } catch (e) { say("Could not save (" + (e.code || e.message) + ")."); b.disabled = false; }
    };
    return b;
  }

  function card(r) {
    const box = el("article", "entry");
    const head = el("div", "entry-head");
    head.append(el("h3", "", r.scientific), el("span", "state " + r.status, LABEL[r.status]));
    const facts = el("dl");
    [["Local name", r.local], ["Use, as told", r.use], ["Village and district", r.place], ["Told by", r.holder || "Name withheld"],
      ["Sharing", r.share === "public" ? "May be published" : "College only"], ["Recorded by", r.collector], ["Teacher's note", r.note]]
      .filter(([, v]) => v).forEach(([k, v]) => facts.append(el("dt", "", k), el("dd", "", v)));
    const actions = el("div", "actions");
    if (teacher && r.status === "pending") {
      const note = Object.assign(el("input"), { placeholder: "Note for the student", maxLength: 300 });
      note.setAttribute("aria-label", "Note for the student");
      const review = (status) => updateDoc(doc(db, "register", r.id), { status, note: note.value.trim() });
      actions.append(note, button("Approve", () => review("approved")), button("Send back", () => review("rejected")));
    }
    // Consent can be withdrawn at any time, so a record can always be removed.
    actions.append(button(teacher ? "Delete (consent withdrawn)" : "Delete", async () => {
      if (confirm("Delete this record of " + r.scientific + "?")) await deleteDoc(doc(db, "register", r.id));
    }));
    box.append(head, facts, actions);
    return box;
  }

  // An approved record that may be published, laid out as a printable passport.
  function passport(r) {
    const box = el("article", "passport");
    const facts = el("dl");
    [["Local name", r.local], ["Use, as told", r.use], ["Village and district", r.place], ["Told by", r.holder || "Name withheld"],
      ["Recorded by", r.collector], ["Checked by", "A teacher, for this register"]]
      .forEach(([k, v]) => facts.append(el("dt", "", k), el("dd", "", v)));
    const print = el("button", "", "Print passport");
    print.type = "button";
    print.onclick = () => {
      box.classList.add("printing");
      window.print();
      box.classList.remove("printing");
    };
    box.append(el("p", "state", "Plant passport · TKR-" + r.id.slice(0, 6).toUpperCase()), el("h3", "", r.scientific), facts,
      el("p", "small", "Records what one person shared. It is not medical advice or proof of safety."), print);
    return box;
  }

  function draw() {
    const shown = filter === "passports";
    const found = shown ? published : rows.filter((r) => filter === "all" || r.status === filter);
    $("#list").replaceChildren(...(found.length ? found.map(shown ? passport : card) : [el("p", "empty", "No records here yet.")]));
    for (const key of ["pending", "approved", "rejected"]) $("#n-" + key).textContent = rows.filter((r) => r.status === key).length;
    document.querySelectorAll("[data-filter]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.filter === filter)));
    if (window.gsap && !matchMedia("(prefers-reduced-motion: reduce)").matches)
      gsap.from("#list > *", { opacity: 0, y: 16, duration: 0.45, stagger: 0.05, ease: "power3.out", clearProps: "all" });
  }

  async function load() {
    const snap = await getDocs(teacher ? records : query(records, where("uid", "==", user.uid)));
    rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
    try {
      const open = await getDocs(query(records, where("status", "==", "approved"), where("share", "==", "public")));
      published = open.docs.map((d) => ({ id: d.id, ...d.data() }));
    } catch (e) {
      published = []; // older rules: the register itself still works
    }
    $("#n-passports").textContent = published.length;
    draw();
  }

  document.querySelectorAll("[data-filter]").forEach((b) => (b.onclick = () => { filter = b.dataset.filter; draw(); }));

  // Only approved records whose knowledge holder allowed publishing leave the site.
  $("#export").onclick = () => {
    const ready = rows.filter((r) => r.status === "approved" && r.share === "public");
    if (!ready.length) return say("No approved record is cleared for publishing yet.");
    const keys = ["scientific", "local", "use", "place", "holder", "collector"];
    // a leading =, +, - or @ would be run as a formula by spreadsheet programs
    const cell = (v = "") => `"${String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
    const csv = [keys, ...ready.map((r) => keys.map((k) => r[k]))].map((row) => row.map(cell).join(",")).join("\r\n");
    const a = el("a");
    a.href = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv" }));
    a.download = "plant-register.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  form.hidden = teacher;
  $("#export").hidden = !teacher;
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (!form.reportValidity()) return;
    const value = (k) => form.elements[k].value.trim();
    const send = form.querySelector("[type=submit]");
    send.disabled = true;
    try {
      await addDoc(records, {
        uid: user.uid, collector: me.name, scientific: value("scientific"), local: value("local"), use: value("use"),
        place: value("place"), holder: value("holder"), share: value("share"), consent: true,
        status: "pending", note: "", createdAt: serverTimestamp(),
      });
      form.reset();
      say("Sent to your teacher.");
      await load();
    } catch (err) {
      say("Could not send (" + (err.code || err.message) + "). Are the latest rules published?");
    }
    send.disabled = false;
  };

  try { await load(); } catch (e) { say("The register could not load (" + (e.code || e.message) + "). Publish the latest firestore.rules."); }
}
