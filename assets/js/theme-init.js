// Runs before first paint (loaded without defer in <head>).
(function () {
  // Clickjacking guard: if another site puts this page in a frame, break out of it.
  // (GitHub Pages can't send X-Frame-Options / frame-ancestors headers.)
  // Browsers often block the redirect, so the page also refuses to render inside the frame.
  if (window.top !== window.self) {
    document.documentElement.style.display = "none";
    try { window.top.location = window.self.location.href; } catch (e) {}
  }

  // Apply the saved theme before first paint so the page never flashes the wrong colours.
  var root = document.documentElement;
  root.classList.add("js");
  var themes = ["light", "dark", "auto"], accents = ["violet", "orange", "cyan", "green", "amber", "magenta", "red"];
  try {
    var t = localStorage.getItem("theme"), a = localStorage.getItem("accent");
    if (themes.indexOf(t) < 0) t = "dark";
    if (accents.indexOf(a) < 0) a = "violet";
    if (t === "auto") t = matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
    root.dataset.theme = t;
    root.dataset.accent = a;
  } catch (e) {}
})();
