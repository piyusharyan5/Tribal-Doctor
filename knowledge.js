(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text = "") => {
    const node = document.createElement(tag);
    node.className = cls;
    node.textContent = text;
    return node;
  };
  const button = (cls, text, onClick) => {
    const b = el("button", cls, text);
    b.type = "button";
    b.addEventListener("click", onClick);
    return b;
  };
  const link = (text, href) => {
    const a = el("a", "", text);
    a.href = href;
    a.target = "_blank";
    a.rel = "noopener";
    return a;
  };
  const shuffle = (list) => {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  // Browser storage can be blocked, so the page must work without it.
  const read = (key) => {
    try { return JSON.parse(localStorage.getItem(key)) || []; } catch { return []; }
  };
  const write = (key, value) => {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
  };

  const FIELDS = [["family", "Family"], ["part", "Part used"], ["constituents", "Key constituents"], ["group", "Chemical class"], ["use", "Traditional or historical use"], ["caution", "Caution"]];
  let plants = [], families = {};

  // ---------- motion ----------
  const enter = (nodes, options) => {
    if (!window.gsap || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    gsap.from(nodes, { opacity: 0, y: 18, duration: 0.55, stagger: 0.04, ease: "power3.out", clearProps: "all", ...options });
  };
  enter(".cd-head > *", { stagger: 0.08 });
  enter(".cd-tabs button", { x: -16, y: 0 });

  // ---------- tabs ----------
  document.querySelectorAll("[data-tab]").forEach((tab) => tab.addEventListener("click", () => {
    document.querySelectorAll("[data-tab]").forEach((t) => t.setAttribute("aria-pressed", String(t === tab)));
    document.querySelectorAll(".cd-panel").forEach((p) => (p.hidden = p.id !== tab.dataset.tab));
    enter($(tab.dataset.tab).children);
  }));

  // ---------- monographs ----------
  function monographs() {
    const q = $("q").value.trim().toLowerCase(), group = $("group").value;
    const found = plants.filter((p) => (!group || p.group === group) && (!q || Object.values(p).join(" ").toLowerCase().includes(q)));
    $("count").textContent = `${found.length} of ${plants.length} monographs`;
    $("list").replaceChildren(...found.map((p) => {
      const box = el("details", "cd-mono");
      const head = el("summary", "");
      head.append(el("strong", "", p.common), el("em", "", p.scientific), el("span", "", p.family));
      const facts = el("dl", "");
      FIELDS.forEach(([key, label]) => facts.append(el("dt", "", label), el("dd", "", p[key])));
      if (families[p.family]) facts.append(el("dt", "", "Family characters"), el("dd", "", families[p.family]));
      const more = el("p", "cd-links");
      more.append(link("Research on PubMed", "https://pubmed.ncbi.nlm.nih.gov/?term=" + encodeURIComponent(p.scientific)),
        link("Taxonomy on GBIF", "https://www.gbif.org/species/search?q=" + encodeURIComponent(p.scientific)));
      box.append(head, facts, more);
      return box;
    }));
  }

  // ---------- exam practice ----------
  const KINDS = {
    family: ["Which family does {p} belong to?", "family"],
    part: ["Which part of {p} is mainly used?", "part"],
    constituents: ["Which are key constituents of {p}?", "constituents"],
    plant: ["Which plant contains {c}?", "scientific"],
    caution: ["Which caution belongs to {p}?", "caution"],
  };
  const MISTAKES = "td-college-mistakes";
  let test = [], at = 0, score = 0;

  function begin(ids) {
    test = ids.map((id) => {
      const [name, kind] = id.split("|");
      return { id, kind, plant: plants.find((p) => p.scientific === name) };
    }).filter((t) => t.plant && KINDS[t.kind]);
    at = 0;
    score = 0;
    ask();
  }

  function ask() {
    const stage = $("stage");
    if (at >= test.length) {
      stage.replaceChildren(el("p", "cd-question", `You scored ${score} out of ${test.length}.`), el("p", "", `${read(MISTAKES).length} question(s) waiting for revision.`));
      return;
    }
    const { id, kind, plant } = test[at];
    const [text, key] = KINDS[kind];
    const answer = plant[key];
    const wrong = [];
    for (const other of shuffle(plants)) {
      if (other !== plant && other[key] !== answer && !wrong.includes(other[key])) wrong.push(other[key]);
      if (wrong.length === 3) break;
    }
    const feedback = el("div", "cd-feedback");
    const choices = shuffle([answer, ...wrong]).map((choice) => {
      const b = button("cd-choice", choice, () => {
        const right = choice === answer;
        const rest = read(MISTAKES).filter((m) => m !== id);
        write(MISTAKES, right ? rest : [...rest, id]);
        if (right) score++; else b.classList.add("wrong");
        choices.forEach((c) => {
          c.disabled = true;
          if (c.textContent === answer) c.classList.add("right");
        });
        feedback.append(el("p", "", `${plant.common} (${plant.scientific}), ${plant.family}. ${plant.part}: ${plant.constituents}. ${plant.caution}.`),
          button("btn btn-primary", "Next", () => { at++; ask(); }));
      });
      return b;
    });
    stage.replaceChildren(el("p", "lib-count", `Question ${at + 1} of ${test.length}`),
      el("p", "cd-question", text.replace("{p}", plant.scientific).replace("{c}", plant.constituents)), ...choices, feedback);
  }

  $("start").addEventListener("click", () => {
    if (!plants.length) return;
    const kinds = Object.keys(KINDS);
    begin(shuffle(plants).slice(0, 10).map((p, i) => `${p.scientific}|${kinds[i % kinds.length]}`));
  });
  $("revise").addEventListener("click", () => {
    const saved = read(MISTAKES);
    if (!saved.length) return $("stage").replaceChildren(el("p", "", "No mistakes saved. Take a new test first."));
    begin(shuffle(saved));
  });

  // ---------- compare ----------
  function compare() {
    const pair = [plants[$("left").value], plants[$("right").value]];
    const row = (label, values, head) => {
      const tr = el("tr", "");
      tr.append(el("th", "", label), ...values.map((v) => el(head ? "th" : "td", "", v)));
      return tr;
    };
    $("table").replaceChildren(row("", pair.map((p) => `${p.common} (${p.scientific})`), true),
      ...FIELDS.map(([key, label]) => row(label, pair.map((p) => p[key]))));
  }

  // ---------- field record ----------
  const RECORDS = "td-field-records";
  const COLUMNS = ["scientific", "family", "local", "collector", "number", "date", "locality", "coords", "notes"];
  let records = read(RECORDS);

  function labels() {
    $("labels").replaceChildren(...records.map((r, i) => {
      const card = el("article", "cd-label");
      card.append(el("h3", "", r.scientific));
      [["Family", r.family], ["Local name", r.local], ["Collector", `${r.collector} ${r.number}`.trim()], ["Date", r.date], ["Locality", r.locality], ["Coordinates", r.coords], ["Habitat and notes", r.notes]]
        .filter(([, v]) => v).forEach(([k, v]) => card.append(el("p", "", `${k}: ${v}`)));
      card.append(button("cd-delete", "Delete", () => {
        records.splice(i, 1);
        write(RECORDS, records);
        labels();
      }));
      return card;
    }));
  }

  $("form").addEventListener("submit", (e) => {
    e.preventDefault();
    records.push(Object.fromEntries(new FormData(e.target)));
    $("saved").textContent = write(RECORDS, records) ? "Record saved." : "This browser blocked saving. Download the CSV before leaving.";
    e.target.reset();
    labels();
  });
  $("locate").addEventListener("click", () => {
    if (!navigator.geolocation) return ($("saved").textContent = "Location is not available here.");
    navigator.geolocation.getCurrentPosition(
      (pos) => ($("form").elements.coords.value = `${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`),
      () => ($("saved").textContent = "Could not get your location."));
  });
  $("print").addEventListener("click", () => print());
  $("csv").addEventListener("click", () => {
    if (!records.length) return ($("saved").textContent = "Save a record first.");
    // a leading =, +, - or @ would be run as a formula by spreadsheet programs
    const cell = (v = "") => `"${String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
    const rows = [COLUMNS, ...records.map((r) => COLUMNS.map((c) => r[c]))].map((row) => row.map(cell).join(","));
    const a = el("a", "");
    a.href = URL.createObjectURL(new Blob(["\ufeff" + rows.join("\r\n")], { type: "text/csv" }));
    a.download = "field-records.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });

  $("hamburger").addEventListener("click", () => {
    const isOpen = $("mobileMenu").classList.toggle("open");
    document.body.classList.toggle("menu-open", isOpen);
    $("hamburger").setAttribute("aria-expanded", String(isOpen));
  });

  // Lesson photos; the text stands on its own if these do not load.
  document.querySelectorAll("[data-wiki]").forEach((card) => {
    fetch("https://en.wikipedia.org/api/rest_v1/page/summary/" + encodeURIComponent(card.dataset.wiki.replace(/ /g, "_")))
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data?.thumbnail) return;
        const img = card.querySelector("img");
        img.src = data.thumbnail.source;
        img.hidden = false;
      })
      .catch(() => {});
  });

  labels();
  fetch("data/monographs.json")
    .then((r) => {
      if (!r.ok) throw new Error(r.status);
      return r.json();
    })
    .then((data) => {
      plants = data.plants.sort((a, b) => a.common.localeCompare(b.common));
      families = data.families;
      [...new Set(plants.map((p) => p.group))].sort().forEach((g) => $("group").add(new Option(g, g)));
      plants.forEach((p, i) => ["left", "right"].forEach((side) => $(side).add(new Option(`${p.common} (${p.scientific})`, i))));
      $("right").value = 1;
      monographs();
      enter([...$("list").children].slice(0, 12));
      compare();
      $("q").addEventListener("input", monographs);
      $("group").addEventListener("change", monographs);
      $("left").addEventListener("change", compare);
      $("right").addEventListener("change", compare);
    })
    .catch(() => ($("count").textContent = "Could not load the monographs. Open this page through a local server."));
})();