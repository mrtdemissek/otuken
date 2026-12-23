// Ötüken - the fish shoal on the water (view only; reads the shoal's amount, changes nothing).
// (owner 2026-12-23: "su görüntüsü ve balık mekaniği elden geçirilmeli") a pale shallow patch with dark fish circling
// in it, ripple rings, now and then a fish that jumps, gulls over a rich shoal; fewer fish as the shoal is fished out.
// Every mesh has its own parent group: entities.js batches the meshes and hides one by its parent's `visible`.
import * as THREE from 'three';

const PI = Math.PI, TAU = PI * 2;

function geo(P, C) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  if (C) g.setAttribute('color', new THREE.Float32BufferAttribute(C, 4));
  g.computeVertexNormals(); g.computeBoundingSphere();
  return g;
}

// a soft round patch, clear at the rim (vertex alpha)
const PATCH = (() => {
  const P = [], C = [], n = 14;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, b = ((i + 1) / n) * TAU;
    P.push(0, 0, 0, Math.cos(b), 0, Math.sin(b), Math.cos(a), 0, Math.sin(a));
    C.push(1, 1, 1, 0.42, 1, 1, 1, 0, 1, 1, 1, 0);
  }
  return geo(P, C);
})();

// a flat fish seen from above, head toward +z, about 1 long
const SHAPE = (() => {
  const at = [[0, 0.5], [0.13, 0.3], [0.17, 0.08], [0.11, -0.15], [0.03, -0.3], [0.17, -0.5], [0, -0.42], [-0.17, -0.5], [-0.03, -0.3], [-0.11, -0.15], [-0.17, 0.08], [-0.13, 0.3]];
  const P = [], V = at.map(([x, z]) => new THREE.Vector2(x, z));
  for (const tri of THREE.ShapeUtils.triangulateShape(V, [])) {
    const [a, b, c] = tri.map((i) => at[i]);
    const up = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]) > 0;
    for (const v of up ? [a, b, c] : [a, c, b]) P.push(v[0], 0, v[1]);
  }
  return geo(P);
})();

// the leaping fish: a six-sided spindle with a forked tail, one piece
const BODY = (() => {
  const P = [], tri = (a, b, c) => P.push(...a, ...b, ...c);
  const ring = (z, w, h) => Array.from({ length: 6 }, (_, i) => [Math.cos((i / 6) * TAU) * w, Math.sin((i / 6) * TAU) * h, z]);
  const rings = [ring(0.14, 0.045, 0.07), ring(-0.02, 0.065, 0.1), ring(-0.17, 0.02, 0.035)], nose = [0, 0, 0.27], tail = [0, 0, -0.2];
  for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6;
    tri(nose, rings[0][i], rings[0][j]);
    for (let r = 0; r < 2; r++) { tri(rings[r][i], rings[r + 1][i], rings[r + 1][j]); tri(rings[r][i], rings[r + 1][j], rings[r][j]); }
    tri(tail, rings[2][j], rings[2][i]);
  }
  tri([0, 0, -0.17], [0, 0.11, -0.31], [0, 0, -0.25]); tri([0, 0, -0.17], [0, 0, -0.25], [0, -0.11, -0.31]);
  return geo(P);
})();

// one half of a gull (+x): a wing with a dark tip and half of the body; the other half is the same mesh mirrored
const WING = (() => {
  const P = [], C = [], w = [1, 1, 1, 1], d = [0.3, 0.32, 0.36, 1], tri = (a, b, c, ca, cb, cc) => { P.push(...a, ...b, ...c); C.push(...ca, ...cb, ...cc); };
  const nose = [0, 0, 0.17], tail = [0, 0, -0.18], side = [0.055, 0, 0];
  tri(nose, side, tail, w, w, w);
  tri([0.03, 0, 0.07], [0.27, 0.03, 0.07], [0.25, 0.03, -0.05], w, w, w);
  tri([0.03, 0, 0.07], [0.25, 0.03, -0.05], [0.03, 0, -0.05], w, w, w);
  tri([0.27, 0.03, 0.07], [0.5, 0, -0.08], [0.25, 0.03, -0.05], w, d, w);
  return geo(P, C);
})();

const flat = (o) => new THREE.MeshBasicMaterial(Object.assign({ transparent: true, depthWrite: false }, o));
const PATCH_M = flat({ color: 0x8fe6dc, vertexColors: true });
const SHAPE_M = flat({ color: 0x05202c, opacity: 0.82 });
const RING_M = flat({ color: 0xeafaff, opacity: 0.3 });
const RING = new THREE.RingGeometry(0.462, 0.5, 20).rotateX(-PI / 2);
const BODY_M = new THREE.MeshLambertMaterial({ color: 0xc4d6de, emissive: 0x25343c, side: THREE.DoubleSide });
// (unlit: the mirrored half would be lit from below)
const WING_M = new THREE.MeshBasicMaterial({ color: 0xe9e6dc, vertexColors: true, side: THREE.DoubleSide });

export const FISH_MATERIALS = [PATCH_M, SHAPE_M, RING_M, BODY_M, WING_M];

// a mesh in a group of its own, drawn after the water (renderOrder 2; the water is 1 and would paint over it)
function item(parent, g, m, order = 2) {
  const o = new THREE.Group(), mesh = new THREE.Mesh(g, m);
  mesh.renderOrder = order; mesh.castShadow = false; mesh.receiveShadow = false;
  o.add(mesh); parent.add(o);
  return o;
}

export function makeFish(e) {
  const root = new THREE.Group(), g = new THREE.Group(); root.add(g);
  const patch = item(g, PATCH, PATCH_M); patch.scale.setScalar(1.35); patch.position.y = 0.005;
  const rings = [], swim = [], jump = [], gulls = [];
  for (let i = 0; i < 4; i++) rings.push(item(g, RING, RING_M, 3));
  for (let i = 0; i < 9; i++) {
    const f = item(g, SHAPE, SHAPE_M);
    f.userData = { r: 0.3 + ((i * 5) % 9) * 0.085, ph: i * 2.4 + e.id * 0.37, w: (0.55 + (i % 3) * 0.13) * (e.id & 1 ? 1 : -1), s: 0.58 + (i % 4) * 0.07 };
    swim.push(f);
  }
  for (let i = 0; i < 2; i++) {
    const f = item(g, BODY, BODY_M, 3); f.visible = false;
    f.userData = { per: 3.4 + i * 1.3 + (e.id % 5) * 0.23, ph: i * 1.7 + e.id * 0.61, a: i * 2.6 + e.id };
    jump.push(f);
  }
  for (let i = 0; i < 2; i++) {
    const b = new THREE.Group(); g.add(b); b.visible = false;
    const wings = [item(b, WING, WING_M, 3), item(b, WING, WING_M, 3)];
    wings[1].children[0].scale.x = -1;
    b.userData = { wings, ph: i * PI + e.id, r: 1.1 + i * 0.4, h: 1.65 + i * 0.3 };
    gulls.push(b);
  }
  root.userData = { g, patch, rings, swim, jump, gulls, rich: e.id % 3 === 0, fishShoal: true };
  return root;
}

export function seaAnimFish(v, t) {
  const U = v.root.userData; if (!U.fishShoal) return;
  const e = v.e, max = (e && (e.maxAmount || e.amount)) || 1, frac = e ? Math.min(1, Math.max(0, (e.amount || 0) / max)) : 1;
  v.root.position.y = 0.02;
  U.patch.scale.setScalar(0.85 + 0.55 * frac);
  const n = Math.max(2, Math.ceil(U.swim.length * frac));
  for (let i = 0; i < U.swim.length; i++) {
    const f = U.swim[i], d = f.userData;
    f.visible = i < n;
    if (i >= n) continue;
    // round and round, the circle breathing in and out, the tail beating
    const a = t * d.w + d.ph, r = d.r * (1 + 0.16 * Math.sin(t * 0.7 + d.ph * 3));
    f.position.set(Math.cos(a) * r, 0.012 + (i % 3) * 0.002, Math.sin(a) * r);
    f.rotation.y = -a + (d.w > 0 ? 0 : PI) + Math.sin(t * 9 + d.ph * 5) * 0.14;
    f.scale.setScalar(d.s);
  }
  // two slow rings from the middle, two more where the jumpers leave and hit the water
  for (let i = 0; i < 2; i++) {
    const k = (t * 0.28 + i * 0.5 + U.jump[0].userData.ph) % 1, s = 0.5 + k * 2.1, ring = U.rings[i];
    ring.visible = k < 0.72; ring.scale.set(s, 1, s); ring.position.set(0, 0.02, 0);
  }
  for (let i = 0; i < U.jump.length; i++) {
    const f = U.jump[i], d = f.userData, ring = U.rings[2 + i];
    const c = (t + d.ph) / d.per, turn = Math.floor(c), q = (c - turn) * d.per / 0.85;   // a leap takes 0.85 s
    const live = i === 0 || frac > 0.45;
    const a = d.a + turn * 2.3, r = 0.35 + 0.35 * ((turn * 0.618) % 1), x = Math.cos(a) * r, z = Math.sin(a) * r;
    const dx = -Math.sin(a), dz = Math.cos(a);
    f.visible = live && q < 1;
    if (f.visible) {
      f.position.set(x + dx * (q - 0.5) * 0.7, Math.sin(q * PI) * 0.55 - 0.04, z + dz * (q - 0.5) * 0.7);
      f.rotation.set(-Math.atan(Math.cos(q * PI) * 2.3), Math.atan2(dx, dz), 0, 'YXZ');
      f.scale.setScalar(1.05);
    }
    // the splash ring: at the take-off, then again where it lands
    const land = q > 1, k = land ? (q - 1) * 1.4 : q * 1.4;
    ring.visible = live && k < 1;
    if (ring.visible) {
      const s = 0.25 + k * 0.85, side = land ? 0.35 : -0.35;
      ring.position.set(x + dx * side, 0.022, z + dz * side); ring.scale.set(s, 1, s);
    }
  }
  const birds = U.rich && frac > 0.55 ? (frac > 0.85 ? 2 : 1) : 0;
  for (let i = 0; i < U.gulls.length; i++) {
    const b = U.gulls[i], d = b.userData;
    b.visible = i < birds;
    for (const w of d.wings) w.visible = i < birds;
    if (i >= birds) continue;
    const a = t * 0.55 + d.ph, flap = Math.sin(t * 5.5 + d.ph * 2) * Math.max(0, Math.sin(t * 0.9 + d.ph)) * 0.6 + 0.12;
    b.position.set(Math.cos(a) * d.r, d.h + Math.sin(t * 0.8 + d.ph) * 0.15, Math.sin(a) * d.r);
    b.rotation.set(0, -a, 0.18);   // (flying along the circle, leaning into it)
    d.wings[0].rotation.z = flap; d.wings[1].rotation.z = -flap;
  }
}
