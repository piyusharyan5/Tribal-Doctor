// Falling leaves and a soft wind-and-birds sound. No image or audio files needed.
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
    ".td-sound{position:fixed;left:16px;bottom:16px;z-index:60;padding:10px 16px;border-radius:100px;border:1px solid #d9cdb8;" +
    "background:#fbf7ee;color:#183f32;font:600 13px/1 sans-serif;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.15)}" +
    "@media (prefers-reduced-motion:reduce){.td-leaf{display:none}}";
  document.head.appendChild(style);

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

  // ---- sound ----
  var Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  var ctx, out;

  function wind() {
    var buffer = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0, last = 0; i < data.length; i++) {
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      data[i] = last * 3.5;
    }
    var source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    var filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 500;
    var gust = ctx.createOscillator();
    var depth = ctx.createGain();
    gust.frequency.value = 0.08; // one slow gust every 12 seconds or so
    depth.gain.value = 250;
    gust.connect(depth).connect(filter.frequency);
    var level = ctx.createGain();
    level.gain.value = 0.25;
    source.connect(filter).connect(level).connect(out);
    source.start();
    gust.start();
  }

  function chirp() {
    if (ctx.state === "running") {
      var pitch = 2400 + Math.random() * 1600;
      var notes = 2 + Math.floor(Math.random() * 4);
      for (var i = 0; i < notes; i++) {
        var at = ctx.currentTime + i * 0.16;
        var tone = ctx.createOscillator();
        var level = ctx.createGain();
        tone.frequency.setValueAtTime(pitch, at);
        tone.frequency.exponentialRampToValueAtTime(pitch * 1.35, at + 0.09);
        level.gain.setValueAtTime(0.0001, at);
        level.gain.exponentialRampToValueAtTime(0.035, at + 0.02);
        level.gain.exponentialRampToValueAtTime(0.0001, at + 0.11);
        tone.connect(level).connect(out);
        tone.start(at);
        tone.stop(at + 0.12);
      }
    }
    setTimeout(chirp, 2500 + Math.random() * 5000);
  }

  var button = document.createElement("button");
  button.type = "button";
  button.className = "td-sound";
  document.body.appendChild(button);

  function playing() {
    return !!ctx && ctx.state === "running" && saved() !== "off";
  }
  function label() {
    button.textContent = playing() ? "🔊 Sound on" : "🔇 Sound off";
    button.setAttribute("aria-pressed", String(playing()));
  }
  function play() {
    if (saved() === "off") return;
    if (!ctx) {
      ctx = new Audio();
      out = ctx.createGain();
      out.gain.setValueAtTime(0, ctx.currentTime);
      out.gain.linearRampToValueAtTime(0.6, ctx.currentTime + 3); // fade in
      out.connect(ctx.destination);
      ctx.onstatechange = label;
      wind();
      chirp();
    }
    ctx.resume().then(label, label);
  }

  button.addEventListener("click", function () {
    if (playing()) {
      saved("off");
      ctx.suspend();
    } else {
      saved("on");
      play();
    }
    label();
  });

  // Browsers only allow sound after the visitor has touched the page.
  function first(e) {
    if (e.target !== button) play();
  }
  addEventListener("pointerdown", first);
  addEventListener("keydown", first);
  document.addEventListener("visibilitychange", function () {
    if (!ctx) return;
    if (document.hidden) ctx.suspend();
    else play();
  });
  play(); // works straight away if the browser already allows it
  label();
})();
