// v11 drafts: fork of v8 main.js (touch fix for the X-ray turntable; the strip is driven by site.js). v8: reveal on scroll, videos that play only on screen, image viewer, the photo strip, and the live 3D cards.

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
  a.setAttribute("aria-expanded", "false");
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
    f.setAttribute("sandbox", "allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox");
    a.closest("p").after(f);
    a.textContent = "Hide LinkedIn post"; a.setAttribute("aria-expanded", "true");
  });
});

/* reveal on scroll */
const rvTargets = $$(".hero-text, .hero-photo, .results, .sec-head, .mini, .about > *");
rvTargets.forEach(el => el.classList.add("rv"));
const rvObs = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("in"); rvObs.unobserve(e.target); } }), { rootMargin: "0px 0px 12% 0px" });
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
/* start fetching a loop a screen before it shows up, so it is already playing when it arrives */
const vidSoon = new IntersectionObserver(es => es.forEach(e => {
  if (e.isIntersecting) { vidSoon.unobserve(e.target); e.target.preload = "auto"; }
}), { rootMargin: "100% 0px 100% 0px" });
document.querySelectorAll("video").forEach(v => vidSoon.observe(v));
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

/* render videos on the 3D cards: smaller file on phones, WebM where the browser plays it */
$$("video.stage-render[data-render]").forEach(v => {
  const base = `assets/video/${v.dataset.render}`;
  const small = matchMedia("(max-width: 720px)").matches;
  const PHONE = { "usv-lake-loop": "640", "franka-peg-loop": "600", "so101-sort-loop": "600" }; // v11/media/video, ~0.6-0.85 MB
  v.src = small && PHONE[v.dataset.render] ? `assets/video/${v.dataset.render}-${PHONE[v.dataset.render]}.mp4`
    : v.dataset.one ? `${base}-${v.dataset.one}.mp4` : small ? `${base}-720.mp4` : (v.canPlayType('video/webm; codecs="vp9"') ? `${base}.webm` : `${base}-1000.mp4`);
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

/* photo strip: make original items keyboard-focusable, then clone once for a seamless loop */
const track = $(".strip-track");
if (track) {
  $$("li[data-go]", track).forEach(li => { li.tabIndex = 0; li.setAttribute("role", "button"); });
  track.append(...[...track.children].map(li => { const c = li.cloneNode(true); c.setAttribute("aria-hidden", "true"); c.removeAttribute("tabindex"); c.removeAttribute("role"); $("img", c).alt = ""; return c; }));
}

/* image + video viewer */
const viewer = $("#viewer");
const vImg = $("#viewerImg"), vVid = $("#viewerVid");
/* phones get the light copies in v11/media/video/m (a third of the size); same clips, same sound */
const PHONE_M = new Set(["davos-demo", "gesture-early", "gesture-presentation", "usv-ch1", "usv-ch2", "usv-ch3", "usv-ch4", "usv-ch5", "usv-demonstrator", "usv-dock-loop-720", "tracker-follow", "franka-pick", "so101-sort", "franka-hero-1080", "so101-hero-1080", "pcb-hero-1080"]);
const small = () => matchMedia("(max-width: 720px)").matches || navigator.connection?.saveData;
const vidUrl = u => { const m = /assets\/video\/([\w-]+)\.mp4$/.exec(u || ""); return m && small() && PHONE_M.has(m[1]) ? `assets/video/m/${m[1]}.mp4` : u; };
$$("video.clip[src]").forEach(v => { const u = vidUrl(v.getAttribute("src")); if (u !== v.getAttribute("src")) v.src = u; });
/* head start: as soon as a finger or the mouse reaches a video thumbnail, the viewer starts fetching it */
let warmed = "";
const warm = s => {
  if (!s || viewer.open) return;
  const u = vidUrl(s.dataset.video);
  if (warmed === u) return;
  warmed = u; vVid.preload = "auto"; vVid.muted = true; vVid.src = u;
};
document.addEventListener("pointerover", e => { if (e.pointerType === "mouse") warm(e.target.closest(".shot[data-video]")); }, { passive: true });
document.addEventListener("touchstart", e => warm(e.target.closest?.(".shot[data-video]")), { passive: true });
document.addEventListener("focusin", e => warm(e.target.closest?.(".shot[data-video]")));
/* the viewer pages through the other photos and clips of the same group: swipe (the photo follows your finger),
   the arrow buttons or the arrow keys. Neighbouring photos are decoded ahead of time, so a page turn swaps at once
   instead of waiting on the download. The page behind is locked while the viewer is open. */
let group = [], at = 0, token = 0;
const prevB = document.createElement("button"), nextB = document.createElement("button"), count = document.createElement("span");
prevB.type = nextB.type = "button"; prevB.className = "viewer-nav prev"; nextB.className = "viewer-nav next";
prevB.setAttribute("aria-label", "Previous photo"); nextB.setAttribute("aria-label", "Next photo");
prevB.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3L5 8l5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
nextB.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
count.className = "viewer-count"; count.setAttribute("aria-live", "polite");
$("#viewerCap")?.setAttribute("aria-live", "polite");
viewer.append(prevB, nextB, count);
const EASE = "cubic-bezier(.22,.8,.24,1)";
const cache = new Map();
const ready = url => {
  if (!cache.has(url)) { const im = new Image(); im.decoding = "async"; im.src = url; cache.set(url, im.decode().then(() => url, () => url)); }
  return cache.get(url);
};
const warmNear = () => [1, -1, 2].forEach(d => { const s = group[(at + d + group.length) % group.length]; if (s && !s.dataset.video && s.dataset.full) ready(s.dataset.full); });
const media = () => (vImg.hidden ? vVid : vImg);
const move = (el, x, o = 1) => { el.style.transform = x ? `translate3d(${x}px,0,0)` : ""; el.style.opacity = o; };
const page = (d, fromX = 0) => { if (group.length > 1) show(group[(at + d + group.length) % group.length], d, fromX); };
prevB.addEventListener("click", () => page(-1));
nextB.addEventListener("click", () => page(1));
viewer.addEventListener("keydown", e => { if (e.key === "ArrowLeft") { e.preventDefault(); page(-1); } else if (e.key === "ArrowRight") { e.preventDefault(); page(1); } });

/* swipe: the photo follows the finger, then either turns the page or springs back */
let sx = null, sy = 0, st = 0, dx = 0, horiz = null;
viewer.addEventListener("touchstart", e => {
  if (e.touches.length !== 1 || e.target.closest("button, video")) { sx = null; return; }
  sx = e.touches[0].clientX; sy = e.touches[0].clientY; st = performance.now(); dx = 0; horiz = null;
  media().getAnimations().forEach(a => a.cancel());
}, { passive: true });
viewer.addEventListener("touchmove", e => {
  e.preventDefault(); // nothing behind the viewer scrolls
  if (sx === null || group.length < 2) return;
  const x = e.touches[0].clientX - sx, y = e.touches[0].clientY - sy;
  if (horiz === null && Math.abs(x) + Math.abs(y) > 8) horiz = Math.abs(x) > Math.abs(y);
  if (!horiz) return;
  dx = x; move(media(), dx, 1 - Math.min(.35, Math.abs(dx) / innerWidth));
}, { passive: false });
viewer.addEventListener("touchend", () => {
  if (sx === null) return;
  sx = null;
  if (!horiz) return;
  const fast = Math.abs(dx) / Math.max(1, performance.now() - st) > .45;
  if (Math.abs(dx) > innerWidth * .18 || (fast && Math.abs(dx) > 30)) page(dx < 0 ? 1 : -1, dx);
  else { const m = media(); m.animate([{ transform: `translate3d(${dx}px,0,0)`, opacity: m.style.opacity || 1 }, { transform: "none", opacity: 1 }], { duration: 220, easing: EASE }); move(m, 0); }
});
viewer.addEventListener("wheel", e => e.preventDefault(), { passive: false });

/* lock the page while the viewer is open (no scroll behind it, no layout jump from the scrollbar) */
const lock = on => {
  const de = document.documentElement;
  if (on) { const gap = innerWidth - de.clientWidth; de.classList.add("vlock"); if (gap > 0) document.body.style.paddingRight = `${gap}px`; }
  else {
    if (!document.querySelector("dialog.win:modal[open]")) de.classList.remove("vlock");
    document.body.style.paddingRight = "";
  }
};

document.addEventListener("click", e => {
  const s = e.target.closest(".shot[data-full], .shot[data-video]");
  if (!s || viewer.contains(s)) return;
  const box = s.closest(".thumbs, .gallery, .proj-media, .more-in, .mini-in, .item-in, .win-body") || s.parentElement;
  group = $$(".shot[data-full], .shot[data-video]", box);
  at = Math.max(0, group.indexOf(s));
  show(s, 0);
});
function show(s, dir, fromX = 0) {
  const my = ++token;
  at = group.indexOf(s);
  const many = group.length > 1;
  prevB.hidden = nextB.hidden = count.hidden = !many;
  count.textContent = many ? `${at + 1} / ${group.length}` : "";
  const img = $("img", s);
  const cap = s.dataset.cap || img?.alt || "";
  const out = dir && viewer.open && !reduceMotion
    ? media().animate([{ transform: `translate3d(${fromX}px,0,0)`, opacity: media().style.opacity || 1 }, { transform: `translate3d(${-dir * Math.min(innerWidth * .5, 260)}px,0,0)`, opacity: 0 }], { duration: 120, easing: "cubic-bezier(.4,0,1,1)", fill: "forwards" }).finished.catch(() => {})
    : Promise.resolve();
  const swapIn = () => {
    if (my !== token) return;
    const old = media(); old.getAnimations().forEach(a => a.cancel()); move(old, 0);
    if (s.dataset.video) {
      vImg.hidden = true; vImg.removeAttribute("src");
      muteLoops(null);
      vVid.hidden = false; vVid.muted = false; vVid.poster = s.dataset.full || "";
      const u = vidUrl(s.dataset.video);
      if (warmed === u && vVid.getAttribute("src") === u) { try { vVid.currentTime = 0; } catch (_) {} } else vVid.src = u;
      warmed = "";
      vVid.setAttribute("aria-label", cap);
      const p = vVid.play(); if (p) p.catch(() => { vVid.muted = true; vVid.play().catch(() => {}); });
    } else {
      vVid.pause(); vVid.hidden = true; vVid.removeAttribute("src"); vVid.load(); warmed = "";
      vImg.hidden = false; vImg.alt = img?.alt || "";
      vImg.src = cache.has(s.dataset.full) ? s.dataset.full : (img?.currentSrc || s.dataset.full); // the thumbnail shows at once
      ready(s.dataset.full).then(u => { if (my === token && vImg.getAttribute("src") !== u) vImg.src = u; });
    }
    $("#viewerCap").textContent = cap;
    if (dir && !reduceMotion) media().animate([{ transform: `translate3d(${dir * Math.min(innerWidth * .5, 260)}px,0,0)`, opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 210, easing: EASE });
    warmNear();
  };
  if (!viewer.open) { swapIn(); lock(true); viewer.showModal(); return; }
  // turn the page as soon as the next photo is decoded (it usually already is) and the old one has slid out
  const next = !s.dataset.video && s.dataset.full ? Promise.race([ready(s.dataset.full), new Promise(r => setTimeout(r, 350))]) : Promise.resolve();
  Promise.all([out, next]).then(swapIn);
}
viewer.addEventListener("close", () => { token++; vVid.pause(); warmed = ""; lock(false); move(vImg, 0); move(vVid, 0); });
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
const load = () => libs || (libs = Promise.all([import(new URL("assets/js/v8/stage.js?v=8c", document.baseURI).href), import(new URL("assets/js/v8/models.js?v=8e", document.baseURI).href)]));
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
    const pr = host._press;
    if (pr) host.dispatchEvent(new PointerEvent("pointerdown", { clientX: pr.x, pointerId: pr.id, pointerType: "mouse", bubbles: true }));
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
  host._spinBegin = (x, id) => { drag = { x, i: idx, id }; host.classList.add("grabbing"); };
  if (host._press) host._spinBegin(host._press.x, host._press.id);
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
{
  /* warm the live model before anyone grabs it, but never during page load. On phones only the card that has
     stayed on screen for 1.5 s, on a good connection; otherwise a tap loads it. */
  const conn = navigator.connection || {};
  const thrifty = !!conn.saveData || /(^|-)2g|3g/.test(conn.effectiveType || "");
  const phone = matchMedia("(hover: none)").matches;
  const idle = window.requestIdleCallback || (f => setTimeout(f, 300));
  const loaded = new Promise(r => (document.readyState === "complete" ? r() : addEventListener("load", r, { once: true })));
  const timers = new WeakMap();
  const warm = new IntersectionObserver(es => es.forEach(e => {
    clearTimeout(timers.get(e.target));
    if (!e.isIntersecting) return;
    timers.set(e.target, setTimeout(() => loaded.then(() => idle(() => { warm.unobserve(e.target); start(e.target); })), phone ? 1500 : 400));
  }), { rootMargin: phone ? "0px" : "60% 0px 60% 0px", threshold: phone ? 0.6 : 0 });
  if (!thrifty) $$(".stage").forEach(s => { if (s.querySelector(".stage-render") && (hasGL || s.dataset.spin)) warm.observe(s); });
}

/* render cards: the video plays until someone grabs the card, then the live model (3D or turntable) fades in.
   Mouse: press and drag; it goes back to the video 2.5 s after release.
   Touch: tap to turn it on (swipes keep scrolling the page and the carousel until then); then any drag turns it,
   and it stays on until "Back to the animation", the card scrolls away, or 10 s without a touch. */
const touchUI = matchMedia("(hover: none)").matches;
$$(".stage").forEach(host => {
  const vid = $(".stage-render", host);
  if (!vid || (!hasGL && !host.dataset.spin)) return;
  let idle = 0, tap = null;
  const hint = host.parentElement.querySelector(".hint");
  const idleHint = hint ? (touchUI ? (host.dataset.spin ? "tap for the X-ray" : "tap to turn the 3D model") : hint.textContent) : "";
  if (hint) hint.textContent = idleHint;
  const setHint = () => {
    if (!hint) return;
    if (!host.classList.contains("grab")) hint.textContent = idleHint;
    else if (!host.classList.contains("live")) hint.textContent = "loading…";
    else hint.textContent = touchUI ? "drag left or right to turn" : "drag to turn";
  };
  new MutationObserver(setHint).observe(host, { attributes: true, attributeFilter: ["class"] });
  const back = document.createElement("button");
  back.type = "button"; back.className = "stage-back"; back.hidden = true;
  back.setAttribute("aria-label", "Back to the animation"); back.title = "Back to the animation";
  back.innerHTML = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3.5 2.2v7.6L9.8 6z" fill="currentColor"/></svg><span>Back</span>';
  back.addEventListener("pointerdown", e => e.stopPropagation());
  host.parentElement.append(back);
  const grab = () => {
    clearTimeout(idle);
    start(host);
    if (host.classList.contains("grab")) return;
    host.classList.add("grab");
    vid.pause();
    host._stage?.setActive(true);
    back.hidden = false;
  };
  const toVideo = () => {
    clearTimeout(idle);
    host.classList.remove("grab", "touch-on");
    host._stage?.setActive(false);
    back.hidden = true;
    if (!reduceMotion) { const p = vid.play(); if (p) p.catch(() => {}); }
  };
  back.addEventListener("click", toVideo);
  const later = ms => { clearTimeout(idle); idle = setTimeout(toVideo, ms); };

  host.addEventListener("pointerenter", e => { if (e.pointerType === "mouse") start(host); });
  host.addEventListener("pointerdown", e => {
    if (e.pointerType === "mouse") { if (e.button === 0) { grab(); host._press = { x: e.clientX, id: e.pointerId }; } return; }
    if (host.classList.contains("touch-on")) { clearTimeout(idle); return; }
    tap = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId };
  });
  host.addEventListener("pointermove", e => {
    if (tap && e.pointerId === tap.id && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 10) tap = null;
  });
  addEventListener("pointerup", e => {
    if (e.pointerType === "mouse") { host._press = null; if (host.classList.contains("grab")) later(2500); return; }
    if (host.classList.contains("touch-on")) { later(10000); return; }
    if (tap && e.pointerId === tap.id && performance.now() - tap.t < 600) {
      grab(); host.classList.add("touch-on"); later(10000);
    }
    tap = null;
  });
  addEventListener("pointercancel", e => { if (tap && e.pointerId === tap.id) tap = null; if (e.pointerType === "mouse") host._press = null; });
  host.addEventListener("pointerleave", e => { if (e.pointerType === "mouse" && host.classList.contains("grab") && !host._press) later(2500); });
  new IntersectionObserver(es => { if (!es[0].isIntersecting && host.classList.contains("grab")) toVideo(); }).observe(host);
});
