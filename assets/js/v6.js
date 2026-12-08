// v6: hero wireframe (a slowly turning 3D "gravity well" mesh) and the project detail view.
(function () {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const root = document.documentElement;

  /* ---------- Hero wireframe ---------- */
  const cv = document.getElementById("mesh");
  if (cv) {
    const ctx = cv.getContext("2d");
    let W = 0, H = 0, dpr = 1, t = 0, visible = true, raf = 0, mx = 0, my = 0, smx = 0, smy = 0;
    const RINGS = 26, SPOKES = 64;

    function size() {
      const r = cv.getBoundingClientRect();
      dpr = Math.min(devicePixelRatio || 1, 2);
      W = r.width; H = r.height;
      cv.width = W * dpr; cv.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    const colour = () => getComputedStyle(root).getPropertyValue("--a").trim() || "#9b8cff";

    // Surface: a funnel, z = -k / (r + c), with a slow travelling ripple.
    function point(ri, si, rot, tilt) {
      const r = 0.12 + ri / RINGS * 1.0;
      const a = si / SPOKES * Math.PI * 2 + rot;
      let z = -0.34 / (r + 0.16) + 0.55 + Math.sin(r * 9 - t * 1.4) * 0.025 * r;
      let x = Math.cos(a) * r, y = Math.sin(a) * r;
      // tilt the bowl towards the viewer
      const cy = Math.cos(tilt), sy = Math.sin(tilt);
      const y2 = y * cy - z * sy, z2 = y * sy + z * cy;
      const s = Math.min(W, H * 1.6) * 0.52;
      const p = 2.6 / (2.6 + z2);
      return [W / 2 + x * s * p, H * 0.62 + y2 * s * p, z2];
    }

    function draw() {
      ctx.clearRect(0, 0, W, H);
      smx += (mx - smx) * 0.04; smy += (my - smy) * 0.04;
      const rot = t * 0.06 + smx * 0.35, tilt = 1.05 + smy * 0.12;
      const c = colour();
      ctx.lineWidth = 1;
      ctx.strokeStyle = c;
      const pts = [];
      for (let i = 0; i <= RINGS; i++) {
        const row = [];
        for (let j = 0; j <= SPOKES; j++) row.push(point(i, j, rot, tilt));
        pts.push(row);
      }
      // rings
      for (let i = 0; i <= RINGS; i++) {
        ctx.globalAlpha = 0.07 + 0.28 * (1 - i / RINGS) * (1 - i / RINGS) + 0.05;
        ctx.beginPath();
        pts[i].forEach(([x, y], j) => j ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
        ctx.stroke();
      }
      // spokes
      ctx.globalAlpha = 0.13;
      for (let j = 0; j < SPOKES; j++) {
        ctx.beginPath();
        for (let i = 0; i <= RINGS; i++) { const [x, y] = pts[i][j]; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    function frame() {
      t += 1 / 60;
      draw();
      raf = visible && !reduce ? requestAnimationFrame(frame) : 0;
    }
    size(); draw();
    addEventListener("resize", () => { size(); draw(); });
    addEventListener("pointermove", e => { mx = e.clientX / innerWidth - 0.5; my = e.clientY / innerHeight - 0.5; }, { passive: true });
    new MutationObserver(draw).observe(root, { attributes: true, attributeFilter: ["data-theme", "data-accent"] });
    new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible && !raf && !reduce) raf = requestAnimationFrame(frame);
    }).observe(cv);
  }

  /* ---------- Project tiles open into a detail view ---------- */
  const dlg = document.getElementById("proj");
  const inner = document.getElementById("projInner");
  if (!dlg || !inner) return;
  let open = null; // { body, home }

  function close() {
    if (!open) return;
    inner.querySelectorAll("video").forEach(v => v.pause());
    open.body.hidden = true;
    open.home.appendChild(open.body);
    open = null;
  }

  document.querySelectorAll(".tile").forEach(tile => {
    const btn = tile.querySelector(".tile-open");
    const body = tile.querySelector(".tile-body");
    btn.addEventListener("click", () => {
      close();
      body.hidden = false;
      inner.appendChild(body);
      open = { body, home: tile, btn };
      dlg.showModal();
      dlg.scrollTop = 0;
      inner.querySelectorAll("video:not([data-manual])").forEach(v => {
        if (!reduce) { v.preload = "auto"; v.play().catch(() => {}); }
      });
    });
  });
  dlg.querySelector(".proj-close").addEventListener("click", () => dlg.close());
  dlg.addEventListener("click", e => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener("close", () => { const b = open && open.btn; close(); if (b) b.focus(); });
})();

// Nav gets a hairline once the page is scrolled.
(function () {
  const nav = document.querySelector(".nav");
  if (!nav) return;
  const on = () => nav.classList.toggle("scrolled", scrollY > 20);
  addEventListener("scroll", on, { passive: true });
  on();
})();
