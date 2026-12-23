// The people, horses and beasts of Ötüken in the dress of the buildings (2026-12-22, owner: "bütün birimler için de
// değişiklikler yapalım yapıların yanında sırıtmasın"). The old figures stood out beside the hand-made buildings: blue from
// head to toe, bare pink limbs, black metal, and the last three ages dressed alike.
//  - every age has its own cloth, leather and metal, in the colours of that age's buildings (AGE below)
//  - the player's colour is worn, not painted on: sash, cape or shoulder mantle, cap and shield, all seen from above
//  - bodies are cut from flat pieces (shell), each its own tone, darker at the foot, like the buildings' baked shading
// A look only: same pivots, same height, nothing here is read by the simulation. ?birim=eski draws the former figures.
// Everything is deterministic: a unit's baked geometry is shared by type, age and colour (see bakeUnit), so nothing may
// differ between two units of the same kind.
import * as THREE from 'three';

const PI = Math.PI, TAU = PI * 2;
let H = null;   // { mat, mk, bx, cy, cn, sp, piv, G }: entities.js's own part makers, handed over once
let M = null, AGE = null;

export function dressInit(h) {
  const box = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), mat = h.mat;
  H = { ...h, bx: (p, m, w, hh, d, x, y, z) => h.mk(box, p, m, w, hh, d, x, y, z), sp: (p, m, q, x, y, z) => h.mk(q < .03 ? DOT : BALL, p, m, q * 2, q * 2, q * 2, x, y, z) };   // (small parts: few faces)
  M = {
    skin: mat(0xc08a62, .85), hair: mat(0x33251b, .95), black: mat(0x1b1511, .9), white: mat(0xcfc4a8, .95), bone: mat(0xc4b48e, .9),
    fur: mat(0x7a6040, 1), furl: mat(0xa89068, 1), furd: mat(0x4a3726, 1), wolf: mat(0x8c8477, 1), wolfd: mat(0x5f584d, 1),
    wood: mat(0x7f5433, .9), woodd: mat(0x5a3926, .9), woodl: mat(0x9a7447, .9), rope: mat(0x8a7048, .95),
    leather: mat(0x64452b, .9), leatherd: mat(0x422c1c, .9), hide: mat(0x94754c, .95), felt: mat(0xb3a07a, .97), feltd: mat(0x6f5a3c, .97),
    madder: mat(0x86382a, .92), madderd: mat(0x5c2a20, .92), gold: mat(0xc99c42, .5, .3), bronze: mat(0xa9783a, .5, .3), iron: mat(0x75736d, .5, .3),
    irond: mat(0x4a4844, .6, .25), steel: mat(0xa9a69c, .42, .35), stone: mat(0x8d8574, .95), tq: mat(0x4f8a92, .9), tqd: mat(0x3b6a73, .9),
    robe: mat(0x3b2f2a, .95), robed: mat(0x2a211e, .95), fire: mat(0xff8a2a, .5, 0, 0xff5a10), orb: mat(0x9af7d6, .35, 0, 0x2fd8a4),
    falcon: mat(0x7a5634, .95), strap: mat(0x4f3522, .9),
  };
  // coat, the coat's second cloth, trim, trousers, boots; blade (weapons), plate / plate2 (armour rows), band (metal trim), brim (fur)
  AGE = [
    { coat: mat(0x8a673f, .97), coat2: mat(0x64452b, .97), trim: M.furl, leg: mat(0x5b402c, .97), boot: mat(0x4a3322, .95), blade: M.stone, plate: M.hide, plate2: M.leather, band: M.bone, brim: M.fur },
    { coat: mat(0xb7a47d, .97), coat2: mat(0x8c8477, .97), trim: M.madder, leg: mat(0x6f5a3c, .97), boot: mat(0x5a3926, .95), blade: M.bronze, plate: M.bronze, plate2: mat(0x7a5829, .6, .25), band: M.bronze, brim: M.wolf },
    { coat: mat(0x78634e, .97), coat2: mat(0x5d4b3a, .97), trim: mat(0xa06a3c, .9), leg: mat(0x4a3d31, .97), boot: mat(0x33271d, .95), blade: M.steel, plate: mat(0x6e757e, .55, .3), plate2: mat(0x545b64, .6, .25), band: mat(0x9a6a40, .55, .3), brim: M.furd },
    { coat: mat(0x96523a, .95), coat2: mat(0x6f4431, .95), trim: mat(0xc0a066, .9), leg: mat(0x5b402c, .95), boot: mat(0x4c2c1f, .92), blade: M.steel, plate: mat(0x9b988e, .5, .3), plate2: mat(0x7d7a72, .55, .3), band: M.gold, brim: M.fur },
    { coat: mat(0xc2b69f, .95), coat2: mat(0xa2977f, .95), trim: M.gold, leg: mat(0x47757d, .95), boot: mat(0x5c3a26, .92), blade: M.steel, plate: mat(0xb9b3a4, .45, .35), plate2: mat(0x9f937a, .5, .3), band: M.gold, brim: M.white },
  ];
}

const TEAMC = new Map();
// the player's colour as dyed cloth: a shade deeper than the raw colour, as the painted cloth on the buildings comes out
function teamCloth(color) {
  let m = TEAMC.get(color);
  if (!m) TEAMC.set(color, m = H.mat(new THREE.Color(color).multiplyScalar(.8).getHex(), .9, 0));
  return m;
}

// ---------- cut cloth ----------
const hash = (n) => { const x = Math.sin(n * 91.345 + 7.13) * 24634.6345; return x - Math.floor(x); };
const SHELLS = new Map();   // key -> [[material name, geometry]]: built once, so equal figures share their geometry
// rings [{ y, x, z (radii), oy/oz (centre: y is oy), t (tilt round x), s (shade) }] or [y, rx, rz, cz] arrays, from the foot
// up; seg pieces round it, the first one looking to the front (+z). pick(row, column) names the material of a piece (null: a gap).
// o: { from, to (radians, a part of the round), both (seen from inside too), cap ('b' | 't' | 'bt'), jit (tone difference between
// the pieces), up (shade from foot to top) }
function shell(key, rings, seg, pick, o = {}) {
  let r = SHELLS.get(key);
  if (r) return r;
  const R = rings.map(q => Array.isArray(q) ? { y: q[0], x: q[1], z: q[2] ?? q[1], cz: q[3] || 0, cx: q[4] || 0, t: 0 } : { cx: 0, cz: 0, t: 0, ...q });
  const full = o.from === undefined, a0 = full ? -PI / seg : o.from, a1 = full ? TAU - PI / seg : o.to, jit = o.jit ?? .14, n = R.length;
  const P = (i, j) => { const q = R[i]; if (q.S) { const a = a0 + (a1 - a0) * j / seg, u = Math.cos(a) * q.z, v = Math.sin(a) * q.x; return [q.cx + q.S[0] * v + q.U[0] * u, q.y + q.S[1] * v + q.U[1] * u, q.cz + q.S[2] * v + q.U[2] * u]; } const a = a0 + (a1 - a0) * j / seg, x = Math.sin(a) * q.x, z = Math.cos(a) * q.z; return [q.cx + x, q.y - z * Math.sin(q.t), q.cz + z * Math.cos(q.t)]; };
  const out = new Map();
  const sh = (i) => R[i].s ?? 1;
  const tri = (name, pts, tone) => { let g = out.get(name); if (!g) out.set(name, g = { p: [], t: [] }); for (const [p, s] of pts) { g.p.push(...p); g.t.push(s * tone); } };
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < seg; j++) {
    const name = pick(i, j); if (!name) continue;
    const tone = 1 + (hash(i * 37 + j * 11 + key.length * 5) - .5) * 2 * jit, A = P(i, j), B = P(i, j + 1), C = P(i + 1, j + 1), D = P(i + 1, j), s0 = sh(i), s1 = sh(i + 1);
    if (R[i].x + R[i].z > .004) tri(name, [[A, s0], [B, s0], [C, s1]], tone);
    if (R[i + 1].x + R[i + 1].z > .004) tri(name, [[A, s0], [C, s1], [D, s1]], tone);
    if (o.both) { tri(name, [[B, s0], [A, s0], [C, s1]], tone * .6); tri(name, [[C, s1], [A, s0], [D, s1]], tone * .6); }
  }
  for (const c of o.cap || '') {
    const i = c === 'b' ? 0 : n - 1, q = R[i], m = [q.cx, q.y, q.cz], name = (c === 'b' && o.back) || pick(c === 'b' ? 0 : n - 2, 0) || pick(0, 1);
    for (let j = 0; j < seg; j++) { const A = P(i, j), B = P(i, j + 1); tri(name, c === 'b' ? [[B, sh(i)], [A, sh(i)], [m, sh(i)]] : [[A, sh(i)], [B, sh(i)], [m, sh(i)]], 1); }
  }
  const box = new THREE.Box3(); r = [];
  for (const [name, g] of out) {
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(g.p, 3)); geo.setAttribute('tone', new THREE.Float32BufferAttribute(g.t, 1));
    geo.computeVertexNormals(); geo.computeBoundingBox(); box.union(geo.boundingBox); r.push([name, geo]);
  }
  for (const [, geo] of r) { geo.userData.light = box; geo.userData.soft = o.soft ?? .45; }   // (all the pieces of one garment are lit as one body: see segGeo)
  SHELLS.set(key, r);
  return r;
}
// cut it, dress it in the given materials ({ name: material }) and hang it on a node
function put(p, mats, key, rings, seg, pick, o, x = 0, y = 0, z = 0) {
  let last = null;
  for (const [name, geo] of shell(key, rings, seg, typeof pick === 'string' ? () => pick : pick, o)) last = H.mk(geo, p, mats[name], 1, 1, 1, x, y, z);
  return last;
}
// a round bar along a path [[x, y, z, r], ...] in the yz plane bent round x (horns, bows, tails): rings turned with the path
function tube(key, path, seg, name, o = {}) {
  const n = path.length;
  const rings = path.map((p, i) => { const a = path[Math.max(0, i - 1)], b = path[Math.min(n - 1, i + 1)]; return { y: p[1], cz: p[2], cx: p[0], x: p[3], z: p[4] ?? p[3], t: Math.atan2(b[2] - a[2], b[1] - a[1]), s: p[5] }; });
  return [key, rings, seg, typeof name === 'string' ? () => name : name, o];
}

// a snake's body along any path [[x, y, z, r, flat], ...]: its first piece on the back, the middle ones on the belly
function snake(key, path, seg, name, o = {}) {
  const n = path.length, V = (a, b) => [b[0] - a[0], b[1] - a[1], b[2] - a[2]], nrm = (a) => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); }, X = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  let up = o.up || [0, 1, 0];
  const rings = path.map((p, i) => { const T = nrm(V(path[Math.max(0, i - 1)], path[Math.min(n - 1, i + 1)])), S = nrm(X(T, up)), U = X(S, T); up = o.turn ? U : up; return { cx: p[0], y: p[1], cz: p[2], x: p[3], z: p[3] * (p[4] ?? 1), S, U, s: p[5] }; });
  return [key, rings, seg, typeof name === 'string' ? () => name : name, o];
}

// ---------- weapons ----------
const bladeGeo = new Map();
// a flat pointed blade outline [[along, half width], ...], along +y, thickness t (x)
function blade(key, prof, t, curve = 0) {
  let g = bladeGeo.get(key); if (g) return g;
  const p = [], L = prof[prof.length - 1][0], cz = (y) => curve * (y / L) * (y / L);
  const q = (a, b, c) => p.push(...a, ...b, ...c);
  for (let i = 0; i < prof.length - 1; i++) {
    const [y0, w0] = prof[i], [y1, w1] = prof[i + 1], z0 = cz(y0), z1 = cz(y1);
    for (const s of [1, -1]) {   // two bevelled faces from the ridge to the edges
      const A = [s * t, y0, z0], B = [s * t, y1, z1], e0 = [0, y0, z0 + w0], e1 = [0, y1, z1 + w1], f0 = [0, y0, z0 - w0], f1 = [0, y1, z1 - w1];
      if (s > 0) { q(A, B, e1); q(A, e1, e0); q(A, f0, f1); q(A, f1, B); } else { q(A, e1, B); q(A, e0, e1); q(A, f1, f0); q(A, B, f1); }
    }
  }
  g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); g.computeBoundingBox(); g.userData.soft = 0;
  bladeGeo.set(key, g); return g;
}
const SPEAR = () => blade('spear', [[0, .012], [.05, .045], [.2, .002]], .013);
const SABRE = () => blade('sabre', [[0, .026], [.3, .03], [.42, .036], [.52, .003]], .012, .09);
const AXE = () => blade('axe', [[0, .035], [.08, .055], [.17, .13], [.2, .12]], .016);
function weapon(P, k, A, c) {
  const w = k.weapon, D = AGE[A], { mk, bx, sp } = H;
  if (w === 'spear') {
    put(P.armR, M, 'shaft1.2', [[-.9, .016], [.36, .014]], 5, 'wood', { cap: 't' }, 0, 0, .03);
    mk(SPEAR(), P.armR, D.blade, 1, 1, 1, 0, -.86, .03).rotation.x = PI;   // (the thrust drives this end forward)
    mk(SPEAR(), P.armR, D.blade, 1, 1, 1, 0, .34, .03);
    if (!k.pennant) put(P.armR, { t: c.team }, 'tassel', [[.2, .03], [.28, .026], [.33, .012]], 5, 't', { jit: .2 }, 0, 0, .03);
  } else if (w === 'sword') {
    const s = H.piv(P.armR, 0, -.345, .03); s.rotation.x = PI / 2;
    if (A === 0) bx(s, M.wood, .04, .4, .06, 0, .02, 0); else mk(SABRE(), s, D.blade, 1.3, 1, 1, 0, .03, 0).rotation.y = PI;
    bx(s, D.band, .11, .026, .035, 0, .02, 0); bx(s, M.leatherd, .03, .09, .034, 0, -.07, 0);
  } else if (w === 'bow' || w === 'longbow') {
    const L = w === 'bow' ? 1 : 1.42, b = H.piv(P.armL, 0, -.34, .02); b.scale.setScalar(L); b.rotation.x = .25;
    // the steppe bow: limbs bent back, tips curling forward, a bound grip
    put(b, { w: c.bow || M.woodd, g: D.trim }, ...tube('bow', [[0, -.33, .07, .008], [0, -.28, .03, .013], [0, -.17, .015, .017], [0, -.05, .05, .018], [0, .05, .05, .018], [0, .17, .015, .017], [0, .28, .03, .013], [0, .33, .07, .008]], 4, (i) => i === 3 ? 'g' : 'w', { jit: .06 }));
    bx(b, M.furl, .006, .6, .006, 0, -.3, .035 - .03);
    P.bow = 1; quiver(P, D, c);
  } else if (w === 'staff') {
    put(P.armR, M, 'staff', [[-.6, .016], [.1, .018], [.5, .02]], 5, 'woodd', {}, 0, 0, .03);
    put(P.armR, { b: D.band }, 'staffc', [[.44, .03], [.5, .06], [.56, .05]], 6, 'b', {}, 0, 0, .03);
    put(P.armR, M, 'sfire', [[.5, .03], [.57, .065], [.64, .04], [.73, .004]], 6, 'fire', { jit: .2 }, 0, 0, .03);
  } else if (w === 'drum') {
    const d = H.piv(P.armL, .085, -.24, .05); d.rotation.z = -PI / 2;
    put(d, { h: M.felt, w: M.woodd, t: c.team, r: M.madder }, 'drum', [[-.035, .2], [.03, .215], [.036, .19], [.037, .1], [.038, 0]], 12, (i, j) => i === 0 ? 'w' : i === 1 ? 't' : i === 2 ? (j % 3 ? 'h' : 'r') : 'h', { cap: 'b', jit: .05 });
    put(P.armR, M, 'stick', [[-.6, .035], [-.54, .03], [-.53, .012], [-.3, .012]], 5, (i) => i ? 'wood' : 'furl', { cap: 'b' }, 0, 0, .06);
  } else if (w === 'axe') {
    put(P.armR, M, 'axeh', [[-.72, .018], [.32, .017]], 5, 'woodd', { cap: 't' }, 0, 0, .03);
    const a = H.piv(P.armR, 0, .18, .04); a.rotation.x = PI / 2; mk(AXE(), a, D.blade, 1.4, .95, .95, 0, 0, 0);
    bx(P.armR, D.blade, .035, .08, .07, 0, .14, .0); bx(P.armR, D.band, .045, .03, .045, 0, .05, .03);
  } else if (w === 'mace') {
    put(P.armR, M, 'maceh', [[-.44, .02], [.16, .018]], 5, 'leatherd', {}, 0, 0, .03);
    put(P.armR, { a: D.blade, b: D.band }, 'maceb', [[.08, .03], [.12, .035], [.15, .085], [.23, .1], [.31, .075], [.36, .02]], 8, (i, j) => i < 1 ? 'b' : j % 2 ? 'a' : 'b', { cap: 't', soft: .2 }, 0, 0, .03);
  } else if (w === 'pike') {
    put(P.armR, M, 'shaft1.75', [[-.5, .018], [1.25, .015]], 5, 'wood', {}, 0, 0, .03);
    mk(SPEAR(), P.armR, D.blade, 1.2, 1.25, 1.2, 0, 1.22, .03);
    put(P.armR, { t: c.team }, 'tasselp', [[1.04, .045], [1.14, .038], [1.23, .014]], 6, 't', { jit: .2 }, 0, 0, .03);
  } else if (w === 'xbow') {
    bx(P.armR, M.wood, .05, .42, .06, 0, -.72, 0); bx(P.armR, D.band, .055, .03, .065, 0, -.5, 0);
    const b = H.piv(P.armR, 0, -.69, .0); b.rotation.z = PI / 2;
    put(b, { w: M.woodd, g: D.blade }, 'xbow', [[-.2, .012, .016], [-.1, .018, .022], [.1, .018, .022], [.2, .012, .016]], 4, (i) => i === 1 ? 'g' : 'w', {});
    P.gun = 1; quiver(P, D, c);
  }
}
function quiver(P, D, c) {   // arrows at the hip and shoulder, their feathers up
  const q = H.piv(P.torso, -.08, .0, -.125); q.rotation.z = -.38;
  put(q, { l: M.leather, b: D.band, t: c.team }, 'quiver', [[0, .035], [.05, .042], [.2, .05], [.25, .056], [.27, .05]], 6, (i) => i === 3 ? 'b' : i === 1 ? 'l' : i === 2 ? 't' : 'l', { cap: 'b' });
  for (const [x, z] of [[-.02, 0], [.02, .012], [0, -.02]]) { H.bx(q, M.woodl, .008, .09, .008, x, .25, z); H.bx(q, M.white, .022, .05, .008, x, .31, z); }
}
function shield(P, k, A, c) {
  const D = AGE[A], s = H.piv(P.armL, .075, -.25, .02); s.rotation.z = -PI / 2;   // (its face looks away from the body)
  const m = { t: c.team, r: A === 0 ? M.woodd : D.band, w: A === 0 ? M.hide : A === 1 ? M.leather : M.woodd, b: A === 0 ? M.bone : D.band, f: D.trim };
  if (k.shield === 'tower') {   // Kargı Başı: a tall curved shield
    put(s, m, 'shT', [{ y: 0, x: .3, z: .17 }, { y: .022, x: .3, z: .17 }, { y: .035, x: .255, z: .135 }, { y: .05, x: .08, z: .06 }, { y: .07, x: 0, z: 0 }], 8, (i) => i < 2 ? 'r' : i === 2 ? 't' : 'b', { cap: 'b', back: 'w', jit: .1 });
    return;
  }
  const R = k.cav ? .15 : .185;   // the round kalkan: metal rim, the player's field, a boss
  put(s, m, 'sh' + R + (A === 0 ? 'a' : ''), [[0, R], [.02, R], [.034, R * .8], [.045, R * .42], [.05, R * .34], [.075, 0]], 10, (i, j) => i < 2 ? 'r' : i === 2 ? (A === 0 && j % 2 ? 'w' : 't') : i === 3 ? 'w' : 'b', { cap: 'b', back: 'w', jit: .1 });
}

// ---------- people ----------
const LEG = [[-.38, .052, .058], [-.28, .05, .054], [-.2, .06, .064], [-.2, .068, .072], [-.16, .068, .072], [-.16, .055, .058], [-.05, .072, .078], [.02, .06, .066]];
function legs(P, m) {
  for (const l of [P.legL, P.legR]) {
    put(l, m, 'leg', LEG, 6, (i) => i === 2 || i > 5 ? null : i < 2 ? 'boot' : i < 5 ? 'cuff' : 'leg', { jit: .1 });
    H.bx(l, m.boot, .09, .06, .15, 0, -.38, .035);
    H.bx(l, m.boot, .05, .04, .05, 0, -.35, .11).rotation.x = -.5;   // the boot's turned-up toe
  }
}
const TORSO = [[0, .128, .09], [.09, .14, .1], [.18, .158, .11], [.27, .176, .112], [.34, .16, .092], [.38, .062, .058]];
function torso(P, m, long, bare) {
  if (bare) put(P.torso, m, 'torso', TORSO, 10, (i) => i === 4 ? 'trim' : 'coat', { jit: .07 });
  put(P.torso, m, ...tube('lapel', [[.04, .352, .072, .017, .008], [.036, .31, .108, .017, .008], [.015, .24, .118, .017, .008], [-.015, .16, .117, .017, .008], [-.04, .07, .102, .017, .008]], 4, 'trim', { jit: .05 }));   // the kaftan closes over the breast on a slant
  const y = long ? -.27 : -.2, w = long ? .21 : .2;
  put(P.torso, m, 'skirt' + (long ? 'L' : ''), [{ y, x: w, z: w * .84, cz: 0, s: .8 }, { y: y + .035, x: w - .008, z: w * .84 - .008, s: .85 }, { y: -.06, x: .162, z: .128 }, { y: .03, x: .132, z: .096 }], 10, (i, j) => i === 0 ? (j ? 'trim' : 'leg') : j === 0 && i === 1 ? 'leg' : 'coat', { jit: .08, both: false });
}
function sash(P, team, end, w = 1) {   // the kuşak, its ends hanging
  const m = { t: team, l: M.leatherd, b: end };
  put(P.torso, m, 'sash' + w, [[-.012, .142 * w, .106 * w], [.02, .152 * w, .115 * w], [.07, .15 * w, .113 * w], [.095, .14 * w, .1 * w]], 10, 't', { jit: .12 });
  const e = H.piv(P.torso, .065, 0, .108 * w); e.rotation.x = -.24;
  H.bx(e, team, .055, .17, .016, 0, -.17, 0); H.bx(e, end, .06, .022, .02, 0, -.185, 0);
  H.bx(P.torso, end, .05, .05, .02, -.02, .015, .108 * w);
}
function arms(P, m, plate) {
  for (const a of [P.armL, P.armR]) {
    put(a, m, 'arm', [[-.33, .037], [-.2, .046], [-.2, .055], [-.17, .057], [-.08, .06], [.0, .068], [.035, .045], [.045, 0]], 6, (i) => i === 0 ? 'cuff' : i === 1 ? null : i === 2 ? 'trim' : 'sleeve', { jit: .08 });
    H.mk(HAND, a, M.skin, .082, .082, .088, 0, -.352, .005);
    if (plate) put(a, m, 'pauld', [[-.12, .082, .084], [-.05, .082, .084], [-.05, .074, .076], [.02, .076, .076], [.065, .04], [.07, 0]], 7, (i) => i === 0 ? 'p2' : i < 2 ? 'trim' : 'p1', { jit: .1 });
  }
}
const BALL = new THREE.SphereGeometry(.5, 7, 5), DOT = new THREE.OctahedronGeometry(.5, 0);
const HEAD = new THREE.SphereGeometry(.5, 7, 5), HAND = new THREE.SphereGeometry(.5, 5, 3);
function face(P, V, old) {
  const h = P.head;
  H.mk(HEAD, h, M.skin, .178, .195, .178, 0, .088, 0);
  for (const s of [1, -1]) { H.bx(h, M.black, .024, .024, .012, s * .036, .095, .083); H.bx(h, M.hair, .042, .012, .012, s * .037, .126, .084); }
  H.bx(h, M.skin, .026, .035, .026, 0, .062, .084);   // nose
  if (V) put(h, M, 'hairb', [[-.02, .05, .05, -.05], [.06, .096, .094, -.012], [.13, .095, .095, -.008]], 6, 'hair', { from: 1.5, to: TAU - 1.5 });
  else {
    put(h, { h: old || M.hair }, 'beard', [[-.035, .03, .03, .06], [.0, .058, .045, .05], [.045, .088, .04, .055]], 5, 'h', { from: -1.5, to: 1.5, both: true, cap: 'b' });
    for (const s of [1, -1]) { const q = H.bx(h, old || M.hair, .05, .016, .02, s * .03, .044, .088); q.rotation.z = s * -.4; }   // moustache
  }
  H.bx(h, old || M.hair, .035, .17, .032, .05, -.09, -.075); H.bx(h, old || M.hair, .035, .17, .032, -.05, -.09, -.075);   // two braids
}
// ---------- headgear ----------
const brim = (h, m, k = 1) => put(h, { f: m }, 'brim' + k, [[.092, .1 * k], [.105, .118 * k], [.145, .12 * k], [.165, .098 * k]], 8, 'f', { jit: .2 });
const cone = (h, m, H1 = .3, tip) => { put(h, { c: m, t: tip || m }, 'cap' + H1 + (tip ? 't' : ''), [[.14, .1], [.14 + H1 * .3, .088], [.14 + H1 * .65, .05], [.14 + H1, .012], [.15 + H1, 0]], 8, (i) => tip && i > 1 ? 't' : 'c', { jit: .1 }); };
function helm(h, D, c, o = {}) {   // the pointed steppe helmet: ribbed plates, a browband, mail or leather over the neck
  put(h, { a: D.plate, b: D.plate2, r: D.band, n: o.neck || M.leather }, 'helm', [[.085, .108], [.125, .112], [.125, .104], [.2, .092], [.265, .052], [.31, .02], [.375, .006]], 8, (i, j) => i < 2 ? 'r' : i > 3 ? 'r' : j % 2 ? 'a' : 'b', { jit: .08, soft: .5 });
  put(h, { n: o.neck || M.leather }, 'avent', [[-.06, .135, .12, -.01], [.03, .12, .112], [.1, .106]], 8, 'n', { from: 1.15, to: TAU - 1.15, both: true, jit: .2 });
  if (o.nose) H.bx(h, D.band, .02, .075, .015, 0, .055, .105);
  if (o.crest) put(h, { t: c.team }, 'crest', [[.23, .035, .03, -.1], [.32, .05, .04, -.07], [.4, .034, .032, -.02], [.43, .006]], 6, 't', { jit: .22 });
  if (o.turban) put(h, { w: o.turban, t: c.team }, 'turb', [[.075, .1], [.09, .128], [.13, .134], [.165, .1]], 8, (i, j) => (j + i) % 4 === 0 ? 't' : 'w', { jit: .12 });
}
function headgear(P, hs, A, k, c) {
  const h = P.head, D = AGE[A], { bx } = H, T = c.team;
  switch (hs) {
    case 'villager':
      if (A === 0) { put(h, { h: M.hair, t: T }, 'v0', [[.1, .098], [.13, .1], [.175, .085], [.205, .03], [.21, 0]], 8, (i) => i ? 'h' : 't', { jit: .16 }); }
      else if (A === 1) { put(h, { c: D.coat, t: T, b: D.brim }, 'v1', [[.09, .102], [.125, .11], [.165, .104], [.165, .096], [.25, .07], [.31, .025], [.32, 0]], 8, (i) => i < 1 ? 'b' : i < 3 ? 't' : 'c', { jit: .1 }); }
      else if (A === 2) { brim(h, D.brim); cone(h, T, .12); }
      else if (A === 3) { put(h, { c: M.madder, t: T, g: D.trim }, 'v3', [[.09, .1], [.11, .116], [.16, .12], [.18, .098], [.27, .09], [.285, 0]], 8, (i) => i < 3 ? 't' : 'c', { jit: .1 }); }
      else { put(h, { c: M.white, t: T, g: M.gold }, 'v4', [[.085, .1], [.105, .125], [.16, .132], [.185, .1], [.225, .075], [.25, .02], [.255, 0]], 8, (i, j) => i < 3 ? (j % 3 ? 'c' : 't') : 't', { jit: .1 }); }
      break;
    case 'hide':   // the first age: a pelt over the head, horn tips on it
      put(h, { f: M.fur, t: T, d: M.furd }, 'hd0', [[-.05, .12, .115, -.02], [.07, .114, .11, -.01], [.12, .112], [.18, .092], [.215, .03], [.22, 0]], 8, (i, j) => i < 2 && (j < 2 || j > 6) ? null : i === 2 ? 't' : j % 2 ? 'f' : 'd', { jit: .2, both: true });
      for (const s of [1, -1]) put(h, { b: M.bone }, ...tube('hornT' + s, [[s * .085, .16, 0, .022], [s * .125, .2, .01, .017], [s * .13, .26, .02, .003]], 5, 'b'));
      break;
    case 'helm': helm(h, D, c, { nose: A >= 2, crest: !k.plume || A === 1, neck: A >= 2 ? D.plate2 : M.leather }); break;
    case 'cap': brim(h, D.brim); put(h, { a: D.plate, b: D.plate2, t: D.band }, 'capm', [[.15, .098], [.21, .08], [.255, .04], [.28, .012], [.31, 0]], 8, (i, j) => i > 1 ? 't' : j % 2 ? 'a' : 'b', { jit: .08 }); break;
    case 'hood': brim(h, D.brim); cone(h, T, .2, D.trim); break;
    case 'long': put(h, { c: D.coat2, t: T, f: D.brim }, 'hoodl', [[-.07, .15, .12, -.02], [.06, .118, .115, -.01], [.13, .112, .112, -.005], [.2, .085, .09, -.02], [.24, .03, .04, -.05], [.25, 0, 0, -.06]], 8, (i, j) => i < 2 && (j < 1 || j > 7) ? null : i === 1 && (j === 1 || j === 7) ? 'f' : i === 2 ? 't' : 'c', { both: true, jit: .1 }); bx(h, D.trim, .02, .11, .012, .1, .15, -.03).rotation.z = -.3; break;   // Tirendaz: a hunter's hood with a feather
    case 'ghost': { const q = ghostMats();   // Körmös: a bone face under a torn hood, cold eyes
      put(h, { g: q.g, d: q.d, t: T }, 'ghost', [[-.12, .155, .13, -.03], [.04, .125, .12, -.015], [.13, .118, .116, -.008], [.2, .09, .095, -.02], [.26, .03, .04, -.06], [.27, 0, 0, -.07]], 8, (i, j) => i < 2 && (j < 1 || j > 7) ? null : i === 2 ? 't' : j % 2 ? 'g' : 'd', { both: true, jit: .2 });
      H.mk(HEAD, h, q.b, .178, .19, .178, 0, .085, .004); for (const s of [1, -1]) { bx(h, M.black, .05, .04, .012, s * .04, .08, .088); bx(h, q.e, .026, .02, .012, s * .04, .09, .094); } bx(h, M.black, .06, .012, .012, 0, .03, .086);
      break; }
    case 'levent':   // Levent: a red cap wound with the player's cloth, its end hanging at the side
      put(h, { r: M.madder, t: T }, 'levc', [[.08, .1], [.095, .122], [.14, .13], [.18, .112], [.18, .092], [.26, .085], [.285, .06], [.29, 0]], 9, (i) => i < 3 ? 't' : 'r', { jit: .12 });
      bx(h, T, .05, .2, .02, .115, -.08, -.03).rotation.z = .12; bx(h, M.gold, .03, .03, .02, 0, .125, .125);
      break;
    case 'steppe': put(h, { c: T, f: D.brim, g: D.trim }, 'step', [[-.03, .118, .11, -.015], [.08, .112, .11, -.008], [.095, .12], [.15, .122], [.165, .1], [.27, .06], [.35, .02], [.37, 0]], 8, (i, j) => i === 0 && (j < 2 || j > 6) ? null : i < 1 ? 'c' : i < 4 ? 'f' : i > 5 ? 'g' : 'c', { jit: .12, both: true }); break;
    case 'xbow': helm(h, D, c, { nose: 1, neck: M.leather }); put(h, { t: T }, 'wrapx', [[.09, .112], [.105, .122], [.14, .122], [.155, .106]], 8, 't', { jit: .14 }); break;
    case 'sivri': helm(h, D, c, { neck: D.plate2, turban: A >= 3 ? M.white : null, crest: k.plume || A === 2 }); break;
    case 'great': helm(h, D, c, { nose: 1, neck: D.plate2, crest: 1 }); break;
    case 'band':   // Serdengeçti: shaven sides, a topknot, a red headband, white feathers
      put(h, { h: M.hair, r: M.madder, g: D.band }, 'band', [[.095, .1], [.105, .108], [.145, .106], [.15, .097], [.19, .07], [.21, .02], [.215, 0]], 8, (i) => i < 3 ? 'r' : 'h', { jit: .14 });
      put(h, M, ...tube('knot', [[0, .19, -.02, .02], [0, .24, -.05, .03], [0, .2, -.12, .025], [0, .1, -.14, .008]], 5, 'hair'));
      for (const s of [-1, 1]) { const f = bx(h, s > 0 ? M.white : M.furl, .032, .15, .012, s * .03, .15, -.07); f.rotation.set(-.5, 0, s * -.3); } break;
    case 'bostanci': put(h, { r: M.madder, g: M.gold, t: T }, 'bost', [[.085, .1], [.1, .118], [.145, .118], [.16, .1], [.3, .085, .085, -.01], [.44, .05, .05, -.05], [.5, .02, .03, -.1], [.49, 0, 0, -.13]], 8, (i) => i < 3 ? 't' : i === 3 ? 'g' : 'r', { jit: .08 }); break;
    case 'wolf': {   // Gökbörü: the wolf's own head and hide over his
      put(h, { a: M.wolf, d: M.wolfd, t: T }, 'wolfh', [[-.14, .15, .14, -.05], [.02, .125, .125, -.025], [.1, .118, .12, -.01], [.17, .105, .11, 0], [.225, .06, .07, 0], [.235, 0]], 8, (i, j) => i < 2 && (j < 2 || j > 6) ? null : j === 4 || j === 3 || j === 5 ? 'd' : 'a', { both: true, jit: .16 });
      put(h, { a: M.wolf, d: M.black }, ...tube('snout', [[0, .17, .06, .06, .045], [0, .165, .13, .048, .036], [0, .15, .185, .03, .024], [0, .15, .195, .004]], 6, (i) => i > 1 ? 'd' : 'a'));
      for (const s of [1, -1]) { put(h, { d: M.wolfd }, 'ear' + s, [[.2, .03, .022, -.01, s * .065], [.3, .002, .002, -.02, s * .08]], 4, 'd'); bx(h, M.gold, .016, .014, .012, s * .04, .19, .1); }
      break; }
    case 'veil': put(h, { c: M.robe, t: T, g: M.gold }, 'veil', [[-.05, .135, .12, -.01], [.045, .108, .108], [.08, .1, .102], [.115, .112], [.155, .116], [.18, .09], [.215, .03], [.22, 0]], 8, (i, j) => i === 2 && (j < 2 || j > 6) ? null : i === 1 && (j < 2 || j > 6) ? 'c' : i === 3 || i === 4 ? 't' : 'c', { both: true, jit: .1 }); break;
    case 'bork': {   // Yeniçeri: the tall white felt börk, its fall down the back, a gold spoon case in front
      put(h, { w: M.white, g: M.gold, t: T }, 'bork', [[.085, .1], [.1, .114], [.145, .114], [.15, .1], [.27, .1, .075, -.005], [.36, .1, .045, -.035], [.4, .09, .03, -.075], [.4, .08, .01, -.1]], 8, (i) => i < 2 ? 't' : i === 2 ? 'g' : 'w', { jit: .06, cap: 't' });
      const f = H.piv(h, 0, .4, -.09); f.rotation.x = .16; bx(f, M.white, .17, .34, .03, 0, -.34, 0); bx(f, M.gold, .172, .025, .034, 0, -.34, 0);
      bx(h, M.gold, .035, .13, .02, 0, .14, .1); break; }
    case 'kamcap': {   // the shaman's cap: dark felt, owl feathers, for the Kara Kam a fringe over the eyes
      put(h, { d: M.robed, t: T, b: M.bone }, 'kam', [[.08, .104], [.1, .114], [.145, .114], [.16, .096], [.22, .075], [.25, .02], [.255, 0]], 8, (i, j) => i < 3 ? (i === 1 ? 't' : 'd') : 'd', { jit: .12 });
      for (const s of [-2, -1, 0, 1, 2]) { const f = bx(h, s % 2 ? M.white : M.wolf, .032, .2 - Math.abs(s) * .025, .012, s * .036, .17, -.02); f.rotation.z = s * -.24; }
      if (k.fringe) for (const x of [-.075, -.045, -.015, .015, .045, .075]) bx(h, M.robed, .022, .085, .014, x, .025, .1 - Math.abs(x) * .35);
      else for (const s of [1, -1]) put(h, M, ...tube('antl' + s, [[s * .06, .2, -.02, .014], [s * .13, .27, -.02, .012], [s * .15, .36, .0, .003]], 4, 'bone'));
      break; }
  }
}
const cape = (P, m, L = 1) => put(P.torso, m, 'cape' + L, [{ y: -.24 * L, x: .2, z: .225, cz: 0, s: .85 }, { y: -.2 * L, x: .198, z: .215 }, { y: 0, x: .185, z: .165 }, { y: .2, x: .18, z: .14 }, { y: .33, x: .145, z: .108 }, { y: .385, x: .07, z: .07 }], 6, (i) => i === 0 ? 'trim' : 't', { from: 1.95, to: TAU - 1.95, both: true, jit: .1 });
const mantle = (P, m, fur) => put(P.torso, m, 'mant' + (fur ? 'f' : ''), [{ y: .17, x: .232, z: .168, s: .85 }, { y: .2, x: .228, z: .165 }, { y: .29, x: .2, z: .146 }, { y: .355, x: .115, z: .1 }, { y: .4, x: .074, z: .07 }], 10, (i) => i === 0 || i === 3 ? 'trim' : 't', { jit: fur ? .22 : .1 });
// armour over the coat: overlapping rows of small plates (the lamellar of the steppe), from the second age on
function lamellar(P, D, full) {
  const m = { a: D.plate, b: D.plate2, r: D.band };
  put(P.torso, m, 'lam', [[.055, .165, .127], [.125, .158, .12], [.115, .175, .132], [.195, .168, .124], [.185, .184, .134], [.27, .17, .12], [.26, .184, .13], [.34, .152, .1], [.375, .08, .07]], 10, (i, j) => i === 7 ? 'r' : i % 2 ? null : (j + (i >> 1)) % 2 ? 'a' : 'b', { jit: .1, soft: .3 });
  if (full) put(P.torso, m, 'lams', [{ y: -.17, x: .212, z: .176, s: .85 }, { y: -.08, x: .186, z: .15 }, { y: -.095, x: .194, z: .157 }, { y: .0, x: .154, z: .116 }], 10, (i, j) => j === 0 || i === 1 ? null : i === 0 && j % 2 ? 'b' : (j + i) % 2 ? 'a' : 'b', { jit: .1, soft: .3 });
}

// what each soldier wears over the common dress: arm (0 none, 1 vest, 2 vest and skirt), cape, mantle, head
const WEAR = {
  spearman: { arm: 1, head: 'cap', mantle: 1 }, swordsman: { arm: 1, head: 'helm', cape: 1, plate: 1 }, archer: { head: 'hood', mantle: 1 },
  heavyinf: { head: 'band', fur: 1, cape: 1 }, crossbow: { arm: 1, head: 'xbow', mantle: 1 }, longbow: { head: 'long', mantle: 1, long: 1 },
  sharpshooter: { head: 'veil', mantle: 1, dark: 1 }, bayonet: { arm: 2, head: 'sivri', plate: 1, mantle: 1 }, guardsman: { arm: 2, head: 'bostanci', cape: 1, plate: 1 },
  musketeer: { kaftan: 1, head: 'bork', long: 1, mantle: 1 }, yeniceri: { kaftan: 1, head: 'bork', long: 1, cape: 1 }, rifleman: { head: 'wolf', wolf: 1 },
  lightcav: { head: 'hood', mantle: 1 }, atliokcu: { head: 'steppe', mantle: 1 }, knight: { arm: 2, head: 'sivri', cape: 1, plate: 1 },
  cuirassier: { arm: 2, head: 'sivri', cape: 1, plate: 1 }, atliyeniceri: { kaftan: 1, head: 'bork', cape: 1 },
  kormos: { ghost: 1, head: 'ghost', long: 1, cape: 1, fur: 1 }, levent: { head: 'levent', cape: 0, mantle: 0, sea: 1 },
  karakam: { robe: 1, head: 'kamcap', mantle: 1, long: 1 }, baksi: { robe: 1, head: 'kamcap', long: 1, mantle: 1 },
};
let GH = null, SM = null;
const ghostMats = () => GH || (GH = { g: H.mat(0x8c9a92, 1), d: H.mat(0x46534f, 1), b: H.mat(0xcfcdb8, .95), e: H.mat(0x9ff0d0, .5, 0, 0x3fd0a0) });
let ER = null;
const erlikMats = () => ER || (ER = { r: H.mat(0x6b2f2c, .95), rd: H.mat(0x4a2326, .95), i: H.mat(0x5d6470, .7, .15), i2: H.mat(0x7f8894, .65, .15), h: H.mat(0x35323a, .95), h2: H.mat(0x77727c, .95), sk: H.mat(0xa3aea4, .95), fl: H.mat(0x4a4245, .95), fd: H.mat(0x363034, .95) });
const seaMats = () => SM || (SM = { w: H.mat(0xc9bd9f, .95), b: H.mat(0x35556b, .95) });
export const dressed = (type, k) => !!(k && (k.villager || k.healer || WEAR[type]));
const TOOLS = ['axe', 'pick', 'hoe', 'hammer'];

export function dressHuman(g, color, type, k, P, AR) {
  const A = Math.max(0, Math.min(4, AR | 0)), D = AGE[A], { piv, bx, mk } = H, V = !!k.villager, W = WEAR[type] || {};
  if (k.healer) return dressHealer(g, color, P, A);
  const team = teamCloth(color), c = { team };
  let coat = D.coat, coat2 = D.coat2, trim = D.trim, leg = D.leg;
  if (W.kaftan) { coat = M.madder; coat2 = coat; trim = M.gold; }
  if (W.robe) { coat = M.robe; coat2 = M.robed; trim = type === 'baksi' ? M.madder : M.bone; leg = M.robed; }
  if (W.dark) { coat = D.leg; coat2 = M.robe; }
  if (W.wolf) { coat = M.wolfd; coat2 = M.wolfd; trim = M.wolf; }
  if (W.ghost) { const q = ghostMats(); coat = q.g; coat2 = q.d; trim = q.b; leg = q.d; }   // Körmös: ashen grave cloth
  if (W.sea) { const q = seaMats(); coat = q.w; coat2 = q.w; leg = q.b; trim = M.madder; }   // Levent: a linen shirt, wide sea-blue trousers
  if (V && A === 4) coat2 = D.coat;
  const m = { coat, trim, leg, boot: D.boot, cuff: M.leather, sleeve: coat2, p1: D.plate, p2: D.plate2, t: team };
  P.legL = piv(g, .075, .38, 0); P.legR = piv(g, -.075, .38, 0); legs(P, m);
  P.torso = piv(g, 0, .38, 0); torso(P, m, W.long, !W.arm);
  if (W.arm) lamellar(P, D, W.arm > 1);
  sash(P, team, D.band);
  P.head = piv(P.torso, 0, .37, 0); if (!W.ghost) face(P, V);
  P.armL = piv(P.torso, .2, .33, 0); P.armR = piv(P.torso, -.2, .33, 0);
  arms(P, { ...m, cuff: W.arm ? D.plate2 : V ? M.skin : M.leather, trim: V ? coat2 : trim }, W.plate);
  if (W.cape) cape(P, { t: team, trim: W.kaftan ? M.gold : trim });
  if (W.cape && !W.fur) put(P.torso, { t: team, g: D.band }, 'collar', [[.27, .195, .142], [.31, .2, .14], [.365, .125, .1], [.4, .075, .07]], 9, 't', { jit: .12 });
  if (W.mantle) mantle(P, { t: team, trim });
  if (W.fur) mantle(P, { t: M.wolf, trim: M.wolfd }, 1);
  if (W.wolf) mantle(P, { t: M.wolf, trim: team }, 1);
  if (V) {   // the plain folk: a neckerchief and a patch pocket, so the player's colour shows from behind too
    put(P.torso, { t: team }, 'scarf', [[.275, .165, .136], [.34, .172, .112], [.395, .085, .08]], 8, 't', { jit: .14 });
    if (A >= 1) put(P.torso, { v: D.coat2, t: trim }, 'vest', [[.06, .148, .112], [.18, .17, .122], [.3, .176, .124]], 10, (i, j) => j < 2 || j > 8 ? null : i ? 'v' : 't', { jit: .08 });
  }
  headgear(P, V ? 'villager' : A === 0 && (W.head === 'cap' || W.head === 'helm') ? 'hide' : W.head, A, k, c);
  weapon(P, k, A, c);
  if (k.shield) shield(P, k, A, c);
  if (k.falcon) {   // Çakır Göz's falcon on the shoulder
    const f = piv(P.torso, .2, .4, 0);
    put(f, { a: M.falcon, b: M.furl }, 'falc', [[0, .03], [.05, .062, .07], [.12, .055, .06], [.16, .04], [.2, .042, .046, .012], [.235, .02, .02, .01], [.24, 0]], 7, (i, j) => i < 3 && (j < 1 || j > 6) ? 'b' : 'a', { jit: .16 });
    bx(f, M.gold, .016, .018, .035, 0, .185, .06); for (const s of [1, -1]) bx(f, M.furd, .02, .14, .09, s * .058, .0, -.02).rotation.x = .3;
  }
  if (k.pennant) { const q = bx(P.armR, team, .014, .13, .24, 0, .16, -.11); q.rotation.x = .12; bx(P.armR, D.trim, .018, .03, .24, 0, .15, -.11).rotation.x = .12; }   // Akıncı: a pennant flying from the lance
  if (k.tug) {   // Kapıkulu: the horse-tail tuğ on the back
    const q = piv(P.torso, 0, .05, -.16);
    put(q, { w: M.woodd, h: M.white, g: M.gold, t: team }, 'tug', [[0, .014], [.5, .014], [.5, .075], [.62, .062], [.74, .03], [.74, .035], [.8, .045], [.86, .004]], 6, (i) => i === 0 ? 'w' : i < 2 ? 'h' : i === 2 ? 'h' : i === 3 ? 't' : 'g', { jit: .16 });
  }
  if (V) {
    P.tools = {};
    const D2 = A === 0 ? M.stone : A === 1 ? M.bronze : M.steel, wd = A === 0 ? M.woodd : M.wood;
    for (let i = 0; i < 4; i++) {
      const tg = piv(P.armR, 0, -.34, 0); tg.visible = false; P.tools[TOOLS[i]] = tg;
      bx(tg, wd, .032, .032, .42, 0, -.016, .2);
      if (i === 0) { const a = piv(tg, 0, .0, .37); a.rotation.x = PI; mk(AXE(), a, D2, 1.5, .85, .75, 0, 0, 0); }
      else if (i === 1) { const a = piv(tg, 0, .0, .4); a.rotation.x = PI; mk(SPEAR(), a, D2, 1.6, 1, .8, 0, 0, 0); const b = piv(tg, 0, 0, .4); mk(SPEAR(), b, D2, 1.6, .8, .8, 0, 0, 0); }
      else if (i === 2) bx(tg, D2, .13, .1, .025, 0, -.1, .41);
      else bx(tg, D2, .09, .09, .15, 0, -.045, .36);
    }
    P.bundle = bx(P.torso, M.wood, .24, .22, .14, 0, .1, -.16); P.bundle.visible = false; P.bundle.userData.dyn = 1;   // (material swapped per load)
    if (k.spec === 'wood') {   // Oduncu: a big axe across the back
      const ax = piv(P.torso, 0, .1, -.15); ax.rotation.z = .65; bx(ax, wd, .038, .6, .038, 0, -.06, 0);
      const b = piv(ax, 0, .4, 0); b.rotation.z = -PI / 2; mk(AXE(), b, D2, 1.6, 1.15, 1, 0, 0, 0).rotation.y = PI / 2; bx(ax, M.madder, .05, .04, .05, 0, .28, 0);
    } else if (k.spec === 'mine') {   // Madenci: a pick across the back, a leather apron
      const pk = piv(P.torso, 0, .1, -.15); pk.rotation.z = -.65; bx(pk, wd, .038, .56, .038, 0, -.06, 0);
      for (const s of [1, -1]) { const b = piv(pk, 0, .42, 0); b.rotation.z = s * PI / 2; mk(SPEAR(), b, D2, 2, 1.2, .9, 0, 0, 0); }
      put(P.torso, { l: M.leather, d: M.leatherd }, 'apron', [{ y: -.17, x: .205, z: .175 }, { y: -.02, x: .165, z: .132 }, { y: .12, x: .16, z: .124 }, { y: .26, x: .176, z: .128 }], 3, (i) => i === 1 ? 'd' : 'l', { from: -.62, to: .62 });
    }
  }
}
// Kam Ana, the healer: a long robe, the player's hooded mantle, bone and bronze about her neck, a staff with the healing light
function dressHealer(g, color, P, A) {
  const D = AGE[A], { piv, bx } = H, team = teamCloth(color), robe = [D.coat, D.coat, M.felt, D.coat, M.white][A], sec = D.coat2, trim = D.trim;
  P.legL = piv(g, .06, .38, 0); P.legR = piv(g, -.06, .38, 0);
  for (const l of [P.legL, P.legR]) bx(l, D.boot, .07, .06, .12, 0, -.38, .03);
  put(g, { r: robe, t: trim, s: team }, 'hrobe', [{ y: 0, x: .235, z: .19, s: .7 }, { y: .05, x: .228, z: .184, s: .8 }, { y: .22, x: .175, z: .138 }, { y: .4, x: .125, z: .09 }], 12, (i, j) => i === 0 ? 't' : j === 0 ? 's' : j === 1 || j === 11 ? 't' : 'r', { jit: .09 });
  P.torso = piv(g, 0, .38, 0);
  put(P.torso, { coat: robe, trim }, 'htorso', [[0, .12, .086], [.12, .125, .1], [.24, .145, .108], [.33, .12, .088], [.37, .055, .052]], 10, (i, j) => j === 0 ? 'trim' : 'coat', { jit: .07 });
  sash(P, sec, D.band, .93);
  mantle(P, { t: team, trim });
  for (const [x, y] of [[-.05, .2], [0, .17], [.05, .2]]) bx(P.torso, A >= 3 ? M.gold : A ? M.bronze : M.bone, .025, .045, .016, x, y, .15 - Math.abs(x) * .25);   // charms
  P.head = piv(P.torso, 0, .36, 0);
  H.mk(HEAD, P.head, M.skin, .165, .18, .165, 0, .08, 0);
  for (const s of [1, -1]) { bx(P.head, M.black, .022, .022, .012, s * .034, .085, .077); bx(P.torso, M.hair, .03, .2, .028, s * .06, .16, .13); }
  put(P.head, { t: team, f: trim, d: sec }, 'hhood', [[-.05, .13, .115, -.02], [.05, .112, .106, -.008], [.12, .108, .108], [.18, .085, .092, -.01], [.225, .03, .045, -.03], [.235, 0, 0, -.04]], 8, (i, j) => i < 2 && (j < 1 || j > 7) ? null : i < 3 && (j < 2 || j > 6) ? 'f' : 't', { both: true, jit: .08 });
  if (A < 3) for (const s of [1, -1]) put(P.head, M, ...tube('hant' + s, [[s * .05, .18, -.01, .012], [s * .11, .25, -.01, .011], [s * .13, .33, .01, .003]], 4, 'bone'));
  else put(P.head, { g: M.gold }, 'hcrown', [[.115, .112], [.15, .114], [.2, .118]], 8, (i, j) => i === 1 && j % 2 ? null : 'g', { both: true });
  P.armL = piv(P.torso, .165, .3, 0); P.armR = piv(P.torso, -.165, .3, 0);
  for (const a of [P.armL, P.armR]) {   // wide sleeves
    put(a, { r: robe, t: trim }, 'hsl', [[-.31, .068, .072], [-.27, .066, .07], [-.08, .052], [.02, .054], [.045, 0]], 7, (i) => i === 0 ? 't' : 'r', { jit: .08 });
    H.mk(HAND, a, M.skin, .068, .068, .075, 0, -.33, 0);
  }
  const st = piv(P.armR, 0, -.33, .03); st.rotation.x = .3;   // (against the arm's resting angle, so it stands upright: _animHuman)
  put(st, { w: M.woodd, b: D.band }, 'hstaff', [[-.32, .015], [.2, .017], [.58, .02], [.6, .034], [.64, .036]], 5, (i) => i > 1 ? 'b' : 'w', {});
  for (const s of [1, -1]) put(st, { b: A >= 3 ? M.gold : M.woodd }, ...tube('hcr' + s, [[s * .02, .62, 0, .014], [s * .07, .7, 0, .013], [s * .06, .8, 0, .005]], 4, 'b'));
  H.sp(st, M.orb, .048, 0, .74, 0);
  bx(st, team, .05, .12, .02, .03, .5, 0);
  P.staff = 1;
}

// ---------- horses ----------
// a steppe horse: short, deep in the chest, an upright mane; the same pivots and length as before (hbody / hhead / hl), so
// _animHorse and the GPU pose carry it. rider: { k, A, color } hangs the tack on it
const HB = [{ z: -.45, y: .63, x: .05, r: .06 }, { z: -.4, y: .63, x: .125, r: .13 }, { z: -.26, y: .625, x: .165, r: .172 }, { z: -.05, y: .605, x: .152, r: .165 }, { z: .17, y: .615, x: .155, r: .17 }, { z: .33, y: .645, x: .135, r: .175 }, { z: .43, y: .67, x: .065, r: .1 }];
const ringsZ = (L, k = 1) => L.map(q => ({ y: q.y, cz: q.z, x: q.x * k, z: q.r * k, t: PI / 2 }));
export const ageDress = (A) => AGE[A];   // (the age's cloths and metals, for the steppe horse's tack)
export function dressHorse(g, coatHex, P, sc, rider) {
  const { piv, bx, mat } = H, m = { c: mat(coatHex, .95), d: mat(0x2c2018, .95), h: M.black, l: M.leather, n: mat(new THREE.Color(coatHex).multiplyScalar(.55).getHex(), .95) };
  P.hbody = piv(g, 0, 0, 0);
  put(P.hbody, m, 'hbody', ringsZ(HB), 8, 'c', { cap: 'bt', jit: .08 });
  const N = [{ y: .66, cz: .29, x: .1, z: .16, t: .5 }, { y: .8, cz: .4, x: .08, z: .13, t: .6 }, { y: .93, cz: .5, x: .062, z: .1, t: .75 }, { y: 1.02, cz: .57, x: .05, z: .075, t: .9 }];
  put(P.hbody, m, 'hneck', N, 8, 'c', { jit: .08, cap: 't' });
  put(P.hbody, m, 'hmane', N.map((q, i) => ({ ...q, x: .03, z: q.z + (i ? .055 : .03), cz: q.cz - .01 })), 6, (i, j) => j >= 2 && j <= 4 ? 'd' : null, { jit: .2, both: true });
  P.hhead = piv(P.hbody, 0, .98, .58);
  put(P.hhead, m, 'hhead', [{ y: .05, cz: -.06, x: .045, z: .055, t: 1.9 }, { y: .035, cz: .0, x: .068, z: .088, t: 1.95 }, { y: -.0, cz: .09, x: .058, z: .072, t: 2.0 }, { y: -.05, cz: .19, x: .044, z: .05, t: 2.05 }, { y: -.075, cz: .245, x: .046, z: .05, t: 2.05 }, { y: -.09, cz: .275, x: .025, z: .03, t: 2.05 }], 6, (i) => i > 2 ? 'n' : 'c', { cap: 'bt', jit: .08 });
  for (const s of [1, -1]) { put(P.hhead, m, 'hear' + s, [[.085, .02, .016, -.02, s * .04], [.17, .002, .002, -.01, s * .05]], 4, 'c'); bx(P.hhead, M.black, .012, .024, .024, s * .062, .04, .055); }
  bx(P.hhead, m.d, .05, .05, .11, 0, .085, .0).rotation.x = .35;   // forelock
  put(P.hbody, m, 'htail', [[.24, .012, .012, -.56], [.36, .045, .04, -.56], [.55, .05, .045, -.53], [.7, .036, .036, -.46], [.76, .02, .02, -.41]], 5, 'd', { jit: .2, cap: 'b' });
  P.hl = [];
  for (let i = 0; i < 4; i++) {
    const f = !(i & 2), l = piv(P.hbody, (i & 1 ? 1 : -1) * .1, .48, (f ? 1 : -1) * .3);
    put(l, m, f ? 'hlf' : 'hlb', f ? [[-.48, .05, .055, .005], [-.42, .04, .042], [-.42, .034, .034], [-.27, .034, .036], [-.22, .042, .046], [-.04, .066, .085], [.08, .05, .075]] : [[-.48, .05, .055, .005], [-.42, .04, .042], [-.42, .034, .034], [-.26, .036, .042, -.02], [-.19, .044, .056, -.02], [-.03, .076, .11, 0], [.1, .06, .1, 0]], 6, (r) => r < 1 ? 'h' : r < 3 ? 'n' : 'c', { jit: .08, cap: 'b' });
    P.hl.push(l);
  }
  if (rider) tack(P, rider.k, rider.A, rider.color, m);
  if (sc) P.hbody.scale.setScalar(sc);
}
function tack(P, k, A, color, hm) {
  const D = AGE[A], { bx } = H, team = teamCloth(color), b = P.hbody, m = { t: team, r: D.trim, l: M.leather, a: D.plate, b: D.plate2, g: D.band, f: D.brim };
  const S = (z0, z1, k2) => { const o = []; for (let i = 0; i <= 2; i++) { const z = z0 + (z1 - z0) * i / 2; let q = 1; while (q < HB.length - 1 && HB[q].z < z) q++; const u = HB[q - 1], v = HB[q], f = (z - u.z) / (v.z - u.z); o.push({ z, y: u.y + (v.y - u.y) * f, x: u.x + (v.x - u.x) * f, r: u.r + (v.r - u.r) * f }); } return ringsZ(o, k2); };
  // the saddle cloth in the player's colour, its border in the age's trim; a high wooden saddle
  put(b, m, 'scloth' + (A > 0), S(-.33, .13, 1.07), 6, (i, j) => j === 0 || j === 5 ? 'r' : 't', { from: PI - 1.75, to: PI + 1.75, both: true, jit: .08 });
  put(b, m, 'sseat', S(-.16, .08, 1.13), 3, 'l', { from: PI - .8, to: PI + .8, jit: .1 });
  bx(b, M.woodd, .15, .09, .035, 0, .77, .1); bx(b, M.woodd, .17, .09, .035, 0, .77, -.17);
  bx(b, M.strap, .335, .03, .03, 0, .6, .06);   // girth
  // bridle, breast strap with a tassel
  bx(P.hhead, M.strap, .108, .11, .018, 0, -.09, .16).rotation.x = .45; bx(P.hhead, M.strap, .13, .02, .02, 0, .05, .03);
  put(b, m, 'btas', [[.6, .012, .012, .48], [.66, .034, .03, .47], [.78, .02, .02, .47]], 5, 't', { jit: .2 });
  if (A >= 1) H.bx(P.hhead, D.band, .035, .05, .02, 0, .06, .085).rotation.x = -.9;
  if (!k.barding) return;
  // the heavy riders' horses: rows of plates over the chest and rump, a plate on the brow
  put(b, m, 'bchest', S(.14, .4, 1.2), 10, (i, j) => (i + j) % 2 ? 'a' : 'b', { from: -2.3, to: 2.3, both: true, jit: .1, soft: .3 });
  put(b, m, 'brump', S(-.43, -.28, 1.2), 10, (i, j) => (i + j) % 2 ? 'a' : 'b', { from: PI - 2, to: PI + 2, both: true, jit: .1, soft: .3 });
  put(P.hhead, m, 'cham', [{ y: .07, cz: -.03, x: .06, z: .085, t: 1.95 }, { y: .035, cz: .05, x: .074, z: .092, t: 2 }, { y: -.02, cz: .16, x: .054, z: .066, t: 2.05 }], 4, (i, j) => j === 1 || j === 2 ? 'a' : 'g', { from: PI - 1.3, to: PI + 1.3, both: true, soft: .3 });
}

// ---------- the wolf and the titans ----------
let T = null;
function beastMats() {
  const mat = H.mat;
  return T || (T = {
    w: M.wolf, wd: M.wolfd, wl: mat(0xb5ab98, 1), amber: mat(0xffc04a, .5, 0, 0x664000), k: M.black, gold: M.gold, bone: M.bone,
    skin: mat(0x9c7852, .92), skind: mat(0x7e5e40, .95), hide: M.fur, hided: M.furd, wood: M.woodd, iron: M.irond,
    s: mat(0x5d6b3c, .85), sd: mat(0x434e2d, .9), sb: mat(0xb49a62, .9), sm: M.madder, venom: mat(0xa6e05a, .45, 0, 0x3a8f1a),
    sk: mat(0x59605c, .95),
    e: mat(0x3f7466, .85), ed: mat(0x2b5148, .9), eb: mat(0xb9924a, .75, .1), el: mat(0x5a9080, .85), fire: M.fire, hair: mat(0x231a14, .95), face: M.skin,
  });
}
// Bozkurt: the grey wolf, lean and ruffed, the player's cloth collar and a band over the back; the horse's pivots
export function dressBozkurt(g, color, P, A, sc) {
  const { piv, bx } = H, m = { ...beastMats(), t: teamCloth(color), g: AGE[A].band };
  P.hbody = piv(g, 0, 0, 0);
  const B = [{ z: -.36, y: .56, x: .05, r: .07 }, { z: -.31, y: .56, x: .11, r: .125 }, { z: -.16, y: .565, x: .12, r: .13 }, { z: .0, y: .575, x: .125, r: .15 }, { z: .16, y: .58, x: .15, r: .185 }, { z: .3, y: .6, x: .14, r: .18 }, { z: .4, y: .64, x: .08, r: .12 }];
  put(P.hbody, m, 'wbody', ringsZ(B), 8, (i, j) => j === 4 ? 'wd' : j === 3 || j === 5 ? 'w' : j === 0 ? 'wl' : 'w', { cap: 'bt', jit: .12 });
  put(P.hbody, m, 'wneck', [{ y: .62, cz: .3, x: .13, z: .15, t: .9 }, { y: .72, cz: .41, x: .105, z: .115, t: .95 }, { y: .77, cz: .48, x: .08, z: .08, t: 1 }], 8, (i, j) => j === 4 ? 'wd' : j < 2 || j > 6 ? 'wl' : 'w', { jit: .14, cap: 't' });
  put(P.hbody, m, 'wruff', [{ y: .585, cz: .1, x: .175, z: .215, t: 1.3 }, { y: .6, cz: .2, x: .165, z: .2, t: 1.15 }, { y: .6, cz: .17, x: .19, z: .225, t: 1.15 }, { y: .67, cz: .33, x: .155, z: .175, t: .95 }, { y: .66, cz: .3, x: .175, z: .2, t: .95 }, { y: .745, cz: .42, x: .115, z: .125, t: .9 }], 9, (i, j) => j < 2 || j > 7 ? 'wl' : j === 4 || j === 5 ? 'wd' : 'w', { jit: .26, both: true });
  put(P.hbody, m, 'wcol', [{ y: .69, cz: .385, x: .152, z: .165, t: .95 }, { y: .73, cz: .415, x: .14, z: .15, t: .95 }], 8, 't', { jit: .1, both: true });
  H.sp(P.hbody, m.g, .028, 0, .6, .5);
  put(P.hbody, m, 'wband', ringsZ([{ z: -.17, y: .57, x: .134, r: .144 }, { z: -.14, y: .57, x: .134, r: .144 }, { z: .0, y: .578, x: .14, r: .163 }, { z: .03, y: .58, x: .143, r: .168 }]), 6, (i) => i === 1 ? 't' : 'g', { from: PI - 1.7, to: PI + 1.7, both: true, jit: .08 });
  P.hhead = piv(P.hbody, 0, .74, .48);
  put(P.hhead, m, 'whead', [{ y: .0, cz: -.08, x: .06, z: .07, t: 1.7 }, { y: .01, cz: .0, x: .105, z: .1, t: 1.7 }, { y: .0, cz: .09, x: .085, z: .08, t: 1.75 }, { y: -.02, cz: .13, x: .05, z: .052, t: 1.75 }, { y: -.03, cz: .24, x: .036, z: .038, t: 1.75 }, { y: -.035, cz: .26, x: .016, z: .018, t: 1.75 }], 8, (i, j) => i > 3 ? 'k' : i > 2 ? 'wl' : j === 4 ? 'wd' : j < 2 || j > 6 ? 'wl' : 'w', { cap: 'bt', jit: .1 });
  for (const s of [1, -1]) { put(P.hhead, m, 'wear' + s, [[.07, .036, .024, .0, s * .06], [.19, .003, .003, .0, s * .075]], 4, 'wd'); bx(P.hhead, m.amber, .024, .018, .014, s * .05, .035, .115); }
  put(P.hbody, m, ...tube('wtail', [[0, .26, -.56, .012], [0, .36, -.54, .055], [0, .48, -.46, .06], [0, .6, -.34, .035]], 6, (i) => i ? 'w' : 'wd', { jit: .2 }));
  P.hl = [];
  for (let i = 0; i < 4; i++) {
    const f = !(i & 2), l = piv(P.hbody, (i & 1 ? 1 : -1) * .1, .42, (f ? 1 : -1) * .25);
    put(l, m, f ? 'wlf' : 'wlb', f ? [[-.42, .044, .056, .012], [-.37, .036, .036], [-.2, .036, .04], [.0, .055, .075], [.1, .045, .07]] : [[-.42, .044, .056, .012], [-.37, .034, .036, -.01], [-.24, .034, .038, -.035], [-.1, .055, .085, 0], [.08, .055, .09, .01]], 6, (q) => q === 0 ? 'wd' : 'w', { cap: 'b', jit: .1 });
    P.hl.push(l);
  }
  P.wolfU = 1; if (sc) P.hbody.scale.setScalar(sc);
}
// Tepegöz: Dede Korkut's one-eyed giant, hides and a shaggy mantle, the player's cloth at his waist and across his chest
export function dressTepegoz(g, color, P, A) {
  const { piv, bx, sp } = H, D = AGE[A], m = { ...beastMats(), t: teamCloth(color), g: D.band };
  P.legL = piv(g, .09, .38, 0); P.legR = piv(g, -.09, .38, 0);
  for (const l of [P.legL, P.legR]) {
    put(l, m, 'tleg', [[-.38, .085, .11, .03], [-.31, .06, .066], [-.3, .078, .08], [-.18, .085, .088], [-.18, .068, .07], [-.05, .095, .1], [.03, .08, .085]], 7, (i) => i < 1 ? 'skin' : i < 4 ? 'hide' : 'skin', { cap: 'b', jit: .1 });
    for (const x of [-.04, 0, .04]) bx(l, m.bone, .02, .025, .025, x, -.38, .135);
  }
  P.torso = piv(g, 0, .38, 0);
  put(P.torso, m, 'ttorso', [[-.04, .19, .14], [.06, .205, .17, .015], [.17, .215, .165, .01], [.28, .25, .15], [.37, .215, .12], [.42, .09, .08]], 10, (i, j) => i < 2 && (j < 2 || j > 8) ? 'skin' : (j === 0 && i < 4) || i === 0 ? 'skind' : 'skin', { jit: .07 });
  put(P.torso, m, 'tskirt', [[-.2, .235, .19], [-.12, .225, .18], [.02, .2, .155]], 10, (i, j) => (i + j) % 2 ? 'hide' : 'hided', { jit: .2, both: true });
  put(P.torso, m, 'tsash', [[-.02, .215, .172], [.03, .225, .182, .008], [.08, .22, .178, .01]], 10, 't', { jit: .12 });
  bx(P.torso, m.t, .13, .24, .02, 0, -.22, .185).rotation.x = -.06; bx(P.torso, m.g, .14, .03, .024, 0, -.235, .188); sp(P.torso, m.g, .045, 0, .035, .185);
  put(P.torso, m, 'tmant', [[.2, .29, .2], [.24, .285, .195], [.36, .25, .16], [.43, .12, .11]], 11, (i, j) => (i === 0 && j % 2) || (j < 2 || j > 9) && i < 1 ? null : j % 3 ? 'w' : 'wd', { jit: .22, both: true });
  put(P.torso, m, 'tteam', [[.405, .15, .13], [.44, .135, .118], [.47, .09, .085]], 9, 't', { jit: .1, both: true });
  P.head = piv(P.torso, 0, .4, 0);
  put(P.head, m, 'thead', [[-.02, .08, .08, .03], [.03, .115, .11, .02], [.1, .13, .12, .01], [.17, .122, .118], [.23, .08, .085, -.01], [.25, 0]], 9, (i, j) => i === 0 ? 'skind' : 'skin', { jit: .06 });
  put(P.head, m, 'thair', [[-.1, .1, .05, -.09], [.05, .14, .12, -.025], [.17, .135, .125, -.012], [.245, .085, .085, -.012], [.27, .02, .02, -.02]], 8, (i, j) => j < 2 || j > 6 ? null : 'hair', { jit: .25, both: true });
  sp(P.head, M.white, .06, 0, .135, .1); H.cy(P.head, m.amber, .03, .012, 0, .135, .152).rotation.x = PI / 2; sp(P.head, m.k, .018, 0, .135, .162);   // the one eye
  put(P.head, m, 'tbrow', [{ y: .185, cz: .118, x: .1, z: .03, t: .3 }, { y: .215, cz: .1, x: .085, z: .02, t: .3 }], 6, 'hair', { cap: 'bt' });
  put(P.head, m, 'tbeard', [[-.12, .035, .025, .08], [-.05, .085, .05, .07], [.04, .11, .06, .055]], 6, 'hair', { from: -1.6, to: 1.6, both: true, cap: 'b', jit: .2 });
  for (const s of [1, -1]) { put(P.head, m, 'ttusk' + s, [[.03, .014, .014, .125, s * .05], [.085, .002, .002, .135, s * .06]], 4, 'bone'); put(P.head, m, ...tube('thorn' + s, [[s * .1, .2, 0, .03], [s * .16, .25, .0, .024], [s * .175, .33, .03, .004]], 5, 'bone')); bx(P.head, m.skin, .03, .06, .04, s * .13, .08, 0); }
  P.armL = piv(P.torso, .25, .36, 0); P.armR = piv(P.torso, -.25, .36, 0);
  for (const a of [P.armL, P.armR]) {
    put(a, m, 'tarm', [[-.42, .04, .045], [-.37, .06, .066], [-.34, .05], [-.32, .068], [-.22, .072], [-.22, .06], [-.1, .078, .08], [.02, .085], [.06, .05], [.07, 0]], 7, (i) => i > 1 && i < 5 ? (A ? 'g' : 'hided') : 'skin', { jit: .08, cap: 'b' });
  }
  // the club: a whole trunk, its knots and iron nails, held forward
  const c = piv(P.armR, 0, -.385, 0); c.rotation.x = PI / 2;
  put(c, m, 'tclub', [[-.12, .03], [.12, .034], [.3, .055], [.5, .092], [.64, .1], [.7, .06]], 7, (i) => i === 0 ? 'hided' : 'wood', { cap: 'bt', jit: .16 });
  for (let i = 0; i < 6; i++) { const a = i * 1.05 + (i % 2) * .5, y = .5 + (i % 2) * .1; H.cn(piv(c, Math.sin(a) * .08, y, Math.cos(a) * .08), A ? m.iron : m.bone, .02, .07, 0, 0, 0).rotation.set(Math.cos(a) * PI / 2, 0, -Math.sin(a) * PI / 2); }
}
const coilPath = (R0, R1, turns, r0, r1, y1, tail) => { const o = [], N = Math.round(turns * 11); for (let i = 0; i <= N; i++) { const t = i / N, a = 2.6 + t * turns * TAU, R = R0 + (R1 - R0) * t, r = i < tail ? r0 * (.12 + .88 * i / tail) : r0 + (r1 - r0) * t; o.push([Math.sin(a) * R, r * .85 + y1 * t * t, Math.cos(a) * R, r]); } return o; };
const scales = (a, b, c) => (i, j) => j === 0 ? ((i % 4) < 2 ? c : b) : j > 2 && j < 6 ? (i % 2 ? a + 'B' : a + 'b') : (i + j) % 2 ? a : b;
// Şahmaran: the crowned queen of the snakes rising from her coils, serpents at her shoulders, poison light in her hand
export function dressSahmaran(g, color, P, A) {
  const { piv, bx, sp } = H, D = AGE[A], q = beastMats(), m = { ...q, a: q.s, b: q.sd, c: q.sm, aB: q.sb, ab: q.sb, t: teamCloth(color), g: A >= 3 ? M.gold : D.band };
  put(g, m, ...snake('scoil', coilPath(.35, .13, 2.35, .1, .115, .3, 9), 8, scales('a', 'b', 'c'), { jit: .1 }));
  P.legL = piv(g, .06, .38, 0); P.legR = piv(g, -.06, .38, 0);
  P.torso = piv(g, 0, .38, 0);
  put(P.torso, m, 'ships', [[-.16, .15, .14], [-.05, .15, .13], [.04, .115, .09], [.09, .1, .078]], 9, (i, j) => (i + j) % 2 ? 'a' : 'b', { jit: .1 });
  put(P.torso, m, 'sbod', [[.06, .104, .08], [.13, .1, .078], [.2, .13, .105, .008], [.26, .135, .098], [.32, .11, .075], [.36, .045, .045]], 9, (i) => i === 0 ? 'g' : i < 3 ? 't' : 'face', { jit: .07 });
  put(P.torso, m, 'sneck', [[.285, .13, .1, .004], [.315, .12, .092, .004], [.345, .07, .065]], 9, (i, j) => (i + j) % 2 ? 'g' : 'c', { both: true, jit: .1 });
  put(P.torso, m, 'ssash', [[-.0, .152, .125], [.05, .125, .1]], 9, 't', { jit: .1, both: true });
  bx(P.torso, m.t, .07, .22, .016, 0, -.2, .15).rotation.x = -.18;
  for (const s of [1, -1]) {   // her serpents
    put(P.torso, m, ...tube('sserp' + s, [[s * .1, .2, -.08, .03], [s * .16, .32, -.1, .032], [s * .2, .44, -.06, .03], [s * .19, .53, .0, .026], [s * .185, .55, .05, .034, .026], [s * .18, .54, .1, .012]], 6, (i, j) => (i + j) % 2 ? 'a' : 'b'));
    for (const e of [1, -1]) sp(P.torso, m.venom, .011, s * .185 + e * .024, .565, .065);
  }
  P.head = piv(P.torso, 0, .36, 0);
  H.mk(HEAD, P.head, m.face, .16, .18, .16, 0, .08, 0);
  for (const s of [1, -1]) { bx(P.head, m.k, .026, .02, .012, s * .034, .085, .075); bx(P.head, m.hair, .036, .01, .012, s * .034, .115, .076); }
  bx(P.head, m.c, .034, .012, .012, 0, .035, .076);
  put(P.head, m, 'shair', [[-.24, .07, .03, -.12], [-.1, .11, .06, -.08], [.05, .105, .1, -.018], [.13, .098, .096, -.005], [.185, .06, .065, -.005], [.195, 0]], 8, (i, j) => i < 4 && (j < 2 || j > 6) ? null : 'hair', { both: true, jit: .14 });
  put(P.head, m, 'scrown', [[.125, .098], [.155, .102], [.21, .118]], 10, (i, j) => i === 1 && j % 2 ? null : 'g', { both: true, jit: .1 });
  sp(P.head, m.venom, .022, 0, .165, .105);
  P.armL = piv(P.torso, .165, .3, 0); P.armR = piv(P.torso, -.165, .3, 0);
  for (const a of [P.armL, P.armR]) put(a, m, 'sarm', [[-.36, .022, .028], [-.3, .028], [-.29, .036], [-.22, .038], [-.22, .032], [-.1, .036], [-.09, .044], [-.05, .046], [-.05, .04], [.02, .044], [.045, 0]], 6, (i) => i > 1 && i < 4 || i > 5 && i < 8 ? 'g' : 'face', { jit: .06, cap: 'b' });
  sp(P.armR, m.venom, .055, 0, -.41, .04);
}
// Erlik Han: the lord of the underworld on his black bull (2026-12-23, owner: "erliği daha görkemli bir şey yapalım"; in
// the tales he rides a black bull). The bull in iron and the player's cloth, cold fire at its hooves; on it the horned lord
// before a sunburst of ribs, the staff that calls the dead in his hand, three lost souls circling him
export function dressErlik(g, color, P, A) {
  const { piv, bx, sp } = H, D = AGE[A], q = beastMats(), gh = ghostMats(), e = erlikMats(), m = { ...q, r: e.r, rd: e.rd, i: e.i, i2: e.i2, t: teamCloth(color), g: A >= 3 ? M.gold : D.band, b: M.bone, f: gh.e, c: e.h, h2: e.h2, sk: e.sk, fl: e.fl, fd: e.fd };
  P.mount = piv(g, 0, 0, 0); const B = P.mount;
  // the bull: a heavy body rising to the hump of its shoulders
  put(B, m, ...snake('ebbody', [[0, .62, -.7, .06, 1], [0, .63, -.63, .2, 1.1], [0, .64, -.42, .275, 1.1], [0, .61, -.12, .285, 1.1], [0, .68, .15, .335, 1.18], [0, .74, .36, .31, 1.2], [0, .74, .52, .2, 1.15]], 9, (i, j) => (i * 2 + j) % 3 ? 'fl' : 'fd', { cap: 'bt', jit: .12 }));
  // the player's cloth over its back with a golden hem, an iron breast and crupper
  put(B, m, ...snake('ebcloth', [[0, .64, -.6, .24, 1.14], [0, .65, -.42, .3, 1.14], [0, .62, -.12, .312, 1.14], [0, .68, .1, .345, 1.2]], 10, (i, j) => j === 4 || j === 5 ? 'rd' : 't', { from: -1.95, to: 1.95, both: true, jit: .1 }));
  for (const s of [1, -1]) {
    for (let i = 0; i < 4; i++) { const z = -.5 + i * .165; put(B, m, 'ebfr' + i + s, [[.2 + (i % 2) * .05, .004, .004, z, s * .3], [.31 + (i % 2) * .04, .014, .07, z, s * .315], [.6, .016, .08, z, s * .305]], 4, i % 2 ? 'rd' : 't', { jit: .06 }); sp(B, m.g, .026, s * .31, .19 + (i % 2) * .05, z); }   // hanging tongues of the cloth, a gold bead on each
  }
  put(B, m, ...snake('ebiron', [[0, .7, .17, .355, 1.19], [0, .74, .29, .345, 1.2], [0, .745, .42, .3, 1.2], [0, .74, .54, .215, 1.17]], 9, (i, j) => i === 0 ? 'g' : (i + j) % 2 ? 'i' : 'i2', { jit: .08, both: true, from: .7, to: TAU - .7 }));
  for (const [x, y] of [[0, .5], [.17, .58], [-.17, .58]]) { sp(B, m.b, .07, x, y, .6 - Math.abs(x) * .5); for (const s of [1, -1]) sp(B, m.f, .017, x + s * .026, y + .014, .662 - Math.abs(x) * .5); }   // three skulls at its breast
  P.ml = [[.2, .34], [-.2, .34], [.19, -.48], [-.19, -.48]].map(([x, z], k) => {
    const l = piv(B, x, .55, z), back = k > 1;
    put(l, m, back ? 'eblegb' : 'eblegf', back ? [[-.55, .1, .11, .02], [-.46, .085, .095, .01], [-.45, .07, .075, 0], [-.3, .068, .075, -.03], [-.16, .105, .13, -.01], [.08, .13, .2, .02]] : [[-.55, .1, .11, .015], [-.46, .086, .095, .01], [-.45, .072, .076, .0], [-.28, .074, .08, .0], [-.12, .115, .13, 0], [.08, .14, .18, 0]], 7, (i, j) => i === 0 ? 'i' : (i + j) % 2 ? 'fl' : 'fd', { cap: 'b', jit: .1 });
    put(l, m, 'ebhoof', [[-.49, .1, .11, .01], [-.42, .125, .135, 0], [-.3, .004, .004, -.06]], 7, (i, j) => j % 2 ? 'f' : null, { both: true, jit: .2 });   // cold fire at the hoof
    return l;
  });
  P.mhead = piv(B, 0, .8, .5); P.mhead.scale.setScalar(1.22); const hd = P.mhead;
  put(hd, m, ...snake('ebneck', [[0, -.02, -.06, .2, 1.2], [0, .02, .1, .175, 1.25], [0, .0, .22, .14, 1.15]], 8, (i, j) => (i + j) % 2 ? 'fd' : 'fl', { jit: .14 }));
  put(hd, m, ...snake('ebhead', [[0, .02, .16, .1, 1.1], [0, .0, .25, .135, 1.05], [0, -.07, .38, .11, 1.05], [0, -.15, .5, .083, 1], [0, -.19, .57, .09, .9], [0, -.205, .61, .05, .8]], 8, (i, j) => (i + j) % 2 ? 'fl' : 'fd', { cap: 't', jit: .1 }));
  put(hd, m, ...snake('ebmask', [[0, .03, .24, .14, 1.12], [0, -.04, .37, .118, 1.12], [0, -.125, .5, .09, 1.1]], 8, (i, j) => i === 0 && (j === 0 || j === 7) ? 'g' : 'i2', { from: -1.0, to: 1.0, both: true, jit: .08 }));   // an iron mask down its face
  sp(hd, m.f, .03, 0, .115, .36);
  for (const s of [1, -1]) {
    sp(hd, m.f, .034, s * .108, .02, .345); sp(hd, m.f, .017, s * .045, -.17, .625);
    put(hd, m, ...snake('ebhorn' + s, [[s * .08, .08, .24, .066], [s * .22, .1, .2, .066], [s * .39, .15, .2, .055], [s * .5, .3, .24, .04], [s * .49, .47, .33, .022], [s * .42, .57, .42, .002]], 7, (i) => i === 0 ? 'g' : i === 2 ? 'i' : i > 3 ? 'c' : 'b', { up: [0, 0, 1], jit: .08 }));
    put(hd, m, ...snake('ebear' + s, [[s * .11, .04, .2, .02], [s * .2, .0, .16, .035, .5], [s * .27, -.05, .13, .003]], 5, 'fd', { up: [0, 0, 1] }));
  }
  { const r = H.mk(new THREE.TorusGeometry(.045, .012, 5, 8), hd, m.g, 1, 1, 1, 0, -.27, .6); r.rotation.x = -.35; }
  for (let i = 0; i < 6; i++) put(hd, m, 'ebmane' + i, [[.08 + (i % 2) * .02, .055, .05, .15 - i * .085], [.17, .045, .04, .13 - i * .085], [.28 - Math.abs(i - 2) * .012, .003, .003, .06 - i * .085]], 5, i % 2 ? 'c' : 'h2', { jit: .15 }, 0, .07, 0);
  put(hd, m, 'ebdew', [[-.34, .004, .004, .16], [-.24, .05, .08, .13], [-.08, .06, .12, .1]], 6, 'fd', { jit: .1 });
  P.mtail = piv(B, 0, .74, -.62);
  put(P.mtail, m, ...snake('ebtail', [[0, 0, 0, .04], [0, -.08, -.12, .03], [0, -.26, -.18, .022], [0, -.4, -.17, .02]], 5, 'fd', { up: [1, 0, 0] })); put(P.mtail, m, 'ebtuft', [[-.6, .004, .004, -.13], [-.5, .05, .05, -.16], [-.38, .02, .02, -.17]], 6, (i, j) => j % 2 ? 'c' : 'f', { jit: .1 });
  // the saddle and the sunburst of ribs behind him, a cold flame on every other point
  put(B, m, 'ebsad', [[.86, .2, .24, -.12], [.95, .19, .22, -.12], [1.0, .14, .17, -.12]], 9, (i) => i ? 'rd' : 'g', { cap: 't', jit: .06 });
  // the lord
  P.legL = piv(B, .17, .95, .0); P.legR = piv(B, -.17, .95, .0);
  for (const [l, s] of [[P.legL, 1], [P.legR, -1]]) put(l, m, ...snake('erbleg' + s, [[0, .02, -.02, .09], [s * .1, -.05, .14, .085], [s * .115, -.24, .17, .06], [s * .115, -.4, .15, .055], [s * .115, -.43, .24, .04]], 6, (i) => i < 2 ? 'r' : i === 2 ? 'i2' : 'i', { up: [0, 0, 1], cap: 't', jit: .08 }));
  P.torso = piv(B, 0, .99, -.08);   // (on the bull: he rises and sways with it)
  const T = P.torso;
  put(T, m, 'errobe2', [[-.2, .27, .26], [-.1, .235, .215], [.02, .165, .13]], 12, (i, j) => i === 0 && j % 2 ? 'g' : (i + j) % 2 ? 'r' : 'rd', { jit: .14, both: true });
  put(T, m, 'erbody', [[-.02, .165, .13], [.1, .17, .13], [.22, .205, .135], [.33, .2, .115], [.39, .08, .075]], 10, (i, j) => (i + j) % 2 ? 'i' : 'rd', { jit: .06, soft: .3 });
  put(T, m, 'erplate', [[.06, .182, .142], [.13, .176, .136], [.12, .196, .146], [.2, .2, .14], [.19, .214, .146], [.28, .21, .13]], 10, (i, j) => i % 2 ? null : j % 2 ? 'i' : 'i2', { jit: .1, soft: .3, both: true });
  put(T, m, 'ersash', [[-.03, .172, .14], [.03, .176, .144], [.055, .168, .136]], 10, 'g', { jit: .1 });
  sp(T, m.b, .06, 0, .01, .15); for (const s of [1, -1]) sp(T, m.f, .013, s * .02, .02, .205);   // a skull at the belt
  put(T, m, 'ercape2', [{ y: -.3, x: .33, z: .3, cz: -.56, s: .8 }, { y: -.2, x: .33, z: .3, cz: -.46, s: .9 }, { y: -.02, x: .29, z: .24, cz: -.27 }, { y: .2, x: .25, z: .18, cz: -.08 }, { y: .37, x: .19, z: .125 }], 9, (i, j) => i === 0 ? 'g' : j === 4 ? 'rd' : 't', { from: 1.25, to: TAU - 1.25, both: true, jit: .12 });   // his cloak falls over the bull's back
  put(T, m, 'erfur', [[.27, .27, .19], [.31, .275, .19], [.4, .19, .14], [.45, .1, .1]], 11, (i, j) => j % 2 ? 'c' : 'h2', { jit: .26, both: true });
  for (const s of [1, -1]) for (const [k, L] of [[0, .16], [1, .12]]) put(T, m, ...tube('ershorn' + s + k, [[s * (.2 + k * .05), .36 - k * .04, -.02, .035], [s * (.27 + k * .06), .42 - k * .02, -.03, .024], [s * (.29 + k * .07), .42 + L, -.01, .003]], 5, 'b'));   // horns at the shoulders
  // behind him a golden crescent with its horns up, seven great ribs fanning out of it, a cold flame on three of them
  { const p = []; for (let i = 0; i <= 14; i++) { const u = i / 7 - 1, a = PI + u * 2.35; p.push([Math.sin(a) * .5, .5 + Math.cos(a) * .5, -.27, .012 + .075 * Math.pow(1 - Math.abs(u), .7), .5]); } put(T, m, ...snake('ercres', p, 6, (i) => i === 0 || i === 13 ? 'b' : 'g', { up: [0, 0, 1], jit: .1 })); }
  for (let i = 0; i < 7; i++) {
    const a = (i - 3) * .42, L = 1.12 - Math.abs(i - 3) * .07, pt = (r, z, w) => [Math.sin(a) * r, .3 + Math.cos(a) * r, z, w];
    put(T, m, ...snake('ersun' + i, [pt(.22, -.24, .04), pt(.45, -.3, .058), pt(.74, -.33, .044), pt(L * .9, -.27, .024), pt(L, -.18, .003)], 6, (k) => k > 2 ? 'c' : 'b', { up: [0, 0, 1], jit: .08 }));
    if (i === 1 || i === 3 || i === 5) { const q = pt(L * .93, -.24, 0); put(T, m, 'ersunf', [[-.06, .025], [.03, .062], [.13, .038], [.25, .003]], 6, 'f', { jit: .2 }, q[0], q[1], q[2]); }
  }
  P.head = piv(T, 0, .39, .02); P.head.scale.setScalar(1.5);
  put(P.head, m, 'erhead', [[-.02, .06, .06, .01], [.03, .085, .085, .008], [.1, .094, .094], [.17, .086, .088], [.2, .05, .05]], 9, (i, j) => 'sk', { jit: .05 });
  for (const s of [1, -1]) { sp(P.head, m.f, .021, s * .037, .105, .088); put(P.head, m, 'erbrow' + s, [{ y: .135, cz: .092, x: .035, z: .012, t: .2, cx: s * .036 }, { y: .15, cz: .085, x: .03, z: .01, t: .2, cx: s * .042 }], 4, 'c', { cap: 'bt' }); }
  bx(P.head, m.sk, .024, .05, .03, 0, .06, .092);
  for (const s of [1, -1]) put(P.head, m, ...tube('ermou' + s, [[s * .008, .05, .1, .014], [s * .06, .04, .098, .014], [s * .1, -.03, .085, .008], [s * .115, -.1, .08, .002]], 4, 'c'));
  for (const s of [1, -1]) put(P.head, m, ...tube('erbeard' + s, [[s * .03, .03, .07, .05], [s * .035, -.06, .09, .045], [s * .05, -.17, .12, .032], [s * .07, -.29, .135, .004]], 6, (i) => i % 2 ? 'h2' : 'c', { jit: .2 }));   // the forked beard
  put(P.head, m, 'erhair', [[-.2, .1, .04, -.1], [-.05, .115, .07, -.06], [.1, .1, .1, -.015], [.16, .098, .1, -.01]], 8, (i, j) => j < 2 || j > 6 ? null : 'c', { both: true, jit: .2 });
  put(P.head, m, 'ercrown', [[.135, .104], [.165, .112], [.2, .104], [.235, .11]], 10, (i, j) => i === 2 && j % 2 ? null : i === 0 ? 'g' : 'i', { both: true, jit: .08 });
  sp(P.head, m.f, .024, 0, .17, .112);
  for (const s of [1, -1]) put(P.head, m, ...tube('erhorn' + s, [[s * .07, .18, .0, .036], [s * .17, .21, .01, .034], [s * .235, .3, .03, .024], [s * .22, .42, .06, .012], [s * .19, .47, .08, .002]], 7, (i) => i < 1 ? 'g' : i > 2 ? 'c' : 'b'));   // bull horns
  P.armL = piv(P.torso, .235, .32, 0); P.armR = piv(P.torso, -.235, .32, 0);
  for (const a of [P.armL, P.armR]) put(a, m, 'erarm', [[-.42, .03, .035], [-.36, .04, .042], [-.34, .085, .09], [-.3, .08, .085], [-.14, .066, .07], [-.05, .08, .085], [.04, .07], [.06, 0]], 7, (i) => i < 1 ? 'sk' : i === 1 ? 'g' : i < 4 ? 'r' : 'i', { jit: .08, cap: 'b' });
  // the staff of the dead: its own pivot in his fist, so it stands upright however he holds his arm; its foot rests on the stirrup
  P.staffP = piv(P.armR, 0, -.38, .05); P.staffP.rotation.order = 'ZXY';   // (undoes the arm's turn exactly)
  const F = P.staffP;
  put(F, m, 'erstaff', [[-.42, .018], [.5, .02], [1.0, .018]], 6, 'c', { cap: 'b', jit: .1 });
  for (const y of [-.08, .1, .8]) put(F, m, 'erstg', [[y, .027], [y + .035, .027]], 6, 'g', { cap: 'bt' });
  put(F, m, 'erskull', [[.96, .03], [1.0, .05, .055], [1.06, .07, .078], [1.13, .062, .07], [1.16, 0]], 8, 'b', { jit: .06 });
  for (const s of [1, -1]) { sp(F, m.f, .02, s * .026, 1.055, .068); put(F, m, ...tube('ersth' + s, [[s * .05, 1.08, 0, .018], [s * .12, 1.12, 0, .014], [s * .13, 1.22, .01, .002]], 5, 'c')); }
  put(F, m, 'erfire', [[1.16, .035], [1.22, .055], [1.3, .035], [1.38, .003]], 6, 'f', { jit: .25 });
  // the reins, from the bull's muzzle round its neck to his left hand
  for (const s of [1, -1]) put(hd, m, ...snake('errein' + s, [[s * .1, -.16, .5, .011], [s * .15, -.05, .32, .011], [s * .24, .1, .12, .011], [s * .16, .2, -.06, .011], [.09, .245, -.17, .011]], 4, 'g'));
  // three lost souls circle him
  P.orbs = piv(g, 0, 1.3, 0);
  for (let i = 0; i < 3; i++) {
    const a = i * TAU / 3, o = piv(P.orbs, Math.sin(a) * 1.02, (i - 1) * .16 - .1, Math.cos(a) * 1.02); o.rotation.y = a + PI / 2; o.scale.setScalar(1.35);
    put(o, m, 'ersoul', [[-.07, .03, .035, .02], [-.03, .045, .055, .01], [.03, .065, .07], [.08, .045, .05], [.1, 0]], 7, 'b', { jit: .06 });
    for (const s of [1, -1]) sp(o, m.f, .02, s * .028, .015, .06); put(o, m, ...snake('ersoult', [[0, 0, -.04, .055], [0, .02, -.16, .04], [0, -.02, -.28, .022], [0, .02, -.4, .002]], 5, 'f', { jit: .2 }));
  }
}
// Körmös: a spirit Erlik Han calls up (2026-12-23: they carry his fight now, so they look the part). No legs: a torn shroud
// that thins into cold flame, a horned skull in a hood, a blade of bone; the player's colour on sash and shoulders
export function dressKormos(g, color, P) {
  const { piv, sp } = H, gh = ghostMats(), m = { g: gh.g, d: gh.d, b: gh.b, f: gh.e, t: teamCloth(color), k: H.mat(0x2c3836, 1) };
  P.legL = piv(g, .08, .38, 0); P.legR = piv(g, -.08, .38, 0); P.torso = piv(g, 0, .38, 0); const T = P.torso;
  put(T, m, ...snake('kotail', [[0, .06, 0, .15, .85], [0, -.06, -.02, .15, .85], [0, -.17, -.07, .115, .85], [0, -.25, -.16, .07], [0, -.27, -.28, .035], [0, -.22, -.38, .002]], 8, (i, j) => i > 2 ? 'f' : (i + j) % 2 ? 'd' : 'k', { jit: .2, up: [0, 0, 1] }));
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + .3, x = Math.sin(a), z = Math.cos(a); put(T, m, ...snake('korag' + i, [[x * .13, .0, z * .11, .04, .3], [x * .17, -.13, z * .14 - .03, .035, .3], [x * .15, -.25 - (i % 2) * .05, z * .12 - .1, .002]], 4, i % 2 ? 'g' : 'd', { jit: .12 })); }
  put(T, m, 'kobody', [[.0, .145, .12], [.14, .125, .1], [.27, .18, .12], [.35, .15, .1], [.4, .06, .06]], 9, (i, j) => (i + j) % 2 ? 'd' : 'k', { jit: .1 });
  for (let k = 0; k < 3; k++) for (const s of [1, -1]) put(T, m, ...snake('korib' + k + s, [[0, .27 - k * .06, .125 - k * .008, .012], [s * .07, .285 - k * .06, .115 - k * .008, .012], [s * .125, .26 - k * .06, .06, .004]], 4, 'b'));   // bare ribs
  put(T, m, 'kosash', [[.02, .152, .127], [.08, .146, .122]], 9, 't', { jit: .1 });
  put(T, m, 'koshl', [[.26, .235, .15], [.31, .22, .15], [.39, .1, .09]], 9, (i, j) => j % 2 ? 't' : 'g', { jit: .22, both: true });
  P.head = piv(T, 0, .39, 0); P.head.scale.setScalar(1); const h = P.head;
  put(h, m, 'koskull', [[-.02, .045, .05, .03], [.03, .062, .07, .03], [.1, .085, .095, .02], [.17, .075, .085, .01], [.21, 0]], 8, 'b', { jit: .06, cap: 'b' });
  put(h, m, 'kohood', [{ y: -.05, x: .13, z: .11, cz: -.02 }, { y: .08, x: .125, z: .125, cz: -.02 }, { y: .2, x: .09, z: .1, cz: -.03 }, { y: .27, x: .02, z: .03, cz: -.08 }], 9, (i, j) => (i + j) % 2 ? 'd' : 'k', { from: .75, to: TAU - .75, both: true, jit: .1 });
  for (const s of [1, -1]) { sp(h, m.f, .024, s * .036, .1, .098); put(h, m, ...snake('kohorn' + s, [[s * .07, .16, 0, .024], [s * .13, .2, .01, .018], [s * .14, .3, .03, .002]], 5, 'b')); }
  P.armL = piv(T, .2, .33, 0); P.armR = piv(T, -.2, .33, 0);
  for (const a of [P.armL, P.armR]) { put(a, m, 'koarm', [[-.24, .085, .09], [-.1, .055, .06], [.04, .05], [.06, 0]], 6, (i, j) => (i + j) % 2 ? 'd' : 'g', { jit: .18, both: true }); put(a, m, 'kohand', [[-.36, .02], [-.31, .035], [-.2, .02]], 5, 'b', { cap: 'b' }); }
  put(P.armR, m, ...snake('koblade', [[0, -.33, -.05, .016, 1], [0, -.33, .1, .02, .5], [0, -.3, .3, .036, .3], [0, -.2, .47, .028, .3], [0, -.07, .55, .001]], 5, (i) => i ? 'b' : 'k', { up: [1, 0, 0] }));
  put(P.armL, m, 'kohandf', [[-.44, .015], [-.39, .05], [-.33, .035], [-.25, .002]], 5, 'f', { jit: .25 });
}
// Evren: the dragon serpent coiled round the sky, the player's colour on its wings and the ribbon at its throat
export function dressEvren(g, color, P, A) {
  const { piv, bx, sp } = H, D = AGE[A], q = beastMats(), m = { ...q, a: q.e, b: q.ed, c: q.el, aB: q.eb, ab: q.eb, t: teamCloth(color), g: A >= 3 ? M.gold : D.band };
  const cp = coilPath(.37, .14, 2.3, .115, .125, .32, 10);
  put(g, m, ...snake('ecoil', cp, 8, scales('a', 'b', 'c'), { jit: .1 }));
  for (let i = 5; i < cp.length - 3; i += 2) { const p = cp[i], f = H.cn(g, m.g, .022, .07, p[0], p[1] + p[3] * .9, p[2]); f.rotation.set(-.2, 0, 0); }   // a crest of golden scales
  P.legL = piv(g, .06, .38, 0); P.legR = piv(g, -.06, .38, 0);
  P.torso = piv(g, 0, .38, 0);
  const N = [[0, -.14, .06, .125], [0, .0, .02, .13], [0, .13, -.03, .118], [0, .26, -.03, .1], [0, .38, .02, .09], [0, .47, .08, .085]];
  put(P.torso, m, ...tube('eneck', N, 8, (i, j) => j === 0 ? 'ab' : j === 1 || j === 7 ? 'aB' : (i + j) % 2 ? 'a' : 'b', { jit: .1 }));
  for (let i = 0; i < 6; i++) { const y = -.06 + i * .09, z = i < 2 ? -.11 : i < 4 ? -.14 + (i - 2) * .02 : -.08 + (i - 4) * .05; put(P.torso, m, 'espk' + i, [[y, .02, .035, z], [y + .1, .002, .002, z - .06]], 4, 'g'); }
  put(P.torso, m, 'erib', [{ y: .33, cz: -.0, x: .112, z: .112, t: .45 }, { y: .38, cz: .025, x: .11, z: .11, t: .45 }], 9, 't', { both: true, jit: .1 });
  bx(P.torso, m.t, .05, .2, .012, .1, .16, .06).rotation.z = .15; bx(P.torso, m.t, .05, .16, .012, -.1, .2, .05).rotation.z = -.2;
  for (const s of [1, -1]) {   // wings: a bent arm bone, three fingers, a scalloped skin of the player's cloth between them
    const w = piv(P.torso, s * .09, .16, -.06); w.rotation.y = s * .25;
    put(w, m, ...wing(s));
    for (const [k, F] of FINGERS.entries()) put(w, { b: m.bone }, ...snake('efin' + k + s, F.map(p => [p[0] * s, p[1], p[2], p[3]]), 4, 'b', { up: [0, 0, 1] }));
  }
  P.head = piv(P.torso, 0, .46, .1);
  put(P.head, m, 'ehead', [{ y: .02, cz: -.1, x: .075, z: .07, t: 1.5 }, { y: .04, cz: -.02, x: .115, z: .1, t: 1.55 }, { y: .035, cz: .08, x: .1, z: .085, t: 1.65 }, { y: .015, cz: .17, x: .068, z: .05, t: 1.65 }, { y: .01, cz: .28, x: .06, z: .045, t: 1.6 }, { y: .01, cz: .32, x: .035, z: .025, t: 1.6 }], 8, (i, j) => j === 4 ? 'c' : (i + j) % 2 ? 'a' : 'b', { cap: 'bt', jit: .08 });
  put(P.head, m, 'ejaw', [{ y: -.045, cz: .02, x: .075, z: .03, t: 1.75 }, { y: -.075, cz: .15, x: .055, z: .024, t: 1.8 }, { y: -.1, cz: .27, x: .035, z: .016, t: 1.8 }], 6, 'aB', { cap: 'bt' });
  sp(P.head, m.fire, .045, 0, -.035, .2);
  for (const s of [1, -1]) {
    sp(P.head, m.amber, .024, s * .085, .075, .1); bx(P.head, m.g, .05, .014, .07, s * .08, .098, .09).rotation.z = s * -.4;
    put(P.head, m, ...tube('ehorn' + s, [[s * .06, .1, -.04, .026], [s * .1, .18, -.1, .022], [s * .12, .24, -.2, .014], [s * .11, .31, -.27, .003]], 5, 'bone'));
    put(P.head, m, 'efan' + s, [[-.0, .012, .012, .24, s * .045], [-.045, .002, .002, .25, s * .045]].reverse(), 4, 'bone');
    put(P.head, m, ...tube('ewhis' + s, [[s * .05, .0, .3, .01], [s * .12, .03, .33, .008], [s * .18, .1, .3, .003]], 4, 'g'));
    bx(P.head, m.g, .016, .1, .09, s * .115, -.03, -.05).rotation.y = s * .5;   // cheek fins
  }
  P.armL = piv(P.torso, .13, .1, .07); P.armR = piv(P.torso, -.13, .1, .07);
  for (const a of [P.armL, P.armR]) { put(a, m, 'earm', [[-.18, .02, .024, .03], [-.12, .026, .028, .0], [-.02, .04, .045], [.04, .03]], 6, (i, j) => (i + j) % 2 ? 'a' : 'b', { cap: 'bt' }); for (const x of [-.022, 0, .022]) { const c = H.cn(a, m.bone, .009, .055, x, -.18, .04); c.rotation.x = PI - .5; } }
}
const FINGERS = [
  [[0, 0, 0, .026], [.16, .17, -.02, .022], [.34, .26, -.05, .014], [.56, .2, -.1, .004]],
  [[.16, .17, -.02, .016], [.32, .08, -.06, .011], [.46, -.05, -.11, .003]],
  [[.16, .17, -.02, .014], [.22, .03, -.05, .01], [.27, -.12, -.09, .003]],
];
function wing(s) {   // the skin between the fingers, sagging a little between their tips
  const key = 'ewing' + s;
  if (!SHELLS.has(key)) {
    const rows = [FINGERS[0].slice(1), [[.16, .17, -.02], [.31, .15, -.07], [.44, .05, -.12]], FINGERS[1], [[.16, .17, -.02], [.255, .04, -.07], [.33, -.06, -.11]], FINGERS[2], [[.16, .17, -.02], [.13, .02, -.05], [.1, -.06, -.07]], [[.05, .06, -.005], [.03, .0, -.02], [.02, -.05, -.03]]];
    const pos = [], tone = [], p3 = (p) => [p[0] * s, p[1], p[2]];
    for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < 2; i++) {
      const a = p3(rows[r][i]), b = p3(rows[r][i + 1]), c = p3(rows[r + 1][i + 1]), d = p3(rows[r + 1][i]), t = 1 + (r % 2 ? -.12 : .06) - i * .08;
      for (const tr of [[a, b, c], [a, c, d], [c, b, a], [d, c, a]]) for (const p of tr) { pos.push(...p); tone.push(t); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('tone', new THREE.Float32BufferAttribute(tone, 1)); g.computeVertexNormals(); g.computeBoundingBox(); g.userData.soft = 0;
    SHELLS.set(key, [['t', g]]);
  }
  return [key, [], 0, 't'];
}
// ---------- siege engines ----------
// timber, rope and hide like the workshops they come from: planked beds, spoked wheels with an iron tyre, lashed joints.
// The same moving parts as before: P.wheels, P.log (slides), P.arm (turns), at the same places
const beam = (p, m, a, b, w, d = 1, key = '') => put(p, { w: m }, ...snake('bm' + [...a, ...b, w, d].join(), [[...a, w * .7], [...b, w * .7]], 4, 'w', { cap: 'bt', up: Math.abs(b[1] - a[1]) > Math.abs(b[2] - a[2]) + Math.abs(b[0] - a[0]) ? [0, 0, 1] : [0, 1, 0], jit: .1, soft: .15 }));
function wheel(p, x, y, z, r, iron) {
  const g = H.piv(p, x, y, z), a = H.piv(g, 0, 0, 0); a.rotation.z = PI / 2;
  put(a, { w: M.woodd, i: iron ? M.irond : M.strap }, 'whl' + r, [[-.032, r * .78], [-.036, r], [.036, r], [.032, r * .78], [-.032, r * .78]], 12, (i) => i === 1 ? 'i' : 'w', { jit: .1, soft: .2 });
  for (let i = 0; i < 4; i++) H.bx(H.piv(g, 0, 0, 0), M.wood, .035, r * 1.7, .045, 0, -r * .85, 0).parent.rotation.x = i * PI / 4;
  put(a, { b: M.wood, i: iron ? M.iron : M.woodd }, 'hub' + r, [[-.07, r * .16], [-.05, r * .24], [.05, r * .24], [.07, r * .16]], 6, (i) => i === 1 ? 'b' : 'i', { cap: 'bt' });
  return g;
}
function bed(p, w, d, y) {   // planks across two long sills
  const n = 8, k = d / n;
  for (let i = 0; i < n; i++) H.bx(p, [M.wood, M.woodl, M.woodd, M.wood][(i * 3 + (i >> 1)) % 4], w - (i % 3) * .025, .035, k * .93, 0, y + .045, -d / 2 + k * (i + .5));
  for (const s of [1, -1]) beam(p, M.woodd, [s * w * .42, y + .02, -d / 2 - .05], [s * w * .42, y + .02, d / 2 + .05], .075);
}
const lash = (p, x, y, z, w, h = .05) => H.bx(p, M.rope, w, h, w, x, y, z);   // rope wound round a joint
export function dressSiege(type, g, color, P, A) {
  const { piv, bx, cn, sp } = H, team = teamCloth(color), D = AGE[A], iron = A >= 2;
  const roll = (r, hw, z1, z2) => { P.wheels = [[-hw, z1], [hw, z1], [-hw, z2], [hw, z2]].map(([x, z]) => wheel(g, x, r, z, r, iron)); for (const z of [z1, z2]) beam(g, M.woodd, [-hw, r, z], [hw, r, z], .05); };
  if (type === 'demirkoc') {   // Demir Koçbaşı: the ram under iron plates, riveted, spikes along the ridge
    dressSiege('ram', g, color, P, A);
    const w = .94, h = .36, d = 1.36, a = Math.atan2(h, w / 2), L = Math.hypot(h, w / 2);
    for (const s of [1, -1]) for (let i = 0; i < 2; i++) for (let j = 0; j < 4; j++) {
      const t = (i + .5) / 2, p = piv(g, s * w / 2 * (1 - t), .775 + h * t, -d / 2 + d * (j + .5) / 4); p.rotation.z = s * -a + s * .06;
      bx(p, (i + j) % 2 ? M.iron : M.irond, L / 2 * 1.12, .03, d / 4 * .95, 0, 0, 0); bx(p, D.band, .03, .045, .03, L * .16, 0, 0);
    }
    for (let i = 0; i < 5; i++) cn(g, M.irond, .04, .17, 0, 1.13, -.56 + i * .28);
    for (const s of [1, -1]) { bx(g, M.irond, .03, .3, 1.16, s * .325, .3, 0); bx(g, team, .036, .1, .9, s * .33, .45, 0); }
    return;
  }
  if (type === 'okaraba' || type === 'gokates') {
    const gok = type === 'gokates', nx = gok ? 6 : 5, ny = gok ? 4 : 2, W = gok ? .72 : .66, hh = gok ? .46 : .24;
    roll(.18, .38, .4, -.4); bed(g, .56, 1.05, .19);
    for (const s of [1, -1]) { beam(g, M.wood, [s * .27, .24, -.34], [s * .27, gok ? .74 : .62, .1], .06); beam(g, M.woodd, [s * .27, .24, .36], [s * .27, gok ? .7 : .58, .1], .06); lash(g, s * .27, gok ? .64 : .52, .1, .085); }
    // the rack: a box of arrow holes tilted up, every hole with its arrow
    const r = piv(g, 0, gok ? .72 : .6, .1); r.rotation.x = gok ? -.42 : -.24;
    for (const s of [1, -1]) bx(r, M.woodd, .04, hh, .62, s * W / 2, 0, 0);
    bx(r, M.wood, W, .04, .62, 0, 0, 0); bx(r, gok ? M.madder : M.woodl, W + .04, .04, .62, 0, hh, 0);
    bx(r, M.woodd, W, hh, .03, 0, 0, -.2);
    if (gok) { bx(r, M.gold, W + .06, .05, .05, 0, hh, .3); bx(r, M.gold, W + .06, .05, .05, 0, -.02, .3); bx(r, D.trim, W + .05, .045, .05, 0, hh, -.3); }
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const x = (i - (nx - 1) / 2) * (W - .1) / (nx - 1), y = .07 + j * (hh - .1) / Math.max(1, ny - 1);
      bx(r, M.woodl, .016, .016, .6, x, y, .12); if (gok) sp(r, M.fire, .035, x, y + .01, .42); else mkTip(r, D.blade, x, y + .008, .42);
      if (!gok) bx(r, M.white, .035, .01, .09, x, y + .006, -.22);
    }
    if (!gok) for (let j = 0; j < 2; j++) { const y = .08 + j * .15, b = [[-.62, y, .1, .014], [-.42, y, .24, .026], [0, y, .34, .032], [.42, y, .24, .026], [.62, y, .1, .014]]; put(r, { w: M.woodd, r: M.rope }, ...snake('okb' + j, b.map(q => [...q, .8]), 5, (i) => i === 1 || i === 2 ? 'w' : 'r', { cap: 'bt', jit: .08 })); for (const s of [1, -1]) beam(r, M.furl, [s * .6, y, .1], [0, y, -.18], .01); }
    bx(g, team, .5, .17, .02, 0, .26, .56); bx(g, D.trim, .51, .03, .026, 0, .25, .56);
    for (const s of [1, -1]) bx(g, team, .016, gok ? .3 : .16, .44, s * (W / 2 + .03), gok ? .76 : .62, .06);
    if (gok) for (const s of [1, -1]) { beam(g, M.woodl, [s * .3, .3, -.5], [s * .3, 1.5, -.5], .022); bx(g, team, .012, .2, .26, s * .3, 1.28, -.64); }
    P.arm = piv(g, 0, .48, -.58);
    const a = piv(P.arm, 0, 0, 0); a.rotation.z = PI / 2;
    put(a, { w: M.wood, i: D.band, r: M.rope }, 'winch', [[-.2, .03], [-.13, .03], [-.13, .13], [-.09, .13], [-.09, .05], [.09, .05], [.09, .13], [.13, .13], [.13, .03], [.2, .03]], 8, (i) => i === 2 || i === 6 ? 'i' : i === 4 ? 'r' : 'w', { cap: 'bt', soft: .2 });
    for (const s of [1, -1]) beam(g, M.wood, [s * .2, .24, -.5], [s * .2, .5, -.58], .045);
    P.arm.rotation.x = -.4; return;
  }
  if (type === 'neftatan') {   // Neftatan: a bronze kettle of naphtha on wheels, a dragon's mouth in front, bellows behind (P.arm pumps them)
    roll(.18, .37, .42, -.42); bed(g, .54, 1.15, .19);
    const k = piv(g, 0, .56, -.05); k.rotation.x = PI / 2;
    put(k, { b: M.bronze, d: D.band, i: M.irond }, 'nkettle', [[-.38, 0], [-.37, .14], [-.3, .24], [-.22, .27], [-.22, .285], [-.16, .285], [-.16, .27], [.12, .27], [.12, .285], [.18, .285], [.18, .27], [.28, .22], [.36, .12], [.4, .1]], 12, (i) => i === 3 || i === 4 || i === 5 || (i > 6 && i < 10) ? 'i' : 'b', { jit: .06, soft: .4 });
    for (const z of [-.24, .14]) bx(g, M.woodd, .5, .14, .08, 0, .23, z);
    put(g, { b: M.bronze, d: M.irond }, ...tube('nneck', [[0, .56, .3, .1], [0, .6, .46, .075], [0, .68, .6, .07], [0, .7, .74, .085], [0, .69, .86, .07], [0, .68, .92, .055]], 8, (i) => i === 4 ? 'd' : 'b', { jit: .06 }));
    for (const s of [1, -1]) { put(g, { b: M.bone }, ...tube('nhorn' + s, [[s * .05, .76, .7, .022], [s * .1, .85, .62, .016], [s * .11, .92, .5, .003]], 5, 'b')); sp(g, M.fire, .022, s * .065, .745, .8); }
    put(g, { f: M.fire }, ...tube('nflame', [[0, .68, .9, .03], [0, .69, .99, .055], [0, .71, 1.08, .03], [0, .74, 1.16, .003]], 6, 'f', { jit: .3 }));
    cn(g, M.irond, .06, .12, 0, .82, -.05); bx(g, M.irond, .1, .05, .1, 0, .8, -.05);
    for (const [x, z] of [[-.2, -.46], [.2, -.46]]) { const j = piv(g, x, .24, z); put(j, { c: M.leather, r: M.rope }, 'njar', [[0, .05], [.05, .085], [.14, .08], [.19, .045], [.22, .055]], 7, (i) => i > 2 ? 'r' : 'c', { cap: 'bt', jit: .1 }); }
    P.arm = piv(g, 0, .58, -.46);
    put(P.arm, { l: M.leather, w: M.woodd }, 'nbel', [{ y: 0, cz: -.02, x: .06, z: .05 }, { y: .05, cz: -.1, x: .15, z: .1 }, { y: .1, cz: -.24, x: .17, z: .12 }, { y: .13, cz: -.32, x: .05, z: .05 }], 6, (i) => i === 1 ? 'l' : 'w', { cap: 'bt', jit: .1 });
    beam(P.arm, M.woodl, [0, .14, -.22], [0, .34, -.5], .03);
    bx(g, team, .46, .16, .02, 0, .26, .62); bx(g, D.trim, .47, .03, .026, 0, .25, .62); for (const s of [1, -1]) bx(g, team, .016, .12, .7, s * .29, .2, 0);
    P.arm.rotation.x = -.4; return;
  }
  if (type === 'ram') {
    roll(.17, .36, .42, -.42); bed(g, .6, 1.2, .18);
    for (const s of [1, -1]) {
      for (const z of [-.52, 0, .52]) { beam(g, M.wood, [s * .27, .22, z], [s * .27, .76, z], .055); lash(g, s * .27, .69, z, .075); }
      beam(g, M.woodd, [s * .28, .73, -.64], [s * .28, .73, .64], .06);
      for (const z of [-.26, .26]) bx(g, M.hide, .03, .3, .44, s * .3, .42, z);   // hides hung along the sides
      bx(g, team, .036, .09, .98, s * .302, .62, 0);
    }
    for (const z of [-.52, 0, .52]) beam(g, M.woodd, [-.28, .72, z], [.28, .72, z], .05);
    // the roof: rows of wet hide laid over each other
    const w = .88, h = .34, d = 1.32, a = Math.atan2(h, w / 2), L = Math.hypot(h, w / 2), n = 3;
    // each row is cut into skins of unequal length, its joints off the row below; mostly one leather, a darker skin here and there
    const cuts = [[0, .38, .72, 1], [0, .22, .6, 1], [0, .45, .8, 1]], tone = [M.leather, M.leather, M.furd, M.leather, M.furd, M.leather, M.leather, M.leather, M.furd];
    for (const s of [1, -1]) for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) {
      const c = cuts[(i + (s > 0 ? 0 : 1)) % 3], z0 = c[j], z1 = c[j + 1], t = (i + .5) / n, q = piv(g, s * w / 2 * (1 - t), .73 + h * t, -d / 2 + d * (z0 + z1) / 2); q.rotation.z = s * -a + s * .1;
      bx(q, tone[(i * 3 + j + (s > 0 ? 0 : 4)) % 9], L / n * 1.4, .03 + (j % 2) * .012, d * (z1 - z0) * 1.02, 0, 0, 0);
    }
    beam(g, M.woodd, [0, 1.08, -.72], [0, 1.08, .72], .06);
    for (const z of [.7, -.7]) for (const s of [1, -1]) put(g, { b: M.bone }, ...tube('rhorn' + z + s, [[0, 1.08, z, .03], [s * .1, 1.14, z, .026], [s * .16, 1.24, z, .004]], 5, 'b'));
    bx(g, team, .42, .2, .02, 0, .68, .665); bx(g, D.trim, .43, .03, .026, 0, .68, .665);
    P.log = piv(g, 0, .45, 0);
    put(P.log, { w: M.wood, i: M.irond, d: M.woodd }, ...snake('rlog', [[0, 0, -.68, .075], [0, 0, -.3, .09], [0, 0, .3, .1], [0, 0, .62, .1], [0, 0, .62, .118], [0, 0, .8, .118]], 8, (i) => i > 2 ? 'i' : i === 1 ? 'd' : 'w', { cap: 'b', jit: .1, soft: .3 }));
    put(P.log, { i: M.iron, d: M.irond }, ...snake('rhead', [[0, .01, .78, .12], [0, .0, .92, .115], [0, -.03, 1.04, .075], [0, -.04, 1.09, .03]], 7, (i, j) => (i + j) % 2 ? 'i' : 'd', { cap: 't', soft: .3 }));
    for (const s of [1, -1]) put(P.log, { b: D.band }, ...snake('rcurl' + s, [[s * .08, .08, .88, .04], [s * .19, .1, .8, .036], [s * .22, -.0, .74, .03], [s * .19, -.08, .82, .022], [s * .17, -.05, .92, .005]], 5, 'b', { turn: 1 }));   // the ram's curled horns
    for (const z of [-.35, .35]) { bx(P.log, M.rope, .012, .28, .02, .09, .02, z); bx(P.log, M.rope, .012, .28, .02, -.09, .02, z); }
  } else if (type === 'catapult' || type === 'artillery') {
    const big = type === 'artillery';
    roll(.17, .37, .42, -.42); bed(g, .62, 1.15, .18);
    for (const s of [1, -1]) {
      const x = s * .26, top = [s * .25, 1.24, .06];
      beam(g, M.wood, [x, .22, .5], top, .075); beam(g, M.wood, [x, .22, -.38], top, .075); beam(g, M.woodd, [x, .62, .34], [x, .62, -.2], .05); beam(g, M.woodl, [x, .22, .06], [x, .62, .06], .045);
      lash(g, x, 1.13, .06, .13, .08); lash(g, x, .59, .31, .08); lash(g, x, .59, -.18, .08);
      sp(g, big ? M.irond : M.woodd, .05, s * .36, 1.24, .06);
    }
    beam(g, M.woodd, [-.26, .5, .4], [.26, .5, .4], .05); beam(g, M.woodd, [-.26, .5, -.27], [.26, .5, -.27], .05);
    beam(g, big ? M.irond : M.woodl, [-.36, 1.24, .06], [.36, 1.24, .06], .07);
    if (big) for (const z of [.52, -.52]) bx(g, M.irond, .68, .07, .05, 0, .17, z);
    // the player's pennant on the frame, and spare stones on the bed
    beam(g, M.woodl, [.3, 1.24, .06], [.3, 1.62, .06], .022); bx(g, team, .012, .17, .3, .3, 1.43, -.1); bx(g, D.trim, .016, .03, .3, .3, 1.42, -.1);
    for (const [x, z, r] of [[-.14, -.42, .07], [.02, -.46, .08], [.15, -.4, .06], [.0, -.36, .06]]) sp(g, M.stone, r, x, .26 + r * .7, z);
    P.arm = piv(g, 0, 1.24, .06);
    put(P.arm, { w: M.woodl, r: M.rope, d: M.wood }, ...snake('carm', [[0, 0, .46, .055], [0, 0, .3, .06], [0, 0, .12, .064], [0, 0, -.12, .064], [0, 0, -.55, .05], [0, 0, -.63, .05], [0, 0, -1.42, .032]], 5, (i) => i === 2 || i === 4 ? 'r' : i ? 'w' : 'd', { cap: 'bt', jit: .1 }));
    put(P.arm, { l: M.leather, r: M.rope }, 'csling', [{ y: -.06, cz: -1.44, x: .05, z: .06 }, { y: .0, cz: -1.44, x: .1, z: .11 }, { y: .03, cz: -1.44, x: .11, z: .12 }], 7, (i) => i ? 'r' : 'l', { both: true, cap: 'b' });
    sp(P.arm, M.stone, .085, 0, .04, -1.44);
    if (big) {   // a planked box of stones, banded with iron
      for (const s of [1, -1]) { for (let i = 0; i < 3; i++) { bx(P.arm, [M.wood, M.woodd, M.woodl][(i + (s > 0 ? 1 : 0)) % 3], .04, .11, .32, s * .17, -.44 + i * .115, .4); bx(P.arm, [M.woodd, M.woodl, M.wood][(i + (s > 0 ? 1 : 0)) % 3], .34, .11, .04, 0, -.44 + i * .115, .4 + s * .15); } bx(P.arm, M.irond, .02, .42, .04, s * .195, -.46, .48); bx(P.arm, M.irond, .02, .42, .04, s * .195, -.46, .32); bx(P.arm, M.irond, .03, .16, .05, s * .13, -.1, .4); bx(P.arm, team, .014, .2, .13, s * .2, -.36, .4); }
      bx(P.arm, M.woodd, .34, .04, .3, 0, -.46, .4);
      for (const [x, z, r] of [[-.08, .34, .09], [.08, .36, .085], [-.02, .47, .09], [.09, .48, .07], [-.1, .47, .07]]) sp(P.arm, M.stone, r, x, -.11, z);
    } else {   // the hauling ropes with their grips, the player's cloth at the knot
      for (const x of [-.09, -.045, 0, .045, .09]) { const q = piv(P.arm, x * .4, -.03, .43); q.rotation.z = x * 1.4; bx(q, M.rope, .014, .72, .014, 0, -.72, 0); bx(q, M.woodd, .05, .03, .03, 0, -.74, 0); }
      put(P.arm, { t: team }, 'cknot', [[-.14, .1, .06, .43], [-.04, .06, .06, .43], [.05, .075, .075, .43]], 6, 't', { both: true, jit: .14 });
    }
    P.arm.rotation.x = -.4;
  } else {   // Çark Yayı: the great bow on its cart, drawn by a winch (P.arm) at the back
    roll(.18, .37, .38, -.38); bed(g, .48, 1.0, .19);
    for (const z of [.34, -.3]) for (const s of [1, -1]) beam(g, M.wood, [s * .16, .23, z], [s * .05, .46, z], .06);
    beam(g, M.woodd, [0, .47, -.62], [0, .5, .72], .13); beam(g, M.woodl, [.05, .545, -.4], [.05, .565, .66], .03); beam(g, M.woodl, [-.05, .545, -.4], [-.05, .565, .66], .03);
    for (const z of [.52, .1, -.36]) bx(g, D.band, .16, .16, .04, 0, .4, z);
    const b = [[-.84, .57, .3, .012], [-.74, .565, .2, .024], [-.5, .56, .28, .036], [-.22, .56, .46, .042], [0, .56, .5, .05], [.22, .56, .46, .042], [.5, .56, .28, .036], [.74, .565, .2, .024], [.84, .57, .3, .012]];
    put(g, { w: M.woodd, r: M.rope, l: M.wood }, ...snake('gbow', b.map(q => [q[0], q[1], q[2] + .1, q[3], .75]), 5, (i) => i === 3 || i === 4 ? 'r' : i === 1 || i === 6 ? 'l' : 'w', { cap: 'bt', jit: .08 }));
    for (const s of [1, -1]) beam(g, M.furl, [s * .8, .57, .36], [0, .58, -.22], .012);   // the drawn string
    beam(g, M.woodl, [0, .6, -.22], [0, .61, .8], .03); mkTip(g, D.blade, 0, .61, .8); for (const s of [1, -1]) bx(g, M.white, .05, .012, .14, s * .03, .6, -.16);
    bx(g, team, .32, .2, .02, 0, .27, .56); bx(g, D.trim, .33, .03, .026, 0, .26, .56);
    for (const s of [1, -1]) bx(g, team, .016, .12, .62, s * .235, .2, 0);
    P.arm = piv(g, 0, .48, -.58);
    const a = piv(P.arm, 0, 0, 0); a.rotation.z = PI / 2;
    put(a, { w: M.wood, i: D.band, r: M.rope }, 'winch', [[-.2, .03], [-.13, .03], [-.13, .13], [-.09, .13], [-.09, .05], [.09, .05], [.09, .13], [.13, .13], [.13, .03], [.2, .03]], 8, (i) => i === 2 || i === 6 ? 'i' : i === 4 ? 'r' : 'w', { cap: 'bt', soft: .2 });
    for (const x of [-.19, .19]) for (let i = 0; i < 2; i++) bx(piv(P.arm, x, 0, 0), M.woodl, .035, .42, .035, 0, -.21, 0).parent.rotation.x = i * PI / 2 + .4;
    P.arm.rotation.x = -.4;
  }
}
const mkTip = (g, m, x, y, z) => { const o = H.mk(SPEAR(), g, m, 1.8, 1, 1, x, y, z); o.rotation.x = PI / 2; return o; };
