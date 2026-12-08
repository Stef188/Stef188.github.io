// The desk: two SO-101 arms (leader + follower) doing a teleoperated colour sort,
// a laptop training a policy in the background, and the RS-101 handheld you click to enter.
import * as THREE from "../../vendor/three/three.module.js";
import { EffectComposer } from "../../vendor/three/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "../../vendor/three/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "../../vendor/three/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "../../vendor/three/jsm/postprocessing/OutputPass.js";
import { RoomEnvironment } from "../../vendor/three/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "../../vendor/three/jsm/geometries/RoundedBoxGeometry.js";
import { loadArm } from "./arm.js?v=7a";
import { makeConsoleScreen, makeLaptopScreen, makeMatTexture } from "./screens.js?v=7a";
import { sfx } from "./sfx.js?v=7a";

const ACC = 0x46f5c8;
const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const smooth = t => t * t * (3 - 2 * t);
const JN = ["shoulder_pan", "shoulder_lift", "elbow_flex", "wrist_flex", "wrist_roll", "gripper"];

export async function createScene(canvas, { onProgress = () => {}, onActivate = () => {} } = {}) {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- renderer ---------- */
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x050608);
  scene.fog = new THREE.Fog(0x050608, 1.4, 3.2);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.32;

  const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 10);

  /* ---------- lights ---------- */
  scene.add(new THREE.HemisphereLight(0x9fb8c8, 0x0b0b0d, 0.35));
  const key = new THREE.SpotLight(0xffe2c4, 7, 3.2, 0.62, 0.75, 1.4);
  key.position.set(0.55, 1.15, 0.55);
  key.target.position.set(0, 0, -0.05);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -0.0003;
  key.shadow.normalBias = 0.015;
  key.shadow.camera.near = 0.3; key.shadow.camera.far = 2.4;
  scene.add(key, key.target);
  const rim = new THREE.DirectionalLight(0x7fd4ff, 1.6);
  rim.position.set(-0.9, 0.7, -1.0);
  scene.add(rim);
  const fill = new THREE.DirectionalLight(0xffffff, 0.35);
  fill.position.set(-0.4, 0.5, 1);
  scene.add(fill);

  /* ---------- desk, mat, wall ---------- */
  const desk = new THREE.Mesh(new THREE.PlaneGeometry(4, 3), new THREE.MeshStandardMaterial({ color: 0x0f1012, roughness: 0.62 }));
  desk.rotation.x = -Math.PI / 2;
  desk.receiveShadow = true;
  scene.add(desk);
  const mat = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.95), new THREE.MeshStandardMaterial({ map: makeMatTexture(), roughness: 0.9 }));
  mat.rotation.x = -Math.PI / 2;
  mat.position.set(0.02, 0.0012, 0.04);
  mat.receiveShadow = true;
  scene.add(mat);

  const wall = new THREE.Mesh(new THREE.PlaneGeometry(4, 2), new THREE.MeshStandardMaterial({ color: 0x0b0c0e, roughness: 0.95 }));
  wall.position.set(0, 1, -0.78);
  wall.receiveShadow = true;
  scene.add(wall);
  scene.add(ledStrip());

  /* ---------- laptop ---------- */
  const laptopScreen = makeLaptopScreen();
  const laptop = buildLaptop(laptopScreen.texture);
  laptop.position.set(-0.02, 0, -0.42);
  laptop.rotation.y = 0.06;
  scene.add(laptop);
  const lapGlow = new THREE.PointLight(0x7fb8ff, 0.5, 0.9, 2);
  lapGlow.position.set(-0.02, 0.16, -0.3);
  scene.add(lapGlow);

  /* ---------- handheld console ---------- */
  const oled = makeConsoleScreen();
  const handheld = buildHandheld(oled.texture);
  handheld.group.position.set(-0.01, 0.0, 0.25);
  handheld.group.scale.setScalar(1.3);
  scene.add(handheld.group);
  const conGlow = new THREE.PointLight(ACC, 0.0, 0.35, 2);
  conGlow.position.set(0, 0.08, 0.3);
  scene.add(conGlow);

  onProgress(0.25);

  /* ---------- arms ---------- */
  const mats = {
    white: new THREE.MeshPhysicalMaterial({ color: 0xcfcdc8, roughness: 0.5, clearcoat: 0.2, clearcoatRoughness: 0.45 }),
    graphite: new THREE.MeshPhysicalMaterial({ color: 0x2a2d31, roughness: 0.48, clearcoat: 0.3, clearcoatRoughness: 0.5 }),
    motor: new THREE.MeshPhysicalMaterial({ color: 0x0c0c0e, roughness: 0.26, clearcoat: 0.7, clearcoatRoughness: 0.2 }),
  };
  let done = 0;
  const tick = () => onProgress(0.25 + (++done) * 0.35);
  const [follower, leader] = await Promise.all([
    loadArm("assets/so101", "follower", { printed: mats.white, motor: mats.motor }).then(a => (tick(), a)),
    loadArm("assets/so101", "leader", { printed: mats.graphite, motor: mats.motor }).then(a => (tick(), a)),
  ]);
  follower.root.position.set(0.3, 0, -0.1);
  follower.root.rotation.y = -0.75 * Math.PI;
  leader.root.position.set(-0.27, 0, -0.12);
  leader.root.rotation.y = -0.75 * Math.PI;
  scene.add(follower.root, leader.root);
  follower.set("wrist_roll", Math.PI / 2);
  leader.set("wrist_roll", Math.PI / 2);

  /* ---------- cubes + target pads ---------- */
  const colours = [0xe5484d, 0x3e7bfa, 0xf5c542];
  const cubeGeo = new RoundedBoxGeometry(0.025, 0.025, 0.025, 3, 0.003);
  const H = 0.0125;
  const S = [new THREE.Vector3(0.12, H, 0.0), new THREE.Vector3(0.17, H, 0.07), new THREE.Vector3(0.22, H, 0.12)];
  const T = [new THREE.Vector3(0.33, H, 0.16), new THREE.Vector3(0.41, H, 0.11), new THREE.Vector3(0.47, H, 0.04)];
  const cubes = colours.map((c, i) => {
    const m = new THREE.Mesh(cubeGeo, new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.35, clearcoat: 0.5 }));
    m.castShadow = m.receiveShadow = true;
    m.position.copy(S[i]);
    m.rotation.y = (i - 1) * 0.3;
    scene.add(m);
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(0.04, 0.04), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.22 }));
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(T[i].x, 0.0016, T[i].z);
    scene.add(pad);
    return m;
  });

  /* ---------- motion: IK keyframes on the follower, played on the leader, follower mirrors ---------- */
  const tip = follower.joints._gripper_frame_link.rotor;
  const wristRef = follower.links.gripper_link;
  const _p = new THREE.Vector3(), _w = new THREE.Vector3();
  function fk(q) {
    for (let i = 0; i < 4; i++) follower.set(JN[i], q[i]);
    follower.root.updateMatrixWorld(true);
    tip.getWorldPosition(_p);
    wristRef.getWorldPosition(_w);
    return _p;
  }
  function cost(q, target) {
    const p = fk(q);
    const e = p.distanceToSquared(target);
    const dir = _p.clone().sub(_w).normalize();
    return e + 0.004 * (1 + dir.y) * (1 + dir.y);
  }
  function solve(target, seed) {
    const q = seed.slice();
    const lim = JN.slice(0, 4).map(n => follower.joints[n]);
    let c = cost(q, target), step = 0.2;
    for (let it = 0; it < 400 && step > 1e-4; it++) {
      let improved = false;
      for (let j = 0; j < 4; j++) {
        for (const s of [step, -step]) {
          const v = q[j] + s;
          if (v < lim[j].lower || v > lim[j].upper) continue;
          const old = q[j]; q[j] = v;
          const nc = cost(q, target);
          if (nc < c) { c = nc; improved = true; } else q[j] = old;
        }
      }
      if (!improved) step *= 0.5;
    }
    return q;
  }
  const HOME = [0, -1.55, 1.45, 0.95];
  const OPEN = 1.15, CLOSED = 0.12;
  const above = v => v.clone().setY(0.085);
  const at = v => v.clone().setY(0.018);
  const sol = new Map();
  const key2 = (v) => `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
  function ik(v) {
    const k = key2(v);
    if (!sol.has(k)) {
      let best = null, bc = Infinity;
      for (const pan of [-1.5, -0.9, -0.3, 0.3, 0.9, 1.5]) {
        for (const s0 of [[pan, -0.3, 0.6, 1.2], [pan, 0.4, 0.1, 1.4]]) {
          const q = solve(v, s0), c = cost(q, v);
          if (c < bc) { bc = c; best = q; }
        }
      }
      best.err = Math.sqrt(fk(best).distanceToSquared(v));
      sol.set(k, best);
    }
    return sol.get(k);
  }

  // Build one loop: sort S->T, pause, put back T->S.
  const segs = []; // {q0, q1, g0, g1, dur, ev}
  let cur = HOME.slice(), curG = OPEN * 0.6;
  function moveTo(q, g, dur, ev) {
    segs.push({ q0: cur, q1: q, g0: curG, g1: g, dur, ev });
    cur = q; curG = g;
  }
  function dist(a, b) { let m = 0; for (let i = 0; i < 4; i++) m = Math.max(m, Math.abs(a[i] - b[i])); return m; }
  function travel(q, g, ev) { moveTo(q, g, 0.45 + dist(cur, q) * 0.85, ev); }
  function pickPlace(i, from, to) {
    const a1 = ik(above(from)), a0 = ik(at(from)), b1 = ik(above(to)), b0 = ik(at(to));
    travel(a1, OPEN);
    moveTo(a0, OPEN, 0.55);
    moveTo(a0, CLOSED, 0.35, { grab: i });
    moveTo(a1, CLOSED, 0.5);
    travel(b1, CLOSED);
    moveTo(b0, CLOSED, 0.5);
    moveTo(b0, OPEN, 0.3, { drop: i, to });
    moveTo(b1, OPEN, 0.45);
  }
  [0, 1, 2].forEach(i => pickPlace(i, S[i], T[i]));
  travel(HOME, OPEN * 0.6); moveTo(HOME, OPEN * 0.6, 1.6);
  [2, 1, 0].forEach(i => pickPlace(i, T[i], S[i]));
  travel(HOME, OPEN * 0.6); moveTo(HOME, OPEN * 0.6, 1.6);
  let total = 0;
  for (const s of segs) { s.t0 = total; total += s.dur; }
  // reset FK playground
  fk(HOME);

  const qOut = new Array(6).fill(0);
  function sample(t) {
    t = ((t % total) + total) % total;
    let lo = 0, hi = segs.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (segs[m].t0 <= t) lo = m; else hi = m - 1; }
    const s = segs[lo];
    const k = ease(Math.min(1, (t - s.t0) / s.dur));
    for (let i = 0; i < 4; i++) qOut[i] = s.q0[i] + (s.q1[i] - s.q0[i]) * k;
    qOut[4] = Math.PI / 2;
    qOut[5] = s.g0 + (s.g1 - s.g0) * k;
    return qOut;
  }
  function apply(arm, q) { for (let i = 0; i < 6; i++) arm.set(JN[i], q[i]); }

  const falling = [];
  function fireEvents(t0, t1) {
    // events fire at segment end; handle loop wrap
    const T0 = ((t0 % total) + total) % total, span = t1 - t0;
    for (const s of segs) {
      if (!s.ev) continue;
      const te = s.t0 + s.dur;
      let d = te - T0; if (d < 0) d += total;
      if (d > 0 && d <= span) {
        if (s.ev.grab !== undefined) { tip.attach(cubes[s.ev.grab]); sfx.click(); }
        if (s.ev.drop !== undefined) {
          const c = cubes[s.ev.drop];
          scene.attach(c);
          falling.push({ c, y0: c.position.y, t: 0, x: s.ev.to.x, z: s.ev.to.z });
        }
      }
    }
  }

  /* ---------- camera rig ---------- */
  const target = new THREE.Vector3(0.05, 0.035, -0.04);
  let baseR = 1.1, baseYaw = 0, basePitch = 0.46;
  function frame() {
    const a = camera.aspect;
    camera.fov = a < 0.8 ? 50 : a < 1.2 ? 42 : 34;
    baseR = a < 0.8 ? 1.5 : a < 1.2 ? 1.22 : 1.1;
    basePitch = a < 0.8 ? 0.66 : a < 1.2 ? 0.56 : 0.46;
    target.set(a < 0.8 ? 0.03 : 0.05, a < 0.8 ? 0.08 : 0.035, a < 0.8 ? -0.1 : -0.04);
    camera.updateProjectionMatrix();
  }
  let yaw = 0, pitch = 0, dragYaw = 0, dragPitch = 0, mx = 0, my = 0;
  function orbitPos(out) {
    const yy = baseYaw + yaw + dragYaw, pp = basePitch + pitch + dragPitch;
    out.set(Math.sin(yy) * Math.cos(pp), Math.sin(pp), Math.cos(yy) * Math.cos(pp)).multiplyScalar(baseR).add(target);
    return out;
  }

  /* ---------- size ---------- */
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.55, 0.45, 1.6);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  function resize() {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    camera.aspect = w / h;
    frame();
    if (!running) render(performance.now());
  }
  addEventListener("resize", resize);

  /* ---------- input ---------- */
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let hot = false, down = null;
  function pick(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    return ray.intersectObject(handheld.group, true).length > 0;
  }
  function setHot(v) {
    if (v === hot) return;
    hot = v; oled.hot = v;
    canvas.classList.toggle("hot", v);
    if (v) sfx.hover();
  }
  canvas.addEventListener("pointermove", e => {
    if (flying || !running) return;
    const r = canvas.getBoundingClientRect();
    mx = ((e.clientX - r.left) / r.width) * 2 - 1; my = ((e.clientY - r.top) / r.height) * 2 - 1;
    if (down) {
      dragYaw = Math.max(-0.7, Math.min(0.7, down.yaw - (e.clientX - down.x) * 0.004));
      dragPitch = Math.max(-0.25, Math.min(0.3, down.pitch + (e.clientY - down.y) * 0.003));
      if (Math.abs(e.clientX - down.x) + Math.abs(e.clientY - down.y) > 6) down.moved = true;
      return;
    }
    if (e.pointerType === "mouse") setHot(pick(e));
  });
  canvas.addEventListener("pointerdown", e => {
    sfx.unlock();
    down = { x: e.clientX, y: e.clientY, yaw: dragYaw, pitch: dragPitch, moved: false };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointerup", e => {
    const d = down; down = null;
    if (d && !d.moved && !flying && running && pick(e)) onActivate();
  });
  canvas.addEventListener("pointerleave", () => { mx = my = 0; setHot(false); });

  /* ---------- fly to the console screen and back ---------- */
  let flying = false;
  const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3();
  function screenPose() {
    handheld.group.updateMatrixWorld(true);
    const c = handheld.screen.getWorldPosition(new THREE.Vector3());
    const q = handheld.screen.getWorldQuaternion(new THREE.Quaternion());
    const n = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
    const sc = handheld.group.scale.x;
    const h = sc * handheld.screenH * 0.5 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const w = sc * handheld.screenW * 0.5 / Math.tan(Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect));
    const d = Math.max(h, w) * 0.98;
    return { pos: c.clone().addScaledVector(n, d), look: c, up };
  }
  function fly(dir) {
    return new Promise(res => {
      flying = true;
      setHot(false);
      const sp = screenPose();
      const from = { pos: orbitPos(new THREE.Vector3()), look: target.clone(), up: new THREE.Vector3(0, 1, 0) };
      const a = dir > 0 ? from : sp, b = dir > 0 ? sp : from;
      const dur = reduce ? 1 : dir > 0 ? 1150 : 950;
      const t0 = performance.now();
      const step = now => {
        const k = ease(Math.min(1, (now - t0) / dur));
        camera.position.lerpVectors(a.pos, b.pos, k);
        tmpA.lerpVectors(a.look, b.look, k);
        camera.up.lerpVectors(a.up, b.up, k).normalize();
        camera.lookAt(tmpA);
        render(now, true);
        if (k < 1) requestAnimationFrame(step);
        else { flying = false; camera.up.set(0, 1, 0); res(); }
      };
      requestAnimationFrame(step);
    });
  }

  /* ---------- loop ---------- */
  let running = true, raf = 0, last = performance.now(), clock = 0, prevF = -0.12;
  const LAG = 0.14;
  const prevQ = new Array(6).fill(0);
  function render(now, camLocked = false) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    clock += dt * (reduce ? 0.6 : 1);

    // leader leads, follower mirrors it a beat later
    const ql = sample(clock);
    apply(leader, ql);
    let speed = 0;
    for (let i = 0; i < 4; i++) { speed = Math.max(speed, Math.abs(ql[i] - prevQ[i]) / Math.max(dt, 1e-3)); prevQ[i] = ql[i]; }
    const tf = Math.max(0, clock - LAG);
    if (tf > prevF) fireEvents(prevF, tf);
    prevF = tf;
    apply(follower, sample(tf));
    if (running && !flying) sfx.servo(speed / 2.2);
    else sfx.servo(0);

    for (let i = falling.length - 1; i >= 0; i--) {
      const f = falling[i];
      f.t += dt;
      const k = Math.min(1, f.t / 0.14);
      f.c.position.y = f.y0 + (H - f.y0) * k * k;
      f.c.position.x += (f.x - f.c.position.x) * 0.3;
      f.c.position.z += (f.z - f.c.position.z) * 0.3;
      f.c.rotation.x *= 0.7; f.c.rotation.z *= 0.7;
      if (k >= 1) { falling.splice(i, 1); sfx.drop(); }
    }

    // screens
    oled.draw(now);
    laptopScreen.draw(now);
    const pulse = hot ? 1 : 0.55 + 0.45 * Math.sin(now / 600);
    handheld.screenMat.color.setScalar(1.7 + pulse * 0.9);
    conGlow.intensity = 0.04 + pulse * 0.08;
    handheld.group.position.y += ((hot ? 0.006 : 0) - handheld.group.position.y) * 0.15;

    if (!camLocked) {
      yaw += (mx * 0.1 - yaw) * 0.04;
      pitch += (-my * 0.05 - pitch) * 0.04;
      if (!down) { dragYaw *= 0.985; dragPitch *= 0.985; }
      orbitPos(camera.position);
      camera.lookAt(target);
    }
    composer.render();
  }
  function loop(now) {
    raf = 0;
    if (!running) return;
    render(now);
    raf = requestAnimationFrame(loop);
  }
  function setRunning(v) {
    running = v;
    if (v && !raf) { last = performance.now(); raf = requestAnimationFrame(loop); }
    if (!v) sfx.servo(0);
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { if (raf) cancelAnimationFrame(raf); raf = 0; sfx.servo(0); }
    else if (running && !raf) { last = performance.now(); raf = requestAnimationFrame(loop); }
  });

  resize();
  orbitPos(camera.position); camera.lookAt(target);
  onProgress(1);

  return {
    start() { setRunning(true); },
    setRunning,
    flyIn: () => fly(1),
    flyOut: () => fly(-1),
    debug: { scene, camera, follower, leader, segs, sol, handheld, render },
  };
}

/* ================= props ================= */

function buildLaptop(screenTex) {
  const g = new THREE.Group();
  const alu = new THREE.MeshPhysicalMaterial({ color: 0x2b2e33, metalness: 0.85, roughness: 0.38, clearcoat: 0.2 });
  const W = 0.34, D = 0.235;
  const base = new THREE.Mesh(new RoundedBoxGeometry(W, 0.014, D, 3, 0.006), alu);
  base.position.y = 0.007;
  base.castShadow = base.receiveShadow = true;
  g.add(base);
  const kb = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.86, D * 0.42), new THREE.MeshStandardMaterial({ map: keyboardTex(), roughness: 0.7 }));
  kb.rotation.x = -Math.PI / 2;
  kb.position.set(0, 0.0142, -0.025);
  g.add(kb);
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.06), new THREE.MeshStandardMaterial({ color: 0x24272b, roughness: 0.35, metalness: 0.5 }));
  pad.rotation.x = -Math.PI / 2;
  pad.position.set(0, 0.0142, 0.075);
  g.add(pad);

  const hinge = new THREE.Group();
  hinge.position.set(0, 0.014, -D / 2 + 0.004);
  hinge.rotation.x = -0.24;
  g.add(hinge);
  const LH = 0.225;
  const lid = new THREE.Mesh(new RoundedBoxGeometry(W, LH, 0.008, 3, 0.004), alu);
  lid.position.set(0, LH / 2, -0.004);
  lid.castShadow = true;
  hinge.add(lid);
  const bezel = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.01, LH - 0.01), new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 0.2 }));
  bezel.position.set(0, LH / 2, 0.0002);
  hinge.add(bezel);
  const sm = new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false });
  sm.color.setScalar(0.95);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.026, (W - 0.026) * 0.625), sm);
  scr.position.set(0, LH / 2 + 0.002, 0.0006);
  hinge.add(scr);
  return g;
}

function keyboardTex() {
  const c = document.createElement("canvas");
  c.width = 512; c.height = 200;
  const x = c.getContext("2d");
  x.fillStyle = "#16181b"; x.fillRect(0, 0, 512, 200);
  const rows = [14, 14, 13, 12, 11];
  rows.forEach((n, r) => {
    const kw = 512 / 14.6, y = 6 + r * 38;
    const off = (512 - n * kw) / 2;
    for (let i = 0; i < n; i++) {
      x.fillStyle = "#0b0c0e";
      x.fillRect(off + i * kw + 2, y, kw - 4, 32);
    }
  });
  x.fillStyle = "#0b0c0e"; x.fillRect(150, 6 + 4 * 38, 212, 32);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function buildHandheld(screenTex) {
  const group = new THREE.Group();
  const tilt = new THREE.Group();
  // lies on the desk, propped up toward the viewer
  tilt.rotation.x = -1.08;
  tilt.position.y = 0.03;
  group.add(tilt);
  const W = 0.2, Hh = 0.092, Dd = 0.022;
  const shell = new THREE.MeshPhysicalMaterial({ color: 0x111315, roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.4 });
  const body = new THREE.Mesh(new RoundedBoxGeometry(W, Hh, Dd, 5, 0.012), shell);
  body.castShadow = body.receiveShadow = true;
  tilt.add(body);
  // accent seam
  const seam = new THREE.Mesh(new RoundedBoxGeometry(W + 0.0015, Hh + 0.0015, 0.002, 4, 0.0008), new THREE.MeshBasicMaterial({ color: ACC, toneMapped: false }));
  seam.material.color.multiplyScalar(1.8);
  seam.position.z = -0.002;
  tilt.add(seam);

  const glass = new THREE.Mesh(new RoundedBoxGeometry(0.128, 0.07, 0.002, 3, 0.004), new THREE.MeshPhysicalMaterial({ color: 0x020203, roughness: 0.08, clearcoat: 1 }));
  glass.position.z = Dd / 2;
  tilt.add(glass);
  const sw = 0.112, sh = 0.056;
  const screenMat = new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), screenMat);
  screen.position.z = Dd / 2 + 0.0012;
  tilt.add(screen);

  // D-pad
  const btn = new THREE.MeshPhysicalMaterial({ color: 0x0a0a0b, roughness: 0.4, clearcoat: 0.6 });
  const dp1 = new THREE.Mesh(new RoundedBoxGeometry(0.03, 0.01, 0.005, 2, 0.002), btn);
  const dp2 = dp1.clone(); dp2.rotation.z = Math.PI / 2;
  [dp1, dp2].forEach(m => { m.position.set(-0.079, -0.002, Dd / 2 + 0.002); m.castShadow = true; tilt.add(m); });
  // A / B
  const acc = new THREE.MeshStandardMaterial({ color: ACC, emissive: ACC, emissiveIntensity: 0.3, roughness: 0.3 });
  const accB = new THREE.MeshStandardMaterial({ color: 0x2d3236, roughness: 0.35 });
  const cyl = new THREE.CylinderGeometry(0.0062, 0.0062, 0.005, 24);
  [[0.084, 0.006, acc], [0.068, -0.009, accB]].forEach(([x, y, m]) => {
    const b = new THREE.Mesh(cyl, m);
    b.rotation.x = Math.PI / 2;
    b.position.set(x, y, Dd / 2 + 0.002);
    b.castShadow = true;
    tilt.add(b);
  });
  // start/select pills + speaker dots
  const pill = new THREE.CapsuleGeometry(0.0018, 0.008, 4, 8);
  [-0.012, 0.012].forEach(x => {
    const p = new THREE.Mesh(pill, accB);
    p.rotation.z = Math.PI / 2 + 0.4;
    p.position.set(x, -0.04, Dd / 2 + 0.0008);
    tilt.add(p);
  });
  // invisible fatter hit area
  const hit = new THREE.Mesh(new THREE.BoxGeometry(W * 1.1, Hh * 1.25, 0.05), new THREE.MeshBasicMaterial({ visible: false }));
  tilt.add(hit);
  return { group, screen, screenMat, screenW: sw, screenH: sh };
}

function ledStrip() {
  // thin mint LED strip where the desk meets the wall
  const m = new THREE.MeshBasicMaterial({ color: ACC, toneMapped: false });
  m.color.multiplyScalar(2.2);
  const s = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.004, 0.004), m);
  s.position.set(0, 0.004, -0.775);
  return s;
}
