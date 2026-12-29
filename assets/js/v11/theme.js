// v11b: light / dark switch. Dark is the default; the choice is remembered. Runs in <head> so the page never flashes the wrong theme.
(() => {
  const KEY = "v11b-theme";
  const root = document.documentElement;
  let saved = null;
  try { saved = localStorage.getItem(KEY); } catch (_) {}
  const apply = light => {
    root.classList.toggle("light", light);
    document.querySelector('meta[name="color-scheme"]')?.setAttribute("content", light ? "light" : "dark");
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", light ? "#eef0ef" : "#111315");
    // logos: the "-light" files are the pale versions for the dark page; light mode uses the brand-coloured originals
    document.querySelectorAll("img").forEach(i => {
      const s = i.getAttribute("src") || "";
      if (light && /(logos\/|eirebotics-logo)[\w-]*-light\.\w+/.test(s)) { i.dataset.dk = s; i.setAttribute("src", s.replace(/-light(\.\w+)(\?.*)?$/, "$1")); }
      else if (!light && i.dataset.dk) { i.setAttribute("src", i.dataset.dk); delete i.dataset.dk; }
    });
    const b = document.querySelector(".theme-btn");
    if (b) { b.setAttribute("aria-pressed", String(light)); b.title = light ? "Dark mode" : "Light mode"; }
  };
  if (saved === "light") root.classList.add("light");
  document.addEventListener("DOMContentLoaded", () => {
    apply(root.classList.contains("light"));
    document.querySelector(".theme-btn")?.addEventListener("click", () => {
      const light = !root.classList.contains("light");
      root.classList.add("theme-anim");
      apply(light);
      try { localStorage.setItem(KEY, light ? "light" : "dark"); } catch (_) {}
      setTimeout(() => root.classList.remove("theme-anim"), 400);
    });
  });
})();
