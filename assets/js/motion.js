// v2 motion layer: interactive IK arm, typing rotator, counters, scroll effects, tilt, filters.
(function () {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fine = matchMedia("(pointer: fine)").matches;
  const root = document.documentElement;
  const accent = () => getComputedStyle(root).getPropertyValue("--a").trim() || "#22d3ee";

  /* ---------- Typing rotator ---------- */
  const rot = document.getElementById("rotator");
  const words = ["see.", "learn.", "act.", "sort colours.", "pour rice.", "fold clothes.", "clean rivers."];
  if (rot && !reduce) {
    let w = 0, i = words[0].length, deleting = true;
    rot.textContent = words[0];
    (function tick() {
      const word = words[w];
      if (deleting) {
        i--;
        if (i <= 0) { deleting = false; w = (w + 1) % words.length; }
      } else {
        i++;
        if (i >= words[w].length) { deleting = true; rot.textContent = words[w]; return setTimeout(tick, 1700); }
      }
      rot.textContent = (deleting ? word : words[w]).slice(0, Math.max(i, 0));
      setTimeout(tick, deleting ? 40 : 85);
    })();
  } else if (rot) rot.textContent = "see, learn and act.";

  /* ---------- Reveal on scroll + counters ---------- */
  const io = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (!e.isIntersecting) return;
      e.target.classList.add("in");
      e.target.querySelectorAll(".count").forEach(countUp);
      io.unobserve(e.target);
    });
  }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
  document.querySelectorAll(".reveal").forEach((el, k) => {
    el.style.transitionDelay = el.closest(".hero") ? (k * 0.09) + "s" : "0s";
    io.observe(el);
  });

  function countUp(el) {
    const to = +el.dataset.to;
    if (reduce) { el.textContent = to; return; }
    const t0 = performance.now(), dur = 1100;
    (function step(t) {
      const p = Math.min((t - t0) / dur, 1);
      el.textContent = Math.round(to * (1 - Math.pow(1 - p, 3)));
      if (p < 1) requestAnimationFrame(step);
    })(t0);
  }

  /* ---------- Scroll progress + timeline fill ---------- */
  const bar = document.getElementById("progress");
  const tl = document.getElementById("timeline");
  const projects = [...document.querySelectorAll(".project")];
  function onScroll() {
    const h = document.documentElement;
    const p = h.scrollTop / (h.scrollHeight - h.clientHeight || 1);
    bar.style.transform = `scaleX(${p})`;
    if (tl) {
      const r = tl.getBoundingClientRect();
      const mid = innerHeight * 0.6;
      const fill = Math.min(Math.max((mid - r.top) / r.height, 0), 1);
      tl.style.setProperty("--fill", (fill * 100) + "%");
      projects.forEach(pr => pr.classList.toggle("lit", pr.getBoundingClientRect().top + 22 < mid));
    }
  }
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("resize", onScroll);
  onScroll();

  /* ---------- Cursor glow ---------- */
  const glow = document.getElementById("glow");
  if (fine && !reduce) {
    addEventListener("pointermove", e => {
      glow.style.setProperty("--gx", e.clientX + "px");
      glow.style.setProperty("--gy", e.clientY + "px");
    }, { passive: true });
  } else glow.remove();

  /* ---------- Tilt + spotlight ---------- */
  if (fine && !reduce) {
    document.querySelectorAll(".tilt").forEach(el => {
      const max = el.classList.contains("card") ? 3 : 5;
      el.addEventListener("pointermove", e => {
        const r = el.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
        el.style.setProperty("--mx", x * 100 + "%");
        el.style.setProperty("--my", y * 100 + "%");
        el.style.transform = `perspective(1100px) rotateX(${(0.5 - y) * max}deg) rotateY(${(x - 0.5) * max}deg)`;
      });
      el.addEventListener("pointerleave", () => { el.style.transform = ""; });
    });
  }

  /* ---------- Project filters ---------- */
  const chips = document.querySelectorAll(".chip");
  chips.forEach(c => c.addEventListener("click", () => {
    chips.forEach(x => x.setAttribute("aria-pressed", String(x === c)));
    const f = c.dataset.filter;
    projects.forEach(p => {
      const show = f === "all" || p.dataset.cat.split(" ").includes(f);
      p.classList.toggle("hidden", !show);
      if (show) p.classList.add("in");
    });
    setTimeout(onScroll, 460);
  }));

  /* ---------- Interactive robot arm (2-link inverse kinematics) ---------- */
  const cv = document.getElementById("armCanvas");
  if (!cv) return;
  const ctx = cv.getContext("2d");
  let W = 0, H = 0, dpr = 1, base, L1, L2, G, floorY;
  const tgt = { x: 0, y: 0 }, eff = { x: 0, y: 0 };
  let lastMove = -1e9, running = true, colour = accent(), grip = 0, holding = null;
  const blocks = [];
  const ripples = [];
  let simT = 0;
  const palette = ["#22d3ee", "#4ade80", "#fbbf24", "#e879f9", "#f87171"];

  function size() {
    const r = cv.getBoundingClientRect();
    dpr = Math.min(devicePixelRatio || 1, 2);
    W = r.width; H = r.height;
    cv.width = W * dpr; cv.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const narrow = W < 760;
    floorY = H - (narrow ? 26 : 70);
    base = { x: narrow ? W * 0.78 : Math.min(W * 0.74, W / 2 + 420), y: floorY };
    const s = narrow ? Math.min(H * 0.30, 150) : Math.min(H * 0.33, 260);
    L1 = s; L2 = s * 0.9; G = s * 0.22;
    if (!blocks.length) seedBlocks();
    blocks.forEach(b => { if (!b.held) b.y = Math.min(b.y, floorY - b.s); });
    if (!tgt.x) { tgt.x = eff.x = base.x - L1 * 0.8; tgt.y = eff.y = floorY - L1 * 0.9; }
  }
  function seedBlocks() {
    const n = W < 760 ? 3 : 5;
    for (let k = 0; k < n; k++) {
      const s = W < 760 ? 18 : 26;
      blocks.push({ x: base.x - (L1 + L2) * (0.35 + 0.13 * k), y: floorY - s, s, vy: 0, c: palette[k % palette.length], held: false });
    }
  }

  function solve(tx, ty) {
    // Wrist sits above the gripper tip so the gripper always points down, like a pick-and-place arm.
    let dx = tx - base.x, dy = (ty - G) - base.y;
    let d = Math.hypot(dx, dy);
    const maxR = L1 + L2 - 1, minR = Math.abs(L1 - L2) + 10;
    if (d > maxR) { dx *= maxR / d; dy *= maxR / d; d = maxR; }
    if (d < minR) { dx *= minR / (d || 1); dy *= minR / (d || 1); d = minR; }
    const c2 = (d * d - L1 * L1 - L2 * L2) / (2 * L1 * L2);
    const sols = [1, -1].map(sgn => {
      const t2 = sgn * Math.acos(Math.max(-1, Math.min(1, c2)));
      const t1 = Math.atan2(dy, dx) - Math.atan2(L2 * Math.sin(t2), L1 + L2 * Math.cos(t2));
      return { t1, t2, ex: base.x + L1 * Math.cos(t1), ey: base.y + L1 * Math.sin(t1) };
    });
    const s = sols[0].ey < sols[1].ey ? sols[0] : sols[1]; // elbow up
    s.wx = s.ex + L2 * Math.cos(s.t1 + s.t2);
    s.wy = s.ey + L2 * Math.sin(s.t1 + s.t2);
    return s;
  }

  function nearestBlock(x, y, r) {
    let best = null, bd = r;
    blocks.forEach(b => {
      if (b.held) return;
      const d = Math.hypot(b.x + b.s / 2 - x, b.y - y);
      if (d < bd) { bd = d; best = b; }
    });
    return best;
  }

  function local(e) { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  cv.addEventListener("pointermove", e => {
    const p = local(e); tgt.x = p.x; tgt.y = Math.min(p.y, floorY); lastMove = performance.now();
  });
  cv.addEventListener("pointerdown", e => {
    const p = local(e); tgt.x = p.x; tgt.y = Math.min(p.y, floorY); lastMove = performance.now();
    const tip = solve(eff.x, eff.y);
    const tipX = tip.wx, tipY = tip.wy + G;
    if (holding) { holding.held = false; holding.vy = 0; holding = null; grip = 0; return; }
    const b = nearestBlock(tipX, tipY, 70);
    if (b) { holding = b; b.held = true; grip = 1; return; }
    if (blocks.length < 14) {
      const s = W < 760 ? 18 : 26;
      blocks.push({ x: p.x - s / 2, y: Math.min(p.y, floorY - s), s, vy: 0, c: palette[blocks.length % palette.length], held: false });
    }
  });

  new MutationObserver(() => { colour = accent(); }).observe(root, { attributes: true, attributeFilter: ["data-theme", "data-accent"] });
  new IntersectionObserver(([e]) => { running = e.isIntersecting; if (running) requestAnimationFrame(frame); }).observe(cv);
  addEventListener("resize", size);

  function deg(r) { return Math.round(((r * 180 / Math.PI) % 360 + 360) % 360); }

  function draw(t) {
    ctx.clearRect(0, 0, W, H);
    const light = root.dataset.theme === "light";
    const ink = light ? "rgba(15,23,32," : "rgba(230,237,243,";

    // Wireframe terrain (rippling mesh), with ripples where blocks land
    simT = t;
    const horizon = H * 0.16, rows = 16, step = W < 760 ? 34 : 28;
    for (let k = ripples.length - 1; k >= 0; k--) if (t - ripples[k].t0 > 2600) ripples.splice(k, 1);
    const pts = [];
    for (let i = 0; i <= rows; i++) {
      const z = i / rows, y0 = horizon + (floorY - horizon) * Math.pow(z, 1.7), row = [];
      for (let x = -step; x <= W + step; x += step) {
        let h = (6 + 10 * z) * Math.sin(x * 0.011 + t * 0.0007 + i * 0.55) * Math.cos(x * 0.004 - t * 0.0004);
        ripples.forEach(r => {
          const d = Math.abs(x - r.x) / 40 + (1 - z) * 6, age = (t - r.t0) / 1000;
          h += 22 * z * Math.exp(-age * 1.6) * Math.exp(-Math.abs(d - age * 8) * 0.6) * Math.sin(d * 2 - age * 10);
        });
        row.push([x, y0 - h * z]);
      }
      pts.push(row);
    }
    ctx.lineWidth = 1;
    pts.forEach((row, i) => {
      ctx.strokeStyle = ink + (0.025 + 0.07 * (i / rows)) + ")";
      ctx.beginPath(); row.forEach(([x, y], j) => j ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke();
    });
    ctx.strokeStyle = ink + "0.045)";
    for (let j = 0; j < pts[0].length; j += 1) {
      ctx.beginPath(); pts.forEach((row, i) => i ? ctx.lineTo(row[j][0], row[j][1]) : ctx.moveTo(row[j][0], row[j][1])); ctx.stroke();
    }

    // Training telemetry, top right
    if (W > 760) {
      ctx.font = "11px ui-monospace, Consolas, monospace"; ctx.fillStyle = ink + "0.32)"; ctx.textAlign = "right";
      const ep = 72 + Math.floor(t / 4000) % 60, loss = (0.042 + 0.006 * Math.sin(t / 1300)).toFixed(4);
      ctx.fillText(`policy ACT · ep ${String(ep).padStart(3, "0")} · loss ${loss}`, W - 24, 34);
      ctx.fillText(`chunk 100 · hz 30 · ${holding ? "grasp ●" : "grasp ○"}`, W - 24, 50);
      ctx.textAlign = "left";
    }

    // Reach envelope + floor
    ctx.save();
    ctx.setLineDash([3, 7]);
    ctx.strokeStyle = ink + "0.10)";
    ctx.beginPath(); ctx.arc(base.x, base.y, L1 + L2, Math.PI, 2 * Math.PI); ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = ink + "0.18)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, floorY + 0.5); ctx.lineTo(W, floorY + 0.5); ctx.stroke();

    // Blocks
    blocks.forEach(b => {
      if (!b.held) {
        b.vy += 0.6; b.y += b.vy;
        // stack on top of other blocks
        let rest = floorY - b.s;
        blocks.forEach(o => {
          if (o === b || o.held) return;
          if (Math.abs(o.x - b.x) < b.s * 0.8 && o.y >= b.y - 1) rest = Math.min(rest, o.y - b.s);
        });
        if (b.y >= rest) { if (b.vy > 3) ripples.push({ x: b.x + b.s / 2, t0: simT }); b.y = rest; b.vy = 0; }
      }
      ctx.fillStyle = b.c; ctx.globalAlpha = 0.9;
      ctx.fillRect(b.x, b.y, b.s, b.s);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = ink + "0.35)"; ctx.strokeRect(b.x + 0.5, b.y + 0.5, b.s - 1, b.s - 1);
    });

    const s = solve(eff.x, eff.y);
    const tipY = s.wy + G;

    if (holding) { holding.x = s.wx - holding.s / 2; holding.y = tipY - 4; }

    // Base
    ctx.fillStyle = ink + "0.12)"; ctx.strokeStyle = colour; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.roundRect(base.x - 46, base.y - 16, 92, 16, 4); ctx.fill(); ctx.stroke();

    // Links
    ctx.lineCap = "round";
    const link = (x1, y1, x2, y2, w) => {
      ctx.strokeStyle = colour; ctx.globalAlpha = 0.18; ctx.lineWidth = w + 10;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.globalAlpha = 1; ctx.lineWidth = w;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    };
    link(base.x, base.y - 8, s.ex, s.ey, 9);
    link(s.ex, s.ey, s.wx, s.wy, 7);
    link(s.wx, s.wy, s.wx, tipY - 8, 4);

    // Gripper fingers
    const open = 12 - grip * 7;
    ctx.lineWidth = 3; ctx.strokeStyle = colour;
    ctx.beginPath();
    ctx.moveTo(s.wx - open, tipY - 10); ctx.lineTo(s.wx + open, tipY - 10);
    ctx.moveTo(s.wx - open, tipY - 10); ctx.lineTo(s.wx - open, tipY + 2);
    ctx.moveTo(s.wx + open, tipY - 10); ctx.lineTo(s.wx + open, tipY + 2);
    ctx.stroke();

    // Joints
    [[base.x, base.y - 8, 9], [s.ex, s.ey, 8], [s.wx, s.wy, 6]].forEach(([x, y, r]) => {
      ctx.fillStyle = light ? "#fff" : "#0a0e13"; ctx.strokeStyle = colour; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    });

    // Telemetry
    ctx.font = "11px ui-monospace, Consolas, monospace";
    ctx.fillStyle = ink + "0.55)";
    ctx.fillText(`θ1 ${deg(-s.t1)}°`, base.x + 16, base.y - 22);
    ctx.fillText(`θ2 ${deg(-s.t2)}°`, s.ex + 14, s.ey - 10);
    ctx.fillStyle = colour;
    ctx.fillText(`x ${Math.round(s.wx - base.x)}  y ${Math.round(base.y - tipY)}${holding ? "  ● holding" : ""}`, s.wx + 18, tipY + 4);

    // Target reticle
    if (t - lastMove < 2500) {
      ctx.strokeStyle = ink + "0.35)"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(tgt.x, tgt.y, 7, 0, Math.PI * 2);
      ctx.moveTo(tgt.x - 12, tgt.y); ctx.lineTo(tgt.x - 4, tgt.y); ctx.moveTo(tgt.x + 4, tgt.y); ctx.lineTo(tgt.x + 12, tgt.y);
      ctx.moveTo(tgt.x, tgt.y - 12); ctx.lineTo(tgt.x, tgt.y - 4); ctx.moveTo(tgt.x, tgt.y + 4); ctx.lineTo(tgt.x, tgt.y + 12);
      ctx.stroke();
    }
  }

  function frame(t) {
    if (!running) return;
    // Idle: trace a slow figure-eight inside the workspace until the visitor moves the mouse.
    if (t - lastMove > 3500) {
      const k = t / 2600;
      tgt.x = base.x - (L1 + L2) * (0.55 + 0.25 * Math.sin(k));
      tgt.y = floorY - (L1 + L2) * (0.45 + 0.18 * Math.sin(2 * k));
    }
    eff.x += (tgt.x - eff.x) * 0.12;
    eff.y += (tgt.y - eff.y) * 0.12;
    draw(t);
    if (!reduce) requestAnimationFrame(frame);
  }

  size();
  requestAnimationFrame(frame);
})();
