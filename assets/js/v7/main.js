// RS-101: boot, desk scene, console UI.
import { sfx } from "./sfx.js?v=7a";
import { initUI } from "./ui.js?v=7a";

const body = document.body;
const $ = s => document.querySelector(s);
const boot = $("#boot"), bar = $("#bootBar"), line = $("#bootLine");
const progress = p => { bar.style.width = `${Math.round(p * 100)}%`; };

let scene = null, busy = false;
const ui = initUI({ onExit: closeConsole });
const startPage = (location.hash || "").slice(1);

/* ---------- sound + fullscreen buttons ---------- */
const soundBtn = $("#soundBtn"), oledSound = $("#oledSound");
function syncSound() {
  soundBtn.setAttribute("aria-pressed", String(sfx.on));
  oledSound.classList.toggle("muted", !sfx.on);
}
syncSound();
[soundBtn, oledSound].forEach(b => b.addEventListener("click", () => { sfx.toggle(); syncSound(); }));
const fsBtn = $("#fsBtn");
if (!document.documentElement.requestFullscreen) fsBtn.style.display = "none";
fsBtn.addEventListener("click", () => {
  sfx.click();
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen().catch(() => {});
});
document.addEventListener("fullscreenchange", () => { fsBtn.textContent = document.fullscreenElement ? "⛶ exit full screen" : "⛶ full screen"; });
addEventListener("pointerdown", () => sfx.unlock(), { once: true });
addEventListener("keydown", () => sfx.unlock(), { once: true });

/* ---------- open / close ---------- */
async function openConsole(page = "home") {
  if (!scene || busy || body.classList.contains("open")) return;
  busy = true;
  sfx.unlock();
  sfx.whoosh();
  body.classList.add("flying");
  await scene.flyIn();
  sfx.powerOn();
  body.classList.add("open");
  ui.open(page);
  scene.setRunning(false);
  busy = false;
}
async function closeConsole() {
  if (!scene) return; // no desk to go back to
  if (busy || !body.classList.contains("open")) return;
  busy = true;
  sfx.powerOff();
  ui.close();
  body.classList.add("closing");
  scene.setRunning(true);
  await new Promise(r => setTimeout(r, 380));
  body.classList.remove("open", "closing");
  await scene.flyOut();
  body.classList.remove("flying");
  $("#gl").focus?.();
  busy = false;
}
if (matchMedia("(pointer: coarse)").matches) $("#openLabel").textContent = "Tap the console to explore";
$("#openBtn").addEventListener("click", () => openConsole());
document.addEventListener("keydown", e => {
  if (body.classList.contains("open") || busy) return;
  if (e.key === "Enter" || e.key === " " && document.activeElement === document.body) { e.preventDefault(); openConsole(); }
});

addEventListener("hashchange", () => {
  const id = location.hash.slice(1);
  const el = id === "home" ? true : document.getElementById(id)?.classList.contains("page");
  if (!el) return;
  if (body.classList.contains("open")) ui.open(id);
  else openConsole(id);
});

/* ---------- boot ---------- */
function noDesk(reason) {
  console.info("RS-101: desk unavailable,", reason);
  $("#desk").style.display = "none";
  $("#oledExit").style.display = "none";
  boot.classList.add("done");
  body.classList.add("open", "flat");
  ui.open(startPage || "home");
}

function hasWebGL() {
  try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); }
  catch (e) { return false; }
}

(async () => {
  if (!hasWebGL()) return noDesk("no WebGL");
  progress(0.08);
  try {
    const { createScene } = await import("./scene.js?v=7a");
    progress(0.2);
    scene = await createScene($("#gl"), {
      onProgress: p => { progress(0.2 + p * 0.8); if (p > 0.5) line.textContent = "calibrating servos · leader ↔ follower"; },
      onActivate: () => openConsole(),
    });
  } catch (err) {
    console.error(err);
    return noDesk("scene failed");
  }
  line.textContent = "ready";
  setTimeout(() => {
    boot.classList.add("done");
    scene.start();
    if (startPage && startPage !== "desk" && document.getElementById(startPage)?.classList.contains("page") || startPage === "home") {
      // deep link: skip straight into the console
      body.classList.add("flying", "open");
      scene.setRunning(false);
      ui.open(startPage);
    }
  }, 450);
})();
