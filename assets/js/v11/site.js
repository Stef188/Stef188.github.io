// v11: menu, project dropdowns, older news, floating windows. Media, viewer, 3D and email come from v8's main.js.
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const phone = () => matchMedia("(max-width: 720px)").matches;

/* mobile menu: a dropdown that closes when you pick a link or tap outside */
const menu = $(".menu");
if (menu) {
  $$("a", menu).forEach(a => a.addEventListener("click", () => { menu.open = false; }));
  document.addEventListener("click", e => { if (menu.open && !menu.contains(e.target)) menu.open = false; });
}

/* header dropdowns (Work ▾): click or hover with a mouse; one open at a time; Esc or a click outside closes */
const dds = $$(".dd");
const sidebar = () => getComputedStyle($(".nav") || document.body).flexDirection === "column";
dds.forEach(dd => {
  dd.addEventListener("toggle", () => { if (dd.open) dds.forEach(o => { if (o !== dd) o.open = false; }); });
  let t = 0;
  dd.addEventListener("pointerenter", e => { if (e.pointerType === "mouse" && !sidebar()) { clearTimeout(t); dd.open = true; } });
  dd.addEventListener("pointerleave", e => { if (e.pointerType === "mouse" && !sidebar()) { clearTimeout(t); t = setTimeout(() => { dd.open = false; }, 220); } });
});
document.addEventListener("click", e => { dds.forEach(dd => { if (dd.open && !dd.contains(e.target) && !sidebar()) dd.open = false; }); });
document.addEventListener("keydown", e => { if (e.key === "Escape" && !document.querySelector("dialog[open]:modal") && !popFor) dds.forEach(dd => { if (dd.open) { dd.open = false; $("summary", dd).focus(); } }); });

/* Everything links up: skill chips, project tags, the photo strip and menu links jump to a project, event or window,
   open it and light it up for a moment. A "Back to …" pill then takes you straight back to where you were.
   A skill used in several projects first shows a small "Used in" list. */
const jump = (() => {
  const tabs = () => window.v11Tabs;
  const motion = () => (reduce ? "auto" : "smooth");
  const reveal = el => { const s = el.closest("main .sec[id]"); if (s && s.hidden && tabs()) tabs().show(s.id); };
  const titleOf = el => ($("h3", el) || $("summary .mt b", el) || $("summary b", el) || $("header b span, header b", el))?.textContent.trim() || "";
  const kindOf = el => (el.matches(".proj") ? "Project" : el.matches(".mini") ? "Smaller project" : el.matches(".item") ? "News" : "");
  const labelOf = el => {
    if (!el) return "where you were";
    if (el.closest(".strip")) return "the photos";
    if (el.closest(".skillfold")) return "Skills";
    const f = el.closest("details.fold"); if (f) return $(".fs-t", f)?.textContent || "Record";
    const card = el.closest(".proj, .mini, .item, .wcard"); if (card && titleOf(card)) return titleOf(card).replace(/:.*$/, "");
    const s = el.closest("main .sec[id]"); return s ? ($("h2", s)?.textContent.trim() || "where you were") : "the top";
  };
  const flash = el => { el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash"); setTimeout(() => el.classList.remove("flash"), 1900); };

  /* the Back pill */
  const pill = document.createElement("button");
  pill.type = "button"; pill.className = "backpill"; pill.hidden = true;
  document.body.append(pill);
  let back = null, armed = 0;
  const hidePill = () => { pill.classList.remove("on"); setTimeout(() => { if (!pill.classList.contains("on")) pill.hidden = true; }, 250); back = null; };
  pill.addEventListener("click", () => {
    const b = back;
    if (!b) return;
    hidePill();
    if (b.tab && tabs()) tabs().show(b.tab);
    requestAnimationFrame(() => scrollTo({ top: b.y, behavior: motion() }));
    if (b.el) setTimeout(() => flash(b.el), 450);
  });
  addEventListener("scroll", () => { if (back && performance.now() > armed && Math.abs(scrollY - back.y) < 140) hidePill(); }, { passive: true });

  const go = (target, from) => {
    const src = from && from.closest(".chip, .tag-link, li, .proj, .mini, .item, .wcard, details.fold, a, button");
    back = { y: scrollY, tab: tabs()?.current(), el: from?.closest(".chip, .tag-link, .rel-b, li[data-go]") || null };
    const label = labelOf(src || from);
    closePop();
    if (target.startsWith("w-")) { // an organisation window: bring its card into view, then open the window from it
      const btn = $(`.wcard [data-win="${target}"]`);
      if (!btn) return;
      const card = btn.closest(".wcard");
      reveal(card);
      card.scrollIntoView({ behavior: motion(), block: "center", inline: "center" });
      flash(card);
      setTimeout(() => btn.click(), phone() ? 60 : 420);
    } else {
      const el = document.getElementById(target.replace(/^#/, ""));
      if (!el) return;
      reveal(el);
      if (el.matches("details.mini, details.item")) { if (el.matches(".later")) $(".news")?.classList.add("all"); el.open = true; }
      const more = el.matches(".proj") && $("details.more", el);
      if (more && !phone()) more.open = true;
      requestAnimationFrame(() => { el.scrollIntoView({ behavior: motion(), block: "start", inline: "center" }); flash(el); });
    }
    pill.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6.5 3.5L2.5 7.5l4 4M3 7.5h7a3.5 3.5 0 0 1 0 7H8.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg><span></span>`;
    $("span", pill).textContent = `Back to ${label}`;
    pill.hidden = false; requestAnimationFrame(() => pill.classList.add("on"));
    armed = performance.now() + 1400;
  };

  /* "Used in" popover for skills that show up in more than one project */
  const pop = document.createElement("div");
  pop.className = "jpop"; pop.hidden = true; pop.setAttribute("role", "dialog"); pop.setAttribute("aria-label", "Projects using this skill");
  document.body.append(pop);
  let popFor = null;
  function closePop() { pop.hidden = true; if (popFor) popFor.setAttribute("aria-expanded", "false"); popFor = null; }
  const openPop = (anchor, ids, head) => {
    if (popFor === anchor) { closePop(); return; }
    closePop();
    pop.replaceChildren();
    const h = document.createElement("p"); h.className = "jpop-h"; h.textContent = head; pop.append(h);
    ids.forEach(id => {
      const el = document.getElementById(id); if (!el) return;
      const b = document.createElement("button"); b.type = "button";
      b.innerHTML = `<b></b><span></span>`;
      $("b", b).textContent = titleOf(el); $("span", b).textContent = kindOf(el);
      b.addEventListener("click", () => go(id, anchor));
      pop.append(b);
    });
    pop.hidden = false; popFor = anchor; anchor.setAttribute("aria-expanded", "true");
    const r = anchor.getBoundingClientRect();
    const w = pop.offsetWidth, x = Math.max(12, Math.min(innerWidth - w - 12, r.left + r.width / 2 - w / 2));
    pop.style.left = `${x + scrollX}px`;
    const ph = pop.offsetHeight;
    const below = r.bottom + ph + 12 <= innerHeight;
    const topPx = below ? r.bottom + 8 : Math.max(12, r.top - ph - 8);
    pop.style.top = `${Math.min(innerHeight - ph - 12, Math.max(12, topPx)) + scrollY}px`;
    $("button", pop)?.focus({ preventScroll: true });
  };
  document.addEventListener("click", e => { if (popFor && !pop.contains(e.target) && !popFor.contains(e.target)) closePop(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && popFor) { e.stopPropagation(); const a = popFor; closePop(); a.focus(); } });
  addEventListener("resize", closePop);

  /* skill chips and other in-page links that open what they point at */
  $$("a[data-open]").forEach(a => {
    const ids = (a.dataset.in || a.getAttribute("href").slice(1)).split(/\s+/).filter(Boolean);
    if (ids.length > 1) { a.setAttribute("aria-haspopup", "dialog"); a.setAttribute("aria-expanded", "false"); a.classList.add("multi"); a.dataset.n = String(ids.length); }
    a.addEventListener("click", e => {
      e.preventDefault();
      const dd = a.closest(".dd"); if (dd && !sidebar()) dd.open = false;
      if (ids.length > 1) openPop(a, ids, `${a.textContent.trim()} · used in ${ids.length} projects`);
      else go(ids[0], a);
    });
  });

  /* Skills tie the projects together. Each skill family has one colour, used for the same skill everywhere:
     in the Skills list and on every project. Each project shows its skills up front and its closest relatives,
     and pointing at a skill outlines every project that used it. */
  const FAM = ["ai", "hw", "ctl", "code", "cad"];
  const skill = new Map(); // "pytorch" -> { ids, fam, name }
  $$(".skillfold .cg").forEach((g, gi) => { g.dataset.k = FAM[gi] || "x"; $$(".chip", g).forEach(c => {
    const key = c.textContent.trim().toLowerCase();
    c.dataset.k = FAM[gi] || "x"; c.dataset.skill = key;
    if (c.matches("a[data-open]")) skill.set(key, { ids: (c.dataset.in || c.getAttribute("href").slice(1)).split(/\s+/), fam: c.dataset.k, name: c.textContent.trim() });
  }); });
  const ALIAS = { "yolov8n": "yolov8", "intel realsense d405": "realsense", "intel realsense": "realsense", "pid control": "pid", "matlab / simulink": "matlab", "embedded c": "c / c++", "ros": "ros 2" };
  const keyOf = t => ALIAS[t.trim().toLowerCase()] || t.trim().toLowerCase();
  const cards = $$(".proj[id], .mini[id]");
  const has = new Map(cards.map(c => [c.id, new Set()]));
  skill.forEach((s, key) => s.ids.forEach(id => has.get(id)?.add(key)));

  // light up every project that used a skill (and every chip of that skill)
  let lit = [];
  const litEv = () => document.dispatchEvent(new Event("v11:lit"));
  const unlight = () => { lit.forEach(el => { delete el.dataset.lit; el.classList.remove("same"); }); lit = []; document.body.classList.remove("lighting"); litEv(); };
  const light = key => {
    unlight();
    const s = skill.get(key); if (!s) return;
    s.ids.forEach(id => { const el = document.getElementById(id); if (el) { el.dataset.lit = s.fam; lit.push(el); } });
    $$(`.chip[data-skill="${CSS.escape(key)}"]`).forEach(c => { c.classList.add("same"); lit.push(c); });
    document.body.classList.add("lighting");
    litEv();
  };
  /* phones have no hover: a tap pins the outline instead. It stays while you scroll (and after a jump),
     with a small bar at the bottom that says which skill is lit; tap the bar or the same chip again to clear it. */
  let pinned = null, ptr = "mouse";
  document.addEventListener("pointerdown", e => { ptr = e.pointerType; }, true);
  const bar = document.createElement("button");
  bar.type = "button"; bar.className = "litbar"; bar.hidden = true;
  document.body.append(bar);
  const unpin = () => { pinned = null; bar.classList.remove("on"); setTimeout(() => { if (!pinned) bar.hidden = true; }, 250); unlight(); };
  bar.addEventListener("click", unpin);
  // tapping anywhere else (not a skill, the "used in" list, a related build or a rail arrow) clears it
  document.addEventListener("click", e => {
    if (pinned && !e.target.closest(".chip, .jpop, .litbar, .rel-b, .rail-arrow")) unpin();
  });
  const pin = key => {
    if (pinned === key) { unpin(); return; }
    const s = skill.get(key); if (!s) return;
    light(key); pinned = key;
    const n = s.ids.length;
    bar.innerHTML = `<i></i><span></span><b aria-hidden="true">✕</b>`;
    $("i", bar).dataset.k = s.fam;
    $("span", bar).textContent = `${s.name} · ${n} project${n > 1 ? "s" : ""} outlined`;
    bar.setAttribute("aria-label", `Clear the ${s.name} highlight`);
    bar.hidden = false; requestAnimationFrame(() => bar.classList.add("on"));
  };
  const hoverable = (el, key) => {
    el.addEventListener("pointerenter", e => { if (e.pointerType === "mouse" && !pinned) light(key); });
    el.addEventListener("pointerleave", () => { if (!pinned) unlight(); });
    el.addEventListener("focus", () => { if (ptr === "mouse" && !pinned) light(key); });
    el.addEventListener("blur", () => { if (!pinned) unlight(); });
    el.addEventListener("click", () => { if (ptr !== "mouse") pin(key); });
  };
  $$(".skillfold .chip[data-skill]").forEach(c => { if (skill.has(c.dataset.skill)) hoverable(c, c.dataset.skill); });

  const chipFor = (label, key, home) => {
    const s = skill.get(key);
    const others = s ? s.ids.filter(id => id !== home) : [];
    const c = document.createElement(others.length ? "button" : "span");
    c.className = "chip sk"; c.textContent = label;
    if (s) { c.dataset.k = s.fam; c.dataset.skill = key; hoverable(c, key); }
    if (others.length) {
      c.type = "button"; c.classList.add("go");
      c.setAttribute("aria-haspopup", "dialog"); c.setAttribute("aria-expanded", "false");
      c.title = `Also used in ${others.length === 1 ? "one other project" : `${others.length} other projects`}`;
      c.addEventListener("click", e => { e.stopPropagation(); openPop(c, others, `${label} · also used in`); });
    }
    return c;
  };
  $$(".proj .tags, .mini .tags").forEach(p => {
    const card = p.closest(".proj, .mini"), home = card.id;
    const row = document.createElement("div");
    row.className = "skills-row";
    const seen = new Set();
    p.textContent.split(" · ").forEach(t => {
      const key = keyOf(t); seen.add(key); has.get(home)?.add(key);
      row.append(chipFor(t.trim(), key, home));
    });
    has.get(home)?.forEach(key => { if (!seen.has(key)) row.append(chipFor(skill.get(key).name, key, home)); });
    // skills first in colour order, the rest after
    [...row.children].sort((a, b) => (FAM.indexOf(a.dataset.k) + 1 || 9) - (FAM.indexOf(b.dataset.k) + 1 || 9)).forEach(c => row.append(c));
    // big projects show their skills up front, not only under "Read more"
    const more = card.matches(".proj") && $("details.more", card);
    if (more) more.before(row); else p.before(row);
    p.remove();
  });

  // each project: a strip of its skill colours, and its closest relatives (most skills in common)
  cards.forEach(card => {
    const mine = has.get(card.id); if (!mine?.size) return;
    const fams = [...mine].map(k => skill.get(k)?.fam).filter(Boolean).sort((a, b) => FAM.indexOf(a) - FAM.indexOf(b));
    const dna = document.createElement("span");
    dna.className = "dna"; dna.setAttribute("aria-hidden", "true");
    fams.forEach(f => { const i = document.createElement("i"); i.dataset.k = f; dna.append(i); });
    if (card.matches(".proj")) $(".proj-body", card)?.prepend(dna); else $("summary .mt", card)?.append(dna);

    const rel = cards.filter(o => o !== card).map(o => ({ o, common: [...mine].filter(k => skill.has(k) && has.get(o.id).has(k)) }))
      .filter(r => r.common.length).sort((a, b) => b.common.length - a.common.length).slice(0, 3);
    if (!rel.length) return;
    const box = document.createElement("div");
    box.className = "rel";
    const h = document.createElement("p"); h.className = "rel-h"; h.textContent = "Related builds"; box.append(h);
    rel.forEach(({ o, common }) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "rel-b";
      const t = document.createElement("b"); t.textContent = titleOf(o);
      const why = document.createElement("span"); why.className = "why";
      common.slice(0, 4).forEach(k => { const i = document.createElement("i"); i.dataset.k = skill.get(k).fam; i.textContent = skill.get(k).name; why.append(i); });
      if (common.length > 4) why.append(`+${common.length - 4}`);
      b.append(t, why);
      b.addEventListener("click", () => go(o.id, b));
      b.addEventListener("pointerenter", e => { if (e.pointerType === "mouse" && !pinned) { unlight(); o.dataset.lit = skill.get(common[0]).fam; lit.push(o); } });
      b.addEventListener("pointerleave", () => { if (!pinned) unlight(); });
      box.append(b);
    });
    if (card.matches(".proj")) $(".skills-row", card)?.after(box); else $(".mini-in", card)?.append(box);
  });
  return go;
})();

const idle = fn => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 1500 }) : setTimeout(fn, 300));
/* network manners: nothing speculative until the page has loaded, then hidden photos are fetched two at a time,
   so the photos and logos you can see never queue behind ones you can't. Slow or data-saver connections skip it. */
const conn = navigator.connection || {};
const thrifty = !!conn.saveData || /(^|-)2g|3g/.test(conn.effectiveType || "");
const loaded = new Promise(r => (document.readyState === "complete" ? r() : addEventListener("load", r, { once: true })));
const queue = []; let busy = 0;
const pump = () => {
  while (busy < 2 && queue.length) {
    const i = queue.shift();
    if (i.loading !== "lazy") continue;
    busy++; let fin = false;
    const done = () => { if (fin) return; fin = true; busy--; pump(); };
    i.addEventListener("load", done, { once: true }); i.addEventListener("error", done, { once: true });
    setTimeout(done, 4000);
    i.loading = "eager";
  }
};
const soon = (root, urgent) => {
  const imgs = $$("img[loading='lazy']", root);
  if (urgent) { imgs.forEach(i => { i.loading = "eager"; }); return; }
  if (thrifty) return;
  loaded.then(() => idle(() => { queue.push(...imgs); pump(); }));
};
/* photos: start fetching a project's hidden photos while it is on screen, so "Read more" opens instantly */
const warmImgs = new IntersectionObserver(es => es.forEach(e => {
  if (!e.isIntersecting) return;
  warmImgs.unobserve(e.target);
  soon(e.target);
}), { rootMargin: "10% 0px" });
$$(".proj details.more, details.mini").forEach(d => {
  warmImgs.observe(d.closest(".proj, details.mini"));
  /* a finger on "Read more", or opening it: fetch now */
  d.querySelector("summary")?.addEventListener("pointerdown", () => soon(d, true), { passive: true });
  d.addEventListener("toggle", () => { if (d.open) soon(d, true); });
});
const winOf = new Map($$("dialog.win").map(d => [d.id, d]));
$$(".wcard [data-win]").forEach(b => {
  const w = winOf.get(b.dataset.win); if (!w) return;
  new IntersectionObserver((es, o) => { if (!es[0].isIntersecting) return; o.disconnect(); soon(w); }, { rootMargin: "10% 0px" }).observe(b.closest(".wcard"));
  b.addEventListener("pointerdown", () => soon(w, true), { passive: true });
});

/* an image that fails (a dropped connection on a weak network) is retried twice, 0.8 s and 2.5 s later */
const retry = i => {
  const n = +(i.dataset.retry || 0); if (n >= 2 || !i.getAttribute("src")) return;
  i.dataset.retry = n + 1;
  setTimeout(() => { const u = new URL(i.getAttribute("src"), document.baseURI); u.searchParams.set("r", n + 1); i.src = u.href; }, n ? 2500 : 800);
};
document.addEventListener("error", e => { if (e.target instanceof HTMLImageElement) retry(e.target); }, true);
/* ones that already failed before this script ran */
$$("img").forEach(i => { if (i.complete && !i.naturalWidth && i.getAttribute("src")) retry(i); });

/* header gets a hairline once the page scrolls */
const top = $(".top");
const onScroll = () => top && top.classList.toggle("scrolled", scrollY > 8);
addEventListener("scroll", onScroll, { passive: true }); onScroll();

/* project dropdowns: mark the card open (CSS widens it) and bring it into view */
$$("details.more").forEach(d => d.addEventListener("toggle", () => {
  const card = d.closest(".proj");
  if (!card) return;
  card.classList.toggle("open", d.open);
  if (d.open) requestAnimationFrame(() => {
    const r = card.getBoundingClientRect();
    if (r.top < 0 || r.top > innerHeight * 0.6) card.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  });
}));

/* phones: "Read more" on a project opens a sheet that slides up, instead of stretching the narrow swipe card */
const syncWinLock = () => {
  const modal = document.querySelector("#viewer[open], dialog.win:modal[open]");
  document.documentElement.classList.toggle("vlock", !!modal);
};
const sheet = document.createElement("dialog");
sheet.className = "win sheet";
sheet.setAttribute("aria-label", "Project details");
sheet.innerHTML = '<div class="win-bar"><b></b><button class="win-x" type="button">Close</button></div><div class="win-body"></div>';
document.body.append(sheet);
$(".win-x", sheet).addEventListener("click", () => sheet.close());
sheet.addEventListener("click", e => { if (e.target === sheet) sheet.close(); });
sheet.addEventListener("close", syncWinLock);
$$("details.more > summary").forEach(s => s.addEventListener("click", e => {
  if (!phone()) return;
  e.preventDefault();
  const card = s.closest(".proj");
  $(".win-bar b", sheet).textContent = $("h3", card).textContent;
  const body = $(".win-body", sheet);
  body.replaceChildren($(".meta", card).cloneNode(true), ...[...$(".more-in", card).children].map(n => n.cloneNode(true)));
  sheet.showModal();
  syncWinLock();
  body.scrollTop = 0;
}));

/* only one news item / small project open at a time keeps the page short */
const single = sel => $$(sel).forEach(d => d.addEventListener("toggle", () => {
  if (d.open) $$(sel).forEach(o => { if (o !== d) o.open = false; });
}));
single("details.item");
single("details.mini");

/* older news */
const all = $(".show-all");
if (all) all.addEventListener("click", () => {
  const box = all.closest(".news");
  const on = box.classList.toggle("all");
  all.setAttribute("aria-expanded", String(on));
  if (!on) $$("details.later", box).forEach(d => { d.open = false; });
});

/* floating windows: small draggable panels on desktop, a bottom sheet on phones */
$$(".wcard .open").forEach(b => b.setAttribute("aria-label", `More about ${$("header b", b.closest(".wcard"))?.textContent || "this"}`));
let z = 60;
const front = w => { w.style.zIndex = String(++z); };
$$("[data-win]").forEach(b => b.addEventListener("click", () => {
  const w = document.getElementById(b.dataset.win);
  if (!w) return;
  if (w.open) { front(w); w.classList.remove("nudge"); void w.offsetWidth; w.classList.add("nudge"); return; }
  if (phone()) { w.style.left = w.style.top = ""; w.showModal(); syncWinLock(); return; }
  w.show(); front(w);
  const r = b.closest("article").getBoundingClientRect();
  const n = $$("dialog.win[open]").length - 1;
  const x = Math.min(innerWidth - w.offsetWidth - 16, Math.max(16, r.left + 24 + n * 18));
  const y = Math.min(innerHeight - w.offsetHeight - 16, Math.max(72, r.top - 30 + n * 18));
  w.style.left = `${x}px`; w.style.top = `${y}px`;
}));
$$("dialog.win").forEach(w => {
  $(".win-x", w).addEventListener("click", () => w.close());
  w.addEventListener("close", syncWinLock);
  w.addEventListener("pointerdown", () => { if (!w.matches(":modal")) front(w); });
  w.addEventListener("click", e => { if (e.target === w && w.matches(":modal")) w.close(); });
  const bar = $(".win-bar", w);
  let d = null;
  bar.addEventListener("pointerdown", e => {
    if (w.matches(":modal") || e.target.closest("button")) return;
    d = { x: e.clientX - w.offsetLeft, y: e.clientY - w.offsetTop };
    bar.setPointerCapture(e.pointerId); w.classList.add("drag");
  });
  bar.addEventListener("pointermove", e => {
    if (!d) return;
    w.style.left = `${Math.max(8 - w.offsetWidth / 2, Math.min(innerWidth - 60, e.clientX - d.x))}px`;
    w.style.top = `${Math.max(8, Math.min(innerHeight - 44, e.clientY - d.y))}px`;
  });
  const end = () => { d = null; w.classList.remove("drag"); };
  bar.addEventListener("pointerup", end); bar.addEventListener("pointercancel", end);
});
/* rails (swipe rows on phones): "1 / 4" counter in the section title */
$$(".rail[data-count]").forEach(r => {
  const out = document.getElementById(r.dataset.count);
  const kids = [...r.children];
  const upd = () => {
    if (!out) return;
    if (r.scrollWidth <= r.clientWidth + 4) { out.textContent = ""; return; }
    const step = kids[1] ? kids[1].offsetLeft - kids[0].offsetLeft : 1;
    const i = Math.round(r.scrollLeft / step);
    out.textContent = `${Math.min(kids.length, i + 1)} / ${kids.length}`;
  };
  r.addEventListener("scroll", upd, { passive: true });
  addEventListener("resize", upd); upd();
});
/* rails: arrows at the edges that point to the cards you can't see. When a skill is lit, an arrow takes that
   skill's colour and the number of outlined cards that way, so the second or third match isn't missed. */
$$(".rail").forEach(r => {
  const wrap = document.createElement("div");
  wrap.className = "rail-wrap";
  r.before(wrap); wrap.append(r);
  const mk = side => {
    const b = document.createElement("button");
    b.type = "button"; b.className = `rail-arrow ${side}`; b.hidden = true;
    b.setAttribute("aria-label", side === "l" ? "Scroll back" : "Scroll on");
    b.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${side === "l" ? "M10 3L5 8l5 5" : "M6 3l5 5-5 5"}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg><i></i>`;
    wrap.append(b);
    return b;
  };
  const L = mk("l"), R = mk("r");
  const kids = [...r.children];
  const off = el => { // -1: off to the left, 1: off to the right, 0: (mostly) visible
    const a = el.getBoundingClientRect(), v = r.getBoundingClientRect();
    if (a.right < v.left + a.width * 0.4) return -1;
    if (a.left > v.right - a.width * 0.4) return 1;
    return 0;
  };
  const upd = () => {
    const scrolls = r.scrollWidth > r.clientWidth + 4;
    const lit = kids.filter(k => k.dataset.lit);
    [[L, -1], [R, 1]].forEach(([b, d]) => {
      const more = scrolls && (d < 0 ? r.scrollLeft > 4 : r.scrollLeft + r.clientWidth < r.scrollWidth - 4);
      const hid = lit.filter(k => off(k) === d);
      b.hidden = !more;
      if (hid.length) { b.dataset.lit = hid[0].dataset.lit; $("i", b).textContent = hid.length; b.classList.add("hot"); }
      else { delete b.dataset.lit; $("i", b).textContent = ""; b.classList.remove("hot"); }
    });
  };
  const jumpTo = d => {
    const lit = kids.filter(k => k.dataset.lit && off(k) === d);
    const target = lit.length ? (d > 0 ? lit[0] : lit[lit.length - 1]) : null;
    if (target) r.scrollTo({ left: target.offsetLeft - kids[0].offsetLeft, behavior: reduce ? "auto" : "smooth" });
    else r.scrollBy({ left: d * r.clientWidth * 0.85, behavior: reduce ? "auto" : "smooth" });
  };
  L.addEventListener("click", () => jumpTo(-1));
  R.addEventListener("click", () => jumpTo(1));
  r.addEventListener("scroll", upd, { passive: true });
  addEventListener("resize", upd);
  document.addEventListener("v11:lit", upd);
  upd();
});

/* folds that start open on desktop and closed on phones */
$$("details[data-desk-open]").forEach(d => { d.open = !phone(); });

document.addEventListener("keydown", e => {
  if (e.key !== "Escape" || document.querySelector("dialog[open]:modal")) return;
  const open = $$("dialog.win[open]").filter(w => !w.matches(":modal")).sort((a, b) => +b.style.zIndex - +a.style.zIndex)[0];
  if (open) open.close();
});

/* photo strip: drifts slowly on its own; drag it with the mouse or swipe it on a phone, and it picks up again after a moment.
   main.js has already appended one copy of the photos, so the row loops without a seam. */
(() => {
  const strip = document.querySelector(".strip");
  const track = strip && strip.querySelector(".strip-track");
  if (!track) return;
  strip.classList.add("hand");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const SPEED = 26; // px per second
  let pos = 0, last = 0, hold = 0, ramp = 1, mine = -1, onScreen = true, hover = false, drag = null;
  const period = () => { const n = track.children.length / 2; return n >= 1 ? track.children[n].offsetLeft - track.children[0].offsetLeft : 0; };
  const wrap = p => { const w = period(); if (!w) return p; while (p >= w) p -= w; while (p < 1) p += w; return p; };
  const pause = ms => { hold = performance.now() + ms; };
  const tick = now => {
    const dt = Math.min(64, now - (last || now)); last = now;
    if (drag || hover || now < hold || !onScreen || reduce) {
      ramp = 0;
      pos = strip.scrollLeft;
      const w = wrap(pos); if (Math.abs(w - pos) > 1 && !drag) { strip.scrollLeft = w; pos = w; }
    } else {
      ramp = Math.min(1, ramp + dt / 450); // ease back up to speed after a pause
      pos = wrap(pos + SPEED * ramp * ramp * dt / 1000);
      strip.scrollLeft = pos; mine = strip.scrollLeft;
    }
    requestAnimationFrame(tick);
  };
  new IntersectionObserver(es => { onScreen = es[0].isIntersecting; }).observe(strip);
  strip.addEventListener("scroll", () => { if (!drag && Math.abs(strip.scrollLeft - mine) > 2 && performance.now() > hold - 400) pause(250); }, { passive: true });
  strip.addEventListener("pointerenter", e => { if (e.pointerType === "mouse") hover = true; });
  strip.addEventListener("pointerleave", e => { if (e.pointerType === "mouse") { hover = false; pause(120); } });
  strip.addEventListener("touchstart", () => pause(600), { passive: true });
  strip.addEventListener("touchmove", () => pause(600), { passive: true });
  strip.addEventListener("wheel", () => pause(500), { passive: true });
  strip.addEventListener("pointerdown", e => {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    drag = { x: e.clientX, sl: strip.scrollLeft, id: e.pointerId, li: e.target.closest("li[data-go]") };
    strip.setPointerCapture(e.pointerId);
    strip.classList.add("dragging");
    e.preventDefault();
  });
  strip.addEventListener("pointermove", e => {
    if (!drag || e.pointerId !== drag.id) return;
    let sl = drag.sl - (e.clientX - drag.x);
    const w = period();
    if (w && (sl < 1 || sl >= w)) { const fixed = wrap(sl); drag.sl += fixed - sl; sl = fixed; }
    strip.scrollLeft = sl;
  });
  /* a click (not a drag) on a photo goes to its project or event */
  let tapped = 0;
  const goFrom = li => { if (li && li.dataset.go) { tapped = performance.now(); pause(1500); jump(li.dataset.go, li); } };
  strip.addEventListener("click", e => { if (performance.now() - tapped > 400) goFrom(e.target.closest("li[data-go]")); });
  strip.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { const li = document.activeElement.closest?.("li[data-go]"); if (li) { e.preventDefault(); goFrom(li); } } });
  const end = e => {
    if (!drag || e.pointerId !== drag.id) return;
    const moved = Math.abs(e.clientX - drag.x);
    const li = drag.li;
    drag = null; strip.classList.remove("dragging"); pause(250);
    if (e.type === "pointerup" && moved < 6) goFrom(li);
  };
  strip.addEventListener("pointerup", end);
  strip.addEventListener("pointercancel", end);
  strip.addEventListener("keydown", e => { if (e.key === "ArrowLeft" || e.key === "ArrowRight") { pause(700); strip.scrollBy({ left: e.key === "ArrowLeft" ? -180 : 180, behavior: "smooth" }); } });
  requestAnimationFrame(tick);
})();


/* the RSM logo is the way back up: once you've scrolled, an arrow slides out next to it ("Top" on hover) */
(() => {
  const logo = document.querySelector(".top .logo");
  if (!logo) return;
  const up = document.createElement("span");
  up.className = "logo-up"; up.setAttribute("aria-hidden", "true");
  up.innerHTML = '<svg viewBox="0 0 16 16"><path d="M8 13V3.5M3.8 7.7L8 3.5l4.2 4.2" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg><span>Top</span>';
  logo.append(up);
  const homeLabel = logo.getAttribute("aria-label");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let raf = 0, was = false;
  const check = () => {
    raf = 0;
    const on = scrollY > Math.min(600, innerHeight * .8);
    if (on === was) return;
    was = on;
    logo.classList.toggle("up", on);
    logo.setAttribute("aria-label", on ? "Back to the top" : homeLabel);
    logo.title = on ? "Back to the top" : "";
  };
  addEventListener("scroll", () => { if (!raf) raf = requestAnimationFrame(check); }, { passive: true });
  check();
  logo.addEventListener("click", e => {
    e.preventDefault();
    scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
    history.replaceState(null, "", location.pathname + location.search);
  });
})();

/* motion for titles and UI: section titles rise in word by word, cards follow one after another */
if (!reduce) {
  const split = h => {
    let i = 0;
    [...h.childNodes].forEach(n => {
      if (n.nodeType !== 3 || !n.textContent.trim()) return;
      const frag = document.createDocumentFragment();
      n.textContent.split(/(\s+)/).forEach(part => {
        if (!part) return;
        if (/^\s+$/.test(part)) { frag.append(part); return; }
        const w = document.createElement("span"); w.className = "w";
        const inner = document.createElement("span"); inner.textContent = part;
        inner.style.setProperty("--i", i++);
        w.append(inner); frag.append(w);
      });
      n.replaceWith(frag);
    });
    h.classList.add("split");
  };
  $$(".hero-text h1, .sec-head h2, .about h2").forEach(split);
  const groups = [".wins .wcard", ".projects > .proj", ".news > .item", ".record .rows > li"];
  const riseObs = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    riseObs.unobserve(e.target);
    e.target.classList.add("in");
    e.target.addEventListener("animationend", () => e.target.classList.remove("rise", "in"), { once: true });
  }), { rootMargin: "0px 0px -6% 0px" });
  groups.forEach(sel => $$(sel).forEach((el, i) => {
    if (el.classList.contains("rv")) return;
    el.classList.add("rise"); el.style.setProperty("--d", `${(i % 4) * 70}ms`);
    riseObs.observe(el);
  }));
}
