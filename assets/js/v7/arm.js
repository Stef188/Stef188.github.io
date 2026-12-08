// Builds an SO-101 arm from the converted URDF (json + bin): real link meshes, real joint frames.
import * as THREE from "../../vendor/three/three.module.js";

export async function loadArm(base, name, materials) {
  const meta = await (await fetch(`${base}/${name}.json`)).json();
  const buf = await (await fetch(`${base}/${meta.bin}`)).arrayBuffer();

  // Link meshes
  const linkObj = {};
  for (const [link, parts] of Object.entries(meta.links)) {
    const g = new THREE.Group();
    g.name = link;
    for (const p of parts) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(buf, p.pos, p.verts * 3), 3));
      // int8 normals stored padded to 4 bytes per vertex
      const nb = new THREE.InterleavedBuffer(new Int8Array(buf, p.nrm, p.verts * 4), 4);
      geo.setAttribute("normal", new THREE.InterleavedBufferAttribute(nb, 3, 0, true));
      geo.setIndex(new THREE.BufferAttribute(p.idx32 ? new Uint32Array(buf, p.idx, p.tris * 3) : new Uint16Array(buf, p.idx, p.tris * 3), 1));
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, materials[p.kind] || materials.printed);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.kind = p.kind;
      g.add(mesh);
    }
    linkObj[link] = g;
  }

  // Joint frames: parent link -> origin(xyz, rpy) -> rotor (rotates about axis) -> child link
  const joints = {};
  const hasParent = new Set();
  for (const j of meta.joints) {
    const frame = new THREE.Object3D();
    frame.position.fromArray(j.xyz);
    frame.quaternion.setFromEuler(new THREE.Euler(j.rpy[0], j.rpy[1], j.rpy[2], "ZYX"));
    const rotor = new THREE.Object3D();
    frame.add(rotor);
    rotor.add(linkObj[j.child]);
    linkObj[j.parent].add(frame);
    hasParent.add(j.child);
    if (j.type === "revolute") {
      joints[j.name] = { rotor, axis: new THREE.Vector3().fromArray(j.axis).normalize(), lower: j.lower, upper: j.upper, q: 0 };
    }
    if (j.child.endsWith("frame_link")) joints["_" + j.child] = { rotor };
  }
  const rootLink = Object.keys(linkObj).find(k => !hasParent.has(k));

  // URDF is z-up; three.js is y-up.
  const root = new THREE.Group();
  const zup = new THREE.Group();
  zup.rotation.x = -Math.PI / 2;
  zup.add(linkObj[rootLink]);
  root.add(zup);
  root.name = name;

  function set(name, q) {
    const j = joints[name];
    if (!j) return;
    j.q = Math.min(Math.max(q, j.lower), j.upper);
    j.rotor.quaternion.setFromAxisAngle(j.axis, j.q);
  }
  return { root, joints, set, links: linkObj };
}
