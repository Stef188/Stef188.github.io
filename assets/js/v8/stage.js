// A small studio for one card: transparent renderer, soft daylight, contact shadow,
// drag to turn the model, renders only while the card is on screen.
import * as THREE from "../../vendor/three/three.module.js";
import { RoomEnvironment } from "../../vendor/three/jsm/environments/RoomEnvironment.js";

const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

export function createStage(host, opts = {}) {
  const {
    cam = [1.2, 0.8, 1.6], target = [0, 0.2, 0], fov = 30, spin = 0.12, shadow = 0.16,
    keyPos = [2.5, 4, 2.5], shadowBox = 1.2, exposure = 1.0, env = 0.55, near = 0.01, far = 30,
    yawLimit = Infinity, floor = null, paused = false,
  } = opts;

  const canvas = document.createElement("canvas");
  canvas.className = "stage-canvas";
  host.prepend(canvas);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = exposure;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = env;
  pmrem.dispose();

  // simulator-style lighting: neutral sky/ground bounce, one hard-ish key that casts shadows,
  // a cool rim from behind to separate the robot from the dark backdrop, and a soft fill
  scene.add(new THREE.HemisphereLight(0xe4ebf5, 0x1a1d22, 0.55));
  const key = new THREE.DirectionalLight(0xffffff, 3.0);
  key.position.fromArray(keyPos);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.radius = 3;
  key.shadow.bias = -0.0003;
  key.shadow.normalBias = 0.015;
  const sc = key.shadow.camera;
  sc.left = sc.bottom = -shadowBox; sc.right = sc.top = shadowBox; sc.near = 0.1; sc.far = 12;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xa9c2ff, 1.6);
  rim.position.set(-keyPos[0] * 0.8, keyPos[1] * 0.7, -keyPos[2] * 1.2);
  scene.add(rim);
  const fill = new THREE.DirectionalLight(0xfff1e0, 0.45);
  fill.position.set(-3, 1.5, 2);
  scene.add(fill);

  // floor: a grid like the Isaac Sim / MuJoCo viewers, fading out into the backdrop
  let ground;
  if (floor) {
    const { size = 3, cell = 0.1 } = floor;
    const map = gridTex(THREE), fade = fadeTex(THREE);
    map.repeat.set(size / (cell * 10), size / (cell * 10));
    const mat = new THREE.MeshStandardMaterial({ map, alphaMap: fade, transparent: true, depthWrite: false, roughness: 0.85, metalness: 0 });
    ground = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
  } else {
    ground = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.ShadowMaterial({ opacity: shadow }));
  }
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  ground.renderOrder = -1;
  scene.add(ground);

  const pivot = new THREE.Group();
  scene.add(pivot);

  const camera = new THREE.PerspectiveCamera(fov, 1, near, far);
  const tgt = new THREE.Vector3().fromArray(target);
  const base = new THREE.Vector3().fromArray(cam).sub(tgt);
  let dist = 1;
  function place() {
    camera.position.copy(base).multiplyScalar(dist).add(tgt);
    camera.lookAt(tgt);
  }

  /* drag to turn */
  let yaw = 0, vel = 0, drag = null, hover = false;
  host.addEventListener("pointerdown", e => {
    drag = { x: e.clientX, yaw, t: performance.now(), id: e.pointerId };
    host.classList.add("grabbing");
  });
  addEventListener("pointermove", e => {
    if (!drag || e.pointerId !== drag.id) return;
    const ny = drag.yaw + (e.clientX - drag.x) * 0.008;
    vel = (ny - yaw) * 0.5;
    yaw = Math.max(-yawLimit, Math.min(yawLimit, ny));
  });
  const end = () => { drag = null; host.classList.remove("grabbing"); };
  addEventListener("pointerup", end);
  addEventListener("pointercancel", end);
  host.addEventListener("pointerenter", () => { hover = true; });
  host.addEventListener("pointerleave", () => { hover = false; });

  /* size */
  function resize() {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // keep the subject framed on narrow cards
    dist = camera.aspect < 1.25 ? 1 + (1.25 - camera.aspect) * 1.3 : 1;
    camera.updateProjectionMatrix();
    place();
    if (!running) draw(performance.now());
  }
  new ResizeObserver(resize).observe(host);

  /* loop */
  const updates = [];
  let visible = false, running = false, raf = 0, last = 0, t = 0, active = !paused;
  function draw(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    t += dt * (reduce ? 0.5 : 1);
    if (!drag) {
      if (Math.abs(vel) > 1e-4) { yaw += vel; vel *= 0.92; }
      else if (spin && !reduce) yaw += dt * spin * (hover ? 0.35 : 1);
      if (yawLimit !== Infinity) yaw = Math.max(-yawLimit, Math.min(yawLimit, yaw)) * (spin ? 1 : 1);
    }
    pivot.rotation.y = yaw;
    for (const u of updates) u(dt, t, { hover, dragging: !!drag });
    renderer.render(scene, camera);
  }
  function loop(now) {
    raf = 0;
    if (!running) return;
    draw(now);
    raf = requestAnimationFrame(loop);
  }
  function setRunning(v) {
    if (v === running) return;
    running = v;
    if (v) { last = performance.now(); raf = requestAnimationFrame(loop); }
    else if (raf) { cancelAnimationFrame(raf); raf = 0; }
  }
  const sync = () => setRunning(visible && active && !document.hidden);
  new IntersectionObserver(es => { visible = es[0].isIntersecting; sync(); }, { rootMargin: "80px" }).observe(host);
  document.addEventListener("visibilitychange", sync);

  resize();
  return {
    THREE, scene, camera, pivot, renderer, key, ground,
    onUpdate(fn) { updates.push(fn); },
    get dragging() { return !!drag; },
    get speed() { return Math.abs(vel); },
    ready() { host.classList.add("live"); draw(performance.now()); sync(); },
    // paused stages (a render video covers them) only draw while someone is grabbing them
    setActive(v) { if (v && !active) { yaw = 0; vel = 0; } active = v; sync(); },
  };
}

// one tile = 10 x 10 cells: thin minor lines, a brighter major line on the tile edge
function gridTex(THREE) {
  const c = document.createElement("canvas"); c.width = c.height = 1024;
  const x = c.getContext("2d");
  x.fillStyle = "#30353c"; x.fillRect(0, 0, 1024, 1024);
  x.fillStyle = "#2b3036";
  for (let i = 0; i < 10; i++) for (let j = 0; j < 10; j++) if ((i + j) % 2) x.fillRect(i * 102.4, j * 102.4, 102.4, 102.4);
  x.strokeStyle = "#454c55"; x.lineWidth = 2;
  for (let i = 1; i < 10; i++) { const p = i * 102.4; x.beginPath(); x.moveTo(p, 0); x.lineTo(p, 1024); x.moveTo(0, p); x.lineTo(1024, p); x.stroke(); }
  x.strokeStyle = "#5d6671"; x.lineWidth = 5;
  x.strokeRect(0, 0, 1024, 1024);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}
function fadeTex(THREE) {
  const c = document.createElement("canvas"); c.width = c.height = 256;
  const x = c.getContext("2d");
  const g = x.createRadialGradient(128, 128, 20, 128, 128, 128);
  g.addColorStop(0, "#fff"); g.addColorStop(0.45, "#eee"); g.addColorStop(1, "#000");
  x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}
