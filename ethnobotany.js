(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  $("hamburger").addEventListener("click", () => {
    const open = $("mobileMenu").classList.toggle("open");
    document.body.classList.toggle("menu-open", open);
    $("hamburger").setAttribute("aria-expanded", String(open));
  });
  $("data").value = `I1, Species A, fever
I2, Species A, fever
I3, Species A, fever
I4, Species B, fever
I5, Species A, cough
I1, Species B, cough
I2, Species C, skin
I3, Species C, skin
I6, Species D, skin
I4, Species B, stomach
I6, Species B, stomach`;

  const el = (tag, text) => { const n = document.createElement(tag); n.textContent = text; return n; };
  const table = (caption, header, rows) => {
    const t = document.createElement("table");
    t.append(el("caption", caption));
    [header, ...rows].forEach((row, i) => {
      const tr = document.createElement("tr");
      row.forEach((v) => tr.append(el(i ? "td" : "th", v)));
      t.append(tr);
    });
    return t;
  };

  function run() {
    const seen = new Map();
    let skipped = 0;
    $("data").value.split("\n").filter((l) => l.trim()).forEach((line) => {
      const parts = line.split(",").map((s) => s.trim());
      if (parts.length !== 3 || parts.some((p) => !p)) return skipped++;
      seen.set(parts.join("|").toLowerCase(), parts); // the same person repeating a use counts once
    });
    const reports = [...seen.values()].map(([who, species, ailment]) => ({ who, species, ailment: ailment.toLowerCase() }));
    const informants = new Set(reports.map((r) => r.who)).size;
    const n = Number($("n").value);
    if (!reports.length || !Number.isInteger(n) || n < informants) {
      return $("out").replaceChildren(el("p", `Add use reports, and set N to a whole number of at least ${Math.max(informants, 1)}.`));
    }
    const species = [...new Set(reports.map((r) => r.species))].sort();
    const ailments = [...new Set(reports.map((r) => r.ailment))].sort();
    const uv = species.map((s) => {
      const count = reports.filter((r) => r.species === s).length;
      return [s, String(count), (count / n).toFixed(2)];
    });
    const fl = [];
    species.forEach((s) => {
      const users = new Set(reports.filter((r) => r.species === s).map((r) => r.who)).size;
      ailments.forEach((a) => {
        const np = reports.filter((r) => r.species === s && r.ailment === a).length;
        if (np) fl.push([s, a, `${np} of ${users}`, (100 * np / users).toFixed(0) + "%"]);
      });
    });
    const fic = ailments.map((a) => {
      const set = reports.filter((r) => r.ailment === a);
      const nt = new Set(set.map((r) => r.species)).size;
      return [a, String(set.length), String(nt), set.length > 1 ? ((set.length - nt) / (set.length - 1)).toFixed(2) : "needs 2+ reports"];
    });
    $("out").replaceChildren(
      table("Use value", ["Species", "Use reports", "UV"], uv),
      table("Fidelity level", ["Species", "Ailment", "Informants", "FL"], fl),
      table("Informant consensus", ["Ailment", "Reports", "Species", "Fic"], fic),
      el("p", skipped ? `${skipped} line(s) skipped: use informant, species, ailment.` : ""));
  }
  $("data").addEventListener("input", run);
  $("n").addEventListener("input", run);
  run();
})();
