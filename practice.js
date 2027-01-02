(() => {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const el = (tag, text, cls) => Object.assign(document.createElement(tag), { textContent: text || "", className: cls || "" });
  const KEY = "td-practice";
  let done = {};
  try { done = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { /* storage blocked */ }
  let asked = location.search;
  let papers = [], sem = Math.min(8, Math.max(1, Number(new URLSearchParams(location.search).get("sem")) || 1));

  function parse(lines) {
    const out = [];
    for (const line of lines) {
      if (line.startsWith("## ")) out.at(-1).units.push({ name: line.slice(3), items: [] });
      else if (line.startsWith("# ")) out.push({ name: line.slice(2), units: [] });
      else if (line) {
        const [marks, q, a] = line.split("|");
        const unit = out.at(-1).units.at(-1);
        unit.items.push({ id: `${sem}:${out.at(-1).name}:${q}`, marks: Number(marks), q, a });
      }
    }
    return out;
  }

  const motion = () => window.gsap && !matchMedia("(prefers-reduced-motion: reduce)").matches;
  const enter = (nodes) => motion() && gsap.from(nodes, { opacity: 0, y: 16, stagger: 0.05, duration: 0.5, ease: "power3.out", clearProps: "all" });

  function card(item, changed) {
    const box = el("article", "", "q");
    box.append(el("span", item.marks + (item.marks > 1 ? " marks" : " mark"), "marks"), el("h3", item.q));
    const show = el("button", "Show answer");
    const answer = el("div", "", "a");
    answer.hidden = true;
    const row = el("div", "", "rate");
    [["I knew it", 1], ["Revise again", -1]].forEach(([label, value]) => {
      const b = el("button", label);
      b.setAttribute("aria-pressed", String(done[item.id] === value));
      b.onclick = () => {
        done[item.id] = value;
        try { localStorage.setItem(KEY, JSON.stringify(done)); } catch (e) { /* not saved */ }
        row.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
        changed();
      };
      row.append(b);
    });
    // Long answers are marked point by point.
    const list = el("ul");
    item.a.split("; ").forEach((point) => list.append(el("li", point)));
    answer.append(list, row);
    show.onclick = () => { answer.hidden = !answer.hidden; show.textContent = answer.hidden ? "Show answer" : "Hide answer"; };
    box.append(show, answer);
    return box;
  }

  const all = (paper) => paper.units.flatMap((u) => u.items);
  const score = (items) => `${items.filter((i) => done[i.id] === 1).length}/${items.length}`;
  const shuffle = (a) => a.map((v) => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
  // The syllabus pattern for major theory papers. Practicals and other papers are not mocked.
  const canMock = (p) => /^MJ/.test(p.name) && !/Practical/.test(p.name);

  function view(title, items, note) {
    clearInterval(ticking);
    const main = $("#questions");
    const head = el("h2", title);
    const meter = el("p", "", "meter");
    const update = () => {
      meter.textContent = `${score(items)} known` + (note ? " · " + note : "");
      outline();
    };
    main.replaceChildren(head, meter, ...items.map((i) => card(i, update)));
    update();
    enter(main.children);
  }

  function mock(paper) {
    const pick = (marks, n) => shuffle(all(paper).filter((i) => i.marks === marks)).slice(0, n);
    view("Mock test: " + paper.name, [...pick(1, 5), ...pick(5, 2), ...pick(15, 6)],
      "75 marks, 3 hours. Answer all 1 and 5 mark questions and any four 15 mark questions.");
  }

  // A test set up on the syllabus page arrives in the address bar.
  let ticking = 0;
  function custom() {
    const q = new URLSearchParams(asked);
    if (!q.get("units") || Number(q.get("sem")) !== sem) return false;
    asked = ""; // picking another semester afterwards browses normally
    const marks = (q.get("marks") || "").split(",").map(Number);
    const from = q.get("from");
    let items = q.get("units").split(",").flatMap((key) => {
      const [p, u] = key.split(".").map(Number);
      return papers[p]?.units[u]?.items || [];
    }).filter((i) => marks.includes(i.marks) && (from === "new" ? !done[i.id] : from === "wrong" ? done[i.id] === -1 : true));
    if (!items.length) return false;
    const n = Number(q.get("n")) || items.length;
    if (q.get("order") === "shuffle") items = shuffle(items).slice(0, n);
    else items = shuffle(items).slice(0, n).sort((a, b) => items.indexOf(a) - items.indexOf(b));
    view("Your test", items);
    const minutes = Number(q.get("time"));
    if (minutes) {
      const clock = el("p", "", "clock");
      clock.setAttribute("role", "timer");
      const end = Date.now() + minutes * 60000;
      const tick = () => {
        const left = Math.max(0, Math.round((end - Date.now()) / 1000));
        clock.textContent = left ? `Time left ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` : "Time is up. Now check your answers.";
        if (!left) clearInterval(ticking);
      };
      tick();
      ticking = setInterval(tick, 1000);
      $("#questions").prepend(clock);
    }
    return true;
  }

  function outline() {
    const nav = $("#units");
    nav.replaceChildren(...papers.flatMap((p) => {
      const title = el("h2", p.name);
      const buttons = p.units.map((u) => {
        const b = el("button", u.name);
        b.append(el("span", score(u.items)));
        b.onclick = () => view(u.name, u.items);
        return b;
      });
      const wrong = all(p).filter((i) => done[i.id] === -1);
      if (wrong.length) {
        const b = el("button", "Revise mistakes", "extra");
        b.append(el("span", wrong.length));
        b.onclick = () => view("Revise: " + p.name, wrong);
        buttons.push(b);
      }
      if (canMock(p)) {
        const b = el("button", "Take a mock test", "extra");
        b.onclick = () => mock(p);
        buttons.push(b);
      }
      return [title, ...buttons];
    }));
  }

  async function load(n) {
    sem = n;
    document.querySelectorAll("#sems button").forEach((b, i) => b.setAttribute("aria-pressed", String(i + 1 === n)));
    history.replaceState(history.state, "", "?sem=" + n);
    try {
      const res = await fetch(`data/practice/s${n}.json`);
      if (!res.ok) throw new Error();
      const lines = await res.json();
      if (sem !== n) return; // another semester was picked meanwhile
      papers = parse(lines);
      if (!custom()) view(papers[0].units[0].name, papers[0].units[0].items);
    } catch (e) {
      $("#questions").replaceChildren(el("p", "Questions could not load. Open the site through a server, not as a file."));
    }
  }

  ["I", "II", "III", "IV", "V", "VI", "VII", "VIII"].forEach((r, i) => {
    const b = el("button", r);
    b.setAttribute("aria-label", "Semester " + (i + 1));
    b.onclick = () => load(i + 1);
    $("#sems").append(b);
  });
  load(sem);
})();
