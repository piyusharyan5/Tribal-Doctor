(() => {
  "use strict";
  const el = (tag, cls, text = "") => {
    const n = document.createElement(tag);
    n.className = cls;
    n.textContent = text;
    return n;
  };
  const link = (text, href) => {
    const a = el("a", "", text);
    a.href = href; a.target = "_blank"; a.rel = "noopener";
    return a;
  };
  const card = (p) => {
    const box = el("details", "kn-plant");
    const head = el("summary", "");
    head.append(el("strong", "", p.common + " "), el("span", "", p.hindi), el("div", "lib-latin", p.scientific));
    const facts = el("dl", "");
    [["family", "Family"], ["part", "Part used"], ["use", "Use"], ["caution", "Caution"]].forEach(([k, label]) => {
      if (p[k]) facts.append(el("dt", "", label), el("dd", "", p[k]));
    });
    const links = el("p", "lib-source");
    links.append("Check: ", link("GBIF", "https://www.gbif.org/species/search?q=" + encodeURIComponent(p.scientific)), " · ",
      link("PubMed", "https://pubmed.ncbi.nlm.nih.gov/?term=" + encodeURIComponent(p.scientific)), " · Not yet faculty-checked");
    box.append(head, facts, links);
    return box;
  };
  fetch("data/syllabus.json").then((r) => {
    if (!r.ok) throw new Error(r.status);
    return r.json();
  }).then((data) => {
    document.getElementById("src").href = data.source;
    document.getElementById("papers").replaceChildren(...data.papers.map((paper) => {
      const section = el("section", "kn-lesson");
      section.id = paper.code.replace(" ", "").toLowerCase();
      section.append(el("h2", "", paper.code + ": " + paper.title), el("p", "lib-source", paper.semester));
      paper.units.forEach((u) => {
        section.append(el("h3", "", u.title));
        if (u.topics) section.append(el("p", "", u.topics));
        if (u.title.startsWith("IKS 2")) {
          const more = el("a", "btn btn-primary", "Read the full chapter");
          more.href = "ethnobotany.html";
          section.append(more);
        }
        u.groups.forEach((g) => {
          const grid = el("div", "lib-grid");
          grid.append(...g.plants.map(card));
          section.append(el("p", "", g.name), grid);
        });
      });
      return section;
    }));
    if (location.hash) document.querySelector(location.hash)?.scrollIntoView();
  }).catch(() => {
    document.getElementById("papers").textContent = "Could not load the syllabus. Open this page through a local server.";
  });
})();
