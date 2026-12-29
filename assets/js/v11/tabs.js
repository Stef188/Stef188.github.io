// v11d: the sections become tabs, so the page stays one screen-ish tall. Without JS every section simply shows.
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const secs = $$("main .sec[id]");
const first = secs[0];
if (first) {
  document.body.classList.add("tabbed");
  const bar = document.createElement("nav");
  bar.className = "tabbar";
  bar.setAttribute("aria-label", "Sections");
  const inner = document.createElement("div");
  inner.className = "tabbar-in";
  inner.setAttribute("role", "tablist");
  const tabs = secs.map(s => {
    const a = document.createElement("a");
    a.href = `#${s.id}`;
    a.setAttribute("role", "tab");
    a.setAttribute("aria-controls", s.id);
    a.textContent = ($(`.menu-panel > a[href="#${s.id}"]`)?.textContent || s.id).replace(" & contact", "");
    s.setAttribute("role", "tabpanel");
    inner.append(a);
    return a;
  });
  const ink = document.createElement("span"); // the dark pill that slides to the active tab
  ink.className = "tab-ink"; ink.setAttribute("aria-hidden", "true"); ink.setAttribute("role", "presentation");
  inner.prepend(ink);
  const moveInk = () => { const t = tabs.find(x => x.classList.contains("on")); if (!t) return; ink.style.width = `${t.offsetWidth}px`; ink.style.transform = `translateX(${t.offsetLeft}px)`; };
  addEventListener("resize", moveInk);
  document.fonts?.ready.then(moveInk);
  bar.append(inner);
  first.before(bar);

  const show = (id, scroll) => {
    const s = secs.find(x => x.id === id) || first;
    secs.forEach(x => { x.hidden = x !== s; });
    tabs.forEach(t => {
      const on = t.getAttribute("aria-controls") === s.id;
      t.setAttribute("aria-selected", String(on));
      t.setAttribute("tabindex", on ? "0" : "-1");
      t.classList.toggle("on", on);
      if (on) { // keep the active tab in view inside the tab row only (never scroll the page)
        const l = t.offsetLeft, r = l + t.offsetWidth;
        if (l < inner.scrollLeft) inner.scrollLeft = Math.max(0, l - 12);
        else if (r > inner.scrollLeft + inner.clientWidth - 28) inner.scrollLeft = r - inner.clientWidth + 32;
      }
    });
    $$(".nav a").forEach(a => {
      const on = a.getAttribute("href") === `#${s.id}`;
      a.classList.toggle("on", on);
      if (on) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
    moveInk();
    if (scroll) {
      const y = bar.getBoundingClientRect().top + scrollY - (parseFloat(getComputedStyle(bar).top) || 0);
      if (scrollY > y + 2 || bar.getBoundingClientRect().top > innerHeight * 0.55) scrollTo({ top: y, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    }
  };
  document.addEventListener("click", e => {
    const sum = e.target.closest(".nav .dd > summary");
    if (sum && getComputedStyle($(".nav") || document.body).flexDirection === "column") {
      history.replaceState(null, "", "#work");
      show("work", false);
      return;
    }
    const a = e.target.closest('a[href^="#"]');
    if (!a || a.matches("[data-mail-user]") || e.defaultPrevented) return; // site.js handles chips and jumps itself
    const id = a.getAttribute("href").slice(1);
    if (!secs.some(s => s.id === id)) {
      // a link to something inside another tab (a project from a skill chip): show that tab, then let the link jump
      const t = id && document.getElementById(id);
      const home = t && secs.find(s => s.contains(t));
      if (home && home.hidden) show(home.id, false);
      return;
    }
    e.preventDefault();
    history.replaceState(null, "", `#${id}`);
    show(id, true);
  });
  // arrow keys, Home and End move between tabs
  inner.addEventListener("keydown", e => {
    const i = tabs.indexOf(document.activeElement);
    if (i < 0) return;
    let next = -1;
    if (e.key === "ArrowRight") next = (i + 1) % tabs.length;
    else if (e.key === "ArrowLeft") next = (i + tabs.length - 1) % tabs.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = tabs.length - 1;
    if (next < 0) return;
    e.preventDefault();
    tabs[next].focus(); tabs[next].click();
  });
  show(location.hash.slice(1), false);
  // used by site.js for jumps (skill chips, the photo strip, the Back pill)
  window.v11Tabs = {
    showFor(id) { const t = document.getElementById(id); const home = t && secs.find(s => s.contains(t)); if (home && home.hidden) show(home.id, false); },
    current() { return (secs.find(s => !s.hidden) || first).id; },
    show(id) { show(id, false); },
  };
}
