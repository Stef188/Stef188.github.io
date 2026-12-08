// Canvas-drawn textures: the handheld's OLED, the laptop's training terminal, the desk mat.
import * as THREE from "../../vendor/three/three.module.js";

const MINT = "#46f5c8", FG = "#dcfff5", DIM = "#2f5f55";
const MONO = '"JetBrains Mono", ui-monospace, monospace';

function tex(canvas) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/* ---------- Handheld OLED (idle "attract" screen) ---------- */
export function makeConsoleScreen() {
  const c = document.createElement("canvas");
  c.width = 768; c.height = 384;
  const g = c.getContext("2d");
  const texture = tex(c);
  let hot = false;
  const items = ["PROJECTS", "EXPERIENCE", "ABOUT", "SKILLS", "CONTACT"];

  function draw(t) {
    g.fillStyle = "#000"; g.fillRect(0, 0, c.width, c.height);
    g.textBaseline = "top";
    // status bar
    g.fillStyle = DIM; g.font = `500 20px ${MONO}`;
    g.fillText("RS-101", 28, 22);
    const d = new Date();
    const hh = String(d.getHours()).padStart(2, "0"), mm = String(d.getMinutes()).padStart(2, "0");
    g.textAlign = "right"; g.fillText(`${hh}:${mm}  ▮▮▮▯`, c.width - 28, 22); g.textAlign = "left";
    g.fillStyle = DIM; g.fillRect(28, 54, c.width - 56, 2);

    // name
    g.shadowColor = MINT; g.shadowBlur = 18;
    g.fillStyle = FG; g.font = `700 62px ${MONO}`;
    g.fillText("RARES-STEFAN", 28, 78);
    g.fillText("MIHAI", 28, 142);
    g.shadowBlur = 0;

    // menu preview, cycling selection
    const sel = Math.floor(t / 900) % items.length;
    g.font = `500 22px ${MONO}`;
    items.forEach((it, i) => {
      const y = 222 + i * 0;
      const x = 28 + i * 146;
      if (i === sel) { g.fillStyle = MINT; g.fillRect(x - 6, 222, 140, 34); g.fillStyle = "#000"; }
      else g.fillStyle = DIM;
      g.fillText(it.slice(0, 10), x, 228 + y - 222);
    });

    // call to action
    const on = hot ? true : Math.floor(t / 520) % 2 === 0;
    g.fillStyle = on ? MINT : "#0b2a23";
    g.shadowColor = MINT; g.shadowBlur = on ? 14 : 0;
    g.font = `700 26px ${MONO}`;
    g.fillText(hot ? "▶ CLICK TO START" : "▶ PRESS START", 28, 300);
    g.shadowBlur = 0;
    g.fillStyle = DIM; g.font = `500 18px ${MONO}`;
    g.textAlign = "right"; g.fillText("ROBOTICS & PHYSICAL AI", c.width - 28, 308); g.textAlign = "left";

    // scanlines
    g.fillStyle = "rgba(0,0,0,.25)";
    for (let y = 0; y < c.height; y += 3) g.fillRect(0, y, c.width, 1);
    texture.needsUpdate = true;
  }
  return { texture, draw, set hot(v) { hot = v; } };
}

/* ---------- Laptop: a LeRobot training run scrolling past ---------- */
export function makeLaptopScreen() {
  const c = document.createElement("canvas");
  c.width = 1024; c.height = 640;
  const g = c.getContext("2d");
  const texture = tex(c);
  const lines = [
    "$ lerobot-train --policy.type=act \\",
    "    --dataset.repo_id=rares/so101_colour_sort \\",
    "    --robot.type=so101_follower --steps=40000",
    "INFO  dataset: 120 episodes · 61,440 frames · 30 fps",
    "INFO  cameras: wrist 640x480 · top 640x480",
    "INFO  policy ACT · chunk 100 · 51.6M params",
  ];
  let step = 12000, loss = 0.21;
  const hist = [];
  let last = 0;

  function addLine() {
    step += 200;
    loss = Math.max(0.018, loss * (0.985 + Math.random() * 0.012) - 0.0004);
    hist.push(loss); if (hist.length > 120) hist.shift();
    lines.push(`step ${String(step).padStart(6)} | loss ${loss.toFixed(4)} | grad ${(0.4 + Math.random() * 0.6).toFixed(2)} | ${(28 + Math.random() * 6).toFixed(1)} it/s`);
    if (lines.length > 40) lines.splice(6, 1);
    if (step >= 40000) { lines.push("INFO  checkpoint saved · outputs/train/act_so101/040000"); step = 12000; loss = 0.21; }
  }
  for (let i = 0; i < 18; i++) addLine();

  function draw(t) {
    if (t - last < 140) return;
    last = t;
    addLine();
    g.fillStyle = "#06090b"; g.fillRect(0, 0, c.width, c.height);
    // window chrome
    g.fillStyle = "#11171a"; g.fillRect(0, 0, c.width, 34);
    ["#ff5f57", "#febc2e", "#28c840"].forEach((col, i) => { g.fillStyle = col; g.beginPath(); g.arc(22 + i * 20, 17, 6, 0, 7); g.fill(); });
    g.fillStyle = "#6b7a77"; g.font = `500 15px ${MONO}`; g.fillText("rares@lab: ~/lerobot — train", 90, 22);
    // terminal text (left)
    g.font = `500 15px ${MONO}`;
    const shown = lines.slice(-30);
    shown.forEach((l, i) => {
      g.fillStyle = l.startsWith("$") || l.startsWith("    ") ? "#e6edf3" : l.startsWith("INFO") ? "#7aa2f7" : "#9ec9bd";
      g.fillText(l, 18, 60 + i * 19);
    });
    // loss chart (right)
    const x0 = 650, y0 = 60, w = 350, h = 200;
    g.strokeStyle = "#1e2a2d"; g.lineWidth = 1; g.strokeRect(x0, y0, w, h);
    g.fillStyle = "#6b7a77"; g.fillText("train/loss", x0 + 10, y0 + 22);
    g.strokeStyle = MINT; g.lineWidth = 2; g.beginPath();
    hist.forEach((v, i) => {
      const x = x0 + 8 + (i / 119) * (w - 16), y = y0 + h - 12 - (v / 0.22) * (h - 40);
      i ? g.lineTo(x, y) : g.moveTo(x, y);
    });
    g.stroke();
    // camera thumbnails
    g.fillStyle = "#0d1416"; g.fillRect(x0, 280, 170, 128); g.fillRect(x0 + 180, 280, 170, 128);
    g.fillStyle = "#6b7a77"; g.fillText("wrist", x0 + 8, 300); g.fillText("top", x0 + 188, 300);
    const blink = Math.floor(t / 400) % 2;
    g.fillStyle = blink ? "#ff5f57" : "#401818"; g.beginPath(); g.arc(x0 + 156, 294, 5, 0, 7); g.fill();
    g.fillStyle = "#2a3a3d";
    for (let k = 0; k < 4; k++) { g.fillStyle = ["#ef4444", "#3b82f6", "#22c55e", "#eab308"][k]; g.fillRect(x0 + 30 + k * 32, 360 - (k % 2) * 14, 18, 18); g.fillRect(x0 + 210 + k * 30, 340 + (k % 2) * 20, 14, 14); }
    // cursor
    if (blink) { g.fillStyle = "#e6edf3"; g.fillRect(18, 60 + shown.length * 19 - 14, 9, 16); }
    texture.needsUpdate = true;
  }
  draw(1000);
  return { texture, draw };
}

/* ---------- Desk mat ---------- */
export function makeMatTexture() {
  const c = document.createElement("canvas");
  c.width = 1024; c.height = 748;
  const g = c.getContext("2d");
  g.fillStyle = "#151719"; g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = "rgba(255,255,255,.05)"; g.lineWidth = 1;
  for (let x = 0; x <= c.width; x += 32) { g.beginPath(); g.moveTo(x + .5, 0); g.lineTo(x + .5, c.height); g.stroke(); }
  for (let y = 0; y <= c.height; y += 32) { g.beginPath(); g.moveTo(0, y + .5); g.lineTo(c.width, y + .5); g.stroke(); }
  g.strokeStyle = "rgba(70,245,200,.25)"; g.lineWidth = 2;
  [[24, 24], [c.width - 24, 24], [24, c.height - 24], [c.width - 24, c.height - 24]].forEach(([x, y]) => {
    g.beginPath(); g.moveTo(x - 10, y); g.lineTo(x + 10, y); g.moveTo(x, y - 10); g.lineTo(x, y + 10); g.stroke();
  });
  return tex(c);
}
