// Syllabus page: pick units, set up a test, then practise it on practice.html.
(() => {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const el = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls || "", textContent: text ?? "" });
  const read = (key) => { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch (e) { return {}; } };
  const done = read("td-practice");
  const saved = read("td-plan");
  const opts = { marks: [1, 5, 15], n: 20, time: 0, from: "all", order: "shuffle", ...saved.opts };
  let sem = saved.sem || 1, units = [], picked = new Set();
  const still = () => !window.gsap || matchMedia("(prefers-reduced-motion: reduce)").matches;

  const pool = () => units.filter((u) => picked.has(u.key)).flatMap((u) => u.items).filter((i) =>
    opts.marks.includes(i.marks) &&
    (opts.from === "all" || (opts.from === "new" ? !done[i.id] : done[i.id] === -1)));

  function refresh() {
    const found = pool().length;
    const n = opts.n ? Math.min(opts.n, found) : found;
    $("#match").textContent = picked.size + " units, " + found + " questions match";
    $("#start").disabled = !n;
    $("#start").textContent = n ? "Start " + n + " questions" : "Choose units or change filters";
    try { localStorage.setItem("td-plan", JSON.stringify({ sem, opts })); } catch (e) { /* not saved */ }
  }

  // One row of choice buttons. Marks allows several at once.
  function choice(box, key, list) {
    const row = $(box);
    list.forEach(([label, value]) => {
      const b = el("button", "", label);
      b.type = "button";
      const on = () => (key === "marks" ? opts.marks.includes(value) : opts[key] === value);
      b.paint = () => b.setAttribute("aria-pressed", String(on()));
      b.onclick = () => {
        if (key !== "marks") opts[key] = value;
        else opts.marks = on() ? opts.marks.filter((m) => m !== value) : [...opts.marks, value];
        row.querySelectorAll("button").forEach((x) => x.paint());
        refresh();
      };
      b.paint();
      row.append(b);
    });
  }

  function draw() {
    const box = $("#picker");
    const papers = [...new Set(units.map((u) => u.paper))];
    box.replaceChildren(...papers.map((paper) => {
      const section = el("section", "paper");
      const mine = units.filter((u) => u.paper === paper);
      const head = el("div", "paper-head");
      const all = el("button", "", "Select all");
      all.type = "button";
      head.append(el("h2", "", paper), all);
      const rows = mine.map((u) => {
        const label = el("label", "unit");
        const tick = Object.assign(el("input"), { type: "checkbox", checked: picked.has(u.key) });
        tick.onchange = () => { tick.checked ? picked.add(u.key) : picked.delete(u.key); refresh(); };
        const known = u.items.filter((i) => done[i.id] === 1).length;
        const bar = el("span", "bar");
        const fill = el("i");
        fill.style.width = (100 * known) / u.items.length + "%";
        bar.append(fill);
        label.append(tick, el("span", "name", u.name), el("span", "count", known + "/" + u.items.length), bar);
        return label;
      });
      all.onclick = () => {
        const add = mine.some((u) => !picked.has(u.key));
        mine.forEach((u) => (add ? picked.add(u.key) : picked.delete(u.key)));
        rows.forEach((r) => (r.firstChild.checked = add));
        refresh();
      };
      section.append(head, ...rows);
      return section;
    }));
    const total = units.flatMap((u) => u.items);
    const known = total.filter((i) => done[i.id] === 1).length;
    $("#known").textContent = known;
    $("#total").textContent = total.length;
    $("#wrong").textContent = total.filter((i) => done[i.id] === -1).length;
    if (!still()) gsap.from("#picker .unit", { opacity: 0, x: -12, stagger: 0.02, duration: 0.4, ease: "power3.out", clearProps: "all" });
  }

  async function load(n) {
    sem = n;
    document.querySelectorAll("#sems button").forEach((b, i) => b.setAttribute("aria-pressed", String(i + 1 === n)));
    try {
      const res = await fetch(`data/practice/s${n}.json`);
      if (!res.ok) throw new Error();
      const lines = await res.json();
      if (sem !== n) return;
      units = [];
      let paper = "", p = -1, u = 0;
      for (const line of lines) {
        if (line.startsWith("## ")) units.push({ paper, key: p + "." + u++, name: line.slice(3), items: [] });
        else if (line.startsWith("# ")) { paper = line.slice(2); p++; u = 0; }
        else {
          const [marks, q] = line.split("|");
          units.at(-1).items.push({ marks: Number(marks), id: `${sem}:${paper}:${q}` });
        }
      }
      picked = new Set(units.filter((x) => x.paper === units[0].paper).map((x) => x.key));
      draw();
      refresh();
    } catch (e) {
      units = [];
      $("#picker").replaceChildren(el("p", "", "Questions could not load. Open the site through its server."));
    }
  }

  ["I", "II", "III", "IV", "V", "VI", "VII", "VIII"].forEach((r, i) => {
    const b = el("button", "", r);
    b.type = "button";
    b.setAttribute("aria-label", "Semester " + (i + 1));
    b.onclick = () => load(i + 1);
    $("#sems").append(b);
  });
  choice("#marks", "marks", [["1 mark", 1], ["5 marks", 5], ["15 marks", 15]]);
  choice("#count", "n", [["10", 10], ["20", 20], ["40", 40], ["All", 0]]);
  choice("#time", "time", [["Off", 0], ["15 min", 15], ["30 min", 30], ["60 min", 60]]);
  choice("#from", "from", [["All", "all"], ["Not tried", "new"], ["My mistakes", "wrong"]]);
  choice("#order", "order", [["Shuffled", "shuffle"], ["Unit order", "unit"]]);
  $("#start").onclick = () => {
    location.href = "practice.html?" + new URLSearchParams({
      sem, units: [...picked].join(), marks: opts.marks.join(), n: opts.n, time: opts.time, from: opts.from, order: opts.order,
    });
  };
  load(sem);
})();
