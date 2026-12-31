(() => {
  "use strict";
  document.getElementById("hamburger").addEventListener("click", (event) => {
    const open = document.getElementById("mobileMenu").classList.toggle("open");
    document.body.classList.toggle("menu-open", open);
    event.currentTarget.setAttribute("aria-expanded", String(open));
  });

  // [field label, example value]; the function returns the line to show.
  const num = (v) => v.toLocaleString("en-IN", { maximumFractionDigits: 2 });
  const sci = (v) => v.toExponential(2);
  const CALCS = {
    cfu: ["Colony count", [["Colonies counted", 150], ["Dilution of the plated tube, e.g. 0.00001", 0.00001], ["Volume plated (mL)", 0.1]],
      (c, d, v) => `${sci(c / (d * v))} CFU per mL. Plates with about 30 to 300 colonies are the most reliable.`],
    pfu: ["Phage titre", [["Plaques counted", 80], ["Dilution of the plated tube", 0.000001], ["Volume plated (mL)", 0.1]],
      (c, d, v) => `${sci(c / (d * v))} PFU per mL.`],
    haem: ["Haemocytometer count", [["Average cells per 1 mm square", 42], ["Dilution factor, e.g. 10", 10]],
      (c, d) => `${sci(c * d * 1e4)} cells per mL.`],
    pdi: ["Percent disease index", [["Sum of all plant scores", 34], ["Plants scored", 20], ["Highest score on the scale", 4]],
      (s, n, m) => (s > n * m ? "The sum cannot exceed plants × highest score." : `Disease index: ${num((100 * s) / (n * m))}%`)],
    spacing: ["Planting material", [["Area (square metres)", 100], ["Row spacing (cm)", 30], ["Plant spacing (cm)", 20]],
      (a, r, p) => `About ${num(Math.floor(a / ((r / 100) * (p / 100))))} plants, before paths and spares.`],
    fert: ["Fertigation: nitrogen source", [["Target N (ppm)", 100], ["Water (litres)", 1000], ["N in the fertiliser (%)", 46]],
      (ppm, l, pct) => (pct > 100 ? "The percentage cannot exceed 100." : `${num((ppm * l) / (pct * 10))} g of fertiliser. Confirm the rate with your supervisor before use.`)],
    colon: ["Root colonisation", [["Intersections with fungus", 62], ["Intersections examined", 100]],
      (c, n) => (c > n ? "Colonised intersections cannot exceed those examined." : `Colonisation: ${num((100 * c) / n)}%`)],
    yield: ["Essential oil yield", [["Oil obtained (mL)", 4], ["Plant material (g)", 500]],
      (o, g) => `${num((100 * o) / g)} mL per 100 g. State whether the material was fresh or dry.`],
    moisture: ["Drying loss", [["Weight before drying (kg)", 10], ["Weight after drying (kg)", 3]],
      (a, b) => (b > a ? "Dry weight cannot exceed fresh weight." : `${num((100 * (a - b)) / a)}% of the fresh weight was lost.`)],
    share: ["Producer's share", [["Price received by the producer (Rs)", 40], ["Price paid by the consumer (Rs)", 100]],
      (f, c) => (f > c ? "The producer price is higher than the consumer price. Check the figures and units." : `Share: ${num((100 * f) / c)}% of the final price. The rest covers costs and margins.`)],
  };

  document.querySelectorAll("[data-calc]").forEach((box) => {
    const [title, fields, work] = CALCS[box.dataset.calc];
    const heading = document.createElement("h3");
    heading.textContent = "Lab: " + title;
    const out = document.createElement("p");
    out.className = "lib-note";
    out.setAttribute("aria-live", "polite");
    const inputs = fields.map(([text, value]) => {
      const label = document.createElement("label");
      const input = document.createElement("input");
      Object.assign(input, { type: "number", step: "any", min: "0", value });
      label.append(text + " ", input);
      return { label, input };
    });
    const run = () => {
      const values = inputs.map(({ input }) => Number(input.value));
      out.textContent = values.every((v) => v > 0) ? work(...values) : "Enter a number above zero in every box.";
    };
    box.append(heading, ...inputs.map((i) => i.label), out);
    inputs.forEach(({ input }) => input.addEventListener("input", run));
    run();
  });
})();
