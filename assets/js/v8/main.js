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
    vVid.hidden = false; vVid.muted = true; vVid.poster = s.dataset.full || "";
    vVid.src = s.dataset.video;
    vVid.setAttribute("aria-label", cap);
    const p = vVid.play(); if (p) p.catch(() => {});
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
  so101: { cam: [0.62, 0.5, 0.98], target: [-0.03, 0.07, 0.0], fov: 30, spin: 0, yawLimit: 0.9, shadowBox: 0.7, keyPos: [1.0, 2.0, 1.3], floor: { size: 2.4, cell: 0.05 } },
  franka: { cam: [1.4, 0.95, 1.5], target: [0.12, 0.3, 0], fov: 30, near: 0.05, spin: 0.1, shadowBox: 1.1, keyPos: [2, 3.5, 2.2], floor: { size: 4, cell: 0.1 } },
  usv: { cam: [2.0, 1.35, 2.4], target: [0, 0.12, 0], fov: 30, spin: 0.12, shadowBox: 1.0, keyPos: [1.5, 3, 2], env: 0.8 },
  pcb: { cam: [0.85, 1.05, 1.15], target: [0, 0.04, 0], fov: 32, spin: 0.15, shadowBox: 0.8, keyPos: [1, 2.4, 1.4], floor: { size: 3, cell: 0.1 } },
};
function webgl() {
  try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch (e) { return false; }
}
const stages = $$(".stage[data-model]");
if (!webgl()) stages.forEach(s => s.classList.add("failed"));
else {
  let libs = null;
  const load = () => libs || (libs = Promise.all([import("./stage.js?v=8b"), import("./models.js?v=8e")]));
  const boot = async host => {
    try {
      const [{ createStage }, models] = await load();
      const name = host.dataset.model;
      const stage = createStage(host, CFG[name]);
      await models[name](stage);
      stage.ready();
    } catch (err) {
      console.error(err);
      host.classList.add("failed");
    }
  };
  const near = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { near.unobserve(e.target); boot(e.target); } }), { rootMargin: "400px 0px" });
  stages.forEach(s => near.observe(s));
}
