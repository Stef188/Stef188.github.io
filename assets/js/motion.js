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

  /* Imitation learning demo: record a demonstration, "train", then the policy replays it exactly.
     mode: free (visitor drives) | record | train | policy (replaying the demonstration) */
  let mode = "free", demo = null, recT0 = 0, trainT0 = 0, rollT0 = 0, rollout = 0, rollStep = 0, lossHist = [];
  const REC_MAX = 30000, TRAIN_MS = 3200, LOOP_PAUSE = 1400;
  const snapBlocks = () => blocks.map(b => ({ x: b.x, y: b.y, s: b.s, c: b.c, held: b.held }));
  function setBlocks(list) {
    blocks.length = 0;
    list.forEach(b => blocks.push({ x: b.x, y: b.y, s: b.s, c: b.c, held: b.held, vy: 0 }));
  }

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
    if (mode === "train" || mode === "policy") return;
    const p = local(e); tgt.x = p.x; tgt.y = Math.min(p.y, floorY); lastMove = performance.now();
  });
  cv.addEventListener("pointerdown", e => {
    if (mode === "train" || mode === "policy") return;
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
  new IntersectionObserver(([e]) => { running = e.isIntersecting; if (running) kick(); }).observe(cv);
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
      const g = holding ? "grasp ●" : "grasp ○";
      let l1, l2;
      if (mode === "record") {
        ctx.fillStyle = "#ef4444";
        l1 = `● REC · demo ${String(demoNo).padStart(2, "0")} · ${((t - recT0) / 1000).toFixed(1)} s / ${REC_MAX / 1000} s`;
        l2 = `${demo.frames.length} frames · teleop · ${g}`;
      } else if (mode === "train") {
        const p = Math.min((t - trainT0) / TRAIN_MS, 1);
        l1 = `training ACT · epoch ${Math.round(p * 200)}/200 · loss ${curLoss(p).toFixed(4)}`;
        l2 = `${demo.frames.length} frames · chunk 100 · lr 1e-5`;
      } else if (mode === "policy") {
        l1 = `policy ACT · rollout ${rollout} · step ${rollStep}/${demo.frames.length}`;
        l2 = `chunk 100 · hz 30 · ${g}`;
      } else {
        l1 = "free mode · teleop · you are the leader arm";
        l2 = `hz 30 · ${g}`;
      }
      ctx.fillText(l1, W - 24, 34);
      ctx.fillStyle = ink + "0.32)";
      ctx.fillText(l2, W - 24, 50);
      // Loss curve while training and after
      if ((mode === "train" || mode === "policy") && lossHist.length > 1) {
        const cw = 170, ch = 46, cx = W - 24 - cw, cy = 62;
        ctx.strokeStyle = ink + "0.15)"; ctx.lineWidth = 1; ctx.strokeRect(cx + 0.5, cy + 0.5, cw, ch);
        ctx.strokeStyle = colour; ctx.lineWidth = 1.5; ctx.beginPath();
        lossHist.forEach((v, i) => {
          const x = cx + (i / 199) * cw, y = cy + ch - 3 - (v / 0.95) * (ch - 6);
          i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        });
        ctx.stroke();
        ctx.fillStyle = ink + "0.32)"; ctx.fillText("loss", cx - 6, cy + 10);
      }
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

    // Demonstrated path (where the gripper went during the demo)
    if (mode === "policy" && demo) {
      ctx.save(); ctx.setLineDash([2, 6]); ctx.strokeStyle = colour; ctx.globalAlpha = 0.35; ctx.lineWidth = 1.5;
      ctx.beginPath();
      demo.frames.forEach((f, i) => { if (i % 2) return; i ? ctx.lineTo(f.tipX, f.tipY) : ctx.moveTo(f.tipX, f.tipY); });
      ctx.stroke(); ctx.restore();
    }

    // Blocks
    blocks.forEach(b => {
      if (!b.held && mode !== "policy") {
        b.vy += 1.1 * k; b.y += b.vy * k;
        // stack on top of other blocks
        let rest = floorY - b.s;
        blocks.forEach(o => {
          if (o === b || o.held) return;
          if (Math.abs(o.x - b.x) < b.s * 0.8 && o.y >= b.y - 1) rest = Math.min(rest, o.y - b.s);
        });
        if (b.y >= rest) { if (b.vy > 5) ripples.push({ x: b.x + b.s / 2, t0: simT }); b.y = rest; b.vy = 0; }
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

  // One animation loop only (starting a second one made the arm run double speed).
  let looping = false, lastT = 0, k = 1;
  function kick() { if (!looping) { looping = true; lastT = 0; requestAnimationFrame(frame); } }
  function next() { if (!reduce && running) requestAnimationFrame(frame); else looping = false; }
  function frame(t) {
    if (!running) { looping = false; return; }
    k = lastT ? Math.min((t - lastT) / 16.7, 3) : 1; // movement per 60 Hz frame, same speed on any screen
    lastT = t;
    if (mode === "policy") { replay(t); draw(t); next(); return; }
    if (mode === "train") {
      const p = Math.min((t - trainT0) / TRAIN_MS, 1);
      const n = Math.round(p * 199);
      while (lossHist.length <= n) lossHist.push(curLoss(lossHist.length / 199));
      ilUI(`training · epoch ${Math.round(p * 200)}/200 · loss ${curLoss(p).toFixed(4)}`, p);
      if (p >= 1) startPolicy(t);
    }
    // Idle: trace a slow figure-eight inside the workspace until the visitor moves the mouse (free mode only).
    if (mode === "free" && t - lastMove > 3500) {
      const k = t / 2600;
      tgt.x = base.x - (L1 + L2) * (0.55 + 0.25 * Math.sin(k));
      tgt.y = floorY - (L1 + L2) * (0.45 + 0.18 * Math.sin(2 * k));
    }
    const ease = 1 - Math.pow(1 - 0.2, k);
    eff.x += (tgt.x - eff.x) * ease;
    eff.y += (tgt.y - eff.y) * ease;
    const nRip = ripples.length;
    draw(t);
    if (mode === "record") recordFrame(t, nRip);
    next();
  }

  /* ---------- Imitation learning: record → train → policy ---------- */
  let demoNo = 0;
  const il = document.getElementById("il");
  const ilBtn = document.getElementById("ilBtn");
  const ilFree = document.getElementById("ilFree");
  const ilStatus = document.getElementById("ilStatus");
  const ilBar = document.getElementById("ilBar");

  function curLoss(p) { // a believable training curve: fast drop, then a slow tail with a little noise
    return 0.03 + 0.9 * Math.exp(-p * 6.5) + 0.012 * Math.sin(p * 47) * (1 - p * 0.7);
  }
  function ilUI(text, bar) {
    if (!il) return;
    ilStatus.textContent = text;
    ilBar.style.transform = `scaleX(${bar})`;
  }
  function setMode(m) {
    mode = m;
    if (!il) return;
    il.dataset.mode = m;
    ilFree.hidden = m !== "policy";
    ilBtn.disabled = m === "train";
    ilBtn.textContent = { free: "● Record a demo", record: "■ Stop & train", train: "Training…", policy: "● Record a new demo" }[m];
    const touch = matchMedia("(hover: none)").matches;
    if (m === "free") ilUI(touch ? "free mode · tap to move the arm, tap again to pick up and drop blocks"
                                 : "free mode · move the cursor to drive the arm, click to pick up and drop blocks", 0);
    if (m === "record") ilUI("recording · show the arm what to do, then press stop", 0);
  }
  function startRecord(t) {
    demoNo++;
    holding = holding || null;
    demo = { start: { blocks: snapBlocks(), eff: { x: eff.x, y: eff.y }, hold: blocks.indexOf(holding), grip }, frames: [], W };
    recT0 = t; lastMove = t;
    setMode("record");
  }
  function recordFrame(t, nRip) {
    const s = solve(eff.x, eff.y);
    const rips = ripples.slice(nRip).map(r => r.x);
    demo.frames.push({
      t: t - recT0, ex: eff.x, ey: eff.y, tx: tgt.x, ty: tgt.y, grip, hold: blocks.indexOf(holding),
      tipX: s.wx, tipY: s.wy + G, blocks: snapBlocks(), rips
    });
    ilUI(`recording · ${((t - recT0) / 1000).toFixed(1)} s · ${demo.frames.length} frames`, (t - recT0) / REC_MAX);
    if (t - recT0 >= REC_MAX) stopRecord(t);
  }
  function stopRecord(t) {
    if (!demo || demo.frames.length < 20) { setMode("free"); ilUI("that demo was too short · record at least a second of movement", 0); return; }
    lossHist = []; trainT0 = t;
    setMode("train");
  }
  function restoreStart() {
    setBlocks(demo.start.blocks);
    eff.x = tgt.x = demo.start.eff.x; eff.y = tgt.y = demo.start.eff.y;
    holding = demo.start.hold >= 0 ? blocks[demo.start.hold] : null; grip = demo.start.grip;
  }
  function startPolicy(t) {
    rollout = 0; rollT0 = t; restoreStart();
    setMode("policy");
    ilUI("policy running · the arm repeats your demonstration on its own", 1);
    rollout = 1;
  }
  function replay(t) {
    const fr = demo.frames, dur = fr[fr.length - 1].t;
    let el = t - rollT0;
    if (el > dur + LOOP_PAUSE) { rollT0 = t; el = 0; rollout++; restoreStart(); }
    // find the recorded frame for this moment (frames are in time order)
    let i = Math.min(rollStep, fr.length - 1);
    if (i > 0 && fr[i].t > el) i = 0;
    while (i < fr.length - 1 && fr[i + 1].t <= el) {
      i++;
      fr[i].rips.forEach(x => ripples.push({ x, t0: t }));
    }
    rollStep = i;
    const f = fr[i];
    eff.x = f.ex; eff.y = f.ey; tgt.x = f.tx; tgt.y = f.ty; grip = f.grip;
    setBlocks(f.blocks);
    holding = f.hold >= 0 ? blocks[f.hold] : null;
    lastMove = t - 3000; // hide the visitor's reticle
  }

  if (il) {
    if (reduce) il.hidden = true;
    ilBtn.addEventListener("click", () => {
      const t = performance.now();
      if (mode === "free" || mode === "policy") { if (mode === "policy") { holding = null; grip = 0; blocks.forEach(b => b.held = false); } startRecord(t); }
      else if (mode === "record") stopRecord(t);
    });
    ilFree.addEventListener("click", () => {
      holding = null; grip = 0; blocks.forEach(b => { b.held = false; b.vy = 0; });
      setMode("free"); lastMove = performance.now();
    });
    setMode("free");
  }
  // A demo is recorded in pixels: if the canvas width changes, it no longer fits, so go back to free mode.
  addEventListener("resize", () => {
    if (demo && Math.abs(cv.getBoundingClientRect().width - demo.W) > 2 && mode !== "free") {
      holding = null; grip = 0; blocks.forEach(b => b.held = false); demo = null; setMode("free");
      ilUI("window resized · the demo no longer fits, record a new one", 0);
    }
  });

  size();
  kick();
})();
