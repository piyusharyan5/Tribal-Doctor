// Falling leaves, and background sound from assets/ambience.mp3.
(function () {
  "use strict";
  var KEY = "td-sound"; // "off" once the visitor mutes

  function saved(value) {
    try {
      if (value) localStorage.setItem(KEY, value);
      return localStorage.getItem(KEY);
    } catch (e) {
      return null;
    }
  }

  var style = document.createElement("style");
  style.textContent =
    ".td-leaf{position:fixed;top:-40px;z-index:50;pointer-events:none;opacity:.55;animation:td-fall linear infinite}" +
    ".td-leaf svg{display:block;width:100%;animation:td-sway ease-in-out infinite alternate}" +
    "@keyframes td-fall{to{transform:translateY(calc(100vh + 80px))}}" +
    "@keyframes td-sway{from{transform:translateX(-28px) rotate(-40deg)}to{transform:translateX(28px) rotate(50deg)}}" +
    ".td-sound{position:fixed;left:18px;bottom:18px;z-index:60;width:52px;height:52px;display:flex;align-items:center;justify-content:center;gap:3px;" +
    "padding:0;border-radius:50%;border:1px solid #d9cdb8;background:#fbf7ee;color:#183f32;cursor:pointer;box-shadow:0 6px 18px rgba(24,63,50,.22);transition:transform .2s,background .3s}" +
    ".td-sound:hover{transform:scale(1.08)}.td-sound:focus-visible{outline:3px solid #c9785f;outline-offset:3px}" +
    ".td-sound i{width:3px;height:6px;border-radius:3px;background:currentColor;transition:height .3s}" +
    ".td-sound[aria-pressed=true]{background:#183f32;border-color:#183f32;color:#f3ebdd}" +
    ".td-sound[aria-pressed=true] i{animation:td-bar .9s ease-in-out infinite alternate}" +
    ".td-sound i:nth-child(2){animation-delay:-.6s!important}.td-sound i:nth-child(3){animation-delay:-.2s!important}.td-sound i:nth-child(4){animation-delay:-.8s!important}" +
    "@keyframes td-bar{from{height:5px}to{height:22px}}" +
    ".footer-bottom{padding-bottom:88px!important}" +
    "@media (prefers-reduced-motion:reduce){.td-leaf{display:none}.td-sound i{animation:none!important}.td-sound[aria-pressed=true] i{height:16px}}";
  document.head.appendChild(style);

  try {
    if (localStorage.getItem("td-leaves") === "off") document.documentElement.classList.add("td-no-leaves");
  } catch (e) {}
  style.textContent += "html.td-no-leaves .td-leaf{display:none}";

  // ---- leaves ----
  var colours = ["#4f7a52", "#7d9a4e", "#c08a3e", "#a8553a"];
  var count = innerWidth < 700 ? 8 : 16;
  for (var i = 0; i < count; i++) {
    var leaf = document.createElement("span");
    var time = 11 + Math.random() * 12;
    leaf.className = "td-leaf";
    leaf.setAttribute("aria-hidden", "true");
    leaf.style.left = Math.random() * 96 + "vw";
    leaf.style.width = 14 + Math.random() * 14 + "px";
    leaf.style.animationDuration = time + "s";
    leaf.style.animationDelay = -Math.random() * time + "s";
    leaf.innerHTML =
      '<svg viewBox="0 0 24 24"><path fill="' + colours[i % colours.length] +
      '" d="M3 21C3 10 10 3 21 3c0 11-7 18-18 18z"/><path stroke="#f3ebdd" stroke-width="1" d="M4 20 17 7"/></svg>';
    leaf.firstChild.style.animationDuration = 2 + Math.random() * 3 + "s";
    document.body.appendChild(leaf);
  }

  // ---- sound: your own file, looped ----
  var sound = new Audio("assets/ambience.mp3");
  sound.loop = true;
  sound.volume = 0.35; // 0 is silent, 1 is full

  var button = document.createElement("button");
  button.type = "button";
  button.className = "td-sound";
  button.innerHTML = "<i></i><i></i><i></i><i></i>";
  button.setAttribute("aria-label", "Background sound");
  document.body.appendChild(button);

  function label() {
    button.title = sound.paused ? "Turn sound on" : "Turn sound off";
    button.setAttribute("aria-pressed", String(!sound.paused));
  }
  function play() {
    if (saved() === "off" || document.hidden) return;
    sound.play().catch(label); // browsers block sound until the visitor touches the page
  }
  sound.onplay = sound.onpause = label;
  sound.onerror = function () { button.remove(); }; // no file, no button

  button.addEventListener("click", function () {
    if (sound.paused) {
      saved("on");
      play();
    } else {
      saved("off");
      sound.pause();
    }
  });

  function first(e) {
    if (e.target !== button && sound.paused) play();
  }
  addEventListener("pointerdown", first);
  addEventListener("keydown", first);
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) sound.pause();
    else play();
  });
  label();
  play(); // works straight away if the browser already allows it
})();
