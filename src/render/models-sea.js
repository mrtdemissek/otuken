// Ötüken - models for the sea / pasture content: dock, pasture, fish shoal and the ships
// (fishboat, transport, galley, galleon, ironclad).
// Builders follow entities.js conventions: buildings add meshes to c.body / c.roof (baked later),
// animated parts go to c.live (left unbaked, attached to the root as userData.live).
import * as THREE from 'three';
import { loadSea, hasSea, addSeaModel, seaHeight } from './glb-models.js';

const PI = Math.PI;
const G = {
  box: new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0),
  cyl: new THREE.CylinderGeometry(.5, .5, 1, 10).translate(0, .5, 0),
  cone: new THREE.ConeGeometry(.5, 1, 10).translate(0, .5, 0),
  sph: new THREE.SphereGeometry(.5, 10, 8),
  wheel: new THREE.CylinderGeometry(.5, .5, 1, 12).rotateZ(PI / 2),
  ring: new THREE.RingGeometry(.36, .5, 20).rotateX(-PI / 2),
  tri: (() => { // thin triangular sail, base along z at y=0, apex up at z=0 (local +x thickness)
    const g = new THREE.BufferGeometry();
    const p = [0, 0, -.5, 0, 0, .5, 0, 1, -.5, 0, 1, -.5, 0, 0, .5, 0, 0, -.5, 0, 1, -.5, 0, 0, .5, 0, 0, -.5];
    g.setAttribute('position', new THREE.Float32BufferAttribute(p.slice(0, 18), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(12), 2));
    g.computeVertexNormals(); return g;
  })(),
};
const MC = new Map();
function mat(hex, rough = .85, metal = 0, emissive = 0) {
  const k = 's' + hex + '|' + rough + '|' + metal + '|' + emissive;
  let m = MC.get(k);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal });
    if (emissive) { m.emissive.setHex(emissive); m.emissiveIntensity = 1; }
    MC.set(k, m);
  }
  return m;
}
const M = {
  wood: mat(0x8a6238, .85), dwood: mat(0x4f3620, .9), lwood: mat(0xb08a55, .8), log: mat(0x6e4c2c, .95),
  stone: mat(0x9a968c, .95), dstone: mat(0x6e6b66, .95), brick: mat(0x9a4c3a, .88), plaster: mat(0xe6dcc3, .9),
  steel: mat(0xb4bac2, .35, .85), iron: mat(0x3a3d42, .45, .8), black: mat(0x1c1c1e, .6, .3), gravel: mat(0x7c776e, 1),
  canvas: mat(0xe8e0c8, .95), net: mat(0x5a5040, 1), skin: mat(0xe0b08a, .8), fish: mat(0xc8d2dc, .3, .6),
  wool: mat(0xf0ece0, 1), shead: mat(0x2a2522, .9), hay: mat(0xd9bf62, 1), water: mat(0x3f6f9f, .3),
  thatch: mat(0xc9a84e, 1), white: mat(0xf2efe6, .8), red: mat(0xc0392b, .8), roofm: mat(0x4a5560, .4, .75),
  gold: mat(0xffc62e, .25, 1), glass: mat(0x2a3440, .3, .2, 0x332200), rust: mat(0x6a4a3a, .8, .4),
};
const FOAM = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .45, depthWrite: false });
const RIPPLE = new THREE.MeshBasicMaterial({ color: 0xf4fbff, transparent: true, opacity: .85, depthWrite: false });
// (owner 2026-11-25: fish easier to see) dark backs of the shoal just under the surface, always shown
const SHOAL = new THREE.MeshBasicMaterial({ color: 0xd8eef4, transparent: true, opacity: .8, depthWrite: false });

function mk(geo, p, m, sx, sy, sz, x, y, z) {
  const o = new THREE.Mesh(geo, m);
  o.scale.set(sx, sy, sz); o.position.set(x, y, z);
  o.castShadow = true; o.receiveShadow = true;
  p.add(o); return o;
}
const bx = (p, m, w, h, d, x, y, z) => mk(G.box, p, m, w, h, d, x, y, z);
const cy = (p, m, r, h, x, y, z) => mk(G.cyl, p, m, r * 2, h, r * 2, x, y, z);
const cn = (p, m, r, h, x, y, z) => mk(G.cone, p, m, r * 2, h, r * 2, x, y, z);
const sp = (p, m, r, x, y, z) => mk(G.sph, p, m, r * 2, r * 2, r * 2, x, y, z);
function piv(p, x, y, z) { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; }
// cylinder lying along z
function cyz(p, m, r, len, x, y, z) { const o = mk(G.cyl, p, m, r * 2, len, r * 2, x, y, z - len / 2); o.rotation.x = PI / 2; o.position.set(x, y, z - len / 2); return o; }
function cyzC(p, m, r, len, x, y, z) { // centred on z
  const g = piv(p, x, y, z - len / 2); const o = mk(G.cyl, g, m, r * 2, len, r * 2, 0, 0, 0); g.rotation.x = PI / 2; return o;
}

// ---------- direction helpers ----------
// bit i of a link mask: 1=-z 2=+x 4=+z 8=-x (same as walls)
export const SEA_DIR = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const DIR_ROT = [PI, PI / 2, 0, -PI / 2]; // rotation.y that turns local +z into SEA_DIR[i]
const isWaterT = (t) => t === 3 || t === 4;
// which side (0..3, see SEA_DIR) of a footprint faces the water most
export function dockWaterDir(map, tx, tz, size) {
  try {
    const N = map.size, T = map.tiles, s = size || 3, c = (s - 1) / 2;
    const sc = [0, 0, 0, 0];
    for (let j = -2; j <= s + 1; j++) for (let i = -2; i <= s + 1; i++) {
      const x = tx + i, z = tz + j; if (x < 0 || z < 0 || x >= N || z >= N) continue;
      if (!isWaterT(T[z * N + x])) continue;
      const ox = i - c, oz = j - c;
      for (let d = 0; d < 4; d++) sc[d] += ox * SEA_DIR[d][0] + oz * SEA_DIR[d][1];
    }
    let best = 2, bv = -1e9;
    for (let d = 0; d < 4; d++) if (sc[d] > bv) { bv = sc[d]; best = d; }
    return bv > 0 ? best : 2;
  } catch (err) { return 2; }
}
function maskDir(mask) { const m = mask & 15; for (let d = 0; d < 4; d++) if (m === 1 << d) return d; return 2; }
// height the dock model stands at: the ground under its land platform (the half away from the water), never below
// the water surface (y 0) - the footprint's centre often lies on the waterline or in the water and sank the deck -
// and capped so a dock on a high bank still reaches down to the water with its piles
export function dockY(map, x, z, tx, tz, size) {
  try {
    const s = size || 3, d = SEA_DIR[dockWaterDir(map, tx, tz, s)];
    const h = map.heightAt(x - d[0] * s * .3, z - d[1] * s * .3);
    return Math.max(.06, Math.min(.6, h));
  } catch (err) { return .06; }
}

// link mask of the dock: its water side
export function seaMask(view, e) {
  try { const map = view.game.map; return e.type === 'dock' ? 1 << dockWaterDir(map, e.tx, e.tz, e.size || 3) : 0; } catch (err) { return 0; }
}

// ---------- buildings ----------
function hut(p, wm, rm, w, h, d, x, z) {
  bx(p, wm, w, h, d, x, 0, z);
  const r = mk(G.cone, p, rm, w * 1.25, h * .7, d * 1.25, x, h, z); r.rotation.y = PI / 4; r.geometry = r.geometry; // pyramid-ish cone
  return r;
}
function fishRack(p, x, z) {
  for (const s of [-.3, .3]) cy(p, M.dwood, .03, .6, x + s, 0, z);
  bx(p, M.dwood, .7, .03, .03, x, .58, z);
  for (let i = 0; i < 4; i++) bx(p, M.fish, .05, .16, .03, x - .22 + i * .15, .4, z);
}
function crane(p, m, x, z, h, boomL, rot) {
  const g = piv(p, x, 0, z); g.rotation.y = rot || 0;
  bx(g, m, .14, h, .14, 0, 0, 0);
  const b = bx(g, m, .08, .08, boomL, 0, h - .1, boomL / 2 - .1); b.rotation.x = -.15;
  bx(g, M.black, .015, h * .5, .015, 0, h * .45, boomL - .2);
  bx(g, M.wood, .14, .1, .14, 0, h * .42, boomL - .2);
}
const SEA_BUILD = {
  dock(c) {
    c.noSlab = true;
    const e = c.era, dir = maskDir(c.mask), P = c.P;
    const g = piv(c.body, 0, 0, 0), gr = piv(c.roof, 0, 0, 0);
    g.rotation.y = gr.rotation.y = DIR_ROT[dir];
    const plank = e === 0 ? M.log : e === 4 ? M.dwood : M.wood;
    // land platform (back half), pier toward +z into the water
    if (e >= 2) { bx(g, e === 4 ? M.dstone : M.stone, 2.9, .5, 1.5, 0, -.38, -.75); bx(g, M.dstone, 2.95, .06, .1, 0, .1, 0); }
    else bx(g, plank, 2.8, .1, 1.3, 0, .02, -.8);
    bx(g, plank, 1.0, .08, 2.4, .5, .1, .9);
    if (e === 0) for (let i = 0; i < 6; i++) bx(g, M.dwood, 1.02, .02, .03, .5, .18, -.2 + i * .42);
    for (let i = 0; i < 5; i++) for (const s of [-.45, .45]) cy(g, M.dwood, e === 0 ? .07 : .06, 1.6, .5 + s, -1.45, -.1 + i * .5);
    for (const s of [-.48, .48]) cy(g, M.dwood, .05, .35, .5 + s, .1, 2.0); // end bollards
    // banner in owner colour
    cy(g, M.dwood, .03, 1.3, -1.25, 0, -1.3); bx(g, c.cm, .03, .25, .4, -1.25, 1.0, -1.1);
    if (e <= 1) {
      hut(gr, e === 0 ? P.wall : P.wall2, M.thatch, .9, .55, .8, -.7, -.9);
      fishRack(g, .6, -1.0);
      bx(g, M.net, .5, .04, .4, -.9, .12, .25);
      if (e === 0) { const cn0 = bx(g, M.log, .22, .14, .9, 1.25, .05, .4); cn0.rotation.y = .2; }
      else { for (let i = 0; i < 2; i++) { cy(g, M.wood, .09, .22, 1.2, .1, -.4 - i * .3); } }
    } else if (e <= 3) {
      bx(g, e === 2 ? P.wall2 : M.plaster, 1.2, .8, .9, -.75, .1, -.95);
      const r = mk(G.box, gr, P.roof, 1.35, .12, 1.05, -.75, .95, -.95); r.rotation.x = .1;
      crane(g, M.wood, .95, -.5, 1.5, 1.1, 0);
      for (let i = 0; i < 2; i++) bx(g, M.lwood, .25, .25, .25, .2 + i * .3, .14, -.9);
      fishRack(g, -.1, -.35);
    } else {
      bx(g, M.brick, 1.5, .95, 1.0, -.6, .1, -.9);
      bx(g, M.glass, .02, .25, .5, .16, .55, -.9);
      const r = mk(G.box, gr, M.roofm, 1.65, .1, 1.15, -.6, 1.08, -.9); r.rotation.x = .08;
      crane(g, M.iron, 1.0, -.45, 1.9, 1.3, 0);
      bx(g, M.iron, .3, .02, .3, 1.0, .14, -.45);
      for (let i = 0; i < 3; i++) cy(g, M.rust, .1, .26, .2 + i * .25, .14, -1.05);
    }
  },
  pasture(c) {
    const e = c.era, s = 1.4, P = c.P;
    const posts = e === 4 ? M.iron : e === 3 ? M.white : M.dwood;
    const ph = e === 0 ? .32 : .38, pr = e === 4 ? .02 : .035;
    for (let side = 0; side < 4; side++) {
      const along = side & 1 ? 'z' : 'x', fix = side < 2 ? -s : s;
      for (let i = 0; i <= 7; i++) {
        const a = -s + i * (2 * s / 7);
        if (side === 2 && (i === 3 || i === 4)) continue; // gate gap at +z... keep posts sparse there
        const x = along === 'x' ? a : fix, z = along === 'x' ? fix : a;
        cy(c.body, posts, pr, ph, x, 0, z);
      }
      const len = 2 * s, X = along === 'x' ? 0 : fix, Z = along === 'x' ? fix : 0;
      const W = along === 'x' ? len : .03, D = along === 'x' ? .03 : len;
      const gate = side === 2;
      const seg = (y, h, m, th) => {
        if (!gate) bx(c.body, m, along === 'x' ? W : th, h, along === 'x' ? th : D, X, y, Z);
        else for (const sg of [-1, 1]) bx(c.body, m, len * .38, h, th, sg * len * .31, y, Z);
      };
      if (e === 0) { // branches, slanted
        for (let i = 0; i < 6; i++) { const a = -s + .2 + i * .48; const b = bx(c.body, M.dwood, along === 'x' ? .5 : .025, .025, along === 'x' ? .025 : .5, along === 'x' ? a : fix, .18 + (i & 1) * .08, along === 'x' ? fix : a); b.rotation[along === 'x' ? 'z' : 'x'] = (i & 1 ? .25 : -.25); if (gate && Math.abs(a) < .5) b.visible = false; }
      } else if (e === 1) seg(.06, .24, M.lwood, .05); // wattle panels
      else if (e === 2) { seg(.14, .04, M.wood, .04); seg(.28, .04, M.wood, .04); }
      else if (e === 3) { seg(.06, .26, M.white, .03); seg(.33, .04, M.red, .04); }
      else { for (const y of [.12, .22, .32]) seg(y, .008, M.steel, .008); }
    }
    // shelter + trough + hay
    const sm = e <= 1 ? P.wall : e === 4 ? M.brick : P.wall2;
    bx(c.body, sm, .9, .5, .6, -.85, 0, -.95);
    const r = bx(c.roof, e <= 1 ? M.thatch : P.roof, 1.05, .08, .78, -.85, .55, -.95); r.rotation.x = -.2;
    bx(c.body, e === 4 ? M.iron : M.wood, .7, .14, .22, .8, 0, -1.05);
    bx(c.body, M.water, .62, .02, .15, .8, .13, -1.05);
    cy(c.body, M.hay, .2, .26, -.2, 0, -1.1);
    bx(c.body, c.cm, .02, .12, .2, -s, .3, s - .2);
    // sheep (pooled 8)
    const live = new THREE.Group(); c.live = live; live.userData.sheep = [];
    for (let i = 0; i < 8; i++) {
      const sh = new THREE.Group(); live.add(sh);
      mk(G.sph, sh, M.wool, .28, .22, .38, 0, .2, 0);
      for (let l = 0; l < 4; l++) cy(sh, M.shead, .025, .12, (l & 1 ? .07 : -.07), 0, (l & 2 ? .1 : -.1));
      const hd = piv(sh, 0, .26, .17); bx(hd, M.shead, .1, .1, .14, 0, -.05, .05);
      sh.userData.head = hd;
      const a = i * 2.4, rr = .35 + (i % 3) * .3;
      sh.position.set(Math.cos(a) * rr, 0, Math.sin(a) * rr * .8 + .2);
      sh.userData.tx = sh.position.x; sh.userData.tz = sh.position.z; sh.userData.w = i * .7;
      sh.visible = i < 3;
      live.userData.sheep.push(sh);
    }
  },
};
export { SEA_BUILD };

// the pasture's sheep keep the size (and walking speed) they had in the 6x6 pen, which drew its 3x3 design 2x: a
// bigger pen (the 9x9 of 2026-11-20 draws it 3x, k = 3) scales them back by 2 / k. Placed pastures and the
// placement ghost both use it (entities.js)
export const pastureSheepK = k => Math.min(1, 2 / (k || 1));
// per-frame building hook: sheep in the pasture
const _sv = new THREE.Vector3();
export function seaAnimBuilding(view, v, e, dt, t, U) {
  const live = U.live; if (!live) return;
  live.visible = !!e.done;
  if (!e.done) return;
  if (live.userData.herd) { herdAnim(live.userData.herd, dt, t); return; }
  const sh = live.userData.sheep; if (!sh) return;
  const n = Math.max(0, Math.min(8, ((e.pasture && e.pasture.sheep) != null ? e.pasture.sheep : 3) | 0));
  const sp = .22 * pastureSheepK(v.k);   // (model units a second under the k-scaled root: the same world speed in any pen)
  for (let i = 0; i < sh.length; i++) {
    const s = sh[i], u = s.userData;
    s.visible = i < n; if (!s.visible) continue;
    const dx = u.tx - s.position.x, dz = u.tz - s.position.z, d = Math.sqrt(dx * dx + dz * dz);
    if (d > .03) {
      const st = Math.min(d, dt * sp);
      s.position.x += dx / d * st; s.position.z += dz / d * st;
      let dr = Math.atan2(dx, dz) - s.rotation.y; while (dr > PI) dr -= PI * 2; while (dr < -PI) dr += PI * 2;
      s.rotation.y += dr * Math.min(1, dt * 4);
      u.head.rotation.x = 0;
    } else {
      u.w -= dt;
      u.head.rotation.x = Math.sin(t * 1.5 + i) > -.2 ? .7 : 0; // graze
      if (u.w <= 0) {
        u.w = 2 + ((i * 7 + (t * 10) | 0) % 5);
        const a = (t * 1.7 + i * 2.1) % 6.283, r = .2 + ((i * 13 + (t | 0)) % 9) / 9 * .9;
        u.tx = Math.max(-1.15, Math.min(1.15, Math.cos(a) * r)); u.tz = Math.max(-.5, Math.min(1.15, Math.sin(a) * r + .3));
      }
    }
  }
}

// the stable's two horses (entities.js stable): each walks to a spot in its own half of the corral, turning first and
// stepping with the cavalry horse's gait, then stands and grazes a while. Model units under the building's root.
const hash = (n) => { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x); };
function herdAnim(herd, dt, t) {
  for (let i = 0; i < herd.length; i++) {
    const h = herd[i], u = h.userData, P = u.P, hl = P.hl;
    if (u.stay) {   // (a later age's stable: each keeps its place in the pen or its stall)
      u.mode = !u.stall && Math.sin(t * .35 + i * 2) > -.3 ? 'graze' : 'idle';
      P.hhead.rotation.x += ((u.mode === 'graze' ? P.graze || .85 : Math.sin(t * .7 + i) * .1) - P.hhead.rotation.x) * Math.min(1, dt * 1.5);
      continue;
    }
    const dx = u.tx - h.position.x, dz = u.tz - h.position.z, d = Math.sqrt(dx * dx + dz * dz);
    let dr = Math.atan2(dx, dz) - h.rotation.y; while (dr > PI) dr -= PI * 2; while (dr < -PI) dr += PI * 2;
    u.mode = d > .03 ? 'walk' : Math.sin(t * .35 + i * 2) > -.3 ? 'graze' : 'idle';   // (what the steppe horse does: horse-batch.js)
    if (d > .03) {
      h.rotation.y += dr * Math.min(1, dt * 2.5);
      const st = Math.abs(dr) < .5 ? Math.min(d, dt * .26) : 0;   // (turns on the spot first, then walks)
      h.position.x += Math.sin(h.rotation.y) * st; h.position.z += Math.cos(h.rotation.y) * st;
      u.ph += st * 26 + (st ? 0 : dt * 3);
      const s = Math.sin(u.ph), c = Math.cos(u.ph), A = .5;
      hl[0].rotation.x = hl[3].rotation.x = s * A; hl[1].rotation.x = hl[2].rotation.x = -s * A;
      P.hbody.position.y = Math.abs(c) * .025; P.hhead.rotation.x += (s * .06 - P.hhead.rotation.x) * Math.min(1, dt * 6);
    } else {
      hl[0].rotation.x = hl[1].rotation.x = hl[2].rotation.x = hl[3].rotation.x = 0; P.hbody.position.y = 0;
      const graze = Math.sin(t * .35 + i * 2) > -.3 ? (P.graze || .85) : Math.sin(t * .7) * .1;   // (P.graze: the sculpted horse bends its neck)   // (head down to the grass, now and then up)
      P.hhead.rotation.x += (graze - P.hhead.rotation.x) * Math.min(1, dt * 1.5);
      u.w -= dt;
      if (u.w <= 0) {
        u.n++; u.w = 3 + hash(u.n * 3.1 + i) * 5;
        u.tx = u.x0 + hash(u.n * 7.7 + i * 1.3) * (u.x1 - u.x0);
        u.tz = .4 + hash(u.n * 5.3 + i * 2.9) * .6;
        if (u.tx > .3 && u.tz > .7) u.tz = .7;   // (clear of the trough)
      }
    }
  }
}

// ---------- fish shoal resource ----------
export function makeFish(e) {
  const root = new THREE.Group(), g = new THREE.Group(); root.add(g);
  const rings = [];
  for (let i = 0; i < 3; i++) { const r = mk(G.ring, g, RIPPLE, 2, 1, 2, (i - 1) * .35, .02, (i & 1) * .3 - .15); r.castShadow = false; r.receiveShadow = false; rings.push(r); }
  const backs = [];
  for (let i = 0; i < 9; i++) { const b = mk(G.sph, g, SHOAL, .22, .015, .6, Math.cos(i * 2.4) * (.3 + (i % 3) * .25), .035, Math.sin(i * 2.4) * (.3 + (i % 3) * .25)); b.castShadow = false; b.receiveShadow = false; b.userData.ph = i * .9 + e.id * .37; b.userData.r = .3 + (i % 3) * .25; backs.push(b); }
  const fish = [], n = 5 + (e.id % 3);
  for (let i = 0; i < n; i++) {
    const f = new THREE.Group(); g.add(f);
    mk(G.sph, f, M.fish, .1, .11, .32, 0, 0, 0);
    const tl = bx(f, M.fish, .015, .13, .1, 0, -.06, -.18); tl.castShadow = false;
    f.visible = false; f.userData.ph = i * 1.37 + e.id * .31; f.userData.a = i * 2.1;
    fish.push(f);
  }
  root.userData.g = g; root.userData.rings = rings; root.userData.fish = fish; root.userData.backs = backs; root.userData.fishShoal = true;
  return root;
}
export function seaAnimFish(v, t) {
  const U = v.root.userData; if (!U.fishShoal) return;
  v.root.position.y = .02;
  const rings = U.rings;
  for (let i = 0; i < rings.length; i++) { const k = ((t * .35 + i / rings.length) % 1); const s = .8 + k * 2; rings[i].scale.set(s, 1, s); }
  const backs = U.backs;
  if (backs) for (let i = 0; i < backs.length; i++) { const b = backs[i], a = t * (.5 + (i % 3) * .12) * (i & 1 ? 1 : -1) + b.userData.ph; b.position.set(Math.cos(a) * b.userData.r, .035, Math.sin(a) * b.userData.r); b.rotation.y = -a + (i & 1 ? 0 : PI); }
  const fish = U.fish;
  for (let i = 0; i < fish.length; i++) {
    const f = fish[i], per = 2.2 + (i % 3) * .6, q = ((t + f.userData.ph) % per) / .7;
    if (q >= 1) { f.visible = false; continue; }
    f.visible = true;
    const a = f.userData.a + Math.floor((t + f.userData.ph) / per) * 1.9, r = .25 + (i % 2) * .15;
    f.position.set(Math.cos(a) * r + (q - .5) * .3 * Math.sin(a), Math.sin(q * PI) * .35 - .04, Math.sin(a) * r - (q - .5) * .3 * Math.cos(a));
    f.rotation.set(-(q - .5) * 2.2, a + PI / 2, 0);
  }
}

// ---------- ships ----------
function sailor(p, color, x, y, z, s) {
  const g = piv(p, x, y, z); g.scale.setScalar(s || 1);
  bx(g, mat(color, .85), .12, .18, .09, 0, 0, 0); bx(g, M.skin, .08, .08, .08, 0, .18, 0);
  return g;
}
// generated ship models: [length (= the procedural pd), share of the model's height under the water, selection ring]
// (owner 2026-11-25: ships and docks 3x bigger) view-only size factor of the generated ship and dock models
export const SEA_K = 3;
const SHIP_GLB = { fishboat: [1.2, .03, [.8, 1.5]], transport: [2.0, .12, [1.4, 2.4]], galley: [2.3, .1, [1.3, 2.6]], galleon: [2.8, .1, [1.6, 3.1]], ironclad: [3.1, .1, [1.7, 3.4]] };
export const SEA_UNITS = { fishboat: 1, transport: 1, galley: 1, galleon: 1, ironclad: 1 };
// (2026-12-13) the Ejder Gemisi's dragon head at the prow: a red neck rising forward, a gold-horned head, open jaws
// (2026-12-20: three bright red boxes beside the dock's carved timber) a carved head now: a six-sided neck curving up out of
// the bow, a brow, a snout narrowing to the nose over an open jaw, swept horns and a crest, in painted wood. Same place and size
const DRAGON = mat(0x86462f, .85), DRAGON_D = mat(0x4b2d21, .9), HORN = mat(0xb08a4a, .75, .1);
// a six-sided body along a path in the y-z plane; each ring is [y, z, half width, half height]; flat faces
function loftGeo(rings) {
  const P = [], N = 6, ring = rings.map(([y, z, w, h], i) => {
    const a = rings[Math.max(0, i - 1)], b = rings[Math.min(rings.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ny = (b[1] - a[1]) / l, nz = -(b[0] - a[0]) / l;
    return Array.from({ length: N }, (_, j) => { const t = (j + .5) / N * PI * 2, c = Math.cos(t) * w, s = Math.sin(t) * h; return [c, y + ny * s, z + nz * s]; });
  });
  const tri = (a, b, c) => P.push(...a, ...b, ...c);
  for (let i = 0; i + 1 < ring.length; i++) for (let j = 0; j < N; j++) { const a = ring[i][j], b = ring[i][(j + 1) % N], c = ring[i + 1][(j + 1) % N], e = ring[i + 1][j]; tri(a, b, c); tri(a, c, e); }
  const cap = (r, f) => { for (let j = 1; j + 1 < N; j++) f ? tri(r[0], r[j], r[j + 1]) : tri(r[0], r[j + 1], r[j]); };
  cap(ring[0], false); cap(ring[ring.length - 1], true);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.computeVertexNormals(); return g;
}
const DR_NECK = loftGeo([[-.12, -.1, .085, .11], [.1, -.02, .075, .1], [.28, .03, .065, .085], [.41, .05, .075, .085]]);
const DR_HEAD = loftGeo([[.43, -.03, .06, .06], [.46, .06, .098, .085], [.445, .16, .085, .066], [.425, .27, .058, .046], [.43, .34, .05, .042], [.42, .37, .026, .022]]);
const DR_JAW = loftGeo([[.39, .05, .07, .035], [.35, .16, .055, .025], [.315, .29, .036, .018]]);
function dragonProw(hull, z, y, k) {
  const d = piv(hull, 0, y, z); d.scale.setScalar(k);
  mk(DR_NECK, d, DRAGON, 1, 1, 1, 0, 0, 0); mk(DR_HEAD, d, DRAGON, 1, 1, 1, 0, 0, 0); mk(DR_JAW, d, DRAGON_D, 1, 1, 1, 0, 0, 0);
  for (const s of [-1, 1]) {
    sp(d, HORN, .018, s * .078, .495, .13);
    cn(d, HORN, .024, .2, s * .055, .52, .02).rotation.x = -1.1;
  }
  for (const [yy, zz, h] of [[.5, -.04, .12], [.38, -.06, .12], [.24, -.08, .11], [.1, -.13, .1]]) cn(d, DRAGON_D, .028, h, 0, yy, zz).rotation.x = -1.0;   // the crest down its neck
  return d;
}
// (owner 2026-12-18 "iskeledeki gemilerin görünümü ... hepsi birbirine benziyor") each ship has its own silhouette and colours,
// so it is known from far away: hull width / height, wood tone and sail (SHIP_LOOK) and the gear on it (dressShip):
//   Balıkçı: small, pale wood, cream sail, fish baskets    Nakliye: wide and low, two white felt yurts on deck
//   Kadırga: narrow, the player's sail, a row of shields   Baştarda: tall dark hull, striped cream sails, stern castle, mancınık
//   Ejder: black hull, red sails, gold shields, a dragon's head and tail. The player's colour is on every one of them.
// (2026-12-20: the sails and the gear in the dock's earth tones, see TON in entities.js; the hulls keep their shapes)
const SHIP_LOOK = {
  fishboat: { id: 'fb', sail: 0xd2bd8c, wood: [1.12, 1.06, .92] },
  transport: { id: 'tp', sail: 0xcdb98e, wood: [1.15, 1.02, .8], wide: 1.32, tall: .88 },
  galley: { id: 'gy', sail: null, wood: [1, .92, .85], wide: .86 },
  galleon: { id: 'gn', sail: 0xcdb98e, wood: [.7, .6, .52], wide: 1.12, tall: 1.12 },
  ironclad: { id: 'ej', sail: 0x8b4a34, wood: [.5, .43, .38], wide: 1.04, tall: 1.06 },
};
const RED_SAIL = mat(0x8b4a34, .9), BRONZE = mat(0xb08a4a, .7, .15), FELT = mat(0xc6a979, 1), DARKW = mat(0x46342a, .9), STRAW = mat(0xc49f5c, 1);
function dressShip(type, hull, color, L) {
  const k = L / 6.9, v = SHIP_LOOK[type], R = .55 * k * (v.tall || 1), W = 1.1 * k * (v.wide || 1), cloth = mat(color, .85);
  const shields = (m, n, r = .17) => { for (let i = 0; i < n; i++) for (const sd of [-1, 1]) { const z = -L * .3 + i * (L * .6 / (n - 1)); const sh = cy(hull, m, r * k, .05 * k, sd * W, R - .1 * k, z); sh.rotation.z = PI / 2; } };
  // a square sail with the player's colour in a broad band, on its own mast, a pennant on top
  const mast = (z, h, sail, band = cloth, w = 1.5) => {
    cy(hull, M.dwood, .06 * k, h, 0, R * .5, z); bx(hull, sail, w * k, h * .5, .05 * k, 0, R + h * .28, z); bx(hull, band, w * 1.01 * k, h * .14, .06 * k, 0, R + h * .46, z);
    bx(hull, M.dwood, (w + .15) * k, .07 * k, .07 * k, 0, R + h * .78, z); bx(hull, cloth, .03 * k, .16 * k, .55 * k, 0, R * .5 + h, z - .28 * k);
  };
  if (type === 'fishboat') {
    for (const [x, z] of [[-.3, -.3], [.3, -.36], [0, -.42]]) { const b = cy(hull, STRAW, .2 * k, .28 * k, x * k, R * .45, z * L); sp(hull, M.fish, .16 * k, b.position.x, R * .45 + .28 * k, b.position.z); }   // fish baskets at the stern
    bx(hull, cloth, .04 * k, .3 * k, .6 * k, 0, R + 2.3 * k, -.1 * L);
  } else if (type === 'galley') {
    shields(cloth, 7, .21);
    const ram = cn(hull, BRONZE, .16 * k, 1.1 * k, 0, .05 * k, L * .47); ram.rotation.x = PI / 2;   // a bronze ram at the bow
  } else if (type === 'galleon') {
    shields(cloth, 8);
    bx(hull, DARKW, 2 * W * .7, .8 * k, L * .18, 0, R * .6, -L * .36);   // a high stern castle with a tent roof in the player's colour
    bx(hull, BRONZE, 2 * W * .74, .07 * k, L * .19, 0, R * .6 + .8 * k, -L * .36);
    for (const sd of [-1, 1]) { const r = bx(hull, cloth, W * .92, .07 * k, L * .2, sd * W * .37, R * .6 + 1.02 * k, -L * .36); r.rotation.z = -sd * .5; }
    mast(L * .3, 2.7 * k, M.canvas, cloth, 1.7);
    for (const x of [-.36 * k, .36 * k]) { bx(hull, M.lwood, .09 * k, .95 * k, .09 * k, x, R * .6, L * .06 + .28 * k).rotation.x = -.3; bx(hull, M.lwood, .09 * k, .95 * k, .09 * k, x, R * .6, L * .06 - .28 * k).rotation.x = .3; }   // the deck mancınık
    const arm = bx(hull, M.lwood, .1 * k, .1 * k, 1.7 * k, 0, R * .6 + .9 * k, L * .06 - .35 * k); arm.rotation.x = -.45; sp(hull, M.stone, .17 * k, 0, R * .6 + 1.35 * k, L * .06 - 1.05 * k);
  } else if (type === 'ironclad') {
    shields(BRONZE, 9, .2); for (const sd of [-1, 1]) bx(hull, cloth, .07 * k, .16 * k, L * .56, sd * W * .98, R * .2, 0);   // the player's colour along both sides
    mast(L * .27, 2.7 * k, RED_SAIL, BRONZE); mast(-L * .27, 2.3 * k, RED_SAIL, BRONZE);
    const tail = piv(hull, 0, R * .8, -L * .47); for (let i = 0; i < 6; i++) { const c = cn(tail, DRAGON, (.24 - i * .03) * k, .5 * k, 0, i * .3 * k, -Math.sin(i * .5) * .5 * k); c.rotation.x = -.7 + i * .25; }   // the dragon's tail
    for (let i = 0; i < 6; i++) cn(hull, BRONZE, .1 * k, .34 * k, 0, R * .95, -L * .18 + i * L * .07);   // its back spines
  } else if (type === 'transport') {
    for (const z of [-L * .24, L * .2]) {   // two felt yurts for the men
      cy(hull, FELT, W * .66, .42 * k, 0, R * .45, z); const d = sp(hull, FELT, W * .66, 0, R * .45 + .42 * k, z); d.scale.y *= .62; cy(hull, cloth, W * .69, .12 * k, 0, R * .45 + .3 * k, z); cy(hull, BRONZE, W * .16, .07 * k, 0, R * .45 + .42 * k + W * .4, z);
    }
    for (const sd of [-1, 1]) { bx(hull, STRAW, .42 * k, .36 * k, .5 * k, sd * .5 * k, R * .45, -L * .02); }   // hay for the horses
  }
}
// all the gear of one ship type in one player's colour, merged into one mesh per material: the same geometry for every such
// ship, so the instancer draws a whole fleet's gear in a few calls (before: up to 30 draws for each ship)
const GEAR = new Map();
function addGear(hull, type, color, L, mh) {
  const key = type + '|' + color; let list = GEAR.get(key);
  if (!list) {
    const g = new THREE.Group(); dressShip(type, g, color, L); if (type === 'ironclad') dragonProw(g, L * .44, mh * .26, L / 1.9);
    g.updateMatrixWorld(true); const by = new Map(); list = [];
    g.traverse((o) => { if (!o.isMesh) return; const q = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrixWorld); if (!by.has(o.material)) by.set(o.material, []); by.get(o.material).push(q); });
    for (const [m, qs] of by) {
      let n = 0; for (const q of qs) n += q.attributes.position.count;
      const out = new THREE.BufferGeometry(), P3 = new Float32Array(n * 3), N3 = new Float32Array(n * 3); let at = 0;
      for (const q of qs) { P3.set(q.attributes.position.array, at * 3); N3.set(q.attributes.normal.array, at * 3); at += q.attributes.position.count; q.dispose(); }
      out.setAttribute('position', new THREE.BufferAttribute(P3, 3)); out.setAttribute('normal', new THREE.BufferAttribute(N3, 3)); out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
      out.computeBoundingSphere(); out.computeBoundingBox(); list.push([out, m]);
    }
    GEAR.set(key, list);
  }
  for (const [geo, m] of list) { const o = new THREE.Mesh(geo, m); o.castShadow = true; o.receiveShadow = true; o.userData.glb = true; hull.add(o); }
}
// the model file a ship type is drawn with, and whether it is here (entities.js: a ship built before that is rebuilt then)
const shipFile = (type) => type === 'galleon' || type === 'ironclad' ? 'galley' : type;
export const shipModelReady = (type) => hasSea(shipFile(type));
// builds into `inner` (already in root); returns dims pre-USCALE (entities.js multiplies by USCALE)
export function makeSeaUnit(type, color, A, root, inner, P) {
  const US = 1.25, cloth = mat(color, .85);
  inner.scale.setScalar(1 / US);
  const hull = P.hull = piv(inner, 0, 0, 0);
  P.ship = type;
  let h = 1, pw = .5, pd = 1.2;
  const hw = A === 0 ? M.log : M.wood;   // (2026-12-13: no iron hulls, no gunpowder age)
  // (2026-12-13) the Baştarda (galleon) and the Ejder Gemisi (ironclad) are big galleys: the galley's model, longer
  const gt = shipFile(type);
  try { loadSea(); } catch (err) { /* procedural ships */ }
  const G0 = SHIP_GLB[type], GL = G0 && [G0[0] * SEA_K, G0[1], [G0[2][0] * SEA_K, G0[2][1] * SEA_K]];
  if (GL && hasSea(gt)) {
    // generated model (glb-models.js): the hull only; wake, cannon flashes and funnel smoke as the procedural ship
    const V = SHIP_LOOK[type] || null, m = addSeaModel(hull, gt, color, GL[0], 0, 0, V);
    const mh = seaHeight(gt) * GL[0] * ((V && V.tall) || 1);
    m.position.y = -mh * GL[1];   // (the keel under the waterline)
    P.glb = true;
    if (type === 'fishboat') {
      const k = SEA_K * .65;
      P.net = piv(hull, GL[0] * .24, mh * .36, .15 * k);
      P.netGlb = true; P.net.visible = false;
      bx(P.net, M.dwood, .05 * k, .05 * k, .9 * k, 0, 0, .4 * k);
      bx(P.net, M.net, .55 * k, .04 * k, .45 * k, .22 * k, -.08 * k, .68 * k);
    }
    addGear(hull, type, color, GL[0], mh);
    if (type === 'transport') { P.figs = []; P.nfig = 0; for (let i = 0; i < 10; i++) { const f = sailor(hull, color, (i & 1 ? .2 : -.2), mh * (1 - GL[1]) * .35, -.6 + (i >> 1) * .3, .9); f.visible = false; P.figs.push(f); } }
    h = Math.max(.8, mh * (1 - GL[1])); pw = GL[0] * .4; pd = GL[0]; P.ringE = GL[2];
  } else if (type === 'fishboat') {
    if (A === 0) { const b = cyzC(hull, M.log, .16, 1.1, 0, .05, 0); b.scale.x = 1.3; bx(hull, M.dwood, .22, .04, .9, 0, .14, 0); }
    else { bx(hull, hw, .38, .18, 1.0, 0, -.06, 0); bx(hull, M.dwood, .42, .04, 1.02, 0, .12, 0); const bw = bx(hull, hw, .26, .16, .26, 0, -.05, .56); bw.rotation.y = PI / 4; }
    P.fisher = sailor(hull, color, 0, .2, -.15, 1);
    P.net = piv(hull, .22, .18, .15); bx(P.net, M.net, .02, .02, .5, 0, 0, .25); bx(P.net, M.net, .25, .02, .2, .12, -.02, .45);
    if (A >= 1) { cy(hull, M.dwood, .025, 1.0, 0, .1, .15); const s = mk(G.tri, hull, A >= 3 ? M.canvas : cloth, 1, .8, .6, 0, .25, .15 + .3); s.material = cloth; }
    h = .9; pw = .45; pd = 1.1; P.ringE = [.8, 1.5];
  } else if (type === 'transport') {
    bx(hull, hw, .9, .32, 1.8, 0, -.12, 0); bx(hull, M.dwood, .94, .05, 1.82, 0, .2, 0);
    const bw = bx(hull, hw, .64, .3, .64, 0, -.12, .9); bw.rotation.y = PI / 4;
    bx(hull, cloth, .92, .06, 1.6, 0, .1, 0);
    P.figs = [];
    for (let i = 0; i < 10; i++) { const f = sailor(hull, color, (i & 1 ? .2 : -.2), .24, -.6 + (i >> 1) * .3, .9); f.visible = false; P.figs.push(f); }
    P.nfig = 0;
    if (false) { P.funnel = piv(hull, 0, .2, -.75); cy(P.funnel, M.black, .1, .6, 0, 0, 0); bx(P.funnel, cloth, .21, .06, .21, 0, .45, 0); P.funTop = .65; }
    else { cy(hull, M.dwood, .035, 1.6, 0, .2, .2); bx(hull, A >= 2 ? M.canvas : cloth, .9, .7, .03, 0, .8, .22); bx(hull, cloth, .92, .12, .035, 0, 1.38, .22); }
    h = 1.6; pw = .9; pd = 2.0; P.ringE = [1.4, 2.4];
  } else if (type === 'galley' || type === 'galleon' || type === 'ironclad') {
    const big = type === 'galley' ? 1 : type === 'galleon' ? 1.2 : 1.35; hull.scale.setScalar(big);
    if (type === 'ironclad') dragonProw(hull, 1.05, .35, 1);
    bx(hull, hw, .55, .28, 2.0, 0, -.1, 0); bx(hull, M.dwood, .6, .05, 2.02, 0, .18, 0);
    const ram = cn(hull, M.iron.color ? mat(0xb8873a, .4, .8) : M.iron, .08, .5, 0, -.02, 1.05); ram.rotation.x = PI / 2; ram.position.set(0, -.02, 1.0);
    bx(hull, cloth, .57, .06, 1.9, 0, .08, 0);
    P.oars = [];
    for (let i = 0; i < 6; i++) for (const sd of [-1, 1]) {
      const o = piv(hull, sd * .3, .1, -.65 + i * .26); const b = bx(o, M.lwood, .7, .025, .04, sd * .35, 0, 0); b.position.y = -.01;
      o.userData.sd = sd; P.oars.push(o);
    }
    cy(hull, M.dwood, .035, 1.5, 0, .2, .1); bx(hull, M.canvas, .9, .65, .03, 0, .85, .12); bx(hull, cloth, .92, .18, .035, 0, 1.15, .12);
    sailor(hull, color, 0, .25, -.8, 1);
    h = 1.8 * big; pw = .7 * big; pd = 2.2 * big; P.ringE = [1.3 * big, 2.6 * big];
  }
  // wake (root-level, unscaled): two foam rings behind the stern
  const wake = P.wake = piv(root, 0, .02, 0); wake.visible = false;
  P.wakeR = [];
  for (let i = 0; i < 3; i++) { const r = mk(G.ring, wake, FOAM, 1, 1, 1, 0, 0, -pd * .45); r.castShadow = false; r.receiveShadow = false; P.wakeR.push(r); }
  if (type === 'fishboat') {
    const fr = P.fishRing = piv(root, 0, .03, 0); fr.visible = false;
    P.fishR = [];
    for (let i = 0; i < 2; i++) { const r = mk(G.ring, fr, FOAM, 1, 1, 1, pw * .55, 0, pd * .18); r.castShadow = false; r.receiveShadow = false; P.fishR.push(r); }
  }
  P.pd = pd;
  return { rig: 'ship', h: h / US, pw: pw / US, pd: pd / US };
}

// per-frame unit hook for rig 'ship'; returns the y used for the root
const _wv = new THREE.Vector3(), _iv = new THREE.Vector3();
export function seaAnimUnit(view, v, e, dt, t, gt, y) {
  const P = v.P, root = v.root, inner = v.inner, fx = view.fx;
  const mx = P.lx == null ? 0 : v.x - P.lx, mz = P.lz == null ? 0 : v.z - P.lz;
  const moved = Math.sqrt(mx * mx + mz * mz); P.lx = v.x; P.lz = v.z;
  const speed = dt > 0 ? moved / dt : 0;
  // float at y=0; on shallow tiles where the shore terrain rises above the water, ride up so the hull is not buried
  const gy = Math.max(0, (+y || 0) - .2); P.sy = P.sy == null ? gy : P.sy + (gy - P.sy) * Math.min(1, dt * 4);
  y = P.sy; root.position.y = y;
  if (e.dead || e.anim === 'die') {
    const d = Math.max(0, gt - (e.deathTime == null ? gt : e.deathTime)), p = Math.min(1, d / 4);
    P.hull.rotation.z = p * .7; P.hull.rotation.x = -p * .35; inner.position.y = -p * p * (v.h + .6);
    if (P.wake) P.wake.visible = false;
    if (P.fishRing) P.fishRing.visible = false;
    if (P.net && P.netGlb) P.net.visible = false;
    return y;
  }
  const fishing = P.ship === 'fishboat' && (e.anim === 'fish' || e.state === 'gather');
  // (owner 2026-12-11: "gemi gibi hissettirmiyor") view-only water feel, nothing in the sim: each hull rides its own
  // swell (phase from the id), heels out of a turn, lifts its bow when speeding up and settles when slowing down
  const ph = P.ph == null ? (P.ph = ((e.id || 0) * 2.39996) % 6.283) : P.ph, kk = Math.min(1, dt * 3);
  const rot = v.rot || 0; let dr = P.lr == null ? 0 : rot - P.lr; P.lr = rot;
  if (dr > Math.PI) dr -= 2 * Math.PI; else if (dr < -Math.PI) dr += 2 * Math.PI;
  const turn = dt > 0 ? dr / dt : 0, sp0 = P.sp == null ? speed : P.sp;
  P.sp = sp0 + (speed - sp0) * kk; const acc = dt > 0 ? (P.sp - sp0) / dt : 0;
  // heavy hull: heel and trim are springs with little damping, so the ship leans in slowly, swings back past level
  // and rocks a few times before it settles (weight, not a twitch)
  const h = Math.min(dt, .05), tH = Math.max(-.2, Math.min(.2, -turn * P.sp * .045)), tT = Math.max(-.08, Math.min(.08, -acc * .03));
  P.hv = (P.hv || 0) + ((tH - (P.heel || 0)) * 5 - (P.hv || 0) * 1.3) * h; P.heel = (P.heel || 0) + P.hv * h;
  P.tv = (P.tv || 0) + ((tT - (P.trim || 0)) * 6 - (P.tv || 0) * 1.6) * h; P.trim = (P.trim || 0) + P.tv * h;
  const sw = 1 + Math.min(.8, P.sp * .12);
  inner.position.y = fishing ? Math.sin(t * 3.4) * .07 : Math.sin(t * .8 + ph) * .07 * sw + Math.sin(t * 1.7 + ph * 2) * .02 - Math.abs(P.trim) * .6;
  P.hull.rotation.z = fishing ? .14 + Math.sin(t * 2.8) * .09 : (Math.sin(t * .55 + ph) * .045 + Math.sin(t * 1.3 + ph) * .012) * sw + P.heel;
  P.hull.rotation.x = fishing ? Math.sin(t * 2.2 + 1) * .04 : Math.sin(t * .7 + ph + 1) * .028 * sw + P.trim;
  const moving = speed > .25 || e.anim === 'walk';
  if (P.wake) {
    P.wake.visible = moving && v.vis !== false;
    if (P.wake.visible) for (let i = 0; i < P.wakeR.length; i++) {
      const k = (t * .9 + i / P.wakeR.length) % 1, s = (.4 + k * 1.3) * (.7 + Math.min(.8, (P.sp || 0) * .12));
      const r = P.wakeR[i]; r.scale.set(s, 1, s * 1.4); r.position.z = -P.pd * .45 - k * .8;
    }
  }
  if (P.oars) { const a = moving || e.anim === 'attack' ? Math.sin(t * 4) : 0; for (const o of P.oars) { o.rotation.y = a * .45 * o.userData.sd; o.rotation.z = (Math.cos(t * 4) * .15 - .1) * o.userData.sd * (moving ? 1 : 0); } }
  if (P.flags) for (let i = 0; i < P.flags.length; i++) P.flags[i].rotation.y = Math.sin(t * 3 + i) * .25;
  if (P.net) {
    if (P.netGlb) P.net.visible = fishing && v.vis !== false;
    P.net.rotation.z = fishing ? -.45 + Math.sin(t * 3.0) * .35 : 0;
    P.net.rotation.x = fishing ? .2 + Math.cos(t * 3.0) * .18 : 0;
  }
  if (P.fishRing) {
    P.fishRing.visible = fishing && v.vis !== false;
    if (P.fishRing.visible) for (let i = 0; i < P.fishR.length; i++) {
      const k = (t * 1.1 + i * .5) % 1, s = .35 + k * 1.4;
      P.fishR[i].scale.set(s, 1, s);
    }
  }
  if (P.figs) {
    const n = Math.min(10, e.cargo ? e.cargo.length : 0);
    if (n !== P.nfig) { P.nfig = n; for (let i = 0; i < P.figs.length; i++) P.figs[i].visible = i < n; }
  }
  const k = gt - (e.attackT == null ? -9 : e.attackT);
  if (!fishing && k >= 0 && k < .7) { const q = k / .7; P.hull.rotation.z += Math.sin(q * PI) * (1 - q) * .07; P.hull.rotation.x -= Math.sin(q * PI) * (1 - q) * .02; }   // (gun recoil rocks the hull)
  if (P.barrel) P.barrel.position.z = k >= 0 && k < .5 ? .1 - .18 * (1 - k / .5) : .1;
  if (P.turret) {
    const tg = targetOf(view, e);
    if (tg) { let a = Math.atan2(tg.x - v.x, tg.z - v.z) - v.rot; while (a > PI) a -= PI * 2; while (a < -PI) a += PI * 2; P.turret.rotation.y += (a - P.turret.rotation.y) * Math.min(1, dt * 4); }
  }
  if (fx && e.attackT != null && e.attackT !== v.lastAtk) {
    const first = v.lastAtk === undefined; v.lastAtk = e.attackT;
    if (!first && fx.muzzle && P.guns && k < .35) {
      try {
        const tg = targetOf(view, e);
        let dx = Math.sin(v.rot + PI / 2), dz = Math.cos(v.rot + PI / 2);
        if (tg) { const l = Math.hypot(tg.x - v.x, tg.z - v.z) || 1; dx = (tg.x - v.x) / l; dz = (tg.z - v.z) / l; }
        const r = P.guns === 'side' ? .55 : .8;
        fx.muzzle(v.x + dx * r, .55, v.z + dz * r, dx, dz, true);
        if (P.guns === 'side') fx.muzzle(v.x + dx * r + Math.sin(v.rot) * .5, .5, v.z + dz * r + Math.cos(v.rot) * .5, dx, dz, true);
      } catch (err) { /* fx optional */ }
    }
  }
  if (P.funnel && fx && fx.smoke && v.vis !== false) {
    P.smT = (P.smT || 0) - dt;
    if (P.smT <= 0) { P.smT = moving ? .3 : .9; funnelPos(root, P); fx.smoke(_wv.x, _wv.y, _wv.z); }
  }
  return y;
}
function funnelPos(root, P) { root.updateMatrixWorld(true); P.funnel.getWorldPosition(_wv); _wv.y += P.funTop * .8; }
function targetOf(view, e) {
  try {
    const id = e.target != null ? e.target : e.order && e.order.target != null ? e.order.target : null;
    if (id == null) return null;
    const ents = view.game.entities, tg = typeof id === 'object' ? id : ents.get ? ents.get(id) : null;
    return tg && tg.x != null ? tg : null;
  } catch (err) { return null; }
}
