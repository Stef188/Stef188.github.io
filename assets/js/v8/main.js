// v8: reveal on scroll, videos that play only on screen, image viewer, the photo strip, and the live 3D cards.
import { sfx } from "../v7/sfx.js?v=7a";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

/* email, assembled here so it isn't sitting in the HTML for scrapers */
$$("[data-mail-user]").forEach(a => {
  const addr = `${a.dataset.mailUser}@${a.dataset.mailDomain}`;
  a.href = `mailto:${addr}`;
  const m = $(".mail", a); if (m) m.textContent = addr;
});
const y = $("#year"); if (y) y.textContent = new Date().getFullYear();

/* sound (off until asked for) */
const snd = $("#soundBtn");
let soundOn = false;
try { soundOn = localStorage.getItem("sound8") === "on"; } catch (e) {}
if (sfx.on !== soundOn) sfx.toggle();
const syncSnd = () => snd.setAttribute("aria-pressed", String(soundOn));
syncSnd();
snd.addEventListener("click", () => {
  soundOn = !soundOn;
  if (sfx.on !== soundOn) sfx.toggle();
  try { localStorage.setItem("sound8", soundOn ? "on" : "off"); } catch (e) {}
  syncSnd();
});
addEventListener("pointerdown", () => sfx.unlock(), { once: true });
$$(".btn, .shot, details summary").forEach(el => el.addEventListener("click", () => sfx.click()));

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

/* muted loops play only while visible */
const vidObs = new IntersectionObserver(es => es.forEach(e => {
  const v = e.target;
  if (e.isIntersecting) { v.preload = "auto"; const p = v.play(); if (p) p.catch(() => {}); }
  else v.pause();
}), { threshold: 0.25 });
$$("video:not([data-manual])").forEach(v => { v.muted = true; vidObs.observe(v); });

/* photo strip: clone once for a seamless loop */
const track = $(".strip-track");
if (track) track.append(...[...track.children].map(li => { const c = li.cloneNode(true); c.setAttribute("aria-hidden", "true"); $("img", c).alt = ""; return c; }));

/* image viewer */
const viewer = $("#viewer");
document.addEventListener("click", e => {
  const s = e.target.closest(".shot[data-full]");
  if (!s) return;
  const img = $("img", s);
  $("#viewerImg").src = s.dataset.full;
  $("#viewerImg").alt = img?.alt || "";
  $("#viewerCap").textContent = img?.alt || "";
  viewer.showModal();
});
$("#viewerX").addEventListener("click", () => viewer.close());
viewer.addEventListener("click", e => { if (e.target === viewer) viewer.close(); });

/* live 3D cards */
const CFG = {
  so101: { cam: [0.56, 0.44, 0.84], target: [0.04, 0.06, 0.0], fov: 30, spin: 0, yawLimit: 0.9, shadowBox: 0.6, keyPos: [1.0, 2.0, 1.3], shadow: 0.2 },
  franka: { cam: [1.4, 0.95, 1.5], target: [0.12, 0.3, 0], fov: 30, spin: 0.1, shadowBox: 1.1, keyPos: [2, 3.5, 2.2] },
  usv: { cam: [2.0, 1.35, 2.4], target: [0, 0.12, 0], fov: 30, spin: 0.12, shadowBox: 1.0, keyPos: [1.5, 3, 2] },
  pcb: { cam: [0.85, 1.05, 1.15], target: [0, 0.04, 0], fov: 32, spin: 0.15, shadowBox: 0.8, keyPos: [1, 2.4, 1.4], shadow: 0.22 },
};
function webgl() {
  try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch (e) { return false; }
}
const stages = $$(".stage[data-model]");
if (!webgl()) stages.forEach(s => s.classList.add("failed"));
else {
  let libs = null;
  const load = () => libs || (libs = Promise.all([import("./stage.js?v=8a"), import("./models.js?v=8a")]));
  const boot = async host => {
    try {
      const [{ createStage }, models] = await load();
      const name = host.dataset.model;
      const stage = createStage(host, CFG[name]);
      await models[name](stage, { sfx });
      stage.ready();
    } catch (err) {
      console.error(err);
      host.classList.add("failed");
    }
  };
  const near = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { near.unobserve(e.target); boot(e.target); } }), { rootMargin: "400px 0px" });
  stages.forEach(s => near.observe(s));
}
