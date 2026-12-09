// The four builds, as 3D models: SO-101 teleop pair, Franka Emika Panda, the waste-collection USV, the voltmeter PCB.
import * as THREE from "../../vendor/three/three.module.js";
import { RoundedBoxGeometry } from "../../vendor/three/jsm/geometries/RoundedBoxGeometry.js";
import { loadArm } from "../v7/arm.js?v=7a";

const V3 = THREE.Vector3;
const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const shadowed = o => { o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); return o; };
const phys = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.45, ...o });

/* ---------- shared: numeric IK + a looping keyframe timeline ---------- */
function makeIK(arm, names, tip, ref, w = 0.004) {
  const lim = names.map(n => arm.joints[n]);
  const p = new V3(), r = new V3(), dir = new V3();
  function fk(q) {
    names.forEach((n, i) => arm.set(n, q[i]));
    arm.root.updateMatrixWorld(true);
    tip.getWorldPosition(p); ref.getWorldPosition(r);
    return p;
  }
  function cost(q, t) {
    fk(q);
    dir.subVectors(p, r).normalize();
    return p.distanceToSquared(t) + w * (1 + dir.y) * (1 + dir.y);
  }
  function descend(t, seed) {
    const q = seed.slice();
    let c = cost(q, t), step = 0.2;
    for (let it = 0; it < 300 && step > 2e-4; it++) {
      let better = false;
      for (let j = 0; j < q.length; j++) for (const s of [step, -step]) {
        const v = q[j] + s;
        if (v < lim[j].lower || v > lim[j].upper) continue;
        const o = q[j]; q[j] = v;
        const nc = cost(q, t);
        if (nc < c) { c = nc; better = true; } else q[j] = o;
      }
      if (!better) step *= 0.5;
    }
    return { q, c };
  }
  const cache = new Map();
  return function solve(t, seeds) {
    const k = t.toArray().map(v => v.toFixed(3)).join();
    if (cache.has(k)) return cache.get(k);
    let best = null;
    for (const s of seeds) { const r2 = descend(t, s); if (!best || r2.c < best.c) best = r2; }
    cache.set(k, best.q);
    return best.q;
  };
}

class Timeline {
  constructor(start, g0) { this.segs = []; this.cur = start; this.g = g0; this.total = 0; }
  to(q, g, dur, ev) { this.segs.push({ q0: this.cur, q1: q, g0: this.g, g1: g, dur, ev, t0: this.total }); this.total += dur; this.cur = q; this.g = g; }
  travel(q, g, ev) { let m = 0; for (let i = 0; i < q.length; i++) m = Math.max(m, Math.abs(q[i] - this.cur[i])); this.to(q, g, 0.5 + m * 0.8, ev); }
  sample(t, out) {
    t = ((t % this.total) + this.total) % this.total;
    let lo = 0, hi = this.segs.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (this.segs[m].t0 <= t) lo = m; else hi = m - 1; }
    const s = this.segs[lo], k = ease(Math.min(1, (t - s.t0) / s.dur));
    for (let i = 0; i < s.q0.length; i++) out[i] = s.q0[i] + (s.q1[i] - s.q0[i]) * k;
    out.g = s.g0 + (s.g1 - s.g0) * k;
    return out;
  }
  events(t0, t1, fn) {
    const T0 = ((t0 % this.total) + this.total) % this.total, span = t1 - t0;
    for (const s of this.segs) {
      if (!s.ev) continue;
      let d = s.t0 + s.dur - T0; if (d < 0) d += this.total;
      if (d > 0 && d <= span) fn(s.ev);
    }
  }
}

/* ================= SO-101: leader + follower, teleoperated colour sort ================= */
export async function so101(stage) {
  // printed PLA is satin, not glossy; the STS3215 servo cases are a harder, slightly shiny plastic
  const white = phys(0xe9e7e2, { roughness: 0.62, sheen: 0.4, sheenRoughness: 0.6, sheenColor: 0xffffff });
  const graphite = phys(0x2a2d33, { roughness: 0.6, sheen: 0.3, sheenRoughness: 0.6, sheenColor: 0x8892a0 });
  const motor = phys(0x111214, { roughness: 0.32, clearcoat: 0.35, clearcoatRoughness: 0.4 });
  const [follower, leader] = await Promise.all([
    loadArm("assets/so101", "follower", { printed: white, motor }),
    loadArm("assets/so101", "leader", { printed: graphite, motor }),
  ]);
  const g = new THREE.Group();
  g.position.set(-0.08, 0, 0.0);
  stage.pivot.add(g);
  follower.root.position.set(0.3, 0, -0.1); follower.root.rotation.y = -0.75 * Math.PI;
  leader.root.position.set(-0.27, 0, -0.12); leader.root.rotation.y = -0.75 * Math.PI;
  g.add(follower.root, leader.root);
  [follower, leader].forEach(a => a.set("wrist_roll", Math.PI / 2));

  const H = 0.0125;
  const S = [new V3(0.12, H, 0.0), new V3(0.17, H, 0.07), new V3(0.22, H, 0.12)];
  const T = [new V3(0.33, H, 0.16), new V3(0.41, H, 0.11), new V3(0.47, H, 0.04)];
  const colours = [0xe5484d, 0x3e7bfa, 0xf5b942];
  const cubeGeo = new RoundedBoxGeometry(0.025, 0.025, 0.025, 3, 0.003);
  const cubes = colours.map((c, i) => {
    const m = new THREE.Mesh(cubeGeo, phys(c, { roughness: 0.35, clearcoat: 0.4 }));
    m.position.copy(S[i]); m.rotation.y = (i - 1) * 0.3;
    g.add(m);
    const pad = new THREE.Mesh(new RoundedBoxGeometry(0.042, 0.002, 0.042, 2, 0.001), new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, transparent: true, opacity: 0.55 }));
    pad.position.set(T[i].x, 0.001, T[i].z);
    pad.receiveShadow = true;
    g.add(pad);
    return m;
  });
  shadowed(g);

  g.updateMatrixWorld(true);
  const tip = follower.joints._gripper_frame_link.rotor;
  const solve = makeIK(follower, ["shoulder_pan", "shoulder_lift", "elbow_flex", "wrist_flex"], tip, follower.links.gripper_link);
  const seeds = [-1.5, -0.9, -0.3, 0.3, 0.9].flatMap(p => [[p, -0.3, 0.6, 1.2], [p, 0.4, 0.1, 1.4]]);
  const W = v => g.localToWorld(v.clone());
  const ik = v => solve(W(v), seeds);
  const above = v => v.clone().setY(0.085), at = v => v.clone().setY(0.018);
  const HOME = [0, -1.55, 1.45, 0.95], OPEN = 1.15, CLOSED = 0.12;
  const tl = new Timeline(HOME, OPEN * 0.6);
  function pickPlace(i, a, b) {
    tl.travel(ik(above(a)), OPEN);
    tl.to(ik(at(a)), OPEN, 0.55);
    tl.to(ik(at(a)), CLOSED, 0.35, { grab: i });
    tl.to(ik(above(a)), CLOSED, 0.5);
    tl.travel(ik(above(b)), CLOSED);
    tl.to(ik(at(b)), CLOSED, 0.5);
    tl.to(ik(at(b)), OPEN, 0.3, { drop: i, to: b });
    tl.to(ik(above(b)), OPEN, 0.45);
  }
  [0, 1, 2].forEach(i => pickPlace(i, S[i], T[i]));
  tl.travel(HOME, OPEN * 0.6); tl.to(HOME, OPEN * 0.6, 1.4);
  [2, 1, 0].forEach(i => pickPlace(i, T[i], S[i]));
  tl.travel(HOME, OPEN * 0.6); tl.to(HOME, OPEN * 0.6, 1.4);

  const J = ["shoulder_pan", "shoulder_lift", "elbow_flex", "wrist_flex"];
  const apply = (arm, q) => { J.forEach((n, i) => arm.set(n, q[i])); arm.set("gripper", q.g); };
  const ql = [], qf = [], prev = [0, 0, 0, 0];
  let prevF = -0.15;
  const falling = [];
  stage.onUpdate((dt, t, st) => {
    tl.sample(t, ql); apply(leader, ql);
    let sp = 0; for (let i = 0; i < 4; i++) { sp = Math.max(sp, Math.abs(ql[i] - prev[i]) / Math.max(dt, 1e-3)); prev[i] = ql[i]; }
    const tf = Math.max(0, t - 0.14);
    if (tf > prevF) tl.events(prevF, tf, ev => {
      if (ev.grab !== undefined) tip.attach(cubes[ev.grab]);
      if (ev.drop !== undefined) { const c = cubes[ev.drop]; g.attach(c); falling.push({ c, y0: c.position.y, t: 0, x: ev.to.x, z: ev.to.z }); }
    });
    prevF = tf;
    tl.sample(tf, qf); apply(follower, qf);
    for (let i = falling.length - 1; i >= 0; i--) {
      const f = falling[i]; f.t += dt;
      const k = Math.min(1, f.t / 0.14);
      f.c.position.y = f.y0 + (H - f.y0) * k * k;
      f.c.position.x += (f.x - f.c.position.x) * 0.3; f.c.position.z += (f.z - f.c.position.z) * 0.3;
      f.c.rotation.x *= 0.7; f.c.rotation.z *= 0.7;
      if (k >= 1) falling.splice(i, 1);
    }
  });
}

/* ================= Franka Emika Panda: peg pick-and-place ================= */
export async function franka(stage) {
  const mats = {
    white: phys(0xf3f3f1, { roughness: 0.35, clearcoat: 0.5, clearcoatRoughness: 0.3 }),
    dark: phys(0x2b2d31, { roughness: 0.4 }),
    blue: phys(0x0a8ac7, { roughness: 0.3, emissive: 0x0a8ac7, emissiveIntensity: 0.25 }),
    green: phys(0x2bd46a, { roughness: 0.3, emissive: 0x2bd46a, emissiveIntensity: 0.5 }),
  };
  const arm = await loadArm("assets/franka", "panda", mats);
  const g = new THREE.Group();
  g.position.set(-0.2, 0, 0);
  stage.pivot.add(g);
  g.add(arm.root);
  // the grid floor sits just under the table slab (bottom at -0.04), never level with the table top, so the two never fight for depth
  stage.ground.position.y = -0.042;

  // the hackathon cell: an aluminium slot table with a dark felt mat on it
  const alu = phys(0xb8bdc3, { metalness: 0.75, roughness: 0.38 });
  const table = new THREE.Mesh(new RoundedBoxGeometry(1.25, 0.04, 0.8, 3, 0.006), alu);
  table.position.set(0.35, -0.02, 0);
  g.add(table);
  const slotMat = phys(0x6d737a, { metalness: 0.6, roughness: 0.5 });
  for (let i = -6; i <= 6; i++) {
    const slot = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.002, 0.008), slotMat);
    slot.position.set(0.35, 0.0006, i * 0.06);
    g.add(slot);
  }
  const MAT = 0.004;
  const felt = new THREE.Mesh(new RoundedBoxGeometry(0.5, MAT, 0.72, 2, 0.0015), phys(0x26272b, { roughness: 1, sheen: 0.6, sheenRoughness: 0.9, sheenColor: 0x50535a }));
  felt.position.set(0.52, MAT / 2 + 0.0005, 0);
  g.add(felt);
  const tape = phys(0xc9cdd1, { roughness: 0.55, metalness: 0.3 });
  for (const [x, z, r] of [[0.31, 0.3, 0.3], [0.72, -0.33, -0.2], [0.3, -0.31, 0.1]]) {
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.001, 0.03), tape);
    t.position.set(x, MAT + 0.0012, z); t.rotation.y = r; g.add(t);
  }

  // the pegs: white printed square pegs with a wider square head, as in our dataset
  const pegMat = phys(0xf1efea, { roughness: 0.55, sheen: 0.3, sheenColor: 0xffffff });
  const BODY = 0.02, BODY_H = 0.045, HEAD = 0.03, HEAD_H = 0.015;
  const pegGeoB = new RoundedBoxGeometry(BODY, BODY_H, BODY, 2, 0.002); pegGeoB.translate(0, BODY_H / 2, 0);
  const pegGeoH = new RoundedBoxGeometry(HEAD, HEAD_H, HEAD, 2, 0.003); pegGeoH.translate(0, BODY_H + HEAD_H / 2, 0);
  const pegs = [0, 1, 2].map(() => {
    const p = new THREE.Group();
    p.add(new THREE.Mesh(pegGeoB, pegMat), new THREE.Mesh(pegGeoH, pegMat));
    g.add(p);
    return p;
  });

  // the targets: three separate printed containers, each with one square peg-shaped hole
  const HOLD_H = BODY_H, HOLE = 0.025, PITCH = 0.08, BOX = 0.056;
  const shape = new THREE.Shape();
  shape.moveTo(-BOX / 2, -BOX / 2); shape.lineTo(BOX / 2, -BOX / 2); shape.lineTo(BOX / 2, BOX / 2); shape.lineTo(-BOX / 2, BOX / 2); shape.closePath();
  const hole = new THREE.Path();
  hole.moveTo(-HOLE / 2, -HOLE / 2); hole.lineTo(-HOLE / 2, HOLE / 2); hole.lineTo(HOLE / 2, HOLE / 2); hole.lineTo(HOLE / 2, -HOLE / 2); hole.closePath();
  shape.holes.push(hole);
  const holderGeo = new THREE.ExtrudeGeometry(shape, { depth: HOLD_H - 0.003, bevelEnabled: true, bevelThickness: 0.0015, bevelSize: 0.0015, bevelSegments: 2, curveSegments: 4 });
  holderGeo.rotateX(-Math.PI / 2);
  holderGeo.translate(0, 0.0015, 0);
  const holderMat = phys(0x3d76d1, { roughness: 0.5, sheen: 0.3, sheenColor: 0xbcd4ff });
  const floorGeo = new THREE.BoxGeometry(HOLE + 0.002, 0.001, HOLE + 0.002), floorMat = phys(0x1d2b45, { roughness: 0.9 });
  const HX = 0.52, HZ = -0.22;
  for (const hx of [-PITCH, 0, PITCH]) {
    const holder = new THREE.Mesh(holderGeo, holderMat);
    holder.position.set(HX + hx, MAT, HZ);
    g.add(holder);
    const holeFloor = new THREE.Mesh(floorGeo, floorMat);
    holeFloor.position.set(HX + hx, MAT + 0.001, HZ);
    g.add(holeFloor);
  }

  const tip = new THREE.Object3D(); tip.position.set(0, 0, 0.105);
  arm.links.hand.add(tip);
  shadowed(g);

  const A = [new V3(0.44, 0, 0.18), new V3(0.56, 0, 0.24), new V3(0.47, 0, 0.3)];
  const B = [-PITCH, 0, PITCH].map(hx => new V3(HX + hx, 0, HZ));
  pegs.forEach((p, i) => { p.position.copy(A[i]).setY(MAT); p.rotation.y = 0; });
  const GRIP = BODY_H + HEAD_H * 0.5;

  g.updateMatrixWorld(true);
  const names = ["joint1", "joint2", "joint4", "joint6"];
  arm.set("joint3", 0); arm.set("joint5", 0); arm.set("joint7", 0.785);
  const solve = makeIK(arm, names, tip, arm.links.hand, 0.01);
  const seeds = [-0.6, 0, 0.6].flatMap(p => [[p, 0.3, -2.0, 2.3], [p, 0.6, -1.6, 2.2]]);
  const W = v => g.localToWorld(v.clone());
  const ik = v => solve(W(v), seeds);
  // standing on the mat the grip point is MAT + GRIP; seated in the holder the head rests on its top
  const above = v => v.clone().setY(0.22);
  const atMat = v => v.clone().setY(MAT + GRIP + 0.012);
  const atHole = v => v.clone().setY(MAT + GRIP + 0.012);
  const overHole = v => v.clone().setY(MAT + BODY_H + GRIP + 0.02);
  const READY = [0, -0.785, -2.356, 1.571];
  const tl = new Timeline(READY, 0);
  function insert(i) {
    const a = A[i], b = B[i];
    tl.travel(ik(above(a)), 0);
    tl.to(ik(atMat(a)), 0, 0.7);
    tl.to(ik(atMat(a)), 1, 0.3, { grab: i });
    tl.to(ik(above(a)), 1, 0.6);
    tl.travel(ik(above(b)), 1);
    tl.to(ik(overHole(b)), 1, 0.6);
    tl.to(ik(atHole(b)), 1, 0.7, { seat: i, to: b });
    tl.to(ik(atHole(b)), 0, 0.3, { drop: i, to: b, y: MAT });
    tl.to(ik(above(b)), 0, 0.5);
  }
  function remove(i) {
    const a = A[i], b = B[i];
    tl.travel(ik(above(b)), 0);
    tl.to(ik(atHole(b)), 0, 0.7);
    tl.to(ik(atHole(b)), 1, 0.3, { grab: i });
    tl.to(ik(overHole(b)), 1, 0.7);
    tl.to(ik(above(b)), 1, 0.4);
    tl.travel(ik(above(a)), 1);
    tl.to(ik(atMat(a)), 1, 0.7);
    tl.to(ik(atMat(a)), 0, 0.3, { drop: i, to: a, y: MAT });
    tl.to(ik(above(a)), 0, 0.5);
  }
  [0, 1, 2].forEach(insert);
  tl.travel(READY, 0); tl.to(READY, 0, 1.4);
  [2, 1, 0].forEach(remove);
  tl.travel(READY, 0); tl.to(READY, 0, 1.4);

  // the model's finger joints are fixed, so slide the finger links ourselves (0.03 = their rest offset)
  const OPEN = 0.036, SHUT = 0.0155;
  const fingers = [arm.links.left_finger, arm.links.right_finger].filter(Boolean);
  // a held peg follows the gripper but stays upright and square to the holder, so it lines up with the holes
  let held = null;
  const off = new V3(), tw = new V3();
  const q = [];
  let prevT = 0;
  stage.onUpdate((dt, t) => {
    const tt = t * 0.85;
    tl.sample(tt, q);
    names.forEach((n, i) => arm.set(n, q[i]));
    arm.root.updateMatrixWorld(true);
    tl.events(prevT, tt, ev => {
      if (ev.grab !== undefined) {
        held = pegs[ev.grab];
        off.copy(held.position).sub(g.worldToLocal(tip.getWorldPosition(tw)));
      }
      if (ev.drop !== undefined) { const p = pegs[ev.drop]; held = null; p.position.set(ev.to.x, ev.y, ev.to.z); p.rotation.set(0, 0, 0); }
    });
    prevT = tt;
    if (held) {
      held.position.copy(g.worldToLocal(tip.getWorldPosition(tw))).add(off);
      held.rotation.set(0, 0, 0);
    }
    const w = OPEN + (SHUT - OPEN) * q.g;
    for (const f of fingers) f.position.y = w - 0.03;
  });
}

/* ================= USV: twin hulls, collection frame, camera mast ================= */
export async function usv(stage) {
  const g = new THREE.Group();
  stage.pivot.add(g);
  const boat = new THREE.Group();
  g.add(boat);

  const hullMat = phys(0xf4f1ea, { roughness: 0.35, clearcoat: 0.6 });
  const stripe = phys(0xef6a3a, { roughness: 0.4 });
  const navy = phys(0x26313d, { roughness: 0.5, metalness: 0.1 });
  const frame = phys(0x2f8f83, { roughness: 0.45, metalness: 0.2 });
  const dark = phys(0x1b1e22, { roughness: 0.35 });
  const glass = phys(0x0b0d10, { roughness: 0.05, clearcoat: 1 });
  const steel = phys(0xc9ced3, { metalness: 0.7, roughness: 0.3 });
  const pumps = [];

  // twin hulls
  for (const sx of [-1, 1]) {
    const hull = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.62, 8, 24), hullMat);
    hull.rotation.x = Math.PI / 2;
    hull.scale.set(1, 1, 0.82);
    hull.position.set(sx * 0.36, 0.02, 0);
    boat.add(hull);
    const band = new THREE.Mesh(new RoundedBoxGeometry(0.012, 0.03, 0.66, 2, 0.005), stripe);
    band.position.set(sx * (0.36 + 0.106), 0.03, 0);
    boat.add(band);
    // posts up to the deck
    for (const z of [-0.2, 0.2]) {
      const post = new THREE.Mesh(new RoundedBoxGeometry(0.05, 0.2, 0.05, 2, 0.01), navy);
      post.position.set(sx * 0.33, 0.17, z);
      boat.add(post);
    }
    // water-jet pumps under each hull, front and back: open ducts that water flows straight through, bow to stern
    for (const z of [-0.3, 0.3]) {
      const duct = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.08, 28, 1, true), dark);
      duct.material.side = THREE.DoubleSide;
      duct.rotation.x = Math.PI / 2;
      duct.position.set(sx * 0.36, -0.13, z);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.007, 8, 28), stripe);
      ring.position.y = 0.04; duct.add(ring); ring.rotation.x = Math.PI / 2;
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.09, 0.03), navy);
      strut.position.set(sx * 0.36, -0.08, z);
      boat.add(duct, strut);
      pumps.push(new V3(sx * 0.36, -0.13, z));
    }
  }
  // deck
  const deck = new THREE.Mesh(new RoundedBoxGeometry(0.8, 0.03, 0.56, 3, 0.012), navy);
  deck.position.y = 0.27;
  boat.add(deck);
  const lid = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.02, 0.26, 3, 0.008), phys(0x3b4856, { roughness: 0.4 }));
  lid.position.set(0, 0.297, 0.08);
  boat.add(lid);
  // mast + stereo depth camera
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.045, 0.3, 20), phys(0xc9ced3, { metalness: 0.5, roughness: 0.35 }));
  mast.position.set(0, 0.44, -0.05);
  boat.add(mast);
  const head = new THREE.Group();
  head.position.set(0, 0.61, -0.05);
  const cam = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.07, 0.07, 3, 0.015), phys(0x2b2f35, { roughness: 0.35, metalness: 0.3 }));
  head.add(cam);
  for (const x of [-0.07, 0.07]) {
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.012, 20), glass);
    lens.rotation.x = Math.PI / 2; lens.position.set(x, 0, 0.037); head.add(lens);
  }
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.006, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff5a36 }));
  led.position.set(0, 0.02, 0.037); head.add(led);
  boat.add(head);
  // GNSS antenna for waypoint navigation, and navigation lights
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.08, 12), steel);
  pole.position.set(0.25, 0.325, -0.2);
  const puck = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.02, 28), phys(0xeeeeea, { roughness: 0.4, clearcoat: 0.5 }));
  puck.position.set(0.25, 0.375, -0.2);
  boat.add(pole, puck);
  const navL = (c, x) => { const l = new THREE.Mesh(new THREE.SphereGeometry(0.011, 12, 8), new THREE.MeshBasicMaterial({ color: c })); l.position.set(x, 0.3, 0.26); boat.add(l); return l; };
  const lights = [navL(0xff3b30, 0.38), navL(0x34d058, -0.38)];

  // collection frame between the hulls
  const cage = new THREE.Group();
  const beam = (w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), frame); m.position.set(x, y, z); cage.add(m); };
  for (const x of [-0.2, 0.2]) for (const z of [-0.26, 0.26]) beam(0.02, 0.36, 0.02, x, 0.07, z);
  for (const y of [-0.1, 0.24]) { for (const z of [-0.26, 0.26]) beam(0.42, 0.02, 0.02, 0, y, z); for (const x of [-0.2, 0.2]) beam(0.02, 0.02, 0.54, x, y, 0); }
  for (let i = -2; i <= 2; i++) beam(0.008, 0.008, 0.52, i * 0.08, -0.1, 0);
  const diag = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.6), frame);
  diag.position.set(-0.2, 0.07, 0); diag.rotation.x = Math.atan2(0.34, 0.52); cage.add(diag);
  const diag2 = diag.clone(); diag2.position.x = 0.2; cage.add(diag2);
  boat.add(cage);
  shadowed(boat);

  // water flow through the pumps: streamlines converge into the front of each duct and leave the back as a widening jet, with bubbles
  const streaks = streakTex();
  const fadeIn = fadeTexU(true), fadeOut = fadeTexU(false);
  const lineIn = new THREE.MeshBasicMaterial({ color: 0xe6f6ff, map: fadeIn, alphaMap: streaks, transparent: true, opacity: 0.8, depthWrite: false });
  const lineOut = new THREE.MeshBasicMaterial({ color: 0xe6f6ff, map: fadeOut, alphaMap: streaks, transparent: true, opacity: 0.9, depthWrite: false });
  const plume = new THREE.MeshBasicMaterial({ color: 0xbfe6f5, map: fadeOut, alphaMap: streaks, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide });
  const flows = [];
  const N = 7;
  for (const c of pumps) {
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2 + c.z, ca = Math.cos(a), sa = Math.sin(a);
      const pin = new THREE.CatmullRomCurve3([
        new V3(c.x + ca * 0.11, c.y + sa * 0.08, c.z + 0.34),
        new V3(c.x + ca * 0.06, c.y + sa * 0.05, c.z + 0.16),
        new V3(c.x + ca * 0.03, c.y + sa * 0.03, c.z + 0.04)]);
      const pout = new THREE.CatmullRomCurve3([
        new V3(c.x + ca * 0.03, c.y + sa * 0.03, c.z - 0.04),
        new V3(c.x + Math.cos(a + 0.4) * 0.045, c.y + Math.sin(a + 0.4) * 0.045, c.z - 0.18),
        new V3(c.x + Math.cos(a + 0.8) * 0.075, c.y + Math.sin(a + 0.8) * 0.07, c.z - 0.36)]);
      const tIn = new THREE.Mesh(new THREE.TubeGeometry(pin, 20, 0.0024, 5), lineIn);
      const tOut = new THREE.Mesh(new THREE.TubeGeometry(pout, 20, 0.003, 5), lineOut);
      tIn.renderOrder = tOut.renderOrder = 2;
      boat.add(tIn, tOut);
      flows.push(pin, pout);
    }
    const jg = new THREE.CylinderGeometry(0.045, 0.075, 0.32, 24, 1, true);
    { const uv = jg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, 1 - uv.getY(i), uv.getX(i)); }
    const jet = new THREE.Mesh(jg, plume);
    jet.rotation.x = Math.PI / 2;
    jet.position.set(c.x, c.y, c.z - 0.2);
    jet.renderOrder = 2;
    boat.add(jet);
  }
  const NB = 60;
  const bubbles = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0042, 6, 4), new THREE.MeshBasicMaterial({ color: 0xf2fbff, transparent: true, opacity: 0.85, depthWrite: false }), NB);
  const bubSeed = Array.from({ length: NB }, (_, i) => [flows[(i * 7) % flows.length], Math.random()]);
  bubbles.renderOrder = 3;
  boat.add(bubbles);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new V3(), tmp = new V3();

  // floating litter drifting toward the frame
  const bottle = new THREE.Group();
  const bb = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.1, 6, 16), phys(0x9fd3e6, { roughness: 0.1, transmission: 0.6, thickness: 0.02, transparent: true, opacity: 0.85 }));
  bb.rotation.z = Math.PI / 2;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.02, 12), phys(0x2b7bd6));
  cap.rotation.z = Math.PI / 2; cap.position.x = 0.08;
  bottle.add(bb, cap);
  const can = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.09, 20), phys(0xd7dadd, { metalness: 0.8, roughness: 0.25 }));
  can.rotation.x = Math.PI / 2;
  const canBand = new THREE.Mesh(new THREE.CylinderGeometry(0.0245, 0.0245, 0.04, 20), phys(0xd8322a, { metalness: 0.4, roughness: 0.3 }));
  can.add(canBand);
  g.add(bottle, can);
  const packet = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.06, 6, 4).rotateX(-Math.PI / 2), phys(0xf2c230, { roughness: 0.25, metalness: 0.5, side: THREE.DoubleSide }));
  { const pp = packet.geometry.attributes.position; for (let i = 0; i < pp.count; i++) pp.setY(i, (Math.random() - 0.5) * 0.008); packet.geometry.computeVertexNormals(); }
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.022, 0.07, 20, 1, true), phys(0xf6f6f2, { roughness: 0.6, side: THREE.DoubleSide }));
  cup.rotation.z = Math.PI / 2;
  g.add(packet, cup);
  // already collected: a bag and a bottle floating inside the frame
  const bag = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), phys(0xe9eef2, { roughness: 0.3, transmission: 0.5, thickness: 0.01, transparent: true, opacity: 0.7 }));
  bag.scale.set(1.2, 0.25, 0.9); bag.position.set(0.08, 0, -0.12);
  const kept = bottle.clone(); kept.position.set(-0.1, 0, -0.04); kept.rotation.y = 1.9;
  boat.add(bag, kept);
  // a waypoint buoy
  const buoy = new THREE.Group();
  const bBody = new THREE.Mesh(new THREE.SphereGeometry(0.07, 24, 16), phys(0xef6a3a, { roughness: 0.4, clearcoat: 0.6 }));
  bBody.scale.y = 0.85;
  const bMast = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.16, 10), steel); bMast.position.y = 0.12;
  const bTop = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.04, 16), phys(0xf4f1ea)); bTop.position.y = 0.21;
  const bLed = new THREE.Mesh(new THREE.SphereGeometry(0.008, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffd24a })); bLed.position.y = 0.24;
  buoy.add(bBody, bMast, bTop, bLed);
  shadowed(buoy);
  buoy.position.set(-0.85, 0, -0.55);
  g.add(buoy);

  // water: a soft-edged disc with moving waves
  const wgeo = new THREE.PlaneGeometry(2.6, 2.6, 70, 70);
  wgeo.rotateX(-Math.PI / 2);
  const wmat = new THREE.MeshPhysicalMaterial({ color: 0x1c4a5c, roughness: 0.06, metalness: 0.0, clearcoat: 1, clearcoatRoughness: 0.08, transparent: true, opacity: 0.74, alphaMap: radialTex(), depthWrite: false });
  const water = new THREE.Mesh(wgeo, wmat);
  water.receiveShadow = true;
  water.position.y = -0.02;
  stage.scene.add(water);
  stage.ground.position.y = -0.5; stage.ground.material.opacity = 0;
  const wpos = wgeo.attributes.position;
  const base = Float32Array.from(wpos.array);
  const waveY = (x, z, t) => Math.sin(x * 4.2 + t * 1.4) * 0.012 + Math.sin(z * 3.1 - t * 1.1) * 0.01 + Math.sin((x + z) * 7 + t * 2.3) * 0.004;

  stage.onUpdate((dt, t) => {
    for (let i = 0; i < wpos.count; i++) wpos.array[i * 3 + 1] = waveY(base[i * 3], base[i * 3 + 2], t);
    wpos.needsUpdate = true;
    wgeo.computeVertexNormals();
    boat.position.y = waveY(0, 0, t) * 0.8;
    boat.rotation.z = Math.sin(t * 1.3) * 0.025;
    boat.rotation.x = Math.sin(t * 1.0 + 1) * 0.02;
    head.rotation.y = Math.sin(t * 0.6) * 0.5;
    led.visible = Math.floor(t * 2) % 2 === 0;
    streaks.offset.x = -t * 1.6;
    lights.forEach((l, i) => { l.visible = Math.floor(t * 1.5 + i * 0.5) % 2 === 0; });
    bLed.visible = Math.floor(t * 1.2) % 3 === 0;
    buoy.position.y = waveY(-0.85, -0.55, t) - 0.01; buoy.rotation.z = Math.sin(t * 1.4) * 0.12; buoy.rotation.x = Math.sin(t * 1.1) * 0.08;
    const wl = -0.02 - boat.position.y;
    bag.position.y = wl + 0.004 + Math.sin(t * 1.7) * 0.003; kept.position.y = wl + Math.sin(t * 1.3 + 1) * 0.003;
    for (let i = 0; i < NB; i++) {
      const [curve, ph] = bubSeed[i], f = (t * 0.55 + ph) % 1;
      curve.getPoint(f, tmp);
      S.setScalar(0.6 + f * 0.8); M.compose(tmp, Q, S); bubbles.setMatrixAt(i, M);
    }
    bubbles.instanceMatrix.needsUpdate = true;
    // litter loops from in front of the bow into the frame
    const k = (t * 0.07) % 1;
    bottle.position.set(-0.05, waveY(-0.05, 0.9 - k * 0.9, t) + 0.0, 0.9 - k * 0.9);
    bottle.rotation.y = 0.6 + Math.sin(t) * 0.2;
    const k2 = (t * 0.07 + 0.5) % 1;
    can.position.set(0.08, waveY(0.08, 0.9 - k2 * 0.9, t) + 0.005, 0.9 - k2 * 0.9);
    can.rotation.z = t * 0.3;
    const k3 = (t * 0.07 + 0.25) % 1;
    packet.position.set(-0.3, waveY(-0.3, 0.95 - k3 * 0.9, t) + 0.002, 0.95 - k3 * 0.9);
    packet.rotation.y = t * 0.2; packet.rotation.z = Math.sin(t * 1.5) * 0.1;
    const k4 = (t * 0.07 + 0.75) % 1;
    cup.position.set(0.28, waveY(0.28, 0.95 - k4 * 0.9, t) + 0.01, 0.95 - k4 * 0.9);
    cup.rotation.y = 0.8 + t * 0.15;
  });
}

function streakTex() {
  const c = document.createElement("canvas"); c.width = 256; c.height = 32;
  const x = c.getContext("2d");
  x.fillStyle = "#555"; x.fillRect(0, 0, 256, 32);
  for (let i = 0; i < 70; i++) { x.fillStyle = Math.random() < 0.5 ? "#fff" : "#999"; x.fillRect(Math.random() * 256, Math.random() * 32, 12 + Math.random() * 40, 2 + Math.random() * 3); }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 1);
  return t;
}

function fadeTexU(rising) {
  const c = document.createElement("canvas"); c.width = 64; c.height = 1;
  const x = c.getContext("2d");
  const gr = x.createLinearGradient(0, 0, 64, 0);
  gr.addColorStop(0, rising ? "rgba(255,255,255,0)" : "#fff"); gr.addColorStop(rising ? 0.7 : 0.3, "#fff"); gr.addColorStop(1, rising ? "#fff" : "rgba(255,255,255,0)");
  x.fillStyle = gr; x.fillRect(0, 0, 64, 1);
  return new THREE.CanvasTexture(c);
}

function radialTex() {
  const c = document.createElement("canvas"); c.width = c.height = 256;
  const x = c.getContext("2d");
  const gr = x.createRadialGradient(128, 128, 30, 128, 128, 128);
  gr.addColorStop(0, "#fff"); gr.addColorStop(0.55, "#ddd"); gr.addColorStop(1, "#000");
  x.fillStyle = gr; x.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

/* ================= Voltmeter PCB: AT89S51 + ADC0804 + two 7-segment displays ================= */
export async function pcb(stage) {
  const g = new THREE.Group();
  stage.pivot.add(g);
  const W = 1.0, D = 0.72, T = 0.016;
  const board = new THREE.Mesh(new RoundedBoxGeometry(W, T, D, 3, 0.012), [
    phys(0x125c36), phys(0x125c36), new THREE.MeshPhysicalMaterial({ map: boardTex(), roughness: 0.45, clearcoat: 0.6, clearcoatRoughness: 0.3 }), phys(0x125c36), phys(0x125c36), phys(0x125c36),
  ]);
  board.position.y = 0.06;
  // RoundedBoxGeometry has groups per face: +x,-x,+y,-y,+z,-z
  g.add(board);
  const top = 0.06 + T / 2;
  // standoffs
  for (const x of [-0.45, 0.45]) for (const z of [-0.31, 0.31]) {
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.052, 6), phys(0xc8a456, { metalness: 0.8, roughness: 0.3 }));
    s.position.set(x, 0.026, z); g.add(s);
  }
  const black = phys(0x16181b, { roughness: 0.5 });
  const silver = phys(0xcfd3d6, { metalness: 0.9, roughness: 0.25 });
  const box = (w, h, d, m, x, z, y = 0) => { const o = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * 0.15), m); o.position.set(x, top + h / 2 + y, z); g.add(o); return o; };

  // AT89S51 in a PLCC-44 socket
  box(0.21, 0.025, 0.21, phys(0xe2d6bd, { roughness: 0.7 }), -0.12, 0.02);
  const mcu = box(0.17, 0.03, 0.17, black, -0.12, 0.02, 0.02);
  mcu.material = new THREE.MeshPhysicalMaterial({ map: chipTex("ATMEL", "AT89S51", "24JU"), roughness: 0.5 });
  // ADC0804, DIP-20
  const adc = box(0.27, 0.035, 0.075, black, -0.15, -0.24, 0.012);
  adc.material = [black, black, new THREE.MeshPhysicalMaterial({ map: chipTex("", "ADC0804", "LCN", true), roughness: 0.5 }), black, black, black];
  for (let i = 0; i < 10; i++) for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.03, 0.01), silver);
    leg.position.set(-0.27 + i * 0.026 + 0.0, top + 0.012, -0.24 + s * 0.045); g.add(leg);
  }
  // two seven-segment displays (live reading)
  const seg = segTex();
  const disp = [0.2, 0.34].map((x, i) => {
    const b = box(0.13, 0.07, 0.18, phys(0xeeeeee, { roughness: 0.6 }), x, -0.02);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.17), new THREE.MeshBasicMaterial({ map: seg.textures[i], toneMapped: false }));
    face.rotation.x = -Math.PI / 2; face.position.set(x, top + 0.0705, -0.02); g.add(face);
    return b;
  });
  // resistors
  const resMat = new THREE.MeshPhysicalMaterial({ map: resTex(), roughness: 0.5 });
  for (let i = 0; i < 8; i++) {
    const r = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.045, 4, 12), resMat);
    r.rotation.z = Math.PI / 2; r.position.set(0.15 + (i % 4) * 0.075, top + 0.016, 0.17 + Math.floor(i / 4) * 0.07);
    g.add(r);
    for (const s of [-1, 1]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.002, 0.03), silver); l.position.set(r.position.x + s * 0.034, top + 0.008, r.position.z); g.add(l); }
  }
  // transistors (TO-92)
  for (const x of [0.17, 0.3]) {
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.05, 20, 1, false, 0, Math.PI), black);
    tr.position.set(x, top + 0.045, -0.22); tr.rotation.y = Math.PI / 2; g.add(tr);
    for (let k = -1; k <= 1; k++) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.025, 0.004), silver); l.position.set(x + k * 0.012, top + 0.012, -0.22); g.add(l); }
  }
  // electrolytic capacitor
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.09, 24), phys(0x24418c, { roughness: 0.4, clearcoat: 0.5 }));
  cap.position.set(-0.4, top + 0.045, -0.22); g.add(cap);
  const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.0295, 0.0295, 0.002, 24), silver);
  capTop.position.set(-0.4, top + 0.091, -0.22); g.add(capTop);
  // trimmer pot + reset button
  box(0.06, 0.04, 0.06, phys(0x2b5fd9, { roughness: 0.4 }), -0.4, 0.06);
  const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.012, 20), phys(0xf2f2f2));
  knob.position.set(-0.4, top + 0.046, 0.06); g.add(knob);
  box(0.06, 0.02, 0.06, black, -0.4, 0.22);
  const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.02, 20), phys(0xef6a3a, { roughness: 0.4 }));
  btn.position.set(-0.4, top + 0.03, 0.22); g.add(btn);
  // header pins
  box(0.2, 0.025, 0.026, black, 0.0, 0.31);
  for (let i = 0; i < 8; i++) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.06, 0.006), phys(0xd8b14a, { metalness: 0.9, roughness: 0.2 })); p.position.set(-0.088 + i * 0.025, top + 0.04, 0.31); g.add(p); }
  // power LED
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.012, 12, 10), new THREE.MeshBasicMaterial({ color: 0x40ff7a, toneMapped: false }));
  led.position.set(0.44, top + 0.012, 0.31); g.add(led);
  shadowed(g);
  g.rotation.y = -0.35;

  // the reading sweeps up and down like a probe on a pot
  stage.onUpdate((dt, t) => {
    const v = 2.5 + 2.45 * Math.sin(t * 0.5);
    seg.show(v);
    knob.rotation.y = Math.sin(t * 0.5) * 2.2;
    led.material.color.setHex(Math.floor(t * 1.5) % 2 ? 0x40ff7a : 0x1d7a3b);
  });
}

function boardTex() {
  const c = document.createElement("canvas"); c.width = 1024; c.height = 738;
  const x = c.getContext("2d");
  x.fillStyle = "#14663b"; x.fillRect(0, 0, c.width, c.height);
  // copper traces under the mask
  x.strokeStyle = "#1f8a4f"; x.lineWidth = 5; x.lineCap = "round";
  const rnd = (a, b) => a + Math.random() * (b - a);
  let seed = 7; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 46; i++) {
    let px = 120 + r() * 800, py = 60 + r() * 620;
    x.beginPath(); x.moveTo(px, py);
    for (let k = 0; k < 3; k++) { if (k % 2) px = 80 + r() * 860; else py = 60 + r() * 620; x.lineTo(px, py); }
    x.stroke();
  }
  // pads
  x.fillStyle = "#d9b558";
  for (let i = 0; i < 120; i++) { x.beginPath(); x.arc(60 + r() * 900, 50 + r() * 640, 5, 0, 7); x.fill(); }
  // mounting holes
  [[50, 50], [974, 50], [50, 688], [974, 688]].forEach(([a, b]) => { x.fillStyle = "#d9b558"; x.beginPath(); x.arc(a, b, 26, 0, 7); x.fill(); x.fillStyle = "#0a2416"; x.beginPath(); x.arc(a, b, 14, 0, 7); x.fill(); });
  // silkscreen
  x.fillStyle = "#f1f1ea"; x.font = "600 26px 'JetBrains Mono', monospace";
  x.fillText("0-5V DIGITAL VOLTMETER  v1.0", 300, 712);
  x.font = "500 18px 'JetBrains Mono', monospace";
  [["U1", 260, 250], ["U5", 120, 470], ["SEG1", 640, 300], ["SEG2", 780, 300], ["Q1", 640, 560], ["Q2", 770, 560], ["C1", 70, 580], ["RV1", 60, 320], ["SW1", 60, 470], ["J1", 420, 660], ["R1-R8", 760, 470]].forEach(([s, a, b]) => x.fillText(s, a, b));
  x.strokeStyle = "#f1f1ea"; x.lineWidth = 2; x.strokeRect(232, 270, 190, 190);
  x.font = "500 15px 'JetBrains Mono', monospace"; x.fillText("MAYNOOTH · EE PBL · 2024", 680, 60);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

function chipTex(a, b, c3, dip) {
  const c = document.createElement("canvas"); c.width = dip ? 512 : 256; c.height = dip ? 144 : 256;
  const x = c.getContext("2d");
  x.fillStyle = "#17191c"; x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = "#8d9196"; x.font = `600 ${dip ? 30 : 26}px 'JetBrains Mono', monospace`; x.textAlign = "center";
  if (a) x.fillText(a, c.width / 2, c.height * 0.32);
  x.fillText(b, c.width / 2, c.height * (dip ? 0.5 : 0.52));
  x.font = `500 ${dip ? 22 : 18}px 'JetBrains Mono', monospace`; x.fillText(c3, c.width / 2, c.height * (dip ? 0.78 : 0.7));
  x.fillStyle = "#2a2d31"; x.beginPath(); x.arc(dip ? 24 : 30, dip ? c.height / 2 : 30, dip ? 12 : 10, 0, 7); x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function resTex() {
  const c = document.createElement("canvas"); c.width = 128; c.height = 32;
  const x = c.getContext("2d");
  x.fillStyle = "#d9c49a"; x.fillRect(0, 0, 128, 32);
  [["#6b3d1f", 34], ["#111", 50], ["#e8a33a", 66], ["#c9a24a", 92]].forEach(([col, px]) => { x.fillStyle = col; x.fillRect(px, 0, 8, 32); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function segTex() {
  // segments a..g for digits; draws "4." and "9" style readings across two displays
  const D = { 0: "abcdef", 1: "bc", 2: "abdeg", 3: "abcdg", 4: "bcfg", 5: "acdfg", 6: "acdefg", 7: "abc", 8: "abcdefg", 9: "abcdfg" };
  const make = () => { const c = document.createElement("canvas"); c.width = 128; c.height = 180; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return { c, x: c.getContext("2d"), t }; };
  const cs = [make(), make()];
  const S = { a: [30, 18, 66, 12], d: [30, 150, 66, 12], g: [30, 84, 66, 12], f: [18, 28, 12, 54], b: [96, 28, 12, 54], e: [18, 96, 12, 54], c: [96, 96, 12, 54] };
  function draw(k, digit, dot) {
    const { x, t } = cs[k];
    x.fillStyle = "#1a1416"; x.fillRect(0, 0, 128, 180);
    for (const [s, r] of Object.entries(S)) {
      const on = D[digit].includes(s);
      x.fillStyle = on ? "#ff3b2f" : "#3a2224";
      x.shadowColor = "#ff3b2f"; x.shadowBlur = on ? 14 : 0;
      x.fillRect(r[0], r[1], r[2], r[3]);
    }
    x.shadowBlur = dot ? 12 : 0; x.fillStyle = dot ? "#ff3b2f" : "#3a2224";
    x.beginPath(); x.arc(114, 160, 7, 0, 7); x.fill();
    x.shadowBlur = 0;
    t.needsUpdate = true;
  }
  let last = "";
  return {
    textures: cs.map(c => c.t),
    show(v) {
      const s = Math.min(9.9, Math.max(0, v)).toFixed(1);
      if (s === last) return; last = s;
      draw(0, +s[0], true); draw(1, +s[2], false);
    },
  };
}
