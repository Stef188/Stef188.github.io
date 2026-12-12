// v8: reveal on scroll, videos that play only on screen, image viewer, the photo strip, and the live 3D cards.

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

/* email, assembled here so it isn't sitting in the HTML for scrapers */
$$("[data-mail-user]").forEach(a => {
  const addr = `${a.dataset.mailUser}@${a.dataset.mailDomain}`;
  a.href = `mailto:${addr}`;
  const m = $(".mail", a); if (m) m.textContent = addr;
});
const y = $("#year"); if (y) y.textContent = new Date().getFullYear();

/* LinkedIn posts: a "LinkedIn post" link with data-urn opens the embedded post inside its news card (and closes it again);
   nothing loads from LinkedIn until it is clicked. Without JS the link simply opens the post. */
$$("a.li-open[data-urn]").forEach(a => {
  const urn = a.dataset.urn;
  if (!/^urn:li:(share|activity|ugcPost):\d+$/.test(urn)) return;
  const label = a.textContent;
  let f = null;
  a.addEventListener("click", e => {
    e.preventDefault();
    if (f) { f.remove(); f = null; a.textContent = label; a.setAttribute("aria-expanded", "false"); return; }
    f = document.createElement("iframe");
    f.className = "li-embed";
    f.src = `https://www.linkedin.com/embed/feed/update/${urn}`;
    f.title = "LinkedIn post";
    f.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
    a.closest("p").after(f);
    a.textContent = "Hide LinkedIn post"; a.setAttribute("aria-expanded", "true");
  });
});

/* reveal on scroll */
const rvTargets = $$(".hero-text, .hero-card, .facts, .sec-head, .build-visual, .build-text, .mini, .xp-cols > div, .about > *, .cta-panel");
rvTargets.forEach(el => el.classList.add("rv"));
const rvObs = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("in"); rvObs.unobserve(e.target); } }), { rootMargin: "0px 0px -8% 0px" });
rvTargets.forEach(el => rvObs.observe(el));

/* nav highlight */
const links = $$(".nav a");
const secObs = new IntersectionObserver(es => es.forEach(e => {
  if (!e.isIntersecting) return;
  links.forEach(a => a.classList.toggle("on", a.getAttribute("href") === `#${e.target.id}`));
}), { rootMargin: "-45% 0px -50% 0px" });
$$("main .sec[id]").forEach(s => secObs.observe(s));

/* loops play only while visible */
const vidObs = new IntersectionObserver(es => es.forEach(e => {
  const v = e.target;
  if (e.isIntersecting) { v.preload = "auto"; const p = v.play(); if (p) p.catch(() => {}); }
  else v.pause();
}), { threshold: 0.25 });
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

/* render videos on the 3D cards: smaller file on phones, WebM where the browser plays it */
$$("video.stage-render[data-render]").forEach(v => {
  const base = `assets/video/${v.dataset.render}`;
  const small = matchMedia("(max-width: 720px)").matches;
  v.src = v.dataset.one ? `${base}-${v.dataset.one}.mp4` : small ? `${base}-720.mp4` : (v.canPlayType('video/webm; codecs="vp9"') ? `${base}.webm` : `${base}-1000.mp4`);
  v.muted = true;
  if (!reduceMotion) vidObs.observe(v);
});

const loops = $$("video:not([data-manual]):not(#viewerVid)");
loops.forEach(v => { v.muted = true; vidObs.observe(v); });

/* sound toggle on each loop: muted by default (autoplay rule), one clip with sound at a time */
const setSnd = (b, on) => { b.setAttribute("aria-pressed", String(on)); b.textContent = on ? "sound on" : "sound off"; };
const muteLoops = except => loops.forEach(o => { if (o !== except) { o.muted = true; setSnd(o.parentElement.querySelector(".snd"), false); } });
loops.forEach(v => {
  const b = document.createElement("button");
  b.type = "button"; b.className = "snd"; b.setAttribute("aria-label", "Toggle sound for this video");
  setSnd(b, false);
  b.addEventListener("click", () => {
    const on = v.muted;
    muteLoops(v);
    v.muted = !on; setSnd(b, on);
    if (on) { const p = v.play(); if (p) p.catch(() => {}); }
  });
  v.parentElement.append(b);
});

/* photo strip: clone once for a seamless loop */
const track = $(".strip-track");
if (track) track.append(...[...track.children].map(li => { const c = li.cloneNode(true); c.setAttribute("aria-hidden", "true"); $("img", c).alt = ""; return c; }));

/* image + video viewer */
const viewer = $("#viewer");
const vImg = $("#viewerImg"), vVid = $("#viewerVid");
document.addEventListener("click", e => {
  const s = e.target.closest(".shot[data-full], .shot[data-video]");
  if (!s) return;
  const img = $("img", s);
  const cap = s.dataset.cap || img?.alt || "";
  if (s.dataset.video) {
    vImg.hidden = true; vImg.removeAttribute("src");
    muteLoops(null);
    vVid.hidden = false; vVid.muted = false; vVid.poster = s.dataset.full || "";
    vVid.src = s.dataset.video;
    vVid.setAttribute("aria-label", cap);
    const p = vVid.play(); if (p) p.catch(() => { vVid.muted = true; vVid.play().catch(() => {}); });
  } else {
    vVid.pause(); vVid.hidden = true; vVid.removeAttribute("src"); vVid.load();
    vImg.hidden = false; vImg.src = s.dataset.full; vImg.alt = img?.alt || "";
  }
  $("#viewerCap").textContent = cap;
  viewer.showModal();
});
viewer.addEventListener("close", () => { vVid.pause(); });
$("#viewerX").addEventListener("click", () => viewer.close());
viewer.addEventListener("click", e => { if (e.target === viewer) viewer.close(); });

/* live 3D cards */
const CFG = {
  so101: { cam: [0.66, 0.52, 1.04], target: [0.03, 0.07, 0.0], fov: 34, spin: 0, yawLimit: 0.9, shadowBox: 0.7, keyPos: [1.0, 2.0, 1.3], floor: { size: 2.4, cell: 0.05 } },
  franka: { cam: [1.5, 1.02, 1.62], target: [0.12, 0.3, 0], fov: 30, near: 0.05, spin: 0.1, shadowBox: 1.1, keyPos: [2, 3.5, 2.2], floor: { size: 4, cell: 0.1 } },
  usv: { cam: [2.0, 1.35, 2.4], target: [0, 0.12, 0], fov: 30, spin: 0.12, shadowBox: 1.0, keyPos: [1.5, 3, 2], env: 0.8 },
  pcb: { cam: [0.85, 1.05, 1.15], target: [0, 0.04, 0], fov: 32, spin: 0.15, shadowBox: 0.8, keyPos: [1, 2.4, 1.4], floor: { size: 3, cell: 0.1 } },
};
function webgl() {
  try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch (e) { return false; }
}
const stages = $$(".stage[data-model]");
const hasGL = webgl();
let libs = null;
const load = () => libs || (libs = Promise.all([import("./stage.js?v=8c"), import("./models.js?v=8e")]));
const boot = async host => {
  try {
    const [{ createStage }, models] = await load();
    const name = host.dataset.model;
    const paused = !!host.querySelector(".stage-render");
    const stage = createStage(host, { ...CFG[name], paused });
    await models[name](stage);
    stage.ready();
    host._stage = stage;
    if (paused) stage.setActive(host.classList.contains("grab"));
  } catch (err) {
    console.error(err);
    host.classList.add("failed");
  }
};

/* turntable cards: drag through a ring of rendered frames (full card width = one turn) */
function spin(host) {
  const dir = host.dataset.spin, n = +host.dataset.frames;
  const img = $(".spin-frame", host);
  const frames = Array.from({ length: n }, (_, i) => { const im = new Image(); im.src = `${dir}${String(i).padStart(2, "0")}.webp`; return im; });
  let idx = 0, drag = null;
  const show = i => { idx = ((Math.round(i) % n) + n) % n; img.src = frames[idx].src; };
  const first = () => { show(0); host.classList.add("live"); };
  if (frames[0].complete) first(); else frames[0].addEventListener("load", first, { once: true });
  host.addEventListener("pointerdown", e => { drag = { x: e.clientX, i: idx, id: e.pointerId }; host.classList.add("grabbing"); });
  addEventListener("pointermove", e => { if (drag && e.pointerId === drag.id) show(drag.i - (e.clientX - drag.x) / (host.clientWidth / n)); });
  const end = () => { drag = null; host.classList.remove("grabbing"); };
  addEventListener("pointerup", end);
  addEventListener("pointercancel", end);
}

const booted = new WeakSet();
const start = host => {
  if (booted.has(host)) return;
  booted.add(host);
  if (host.dataset.spin) spin(host);
  else if (hasGL) boot(host);
};
if (!hasGL) stages.forEach(s => { if (!s.querySelector(".stage-render")) s.classList.add("failed"); });
else {
  const near = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { near.unobserve(e.target); start(e.target); } }), { rootMargin: "400px 0px" });
  stages.forEach(s => { if (!s.querySelector(".stage-render")) near.observe(s); });
}

/* render cards: the video plays until someone grabs the card, then the live model (3D or turntable) fades in */
$$(".stage").forEach(host => {
  const vid = $(".stage-render", host);
  if (!vid || (!hasGL && !host.dataset.spin)) return;
  let idle = 0, touch = null;
  const grab = () => {
    clearTimeout(idle);
    start(host);
    if (host.classList.contains("grab")) return;
    host.classList.add("grab");
    vid.pause();
    host._stage?.setActive(true);
  };
  const release = () => {
    clearTimeout(idle);
    idle = setTimeout(() => {
      host.classList.remove("grab");
      host._stage?.setActive(false);
      if (!reduceMotion) { const p = vid.play(); if (p) p.catch(() => {}); }
    }, 4000);
  };
  host.addEventListener("pointerenter", e => { if (e.pointerType === "mouse") start(host); });
  host.addEventListener("pointerdown", e => {
    if (e.pointerType === "mouse") grab();
    else touch = { x: e.clientX, y: e.clientY, id: e.pointerId };
  });
  host.addEventListener("pointermove", e => {
    // on touch, only a sideways drag counts as a grab, so scrolling past the card doesn't switch it
    if (!touch || e.pointerId !== touch.id) return;
    const dx = Math.abs(e.clientX - touch.x), dy = Math.abs(e.clientY - touch.y);
    if (dx > 8 && dx > dy) { touch = null; grab(); }
    else if (dy > 12) touch = null;
  });
  addEventListener("pointerup", () => { touch = null; if (host.classList.contains("grab")) release(); });
  addEventListener("pointercancel", () => { touch = null; if (host.classList.contains("grab")) release(); });
  host.addEventListener("pointerleave", e => { if (e.pointerType === "mouse" && host.classList.contains("grab")) release(); });
});
