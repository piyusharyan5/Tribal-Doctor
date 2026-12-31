// Add to the <head> of every private page: <script src="guard.js"></script>
// Keeps the page invisible until auth.js has checked who is logged in.
(function () {
  var style = document.createElement("style");
  style.textContent = "html.td-locked body{opacity:0!important;pointer-events:none}";
  document.head.appendChild(style);
  var root = document.documentElement;
  root.classList.add("td-locked");

  var script = document.createElement("script");
  script.type = "module";
  script.src = "auth.js";
  script.onerror = function () {
    document.body.textContent = "Could not load the login system. Check your internet connection and reload.";
    root.classList.remove("td-locked");
  };
  document.head.appendChild(script);

  // A page restored by the Back button must be checked again.
  addEventListener("pageshow", function (e) {
    if (e.persisted) location.reload();
  });
})();
