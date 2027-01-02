"use strict";

/* ==========================================================================
   Tribal Doctor, photo-review.js

   The step between choosing photos and identifying them:
   label the plant part in each one, add other parts, and retake photos that
   look too dark, blurry or small. identify.js calls TD_review.add(files) and
   receives [{ file, organ }] through TD_review.onSubmit().
   ========================================================================== */

const TD_review = (() => {
  const MAX_PHOTOS = 5;
  const MAX_BYTES = 10 * 1024 * 1024;
  const TYPES = ["image/jpeg", "image/png", "image/webp"];
  const PARTS = [
    ["leaf", "Leaf"],
    ["flower", "Flower"],
    ["fruit", "Fruit"],
    ["bark", "Bark"],
    ["auto", "Not sure"],
  ];

  /* Rough limits, tuned on the site's own plant photos. Adjust after testing
     with real phone photos. */
  const MIN_SIDE = 400; // pixels, shorter side of the original
  const MIN_LIGHT = 45; // average brightness, 0-255
  const MIN_SHARPNESS = 60; // edge variance in the sharpest parts of the photo
  const MIN_SUBJECT = 0.12; // share of the frame that the detail spans

  const dialog = document.querySelector("#review");
  const list = document.querySelector("#reviewList");
  const hint = document.querySelector("#reviewHint");
  const go = document.querySelector("#reviewGo");
  const input = document.querySelector("#reviewInput");

  let photos = [];
  let submit = () => {};
  let nextId = 1;

  /* ---------- Photo quality ---------- */
  function measure(image) {
    const width = image.naturalWidth;
    const height = image.naturalHeight;
    if (Math.min(width, height) < MIN_SIDE) {
      return "This photo is very small. Move closer or use the full-size original.";
    }

    const k = 512 / Math.max(width, height);
    const w = Math.max(1, Math.round(width * Math.min(1, k)));
    const h = Math.max(1, Math.round(height * Math.min(1, k)));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.drawImage(image, 0, 0, w, h);
    const rgba = context.getImageData(0, 0, w, h).data;

    const grey = new Float32Array(w * h);
    let total = 0;
    for (let i = 0; i < grey.length; i++) {
      grey[i] = 0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2];
      total += grey[i];
    }
    if (total / grey.length < MIN_LIGHT) {
      return "This photo is too dark. Retake it in daylight.";
    }

    /* Laplacian variance per tile. A plain background is flat even in a sharp
       photo, so judge sharpness by the most detailed tiles only. */
    const SIZE = 32;
    const tiles = [];
    for (let top = 1; top + SIZE < h; top += SIZE) {
      for (let left = 1; left + SIZE < w; left += SIZE) {
        let sum = 0;
        let squares = 0;
        for (let y = top; y < top + SIZE; y++) {
          for (let x = left; x < left + SIZE; x++) {
            const p = y * w + x;
            const edge = 4 * grey[p] - grey[p - 1] - grey[p + 1] - grey[p - w] - grey[p + w];
            sum += edge;
            squares += edge * edge;
          }
        }
        const mean = sum / (SIZE * SIZE);
        tiles.push({ left, top, detail: squares / (SIZE * SIZE) - mean * mean });
      }
    }
    if (!tiles.length) return "";

    const ranked = tiles.map((t) => t.detail).sort((a, b) => b - a);
    const sharpness = ranked[Math.floor(ranked.length * 0.05)];
    if (sharpness < MIN_SHARPNESS) {
      return "This photo looks blurry. Hold steady, tap to focus and retake it.";
    }

    /* Is all the detail packed into a small area? Then the plant is probably
       far away. A busy background hides this, so it only catches plain ones. */
    const busy = tiles.filter((t) => t.detail > Math.max(MIN_SHARPNESS, ranked[0] * 0.08));
    const spanX = Math.max(...busy.map((t) => t.left)) - Math.min(...busy.map((t) => t.left)) + SIZE;
    const spanY = Math.max(...busy.map((t) => t.top)) - Math.min(...busy.map((t) => t.top)) + SIZE;
    if ((spanX * spanY) / (w * h) < MIN_SUBJECT) {
      return "The plant looks small in the frame. Move closer and retake it.";
    }
    return "";
  }

  function check(photo) {
    const image = new Image();
    image.onload = () => finish(photo, measure(image));
    image.onerror = () => finish(photo, "This file could not be opened. Choose another photo.", true);
    image.src = photo.url;
  }

  function finish(photo, problem, unreadable) {
    photo.checked = true;
    photo.problem = problem;
    photo.unreadable = !!unreadable;
    draw();
  }

  /* ---------- The dialog ---------- */
  const blocked = (photo) => !photo.checked || photo.unreadable || (photo.problem && !photo.keep);

  function advice() {
    const named = new Set(photos.map((p) => p.organ).filter((o) => o !== "auto"));
    if (photos.some((p) => p.problem && !p.keep)) {
      return "Retake or remove the marked photo to continue.";
    }
    if (photos.length < 2) {
      return "Add 1 or 2 more photos of other parts (flower, fruit or bark) for a better answer.";
    }
    if (photos.some((p) => p.organ === "auto")) {
      return "Tell us which part each photo shows.";
    }
    if (named.size < 2) {
      return "A photo of a different part would help more than another of the same one.";
    }
    return "Good set. All photos must be of the same plant.";
  }

  function draw() {
    list.replaceChildren(
      ...photos.map((photo, index) => {
        const item = document.createElement("li");
        item.className = "review-item" + (photo.problem && !photo.keep ? " is-flagged" : "");
        /* only fixed strings and numbers go into this markup */
        item.innerHTML = `
          <img alt="Photo ${index + 1}">
          <div class="review-body">
            <fieldset><legend>Photo ${index + 1} shows</legend>
              ${PARTS.map(
                ([value, label]) =>
                  `<label><input type="radio" name="part-${photo.id}" value="${value}"><span>${label}</span></label>`
              ).join("")}
            </fieldset>
            <p class="review-problem"></p>
            <div class="review-actions">
              <button type="button" data-act="keep" hidden>Use it anyway</button>
              <button type="button" data-act="remove"></button>
            </div>
          </div>`;
        item.dataset.id = photo.id;
        item.querySelector("img").src = photo.url;
        item.querySelector(`input[value="${photo.organ}"]`).checked = true;
        item.querySelector(".review-problem").textContent = photo.checked ? photo.problem : "Checking…";
        item.querySelector('[data-act="keep"]').hidden = !(photo.problem && !photo.keep && !photo.unreadable);
        item.querySelector('[data-act="remove"]').textContent = photo.problem ? "Remove and retake" : "Remove";
        return item;
      })
    );
    hint.textContent = photos.length ? advice() : "Add a photo to continue.";
    go.disabled = !photos.length || photos.some(blocked);
  }

  function add(files) {
    const good = files.filter((f) => TYPES.includes(f.type) && f.size <= MAX_BYTES);
    const room = MAX_PHOTOS - photos.length;
    let problem = "";
    if (good.length < files.length) problem = "Only JPG, PNG or WebP photos under 10 MB can be used.";
    else if (good.length > room) problem = "You can use up to 5 photos of one plant.";

    const added = good.slice(0, room).map((file) => ({
      id: nextId++,
      file,
      url: URL.createObjectURL(file),
      organ: "auto",
      checked: false,
      problem: "",
      keep: false,
      unreadable: false,
    }));
    photos.push(...added);

    if (!photos.length) return problem;
    draw();
    if (problem) hint.textContent = problem;
    if (!dialog.open) dialog.showModal();
    added.forEach(check);
    return "";
  }

  function clear() {
    photos.forEach((p) => URL.revokeObjectURL(p.url));
    photos = [];
  }

  list.addEventListener("change", (event) => {
    const item = event.target.closest(".review-item");
    const photo = item && photos.find((p) => p.id === Number(item.dataset.id));
    if (!photo) return;
    photo.organ = event.target.value;
    hint.textContent = advice(); // no redraw, so keyboard focus stays put
  });

  list.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-act]");
    if (!button) return;
    const id = Number(button.closest(".review-item").dataset.id);
    const photo = photos.find((p) => p.id === id);
    if (button.dataset.act === "keep") {
      photo.keep = true;
    } else {
      URL.revokeObjectURL(photo.url);
      photos = photos.filter((p) => p !== photo);
    }
    draw();
  });

  input.addEventListener("change", () => {
    add([...input.files]);
    input.value = "";
  });
  document.querySelector("#reviewCamera").addEventListener("click", () => {
    if (photos.length >= MAX_PHOTOS) {
      hint.textContent = "You can use up to 5 photos of one plant.";
      return;
    }
    document.querySelector("#camOpen").click();
  });
  document.querySelector("#reviewClose").addEventListener("click", () => dialog.close());

  /* Cancel and Escape both discard the set */
  dialog.addEventListener("close", () => {
    if (!dialog.open) clear();
  });

  go.addEventListener("click", () => {
    if (go.disabled) return;
    const chosen = photos.map(({ file, organ }) => ({ file, organ }));
    dialog.close();
    submit(chosen);
  });

  return { add, onSubmit: (callback) => (submit = callback), measure };
})();
