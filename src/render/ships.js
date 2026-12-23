// Ötüken - the two great ships, drawn whole (2026-12-23, owner: "attığım ikisinin tasarımında da ciddi değişikler gerekiyor";
// before, both were the small galley's model stretched, with boxes and boards set on it).
//   Baştarda (galleon): the admiral's galley. A long low hull of overlapping planks, a gilded spur, a stern pavilion under a
//     vaulted awning in the player's colour with three lanterns, two leaning lateen sails, a stone thrower on a turntable.
//   Ejder Gemisi (ironclad): the ship is the dragon. Scaled dark sides, a finned neck with a horned head at the prow, a tail
//     rising at the stern, and two ribbed wings for sails.
// Measures are shares of the length L; z runs to the bow, y = 0 is the water. Views only: the sim never reads them.
import * as THREE from 'three';

const PI = Math.PI, TAU = PI * 2;
const lerp = (a, b, f) => a + (b - a) * f, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const hash = (n) => { const x = Math.sin(n * 91.345 + 7.13) * 24634.6345; return x - Math.floor(x); };
// a table [[z, a, b, ...], ...] read at z, smoothed between its rows
function at(T, z) {
  let i = 1; while (i < T.length - 1 && T[i][0] < z) i++;
  const a = T[i - 1], b = T[i], f = clamp((z - a[0]) / (b[0] - a[0]), 0, 1), s = f * f * (3 - 2 * f) * .5 + f * .5;
  return a.map((v, k) => k ? lerp(v, b[k], s) : z);
}
// flat-faced geometry gathered per material
class Cut {
  constructor(L) { this.L = L; this.by = new Map(); }
  tri(m, a, b, c) { let p = this.by.get(m); if (!p) this.by.set(m, p = []); p.push(...a, ...b, ...c); }
  quad(m, a, b, c, d, two) { this.tri(m, a, b, c); this.tri(m, a, c, d); if (two) { this.tri(m, a, c, b); this.tri(m, a, d, c); } }
  // a bar along a path [[x, y, z, r, flat], ...]; pick(i, j) names the material of a face (j = 0 on top)
  bar(path, seg, pick, up = [0, 1, 0], cap = true) {
    const V = (a, b) => [b[0] - a[0], b[1] - a[1], b[2] - a[2]], nrm = (a) => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); }, X = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], n = path.length, f = typeof pick === 'function' ? pick : () => pick;
    const R = path.map((p, i) => {
      const T = nrm(V(path[Math.max(0, i - 1)], path[Math.min(n - 1, i + 1)])), S = nrm(X(T, up)), U = X(S, T), h = p[3] * (p[4] ?? 1);
      return Array.from({ length: seg }, (_, j) => { const a = (j - .5) / seg * TAU, u = Math.cos(a) * h, v = Math.sin(a) * p[3]; return [p[0] + S[0] * v + U[0] * u, p[1] + S[1] * v + U[1] * u, p[2] + S[2] * v + U[2] * u]; });
    });
    for (let i = 0; i + 1 < n; i++) for (let j = 0; j < seg; j++) { const k = (j + 1) % seg; this.quad(f(i, j), R[i][j], R[i][k], R[i + 1][k], R[i + 1][j]); }
    if (cap) for (const [r, back] of [[R[0], true], [R[n - 1], false]]) for (let j = 1; j + 1 < seg; j++) back ? this.tri(f(0, 0), r[0], r[j + 1], r[j]) : this.tri(f(n - 2, 0), r[0], r[j], r[j + 1]);
  }
  box(m, w, h, d, x, y, z, ry = 0, rx = 0) {   // centred
    const c = Math.cos(ry), s = Math.sin(ry), cx = Math.cos(rx), sx = Math.sin(rx), P = (i, j, k) => { const a = i * w / 2, b0 = j * h / 2, e0 = k * d / 2, b = b0 * cx - e0 * sx, e = b0 * sx + e0 * cx; return [x + a * c + e * s, y + b, z - a * s + e * c]; };
    this.quad(m, P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1)); this.quad(m, P(1, -1, -1), P(-1, -1, -1), P(-1, 1, -1), P(1, 1, -1));
    this.quad(m, P(1, -1, 1), P(1, -1, -1), P(1, 1, -1), P(1, 1, 1)); this.quad(m, P(-1, -1, -1), P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1));
    this.quad(m, P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1)); this.quad(m, P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1));
  }
  // a turned body standing on (x, y, z): rings [[height, radius], ...]
  turn(m, x, y, z, rings, seg = 8) { this.bar(rings.map(([h, r]) => [x, y + h, z, Math.max(r, .0005)]), seg, m, [0, 0, 1]); }
  // a round shield on the ship's side
  disc(m, rim, x, y, z, r, sd) {
    const N = 10, P = (a, k, o) => [x + sd * o, y + Math.cos(a) * r * k, z + Math.sin(a) * r * k];
    for (let i = 0; i < N; i++) { const a = -i / N * TAU * sd, b = -(i + 1) / N * TAU * sd, q = r * .16; this.quad(rim, P(a, 1, q), P(a, .74, q * 1.5), P(b, .74, q * 1.5), P(b, 1, q)); this.tri(m, P(a, .74, q * 1.5), [x + sd * r * .42, y, z], P(b, .74, q * 1.5)); this.quad(rim, P(a, 1, 0), P(a, 1, q), P(b, 1, q), P(b, 1, 0)); }
  }
  into(group) {
    const k = this.L;
    for (const [m, p] of this.by) {
      const g = new THREE.BufferGeometry(), a = new Float32Array(p.length); for (let i = 0; i < p.length; i++) a[i] = p[i] * k;
      g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(p.length / 3 * 2), 2)); g.computeVertexNormals();
      // (the bake's soft light and foot shade are for a limb; over a whole ship they blackened the deck: one mild shade from the keel up)
      g.userData.soft = 0; g.userData.light = new THREE.Box3(new THREE.Vector3(-k, -k * 1.4, -k), new THREE.Vector3(k, k * .8, k));
      const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; group.add(o);
    }
  }
}
// the hull: rows [z, half width at the rail, height of the rail, depth of the keel]. n overlapping strakes a side, a wale under
// the rail, a planked deck a little below it. woods: the strakes' tones; returns the reader of its lines
function hull(c, T, o) {
  const N = o.strakes, Z = o.steps, z0 = T[0][0], z1 = T[T.length - 1][0], zs = Array.from({ length: Z + 1 }, (_, i) => lerp(z0, z1, i / Z));
  // the section of the hull, from the keel (0) to the rail (1): round below, nearly upright above
  const X = (f) => Math.pow(Math.sin(Math.min(1, f * 1.06) * PI / 2), .62), pt = (z, f, sd, out = 0) => { const [, w, h, d] = at(T, z); return [sd * (w * X(f) + out), lerp(-d, h, f), z]; };
  for (const sd of [-1, 1]) {
    const q = (m, a, b, e, g) => sd > 0 ? c.quad(m, a, b, e, g) : c.quad(m, b, a, g, e);
    for (let i = 0; i < Z; i++) for (let s = 0; s < N; s++) {
      const f0 = s / N, f1 = (s + 1) / N, a = zs[i], b = zs[i + 1], lip = o.lip, m = o.pick(s, i, sd);
      q(m, pt(b, f0, sd, lip), pt(a, f0, sd, lip), pt(a, f1, sd), pt(b, f1, sd));              // the strake, its lower edge standing out
      if (s) q(o.dark, pt(b, f0, sd), pt(a, f0, sd), pt(a, f0, sd, lip), pt(b, f0, sd, lip));   // the shadow line under it
    }
    for (let i = 0; i < Z; i++) {   // the rail, and the inner side down to the deck
      const a = zs[i], b = zs[i + 1], A = at(T, a), B = at(T, b), y = o.rail, w = o.railW;
      const O = (R, dx, dy) => [sd * Math.max(0, R[1] + dx), R[2] + dy, R[0]];
      q(o.railM, O(B, w, -y * .5), O(A, w, -y * .5), O(A, w, y), O(B, w, y)); q(o.railM, O(B, w, y), O(A, w, y), O(A, -w, y), O(B, -w, y)); q(o.inner, O(B, -w, y), O(A, -w, y), O(A, -w, -o.deck), O(B, -w, -o.deck));
      q(o.railM, O(A, w, -y * .5), O(B, w, -y * .5), O(B, 0, -y * .5), O(A, 0, -y * .5));
    }
  }
  for (let i = 0; i < Z; i++) {   // the deck, planked across the ship's length in two tones
    const A = at(T, zs[i]), B = at(T, zs[i + 1]), K = 4;
    for (let j = 0; j < K; j++) { const u = (j / K) * 2 - 1, v = ((j + 1) / K) * 2 - 1, P = (R, x) => [R[1] * x, R[2] - o.deck, R[0]]; c.quad((i + j) % 2 ? o.deckM : o.deckM2, P(B, u), P(B, v), P(A, v), P(A, u)); }
  }
  return { rail: (z) => at(T, z), side: (z) => at(T, z)[1], deck: (z) => at(T, z)[2] - o.deck };
}
// a filled sail between corner points a (tack), b (peak), d (clew): bellied, in strips; band(u) names the cloth of a strip
function lateen(c, a, b, d, belly, band, n = 6) {
  const P = (u, v) => { // u along the yard, v from the yard to the clew
    const e = [0, 1, 2].map(k => lerp(lerp(a[k], b[k], u), d[k], v)), w = Math.sin(PI * clamp(u, 0, 1)) * .55 + .45, h = Math.sin(PI * v * .9) * w * belly * Math.min(1, u * 4 + .3); return [e[0] + h, e[1], e[2]];
  };
  for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) { const u0 = i / n, u1 = (i + 1) / n, v0 = j / 4, v1 = (j + 1) / 4, m = band(i, j); if (j === 3) { c.tri(m, P(u0, v0), P(u1, v0), P(0, 1)); c.tri(m, P(u0, v0), P(0, 1), P(u1, v0)); } else c.quad(m, P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1), true); }
}

let MT = null;
function mats(H) {
  const m = H.mat;
  return MT || (MT = {
    w1: m(0x8a5a38, .9), w2: m(0x7a4d30, .9), w3: m(0x9a6841, .9), dk: m(0x4a2f20, .95), deck: m(0xb08a5c, .92), deck2: m(0xa07c50, .92), rope: m(0x8a7048, .95), cream: m(0xdccba2, .95), cream2: m(0xcdb98c, .95),
    gold: m(0xc8963c, .6, .25), madder: m(0x8b3a2a, .92), madderd: m(0x6b2c22, .92), stone: m(0x9a8f7e, .95), lamp: m(0xffcf7a, .5, 0, 0xc07818), glow: m(0xffa030, .5, 0, 0xff5a10), iron: m(0x57545a, .7, .2),
    s1: m(0x4d3230, .9), s2: m(0x5f3a34, .9), s3: m(0x40292a, .9), belly: m(0xb98c55, .9), sc1: m(0x8c4532, .88), sc2: m(0x74372b, .9), sc3: m(0xa0573c, .88), bone: m(0xd6c49a, .9), wing: m(0x9a4434, .95), wing2: m(0x82382c, .95), black: m(0x201a1a, .9), amber: m(0xffd23a, .4, 0, 0xb87400),
  });
}
// a row of oars on one side as one piece (the ship rows with both pieces: seaAnimUnit)
function oars(p, H, m, blade, L, S, n, z0, z1, len) {
  const out = [];
  for (const sd of [-1, 1]) {
    const c = new Cut(L), zc = (z0 + z1) / 2, x0 = S.side(zc), y0 = S.rail(zc)[2] * .62;
    for (let i = 0; i < n; i++) { const z = lerp(z0, z1, i / (n - 1)), x = S.side(z) - x0, y = S.rail(z)[2] * .62 - y0; c.bar([[sd * (x - .01), y, z - zc, .0042], [sd * (x + len * .72), y - len * .42, z - zc - len * .16, .0036]], 4, m); c.bar([[sd * (x + len * .68), y - len * .395, z - zc - len * .15, .004, .8], [sd * (x + len * .8), y - len * .465, z - zc - len * .178, .012, .35], [sd * (x + len), y - len * .585, z - zc - len * .22, .011, .35]], 4, blade); }
    const g = H.piv(p, sd * x0 * L, y0 * L, zc * L); c.into(g); g.userData.sd = sd; out.push(g);
  }
  return out;
}

// a ship is cut once per colour; the next ones take the same geometry
const DONE = new Map();
const once = (name, build) => (p, H, color, L) => {
  const key = name + color + ':' + L; let c = DONE.get(key);
  const copy = (list, to) => { for (const [g, m] of list) { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; to.add(o); } };
  if (!c) {
    const g = new THREE.Group(), r = build(g, H, color, L), take = (n) => n.children.filter(o => o.isMesh).map(o => [o.geometry, o.material]);
    DONE.set(key, c = { hull: take(g), oars: r.oars.map(o => [take(o), o.position.clone(), o.userData.sd]) });
  }
  copy(c.hull, p);
  return { oars: c.oars.map(([list, at, sd]) => { const o = H.piv(p, at.x, at.y, at.z); o.userData.sd = sd; copy(list, o); return o; }) };
};

// ---------- Baştarda ----------
function bastarda(p, H, color, L) {
  const m = mats(H), t = H.mat(color, .88), c = new Cut(L);
  const T = [[-.47, .062, .165, .02], [-.41, .088, .142, .04], [-.28, .108, .108, .05], [-.05, .116, .088, .052], [.18, .106, .09, .05], [.32, .074, .104, .042], [.42, .034, .13, .022], [.475, .004, .152, -.03]];
  const S = hull(c, T, { strakes: 5, steps: 16, lip: .0055, rail: .009, railW: .007, deck: .028, dark: m.dk, railM: m.gold, inner: m.w2, deckM: m.deck, deckM2: m.deck2, pick: (s, i) => s === 4 ? t : s === 3 ? m.w3 : (s + i) % 3 === 0 ? m.w2 : m.w1 });
  // stern board, a carved crescent on it
  { const [, w, h, d] = T[0]; const z = -.47; c.quad(m.w2, [w, h, z], [-w, h, z], [-w * .8, -d, z], [w * .8, -d, z]); c.quad(t, [w * .92, h, z - .004], [-w * .92, h, z - .004], [-w * .88, h * .5, z - .004], [w * .88, h * .5, z - .004]);
    const cr = []; for (let i = 0; i <= 10; i++) { const a = (i / 10 - .5) * 4.2; cr.push([Math.sin(a) * .026, h * .77 - Math.cos(a) * .026, z - .009, .0015 + .0085 * Math.cos((i / 10 - .5) * PI)]); } c.bar(cr, 5, m.gold, [0, 0, 1]); }
  // the spur: a long gilded beak, a wolf's-head-high stem curling back over it
  c.bar([[0, .13, .4, .02], [0, .135, .47, .0165], [0, .128, .56, .011], [0, .122, .635, .003]], 6, (i) => i === 1 ? m.madder : m.gold);
  c.bar([[0, .1, .455, .014], [0, .165, .478, .015], [0, .215, .476, .013], [0, .245, .455, .011], [0, .245, .43, .009], [0, .226, .424, .005]], 6, (i) => i % 2 ? m.w3 : m.gold, [0, 0, 1]);
  // shields between the oars, standing against the rail
  for (let i = 0; i < 8; i++) for (const sd of [-1, 1]) { const z = -.2 + i * .064, R = S.rail(z); c.disc(i % 2 ? m.cream : t, m.gold, sd * (R[1] + .0065), R[2] + .004, z, .0235, sd); }
  // benches and a gangway down the middle
  for (let i = 0; i < 8; i++) { const z = -.19 + i * .062; if (Math.abs(z + .0) < .055) continue; c.box(m.w2, S.side(z) * 1.75, .008, .014, 0, S.deck(z) + .014, z); }
  c.box(m.w3, .034, .014, .5, 0, S.deck(0) + .016, .04);
  // the pavilion: carved posts, gilded arches, a vaulted awning in the player's colour with cream stripes, a fringe
  { const z0 = -.445, z1 = -.265, y0 = .125, w = .088, hh = .078, K = 8, R = (f) => 1 + .1 * Math.cos(f * PI * 2);
    c.box(m.w2, w * 1.9, .022, z1 - z0 + .012, 0, y0 - .012, (z0 + z1) / 2); c.box(m.deck, w * 1.8, .006, z1 - z0 + .006, 0, y0 + .002, (z0 + z1) / 2);
    for (const sd of [-1, 1]) { for (let i = 0; i < 4; i++) { const z = lerp(z0 + .008, z1 - .008, i / 3); c.bar([[sd * w * .92, y0, z, .0065], [sd * w * .92, y0 + .02, z, .0045], [sd * w * .92, y0 + hh * .72, z, .0045], [sd * w * .92, y0 + hh, z, .0075]], 6, (k) => k === 1 ? m.madder : m.gold, [0, 0, 1]); }
      c.box(m.madder, .006, .022, z1 - z0, sd * w * .94, y0 + .014, (z0 + z1) / 2); c.box(m.gold, .009, .005, z1 - z0 + .008, sd * w * .94, y0 + .028, (z0 + z1) / 2); }
    const V = (f, j) => { const a = -PI / 2 + j / K * PI, z = lerp(z0 - .02, z1 + .022, f); return [Math.sin(a) * w * 1.1, y0 + hh + Math.cos(a) * .062 * R(f), z]; }, Q = 7;
    for (let i = 0; i < Q; i++) for (let j = 0; j < K; j++) c.quad(i === 0 || i === Q - 1 ? m.gold : i % 2 ? t : m.cream, V((i + 1) / Q, j), V((i + 1) / Q, j + 1), V(i / Q, j + 1), V(i / Q, j), true);
    for (const f of [0, 1]) for (let j = 0; j < K; j++) { const A = V(f, j), B = V(f, j + 1); if (j > 1 && j < K - 2) c.quad(m.madder, A, B, [B[0] * .8, y0 + hh + (B[1] - y0 - hh) * .72, B[2]], [A[0] * .8, y0 + hh + (A[1] - y0 - hh) * .72, A[2]], true); }
    for (const sd of [-1, 1]) for (let i = 0; i < 9; i++) { const a = lerp(z0 - .02, z1 + .022, i / 9), b = lerp(z0 - .02, z1 + .022, (i + 1) / 9), x = sd * w * 1.1, y = y0 + hh + .002; c.tri(i % 2 ? t : m.gold, [x, y, a], [x, y, b], [x, y - .02, (a + b) / 2]); c.tri(i % 2 ? t : m.gold, [x, y, b], [x, y, a], [x, y - .02, (a + b) / 2]); }
    // three lanterns over the stern, the middle one higher
    for (const x of [-.05, 0, .05]) { const y = x ? .19 : .215, z = z0 - .035; c.bar([[x, .15, z0 - .005, .004], [x, y - .012, z, .004]], 5, m.gold); c.turn(m.gold, x, y - .012, z, [[0, .004], [.005, .013], [.009, .011]], 6); c.turn(m.lamp, x, y - .003, z, [[0, .0105], [.012, .0135], [.024, .0105]], 6); c.turn(m.gold, x, y + .021, z, [[0, .0135], [.005, .0125], [.014, .004], [.024, .0008]], 6); }
  }
  // two masts leaning forward, each with a long slanting yard and a bellied lateen sail
  for (const [z, h, k] of [[.19, .33, .86], [-.07, .42, 1.08]]) {
    const y0 = S.deck(z), top = [0, y0 + h, z + .035];
    c.bar([[0, y0, z, .0105], [0, y0 + h * .55, z + .019, .009], top.concat(.006)], 7, (i) => m.w2, [0, 0, 1]); c.turn(m.gold, 0, top[1] - .002, top[2], [[0, .008], [.01, .011], [.02, .003]], 6);
    const a = [.016, y0 + h * .2, z + .2 * k], b = [.016, y0 + h * 1.18, z - .175 * k], d = [.0, y0 + .062, z - .185 * k];
    c.bar([[...a.slice(0, 2), a[2] + .012, .0035], [.014, lerp(a[1], b[1], .5) + .006, lerp(a[2], b[2], .5), .008], [b[0], b[1] + .012, b[2] - .006, .0028]], 6, m.w3);
    lateen(c, a, b, d, .062 * k, (i) => i === 2 || i === 3 ? t : i % 2 ? m.cream2 : m.cream, 7);
    c.bar([d.concat(.0015), [0, S.deck(z - .2 * k) + .02, z - .215 * k, .0015]], 3, m.rope); for (const sd of [-1, 1]) c.bar([[0, top[1] - .03, top[2], .0014], [sd * S.side(z) * .95, S.rail(z)[2], z - .03, .0014]], 3, m.rope);
    // a swallow-tailed pennant
    const y = top[1] + .022; c.quad(t, [0, y + .024, top[2]], [0, y, top[2]], [.006, y + .001, top[2] - .05], [.006, y + .022, top[2] - .05], true); for (const q of [[y + .022, y + .012], [y + .012, y + .001]]) { c.tri(t, [.006, q[0], top[2] - .05], [.006, q[1], top[2] - .05], [-.004, (q[0] + q[1]) / 2 + (q[0] > y + .015 ? .006 : -.006), top[2] - .09]); c.tri(t, [.006, q[1], top[2] - .05], [.006, q[0], top[2] - .05], [-.004, (q[0] + q[1]) / 2 + (q[0] > y + .015 ? .006 : -.006), top[2] - .09]); }
  }
  // the stone thrower on its turntable before the main mast
  { const z = .315, y = S.deck(.3) + .006; c.turn(m.iron, 0, y - .004, z, [[0, .046], [.008, .046], [.009, .04]], 10); c.turn(m.w2, 0, y + .005, z, [[0, .036], [.007, .036]], 10);
    for (const sd of [-1, 1]) { c.box(m.w3, .009, .01, .074, sd * .022, y + .016, z); c.bar([[sd * .022, y + .018, z - .026, .0052], [sd * .02, y + .062, z, .0045]], 5, m.w1); c.bar([[sd * .022, y + .018, z + .026, .0052], [sd * .02, y + .062, z, .0045]], 5, m.w1); }
    c.box(m.gold, .05, .008, .008, 0, y + .062, z); c.bar([[0, y + .046, z + .034, .006], [0, y + .062, z, .0055], [0, y + .098, z - .066, .0035]], 5, m.w3); c.box(m.iron, .026, .026, .024, 0, y + .036, z + .04); c.turn(m.stone, 0, y + .094, z - .07, [[0, .004], [.006, .0125], [.016, .0125], [.023, .004]], 7); }
  c.into(p);
  return { oars: oars(p, H, m.w3, t, L, S, 9, -.215, .27, .125) };
}

// ---------- Ejder Gemisi ----------
function ejder(p, H, color, L) {
  const m = mats(H), t = H.mat(color, .88), c = new Cut(L);
  const T = [[-.44, .012, .2, -.09], [-.38, .05, .152, .0], [-.27, .088, .112, .044], [-.05, .108, .092, .056], [.16, .102, .094, .054], [.3, .072, .118, .04], [.39, .038, .152, .008], [.43, .02, .18, -.05]];
  // its sides are scaled: rows of dark scales, the player's colour in the row under the rail
  const S = hull(c, T, { strakes: 5, steps: 20, lip: .007, rail: .008, railW: .007, deck: .03, dark: m.black, railM: m.gold, inner: m.s2, deckM: m.w1, deckM2: m.w2, pick: (s, i) => s === 4 ? (i % 2 ? t : t) : s === 0 ? m.belly : (s + i) % 2 ? m.s1 : s % 2 ? m.s2 : m.s3 });
  for (const sd of [-1, 1]) for (let r = 0; r < 2; r++) for (let i = 0; i < 17 - r; i++) {   // pointed scales overlapping along the side
    const z = -.31 + (i + r * .5) * .037, R = S.rail(z), y = R[2] - .036 - r * .024, x = R[1] * (1 - r * .035) + .006, w = .019, M = (i + r) % 3 === 0 ? m.sc3 : (i + r) % 3 === 1 ? m.sc1 : m.sc2, a = [sd * x, y + .012, z - w], b = [sd * x, y + .012, z + w], e = [sd * (x + .007), y - .004, z], d = [sd * (x - .001), y - .021, z];
    sd > 0 ? (c.tri(M, b, a, e), c.tri(M, a, d, e), c.tri(M, d, b, e)) : (c.tri(M, a, b, e), c.tri(M, d, a, e), c.tri(M, b, d, e));
  }
  // the neck: out of the bow in one curve, scales on its back, a banded belly in front
  const N = [[0, .06, .33, .05, 1.2], [0, .13, .405, .052, 1.1], [0, .21, .455, .046, 1.1], [0, .29, .47, .041, 1.1], [0, .36, .452, .038, 1.1], [0, .41, .448, .039, 1.1], [0, .437, .475, .04, 1]];
  c.bar(N, 8, (i, j) => j >= 1 && j <= 1 || j === 7 || j === 0 ? (i % 2 ? m.sc1 : m.sc2) : j >= 3 && j <= 5 ? (i % 2 ? m.belly : m.gold) : (i + j) % 2 ? m.sc3 : m.sc1, [0, 0, -1]);
  for (let i = 0; i < 7; i++) {   // the mane of fins down the back of the neck
    const f = i / 6 * 4.6, k = Math.floor(f), q = f - k, A = N[k], B = N[Math.min(N.length - 1, k + 1)], y = lerp(A[1], B[1], q), z = lerp(A[2], B[2], q) - .035, h = .062 - Math.abs(i - 3.5) * .006, M = i % 2 ? t : m.gold;
    for (const s of [1, -1]) { const a = [s * .006, y - .022, z + .006], b = [s * .006, y + .026, z + .006], e = [0, y + .03 + h * .25, z - h]; s > 0 ? c.tri(M, b, a, e) : c.tri(M, a, b, e); }
  }
  // the head: a broad brow, a long snout with flared nostrils, open jaws with teeth, swept horns, ears, whiskers and a beard
  { const Y = .455, Z = .49, P = (x, y, z) => [x, Y + y, Z + z];
    c.bar([[...P(0, -.005, -.045), .034, 1], [...P(0, .012, -.005), .05, .92], [...P(0, .008, .04), .045, .78], [...P(0, -.006, .085), .031, .74], [...P(0, -.012, .13), .029, .72], [...P(0, -.013, .158), .031, .74], [...P(0, -.022, .176), .017, .7]], 8, (i, j) => j === 0 ? m.sc2 : i > 3 ? m.sc3 : (i + j) % 2 ? m.sc1 : m.sc3);
    c.bar([[...P(0, -.045, -.01), .034, .55], [...P(0, -.066, .045), .026, .5], [...P(0, -.082, .1), .02, .5], [...P(0, -.084, .135), .01, .5]], 7, (i, j) => j === 0 || j === 1 || j === 6 ? m.madder : m.sc2);
    c.bar([[...P(0, -.036, .0), .02, .5], [...P(0, -.05, .06), .014, .4], [...P(0, -.046, .115), .009, .4], [...P(0, -.034, .15), .002]], 5, m.glow);   // its tongue is a flame
    for (const s of [1, -1]) {
      c.turn(m.amber, s * .036, Y + .021, Z + .02, [[0, .003], [.004, .0115], [.013, .0115], [.018, .003]], 6); c.box(m.black, .004, .013, .004, s * .0465, Y + .03, Z + .026);
      c.bar([[...P(s * .022, .042, -.004), .009], [...P(s * .042, .05, .026), .0095, .7], [...P(s * .046, .036, .052), .003]], 5, m.gold);   // brows
      c.turn(m.sc2, s * .018, Y + .001, Z + .146, [[0, .004], [.006, .011], [.013, .009], [.017, .002]], 6);
      c.bar([[...P(s * .026, .035, -.022), .0135], [...P(s * .046, .075, -.052), .012], [...P(s * .062, .108, -.098), .009], [...P(s * .064, .142, -.142), .005], [...P(s * .056, .178, -.168), .0006]], 6, (i) => i === 0 ? m.gold : m.bone); c.bar([[...P(s * .05, .086, -.066), .007], [...P(s * .078, .118, -.066), .005], [...P(s * .088, .146, -.082), .0006]], 5, m.bone);   // horns with a tine
      c.bar([[...P(s * .046, .01, -.02), .009, .5], [...P(s * .082, .018, -.05), .017, .35], [...P(s * .112, .03, -.09), .001]], 5, t, [0, 0, 1]);   // ears in the player's colour
      c.bar([[...P(s * .024, -.012, .15), .0045], [...P(s * .062, -.03, .165), .0036], [...P(s * .092, -.02, .125), .0028], [...P(s * .11, .008, .085), .0005]], 4, m.gold);
      for (const [z, h] of [[.155, .021], [.128, .015], [.102, .013], [.076, .012]]) c.bar([[...P(s * .021, -.026, z), .0048], [...P(s * .019, -.028 - h, z + .003), .0005]], 4, m.bone, [0, 0, 1]); for (const [z, h] of [[.122, .017], [.09, .012], [.062, .011]]) c.bar([[...P(s * .015, -.074 + (0.122 - z) * .22, z), .0042], [...P(s * .015, -.073 + (0.122 - z) * .22 + h, z), .0005]], 4, m.bone, [0, 0, 1]);
    }
    c.bar([[...P(0, -.09, .1), .012, 1], [...P(0, -.125, .092), .013, .8], [...P(0, -.165, .108), .0008]], 5, m.gold, [0, 0, 1]);
    for (let i = 0; i < 3; i++) c.bar([[...P(0, .05 - i * .008, -.012 + i * .034), .0065, 1.2], [...P(0, .078 - i * .014, -.036 + i * .034), .0006]], 4, m.gold);
  }
  // the tail: sweeps up from the stern, bends forward, ends in a flame-shaped fin
  { const Q = [[0, .1, -.37, .042, 1.1], [0, .17, -.435, .036, 1.1], [0, .255, -.475, .029], [0, .335, -.475, .023], [0, .395, -.442, .017], [0, .42, -.4, .012], [0, .415, -.37, .006]];
    c.bar(Q, 8, (i, j) => j >= 3 && j <= 5 ? (i % 2 ? m.belly : m.gold) : (i + j) % 2 ? m.sc1 : m.sc2, [0, 0, 1]);
    for (let i = 0; i < 5; i++) { const A = Q[i + 1 > 5 ? 5 : i + 1], h = .042 - i * .004; for (const s of [1, -1]) { const y = A[1], z = A[2], dy = i > 2 ? 1 : .35, dz = i > 2 ? -.25 : -1, a = [s * .005, y - .018 * (i > 2 ? 0 : 1), z - .02 * (i > 2 ? 1 : .6)], b = [s * .005, y + .02 * (i > 2 ? .4 : 1), z + (i > 2 ? .02 : -.012)], e = [0, y + h * dy, z + h * dz * 1.35]; c.tri(i % 2 ? t : m.gold, a, b, e); c.tri(i % 2 ? t : m.gold, b, a, e); } }
    for (const s of [1, -1]) c.quad(t, [0, .416, -.376], [s * .03, .438, -.35], [s * .008, .404, -.29], [0, .41, -.33], true); }
  // the wings: a mast each, five ribs fanning from its head, scalloped cloth between them; swept back, filled by the wind
  for (const [z, h, k] of [[.13, .3, .92], [-.13, .36, 1.12]]) {
    const y0 = S.deck(z), hub = [0, y0 + h * .52, z + .012]; c.bar([[0, y0, z, .0115], [0, y0 + h * .5, z + .008, .0095], [0, y0 + h * 1.06, z + .018, .005]], 7, m.s2, [0, 0, 1]); c.turn(m.gold, 0, y0 + h * 1.05, z + .018, [[0, .007], [.01, .012], [.028, .001]], 6);
    for (const sd of [-1, 1]) {
      const A = [1.42, .98, .5, .02, -.42], R = [.27, .285, .275, .25, .215], rib = (i, f) => { const a = A[i], r = R[i] * k * f; return [hub[0] + sd * (Math.cos(a) * r * .98 + .004), hub[1] + Math.sin(a) * r * .92 + Math.sin(f * PI) * .012, hub[2] - r * .34 - Math.sin(f * PI) * .035 * k]; };
      for (let i = 0; i < 5; i++) c.bar([0, .35, .7, 1].map((f, j) => [...rib(i, f), [.0085, .0068, .0045, .0012][j]]), 5, (q) => q === 2 ? m.bone : m.gold);
      for (let i = 0; i < 4; i++) { const F = 5, mid = (f) => { const a = rib(i, f), b = rib(i + 1, f), q = f > .95 ? .8 : 1; return [lerp(hub[0], (a[0] + b[0]) / 2, q), lerp(hub[1], (a[1] + b[1]) / 2, q), (a[2] + b[2]) / 2 - Math.sin(f * PI * .8) * .03 * k * (f > .95 ? .4 : 1)]; };
        for (let j = 0; j < F; j++) { const f0 = j / F, f1 = (j + 1) / F, M = j === 3 ? t : (i + j) % 2 ? m.wing : m.wing2; c.quad(M, rib(i, f0), rib(i, f1), mid(f1), mid(f0), true); c.quad(M, mid(f0), mid(f1), rib(i + 1, f1), rib(i + 1, f0), true); } }
    }
  }
  // bronze shields along the rail, spines down the middle of the deck, a drum for the rowers and a brazier at the stern
  for (let i = 0; i < 9; i++) for (const sd of [-1, 1]) { const z = -.26 + i * .062, R = S.rail(z); c.disc(i % 2 ? t : m.madder, m.gold, sd * (R[1] + .0065), R[2] + .006, z, .0225, sd); }
  for (let i = 0; i < 9; i++) { const z = -.24 + i * .062; if (Math.abs(z - .13) < .03 || Math.abs(z + .13) < .03) continue; c.box(m.s2, S.side(z) * 1.7, .008, .013, 0, S.deck(z) + .013, z); }
  for (let i = 0; i < 6; i++) { const z = .2 + i * .024; c.bar([[0, S.deck(z), z, .011, 1.2], [0, S.deck(z) + .04, z - .014, .0008]], 4, i % 2 ? m.gold : m.bone, [0, 0, 1]); }
  c.turn(m.madder, 0, S.deck(-.27), -.285, [[0, .021], [.006, .025], [.022, .025], [.028, .021]], 9); c.turn(m.bone, 0, S.deck(-.27) + .028, -.285, [[0, .02], [.002, .018]], 9);
  c.turn(m.iron, 0, S.deck(-.33), -.335, [[0, .012], [.014, .006], [.024, .02], [.032, .022]], 8); c.turn(m.glow, 0, S.deck(-.33) + .03, -.335, [[0, .017], [.014, .013], [.034, .001]], 6);
  c.into(p);
  return { oars: oars(p, H, m.s2, m.madder, L, S, 10, -.25, .25, .125) };
}
export const buildBastarda = once('b', bastarda), buildEjder = once('e', ejder);
