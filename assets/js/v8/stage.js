// A small studio for one card: transparent renderer, soft daylight, contact shadow,
// drag to turn the model, renders only while the card is on screen.
import * as THREE from "../../vendor/three/three.module.js";
import { RoomEnvironment } from "../../vendor/three/jsm/environments/RoomEnvironment.js";

const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

export function createStage(host, opts = {}) {
  const {
    cam = [1.2, 0.8, 1.6], target = [0, 0.2, 0], fov = 30, spin = 0.12, shadow = 0.16,
    keyPos = [2.5, 4, 2.5], shadowBox = 1.2, exposure = 1.0, env = 0.55, near = 0.01, far = 30,
    yawLimit = Infinity,
  } = opts;

  const canvas = document.createElement("canvas");
  canvas.className = "stage-canvas";
  host.prepend(canvas);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = exposure;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = env;
  pmrem.dispose();

  scene.add(new THREE.HemisphereLight(0xfff4e6, 0x3a4450, 0.9));
  const key = new THREE.DirectionalLight(0xfff0dc, 2.4);
  key.position.fromArray(keyPos);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.radius = 4;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  const sc = key.shadow.camera;
  sc.left = sc.bottom = -shadowBox; sc.right = sc.top = shadowBox; sc.near = 0.1; sc.far = 12;
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xdfe9ff, 0.6);
  fill.position.set(-3, 2, -1);
  scene.add(fill);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.ShadowMaterial({ opacity: shadow }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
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
  let visible = false, running = false, raf = 0, last = 0, t = 0;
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
  const sync = () => setRunning(visible && !document.hidden);
  new IntersectionObserver(es => { visible = es[0].isIntersecting; sync(); }, { rootMargin: "80px" }).observe(host);
  document.addEventListener("visibilitychange", sync);

  resize();
  return {
    THREE, scene, camera, pivot, renderer, key, ground,
    onUpdate(fn) { updates.push(fn); },
    get dragging() { return !!drag; },
    get speed() { return Math.abs(vel); },
    ready() { host.classList.add("live"); draw(performance.now()); sync(); },
  };
}
