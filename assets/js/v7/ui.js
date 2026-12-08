// The OLED console: page stack, D-pad style navigation, previews, viewer, videos.
import { sfx } from "./sfx.js?v=7a";

export function initUI({ onExit = () => {} } = {}) {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const screen = $("#screen"), crumb = $("#crumb"), viewer = $("#viewer");
  const pages = new Map($$(".page", screen).map(p => [p.dataset.page, p]));
  let stack = [];
  let active = null;
  let isOpen = false;

  /* ---------- email assembled at runtime ---------- */
  $$("[data-mail-user]").forEach(a => {
    const addr = `${a.dataset.mailUser}@${a.dataset.mailDomain}`;
    a.href = `mailto:${addr}`;
    const m = $(".mail", a); if (m) m.textContent = addr;
  });
  const y = $("#year"); if (y) y.textContent = new Date().getFullYear();

  /* ---------- pages ---------- */
  function items(p = active) { return p ? $$(".item", p).filter(el => el.offsetParent !== null) : []; }
  function sel(el, sound = true) {
    if (!el || el.classList.contains("sel")) return;
    $$(".item.sel", active).forEach(e => e.classList.remove("sel"));
    el.classList.add("sel");
    el.scrollIntoView({ block: "nearest" });
    if (sound) sfx.move();
    // projects: live preview
    if (el.dataset.img) {
      const pv = el.closest(".split")?.querySelector(".preview");
      const img = $("#pvImg"), meta = $("#pvMeta");
      if (img && img.getAttribute("src") !== el.dataset.img) {
        img.src = el.dataset.img;
        if (meta) meta.textContent = el.dataset.meta || "";
        if (pv) { pv.classList.remove("swap"); void pv.offsetWidth; pv.classList.add("swap"); }
      }
    }
    // experience: show the matching panel
    if (el.dataset.show) {
      $$(".xp", active).forEach(x => x.classList.toggle("on", x.id === el.dataset.show));
    }
  }
  function show(id, { sound = true, push = true } = {}) {
    const p = pages.get(id);
    if (!p) return;
    if (active) {
      active.classList.remove("active");
      $$("video", active).forEach(v => v.pause());
    }
    active = p;
    if (push) stack.push(id);
    p.classList.add("active");
    screen.scrollTop = 0;
    crumb.textContent = p.dataset.title || id.toUpperCase();
    if (sound) sfx.select();
    // autoplay muted loops on detail pages
    $$("video", p).forEach(v => {
      if (v.hasAttribute("data-manual")) return;
      v.muted = true;
      v.preload = "auto";
      const pr = v.play(); if (pr) pr.catch(() => {});
    });
    const first = $(".item.sel", p) || items(p)[0];
    $$(".item.sel", p).forEach(e => e.classList.remove("sel"));
    if (first) sel(first, false);
    if (isOpen) history.replaceState(null, "", id === "home" ? "#home" : `#${id}`);
  }
  function back() {
    if (!viewer.hidden) return closeViewer();
    if (stack.length <= 1) { sfx.back(); return onExit(); }
    stack.pop();
    sfx.back();
    show(stack[stack.length - 1], { sound: false, push: false });
  }
  function go(id) {
    if (id === "desk") { sfx.back(); return onExit(); }
    show(id);
  }

  /* ---------- viewer ---------- */
  let lastFocus = null;
  function openViewer(btn) {
    lastFocus = btn;
    const img = $("img", btn);
    $("#viewerImg").src = btn.dataset.full;
    $("#viewerImg").alt = img?.alt || "";
    $("#viewerCap").textContent = img?.alt || "";
    viewer.hidden = false;
    $("#viewerX").focus();
    sfx.select();
  }
  function closeViewer() {
    viewer.hidden = true;
    sfx.back();
    if (lastFocus) lastFocus.focus({ preventScroll: true });
  }
  $("#viewerX").addEventListener("click", closeViewer);
  viewer.addEventListener("click", e => { if (e.target === viewer) closeViewer(); });

  /* ---------- pointer ---------- */
  screen.addEventListener("click", e => {
    const shot = e.target.closest(".shot[data-full]");
    if (shot) { e.preventDefault(); return openViewer(shot); }
    const it = e.target.closest(".item");
    if (!it) return;
    if (it.dataset.go) { e.preventDefault(); return go(it.dataset.go); }
    if (it.dataset.show) { e.preventDefault(); sel(it); sfx.select(); return; }
    sfx.select(); // mail / external links behave normally
  });
  screen.addEventListener("pointerover", e => {
    if (e.pointerType !== "mouse") return;
    const it = e.target.closest(".item");
    if (it && active?.contains(it)) sel(it);
  });

  /* ---------- keys ---------- */
  document.addEventListener("keydown", e => {
    if (!isOpen || e.altKey || e.ctrlKey || e.metaKey) return;
    const k = e.key;
    if (k === "Escape" || k === "Backspace" || k === "b" || k === "B") { e.preventDefault(); return back(); }
    if (!viewer.hidden) return;
    const list = items();
    const cur = list.indexOf($(".item.sel", active));
    if (k === "ArrowDown" || k === "ArrowUp") {
      if (!list.length) return; // detail pages: let the screen scroll
      e.preventDefault();
      const n = k === "ArrowDown" ? cur + 1 : cur - 1;
      if (n < 0 || n >= list.length) sfx.deny();
      else sel(list[n]);
    } else if (k === "ArrowRight") {
      const s = $(".item.sel", active);
      if (s?.dataset.go) { e.preventDefault(); go(s.dataset.go); }
    } else if (k === "ArrowLeft") {
      e.preventDefault(); back();
    } else if (k === "Enter" || k === "a" || k === "A" || k === " ") {
      const s = $(".item.sel", active);
      if (document.activeElement && document.activeElement !== document.body && document.activeElement.closest(".shot, video, .ob-btn")) return;
      if (!s) return;
      e.preventDefault();
      s.click();
    }
  });

  /* ---------- bar ---------- */
  const clock = $("#clock");
  const tickClock = () => { const d = new Date(); clock.textContent = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
  tickClock(); setInterval(tickClock, 15000);
  $("#oledExit").addEventListener("click", () => { sfx.back(); onExit(); });

  return {
    open(id = "home") {
      isOpen = true;
      stack = [];
      $$(".item.sel", screen).forEach(e => e.classList.remove("sel"));
      if (id !== "home" && pages.has(id)) {
        stack.push("home");
        // parent page for details
        if (id.startsWith("p-")) stack.push("projects");
      }
      show(pages.has(id) ? id : "home", { sound: false });
      screen.focus({ preventScroll: true });
    },
    close() {
      isOpen = false;
      if (active) $$("video", active).forEach(v => v.pause());
      if (!viewer.hidden) viewer.hidden = true;
      history.replaceState(null, "", location.pathname + location.search);
    },
    get isOpen() { return isOpen; },
  };
}
