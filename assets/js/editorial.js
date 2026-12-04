// v3: scroll-lit statement, sticky project index with scroll-spy.
(function () {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* Statement: split into words and light them up as the paragraph scrolls through the viewport */
  const st = document.getElementById("statement");
  if (st) {
    const keys = ["building.", "sort,", "pour", "fold", "USV", "useful", "physical", "work."];
    // Build the word spans with textContent (never innerHTML), so no text can ever become markup.
    const wordsText = st.textContent.trim().split(/\s+/);
    st.textContent = "";
    wordsText.forEach((w, i) => {
      const span = document.createElement("span");
      span.className = "w" + (keys.includes(w) ? " key" : "");
      span.textContent = w;
      st.appendChild(span);
      if (i < wordsText.length - 1) st.appendChild(document.createTextNode(" "));
    });
    const words = [...st.querySelectorAll(".w")];
    const lit = () => {
      if (reduce) { words.forEach(w => w.classList.add("on")); return; }
      const r = st.getBoundingClientRect();
      const p = Math.min(Math.max((innerHeight * 0.85 - r.top) / (r.height + innerHeight * 0.35), 0), 1);
      const n = Math.round(p * words.length);
      words.forEach((w, i) => w.classList.toggle("on", i < n));
    };
    addEventListener("scroll", lit, { passive: true });
    lit();
  }

  /* Project index */
  const list = document.getElementById("projIndex");
  const count = document.getElementById("indexCount");
  if (!list) return;
  const projects = [...document.querySelectorAll("#timeline .project")];
  projects.forEach((p, i) => {
    p.id = p.id || "p" + (i + 1);
    const li = document.createElement("li");
    const a = document.createElement("a");
    a.href = "#" + p.id;
    a.textContent = p.querySelector("h3").textContent;
    li.appendChild(a);
    list.appendChild(li);
  });
  const items = [...list.children];
  const total = String(projects.length).padStart(2, "0");

  function spy() {
    const mid = innerHeight * 0.4;
    let active = 0;
    projects.forEach((p, i) => {
      if (p.classList.contains("hidden")) return;
      if (p.getBoundingClientRect().top < mid) active = i;
    });
    items.forEach((li, i) => {
      li.classList.toggle("active", i === active);
      li.classList.toggle("gone", projects[i].classList.contains("hidden"));
    });
    count.textContent = String(active + 1).padStart(2, "0") + " / " + total;
  }
  addEventListener("scroll", spy, { passive: true });
  document.querySelectorAll(".chip").forEach(c => c.addEventListener("click", () => setTimeout(spy, 480)));
  spy();
})();

// Play project videos only while they are on screen.
(function () {
  const vids = document.querySelectorAll("video");
  // Every video on the site stays muted: no sound, no volume controls.
  vids.forEach(v => {
    v.muted = true; v.defaultMuted = true; v.volume = 0;
    v.setAttribute("muted", "");
    v.addEventListener("volumechange", () => { if (!v.muted || v.volume) { v.muted = true; v.volume = 0; } });
  });
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) { return; }
  const io = new IntersectionObserver(es => es.forEach(e => e.isIntersecting ? e.target.play().catch(() => {}) : e.target.pause()), { threshold: 0.35 });
  vids.forEach(v => { if (!v.hasAttribute("data-manual")) io.observe(v); });
})();

// Email: assembled here so spam bots that scrape mailto: links from the HTML don't find it.
(function () {
  document.querySelectorAll("[data-mail-user]").forEach(el => {
    const addr = el.dataset.mailUser + "@" + el.dataset.mailDomain;
    el.href = "mailto:" + addr;
    el.textContent = addr;
  });
})();
