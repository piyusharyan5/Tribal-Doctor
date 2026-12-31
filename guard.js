// Add to the <head> of every private page: <script src="guard.js"></script>
// Keeps the page invisible until auth.js has checked who is logged in.
(function () {
  var style = document.createElement("style");
  style.textContent = "html.td-locked body{opacity:0!important;pointer-events:none}";
  document.head.appendChild(style);
  var root = document.documentElement;
  root.classList.add("td-locked");

  // Never leave a blank page: show a warning with a way to log in.
  function warn() {
    if (!root.classList.contains("td-locked")) return;
    document.body.innerHTML = '<p style="font:18px/1.6 sans-serif;text-align:center;padding:25vh 24px">' +
      '⚠ You need to log in to view this page.<br><a href="login.html">Go to login</a></p>';
    root.classList.remove("td-locked", "pt-arriving");
  }
  setTimeout(warn, 8000);

  var script = document.createElement("script");
  script.type = "module";
  script.src = "auth.js";
  script.onerror = warn;
  document.head.appendChild(script);

  // A page restored by the Back button must be checked again.
  addEventListener("pageshow", function (e) {
    if (e.persisted) location.reload();
  });
})();
