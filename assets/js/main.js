// Theme (dark / light / auto) and accent colour, saved in localStorage.
(function () {
  const root = document.documentElement;
  const modeBtn = document.getElementById("modeBtn");
  const label = modeBtn.querySelector(".mode-label");
  const swatches = document.querySelectorAll("#swatches button");
  const lightQuery = matchMedia("(prefers-color-scheme: light)");
  const order = ["dark", "light", "auto"];

  const read = (k, d) => { try { return localStorage.getItem(k) || d; } catch (e) { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };

  let mode = read("theme", "light");

  function applyMode() {
    const effective = mode === "auto" ? (lightQuery.matches ? "light" : "dark") : mode;
    root.dataset.theme = effective;
    modeBtn.dataset.mode = mode;
    label.textContent = mode;
  }

  function applyAccent(a) {
    root.dataset.accent = a;
    swatches.forEach(b => b.setAttribute("aria-pressed", String(b.dataset.accent === a)));
  }

  modeBtn.addEventListener("click", () => {
    mode = order[(order.indexOf(mode) + 1) % order.length];
    save("theme", mode);
    applyMode();
  });
  lightQuery.addEventListener("change", () => { if (mode === "auto") applyMode(); });

  swatches.forEach(b => b.addEventListener("click", () => {
    save("accent", b.dataset.accent);
    applyAccent(b.dataset.accent);
  }));

  applyMode();
  applyAccent(read("accent", "orange"));
})();

// Click any project image to see it full size.
(function () {
  const box = document.getElementById("lightbox");
  const img = box.querySelector("img");
  const cap = box.querySelector(".lb-cap");

  document.querySelectorAll(".shot").forEach(btn => {
    btn.addEventListener("click", () => {
      const thumb = btn.querySelector("img");
      img.src = btn.dataset.full;
      img.alt = thumb.alt;
      cap.textContent = thumb.alt;
      box.showModal();
    });
  });
  box.querySelector(".lb-close").addEventListener("click", () => box.close());
  box.addEventListener("click", e => { if (e.target === box) box.close(); });
})();

document.getElementById("year").textContent = new Date().getFullYear();
