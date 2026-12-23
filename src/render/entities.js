// Ötüken - entity rendering: procedural buildings, units, resources, projectiles, selection.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BUILDINGS } from '../data.js';
import { TEX_ON, YENI2, texturize } from './textures.js';
import { updateConstruction, disposeConstruction, updateRepair, cutMaterial } from './construction.js';
import { SEA_BUILD, SEA_UNITS, makeSeaUnit, seaAnimUnit, seaAnimBuilding, seaMask, pastureSheepK, dockY, SEA_K, shipModelReady } from './models-sea.js';
import { makeFish, seaAnimFish } from './fish.js';
import { StaticBatches } from './static-batch.js';
import { wolfHeadGeo, WOLF_EYES } from './wolf-head.js';
import { makeHorseSculpt } from './horse-sculpt.js';
import { HORSE_ON, HORSE_SCALE, HORSE_MAT, HORSE_DEPTH, loadHorse, horseReady, horseLook, horseStep, horseRide, horseSeat, HorseBatch } from './horse-batch.js';
import { FX_ON, FX_T, fxFire, fxLava, fxWater, fxFlag, FLAG_GEO } from './fx-shaders.js';
import { setFowPatch, loadGlbModels, loadEra, glbVersion, hasGlb, glbPlanned, eraSettled, STONE_WALLS, addGlbBuilding, addGlbPiece, addGlbOwn, hasOwnT, glbChimneys, loadCrop, cropGeo, loadSea, hasSea, dockFile, addSeaModel, glbWarmColors, wallEra } from './glb-models.js';
import { dressInit, dressed, ageDress, dressHuman, dressHorse, dressBozkurt, dressTepegoz, dressSahmaran, dressEvren, dressSiege, dressErlik, dressKormos } from './unit-dress.js';

const PI = Math.PI;

// ---------- shared geometries (base at y=0 unless noted) ----------
function prismGeo() {
  const p = [
    -.5, 0, .5, .5, 0, .5, 0, 1, .5,
    .5, 0, -.5, -.5, 0, -.5, 0, 1, -.5,
    -.5, 0, -.5, -.5, 0, .5, 0, 1, .5,
    -.5, 0, -.5, 0, 1, .5, 0, 1, -.5,
    .5, 0, .5, .5, 0, -.5, 0, 1, -.5,
    .5, 0, .5, 0, 1, -.5, 0, 1, .5,
  ];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(p.length / 3 * 2), 2));
  g.computeVertexNormals();
  return g;
}
const G = {
  box: new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0),
  cbox: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(.5, .5, 1, 10).translate(0, .5, 0),
  cone: new THREE.ConeGeometry(.5, 1, 10).translate(0, .5, 0),
  pyr: new THREE.ConeGeometry(.7071, 1, 4).rotateY(PI / 4).translate(0, .5, 0),
  sph: new THREE.SphereGeometry(.5, 10, 8),
  dome: new THREE.SphereGeometry(.5, 12, 6, 0, PI * 2, 0, PI / 2),
  rock: new THREE.DodecahedronGeometry(.5, 0),
  prism: prismGeo(),
  bow: new THREE.TorusGeometry(.22, .012, 4, 8, PI).rotateY(PI / 2).rotateX(PI),
  ring: new THREE.RingGeometry(.42, .5, 24).rotateX(-PI / 2),
  // (owner 2026-12-11: thinner, finer ship selection: the ring is stretched to the hull, so its band is kept narrow)
  shipRing: new THREE.RingGeometry(.488, .5, 72).rotateX(-PI / 2),
  sq: new THREE.RingGeometry(.66, .7071, 4, 1).rotateZ(PI / 4).rotateX(-PI / 2),
  wheel: new THREE.CylinderGeometry(.5, .5, 1, 12).rotateZ(PI / 2),
  robe: new THREE.CylinderGeometry(.3, .5, 1, 10).translate(0, .5, 0),   // a long skirt: narrow at the waist, wide at the hem
};

// ---------- one world (2026-12-20) ----------
// (owner: "ötüken için yaptığımız her şey oyundaki diğer şeylere göre daha da sırıtıyor. renklerin tonu da ... iskeleye
// tarlaya ağıla ağaçlara ve çimenlere bakarak anlayabilirsin") measured on screen, the dock is warm browns and straw (hue
// ~30, saturation ~.55, value ~.5), 2 % vivid, 0 % pale and 14 % near black pixels; the camps were up to 43 % vivid, 49 %
// pale and 36 % black, with smooth shiny domes on a square plate. Three things follow the dock and the trees now:
//  - earth dyes: every steppe colour is a muted, warm one (SM, ROLE); only the player's own colour stays bright
//  - facets: roofs, walls and tents are built of overlapping flat pieces, each its own tone, with uneven lower edges (the
//    way the dock's shingles and the pines are), not smooth lathes
//  - the plate under a camp is a low patch of trodden earth with an uneven rim, flush with the grass
// A look only: same footprint, same height. ?ton=0 draws the former look for an A/B.
const TON = (() => { try { return !/[?&]ton=0\b/.test(location.search); } catch (e) { return true; } })();
const tn = (now, before) => TON ? now : before;
let _tk = 0; const trnd = () => { const x = Math.sin(++_tk * 91.345 + 7.13) * 24634.6345; return x - Math.floor(x); };
// flat-faced geometry from quads; each quad's own tone (+ darker) goes in uv.x (no texture reads the uv: they are
// projected), shadeGeo adds it to the painted-in shade (userData.tone). userData.hard: its faces keep their own light
function panelGeo(quads, extra) {
  const pos = [], uv = [];
  const tri = (a, b, c, t) => { pos.push(...a, ...b, ...c); uv.push(t, 0, t, 0, t, 0); };
  for (const [a, b, c, d, t] of quads) { tri(a, b, c, t); tri(a, c, d, t); }
  for (const [a, b, c, t] of extra || []) tri(a, b, c, t);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals(); g.userData.hard = g.userData.tone = true; return g;
}
// rows of overlapping pieces round an axis, laid on a profile [[radius, y], ...] from its foot to its top; inside the old
// smooth shape (a row's lower edge stands on it, its upper edge tucks under the next row)
function rowsRound(P, n, o = {}) {
  const q = [], tuck = o.tuck ?? .02, drop = o.drop ?? .07, tone = o.tone ?? .13;
  for (let r = 0; r < P.length - 1; r++) {
    const [r0, y0] = P[r], [r1, y1] = P[r + 1], off = (r % 2) * .5, N = Math.max(6, n - r);
    for (let i = 0; i < N; i++) {
      const a0 = (i + off) / N * Math.PI * 2, a1 = (i + 1 + off) / N * Math.PI * 2;
      const j = r ? -drop * (.35 + .65 * trnd()) : 0, k = j / ((y1 - y0) || 1);   // (how far this piece hangs over the row below)
      const R0 = r ? r0 + (r0 - r1) * -k * .55 + .006 : r0, R1 = Math.max(.02, r1 - tuck);
      const p = (a, R, y) => [Math.cos(a) * R, y, Math.sin(a) * R];
      q.push([p(a1, R0, y0 + j), p(a0, R0, y0 + j), p(a0, R1, y1), p(a1, R1, y1), (trnd() - .5) * 2 * tone]);
    }
  }
  return panelGeo(q);
}
// a gable roof (unit box, its ridge along z) of overlapping rows on both slopes over a plain prism
function rowsGable(rows, cols) {
  const q = [], x = t => .5 * (1 - t);
  for (const s of [-1, 1]) for (let r = 0; r < rows; r++) for (let i = 0; i < cols; i++) {
    const off = (r % 2) * .5 / cols, z0 = Math.max(-.5, -.5 + i / cols - off), z1 = i === cols - 1 ? .5 : Math.min(.5, -.5 + (i + 1) / cols - off);
    const t0 = r / rows - (r ? .03 + .06 * trnd() : 0), t1 = (r + 1) / rows, up = .03;
    const A = [s * x(t0), t0, z0], B = [s * x(t0), t0, z1], C = [s * Math.max(0, x(t1) - up * .4), t1 - (r === rows - 1 ? 0 : up), z1], D = [s * Math.max(0, x(t1) - up * .4), t1 - (r === rows - 1 ? 0 : up), z0];
    const t = (trnd() - .5) * .26;
    q.push(s > 0 ? [B, A, D, C, t] : [A, B, C, D, t]);
  }
  const e = .485, h = .97;
  return panelGeo([[[e, 0, e], [e, 0, -e], [0, h, -e], [0, h, e], .14], [[-e, 0, -e], [-e, 0, e], [0, h, e], [0, h, -e], .14]],
    [[[-.5, 0, .5], [.5, 0, .5], [0, 1, .5], .06], [[.5, 0, -.5], [-.5, 0, -.5], [0, 1, -.5], .06]].concat(q.flatMap(([a, b, c, d, t]) => [[a, b, c, t], [a, c, d, t]])));
}

if (TON) {   // (the rocks keep their facets like the map's own rocks; a cloth pyramid has four flat sides, not one smooth shine)
  G.rock.userData.hard = true;
  G.pyr = G.pyr.toNonIndexed(); G.pyr.computeVertexNormals(); G.pyr.userData.hard = true;
}

// ---------- material cache ----------
const MC = new Map();
function mat(hex, rough = .85, metal = 0, emissive = 0) {
  const k = hex + '|' + rough + '|' + metal + '|' + emissive;
  let m = MC.get(k);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal });
    if (emissive) { m.emissive.setHex(emissive); m.emissiveIntensity = 1; }
    MC.set(k, m);
  }
  return m;
}
const DARK = new Map();
function darkOf(m) {
  let d = DARK.get(m);
  if (!d) { d = m.clone(); d.color.multiplyScalar(.42); DARK.set(m, d); if (SHADED.has(m)) shadeMat(d); }   // (the clone drops the painted-in light, see shadeMat)
  return d;
}
const MT = {
  wood: mat(0x8a6238, .85), dwood: mat(0x4f3620, .9), lwood: mat(0xb08a55, .8),
  stone: mat(0x9a968c, .95), dstone: mat(0x6e6b66, .95), thatch: mat(0xc9a84e, 1),
  plaster: mat(0xe6dcc3, .9), brick: mat(0x9a4c3a, .88), tile: mat(0xb5452e, .7),
  steel: mat(0xb4bac2, .35, .85), iron: mat(0x3a3d42, .45, .8), bronze: mat(0xb8873a, .4, .8),
  gold: mat(0xffc62e, .25, 1), skin: mat(0xe0b08a, .8), soil: mat(0x4a3423, 1), soil2: mat(0x5c4230, 1),
  glass: mat(0x2a3440, .3, .2, 0x332200), glow: mat(0xff7a22, .6, 0, 0xff5a10), hay: mat(tn(0xc49f5c, 0xd9bf62), 1),
  green: mat(0x3f7a2c, .95), dgreen: mat(0x2f5f24, .95), berry: mat(0xc9203a, .5), white: mat(0xf2efe6, .8),
  red: mat(0xc0392b, .8), leather: mat(0x6b4a2e, .9), black: mat(0x1c1c1e, .6, .3), deer: mat(0xa5713f, .9),
  sprout: mat(0x58b03a, .9), wheat: mat(0xe0b93a, .85), stubble: mat(0xa88f55, 1), seed: mat(0xcbb58a, 1),
  canvas: mat(0xd9cfb4, .95),
};
const PAL = [
  // 0 Tas Devri: hide, branches, thatch
  { wall: mat(0x7d5c3a, 1), wall2: mat(0xb0906a, 1), roof: MT.thatch, trim: MT.dwood, base: mat(0x5f574a, 1) },
  // 1 Tunc Devri: mud-brick, reed, timber
  { wall: mat(0xc79a68, .95), wall2: mat(0xe2d2aa, .92), roof: mat(0xb59550, 1), trim: mat(0x6b4a2e, .85), base: mat(0x93795a, .98) },
  // 2 Orta Cag: stone, half-timber, slate
  { wall: MT.stone, wall2: mat(0xd8cdb0, .9), roof: mat(0x47505c, .7, .1), trim: MT.dwood, base: MT.dstone },
  // 3 Barut Cagi: plaster, brick, clay tile
  { wall: MT.plaster, wall2: MT.brick, roof: MT.tile, trim: mat(0x5a4030, .85), base: MT.stone },
  // 4 Sanayi Cagi: red brick, iron, metal roofs
  { wall: mat(0xb65a40, .85), wall2: mat(0xa3a19c, .9), roof: mat(0x8d98a2, .55, .3), trim: mat(0x50545a, .5, .6), base: mat(0x8e8a82, .95) },
];
const XM = {
  bone: mat(0xe8e0cc, .8), hide: mat(0x9a7a52, .97), fur: mat(0x6f5236, 1), copper: mat(0x5fa58c, .6, .4),
  sky: mat(0x9fd0e8, .15, .35, 0x1a3040), water: mat(0x3f6f9f, .3), linen: mat(0xd9cfb4, .95), mail: mat(0x8a9098, .55, .6),
  hose: mat(0x4a4038, .9), capg: mat(0x57524a, .9), hair: mat(0x4a3220, .95),
  // healer (Büyücü): staff orb, her hair, embroidery, the dark robe of the last age
  orb: mat(0x9af7d6, .35, 0, 0x2fd8a4), hairF: mat(0x6a3a22, .95), emb: mat(0xd9c27a, .7, .2), robe4: mat(0x2b2e38, .85),
};
// (owner 2026-12-16: "dalgalansın") a waving cloth flag in its owner's colour, hanging from a pole on its left
// (x0: the pole side, y0: its bottom edge, as the old board's): its own material per colour, so nothing else waves
const FLAGM = new Map();
function flagMat(hex) {
  let m = FLAGM.get(hex);
  if (!m) { m = fxFlag(new THREE.MeshStandardMaterial({ color: hex, roughness: .85, metalness: 0 })); m.userData.team = true; FLAGM.set(hex, m); }
  return m;
}
function flag(p, c, w, h, x0, y0, z) {
  if (!FX_ON) return bx(p, c.cm, w, h, .025, x0 + w / 2, y0, z);
  const o = mk(FLAG_GEO, p, flagMat(c.cm.color.getHex()), w, h, 1, x0, y0 + h / 2, z);
  return o;
}
// (owner 2026-12-16) moving fire, lava and water (fx-shaders.js); the lava of Ergenekon's cleft and pool is its own material
fxFire(MT.glow); fxWater(XM.water);
// (owner 2026-12-16) the hay bales' twine and rolled ends, the burial mound's grass; hay takes the straw texture
const BALE = { twine: mat(0x6e5232, .95), end: mat(tn(0xb08d52, 0xc4a556), 1), ring: mat(tn(0x8a6c3c, 0x9c7f3a), 1),
  // a round bale lying along x, length 1, thickness 1: a slight belly, its edges rolled round, flat-ish ends
  geo: (() => { const pts = []; for (let i = 0; i <= 12; i++) { const t = i / 12, y = -.5 + t; const e = Math.min(t, 1 - t) / .1; pts.push(new THREE.Vector2(i === 0 || i === 12 ? 0 : (e < 1 ? .4 + .1 * Math.sin(e * PI / 2) : .5 + .015 * Math.sin(t * PI)), y)); } pts.splice(1, 0, new THREE.Vector2(.36, -.5)); pts.splice(pts.length - 1, 0, new THREE.Vector2(.36, .5)); return new THREE.LatheGeometry(pts, 20).rotateZ(PI / 2); })(),
  ringGeo: new THREE.TorusGeometry(.5, .06, 4, 18).rotateY(PI / 2) };
const MOUND = { grass: mat(0x728f48, .96), grass2: mat(0x68873f, .96), kerb: mat(0x8a8478, .97), geo: new THREE.SphereGeometry(.5, 32, 16) };   // (geo: a smooth bowl; the 10-sided sphere showed its corners)
if (FX_ON) { texturize(MT.hay, 'thatch', { scale: 1.6, str: .85, mot: .4, bump: .35, tint: [1.05, .97, .78] }); texturize(BALE.end, 'thatch', { scale: 2.4, str: .7, mot: .3, bump: .3 }); for (const m of [MOUND.grass, MOUND.grass2]) texturize(m, 'grass', { scale: 1.1, str: .75, mot: .45, bump: .2 }); texturize(MOUND.kerb, 'rock', { scale: 1.1, str: .4, mot: .3, bump: .15 }); }
const LAVA = MT.lava = fxLava(mat(0xff6a1a, .65, 0, 0xff4a08));
// (owner 2026-12-16: "o lav olmuş mu") Ergenekon's lava as a stream, not a stick: it wells out of a cleft high on the
// mountain (where its face turns over), runs down the rock's face (on its measured surface, half sunk in it), widening as it goes, then turns onto
// the ground and spills into an uneven pool. A flattened tube along a smooth path; uv.x runs across the stream (0..1,
// the shader keeps its middle hottest), uv.y along it in building units (the texture flows that way). The pool's uv.x
// runs from its middle (.5) to its rim (1), so the rim cools in the same way.
let _lavaFlow = null, _lavaPool = null;
function lavaFlowGeo() {
  if (_lavaFlow) return _lavaFlow;
  // (the rock's face, measured: a plane from (y .1, z 0) up to its edge at (y 1.05, z .214), then the top falls back;
  //  the path keeps ~.02 off it, starting just behind the edge so the lava wells out over it)
  const path = new THREE.CatmullRomCurve3([[-.3, 1.13, .1], [-.3, 1.06, .235], [-.29, .9, .2], [-.31, .7, .148], [-.28, .5, .1], [-.3, .3, .058], [-.3, .16, .035], [-.3, .11, .12], [-.3, .095, .3], [-.3, .09, .42]].map(p => new THREE.Vector3(...p)));
  const NS = 48, NA = 12, L = path.getLength(), pos = [], uv = [], idx = [];
  const X = new THREE.Vector3(1, 0, 0), T = new THREE.Vector3(), O = new THREE.Vector3(), A = new THREE.Vector3();
  for (let i = 0; i <= NS; i++) {
    const t = i / NS, P = path.getPointAt(t); path.getTangentAt(t, T);
    O.set(0, T.z, -T.y).normalize();                                  // out of the rock (up, once on the ground)
    A.crossVectors(T, O).normalize(); if (A.x < 0) A.negate();         // across the stream
    const w = (.11 + .11 * Math.pow(t, 1.2)) * (1 + .1 * Math.sin(t * 17)), h = .028;   // (a flat sheet on the rock, not a tube)   // (half width: widens downhill, a little uneven)
    for (let j = 0; j <= NA; j++) {
      const a = j / NA * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      const sk = sa * h - .008;   // (a hair sunk into the rock)
      pos.push(P.x + A.x * ca * w + O.x * sk, P.y + A.y * ca * w + O.y * sk, P.z + A.z * ca * w + O.z * sk);
      uv.push(sa >= 0 ? .5 - .5 * ca : .5, t * L);
    }
  }
  for (let i = 0; i < NS; i++) for (let j = 0; j < NA; j++) {
    const a = i * (NA + 1) + j, b = a + NA + 1;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  // (the tube's winding may face inward: turn the normals out of the rock)
  const n = g.attributes.normal; let dot = 0;
  for (let i = 0; i <= NS; i += 8) { const k = i * (NA + 1) + NA / 4; path.getTangentAt(i / NS, T); O.set(0, T.z, -T.y).normalize(); dot += n.getX(k) * O.x + n.getY(k) * O.y + n.getZ(k) * O.z; }
  if (dot < 0) { for (let i = 0; i < idx.length; i += 3) { const q = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = q; } g.setIndex(idx); g.computeVertexNormals(); }
  return (_lavaFlow = g);
}
function lavaPoolGeo() {
  if (_lavaPool) return _lavaPool;
  const NA = 48, NR = 8, pos = [], uv = [], idx = [];
  const R = a => .37 + .04 * Math.sin(a * 3 + .7) + .025 * Math.sin(a * 7 + 2.1);   // (an uneven rim)
  pos.push(0, .11, 0); uv.push(.5, 0);   // (the plot's floor is at .06)
  for (let r = 1; r <= NR; r++) for (let i = 0; i < NA; i++) {
    const a = i / NA * Math.PI * 2, k = r / NR, rr = R(a) * k;
    pos.push(Math.cos(a) * rr, .11 - .025 * k * k, Math.sin(a) * rr); uv.push(.5 + .5 * k, 0);
  }
  for (let i = 0; i < NA; i++) { const a = R(i / NA * Math.PI * 2), an = i / NA * Math.PI * 2; pos.push(Math.cos(an) * (a + .015), .05, Math.sin(an) * (a + .015)); uv.push(1, 0); }   // (the skirt down to the ground)
  for (let i = 0; i < NA; i++) idx.push(0, 1 + (i + 1) % NA, 1 + i);
  for (let r = 1; r <= NR; r++) for (let i = 0; i < NA; i++) {
    const a = 1 + (r - 1) * NA + i, b = 1 + (r - 1) * NA + (i + 1) % NA, c2 = 1 + r * NA + i, d = 1 + r * NA + (i + 1) % NA;
    idx.push(a, b, c2, b, d, c2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return (_lavaPool = g);
}   // (in MT: the fog of war patches it with the rest)
// (2026-12-22) the same living lava on the last age's generated Ergenekon Ocağı: a sheet and a pool laid a hair over the
// ones painted on the model (their path and widths, from the model's own script)
let _lavaOwn = null;
function lavaOwnGeo() {
  if (_lavaOwn) return _lavaOwn;
  const P = [[-.04, 1.02, 1.82], [.1, .8, 1.54], [-.09, .56, 1.38], [.08, .4, 1.25], [.11, .22, .88], [-.1, 0, .55], [-.03, -.25, .36], [0, -.52, .2]], W = [.16, .2, .25, .3, .33, .38, .43, .56];
  const NS = 40, NA = 6, pos = [], uv = [], idx = [], q = [0, 0, 0], lift = .022; let L = 0, px = null;
  for (let i = 0; i <= NS; i++) {
    let t = i / NS * (P.length - 1); const k = Math.min(P.length - 2, t | 0); t -= k;
    const a = P[Math.max(0, k - 1)], b = P[k], c = P[k + 1], d = P[Math.min(P.length - 1, k + 2)];
    for (let j = 0; j < 3; j++) q[j] = (b[j] * 2 + (c[j] - a[j]) * t + (a[j] * 2 - b[j] * 5 + c[j] * 4 - d[j]) * t * t + (b[j] * 3 - a[j] - c[j] * 3 + d[j]) * t * t * t) * .5;
    const w = (W[k] + (W[k + 1] - W[k]) * t) * 1.02;
    if (px) L += Math.hypot(q[0] - px[0], q[1] - px[1], q[2] - px[2]); px = q.slice();
    for (let j = 0; j <= NA; j++) { const u = j / NA; pos.push(q[0] + (u - .5) * w, q[2] + .03 * Math.sin(u * PI) + lift, -q[1] + lift); uv.push(u, .001 + L * .9); }
  }
  for (let i = 0; i < NS; i++) for (let j = 0; j < NA; j++) { const a = i * (NA + 1) + j, b = a + NA + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const n0 = pos.length / 3, NR = 24, R = .42;   // the pool
  pos.push(0, .176, .7); uv.push(.5, 0);
  for (const k of [.5, 1]) for (let i = 0; i < NR; i++) { const a = i / NR * PI * 2; pos.push(Math.cos(a) * R * k, .176 - .012 * k, .7 + Math.sin(a) * R * k); uv.push(.5 + .5 * k, 0); }
  for (let i = 0; i < NR; i++) { const j = (i + 1) % NR, a = n0 + 1 + i, b = n0 + 1 + j; idx.push(n0, b, a, a, b, a + NR, b, b + NR, a + NR); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return (_lavaOwn = g);
}

// buildings: a thin outline laid exactly on the footprint (one geometry per size, line width fixed in world units)
const SQG = new Map(), SQ_W = .09;
function sqGeo(size) {
  let g = SQG.get(size); if (g) return g;
  const h = size / 2 + .04;   // (just outside the pad so the line is not hidden under the walls)
  g = new THREE.RingGeometry((h - SQ_W) * Math.SQRT2, h * Math.SQRT2, 4, 1).rotateZ(PI / 4).rotateX(-PI / 2);
  SQG.set(size, g); return g;
}
const SELM = [
  new THREE.MeshBasicMaterial({ color: 0x5cff6a, transparent: true, opacity: .95, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, fog: false }),
  new THREE.MeshBasicMaterial({ color: 0xff5050, transparent: true, opacity: .95, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, fog: false }),
  new THREE.MeshBasicMaterial({ color: 0xffe9a0, transparent: true, opacity: .95, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, fog: false }),
  // [3] ally (same team, not controllable)
  new THREE.MeshBasicMaterial({ color: 0x4aa8ff, transparent: true, opacity: .95, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, fog: false }),
];
// (owner 2026-11-23: the thin square "sırıtıyor") a selected building gets a soft glow pad instead: a rounded square
// of light under it, brightest along the edge, fading inward and out. One texture (alpha only), tinted per material.
let _glowTex = null;
function glowTex() {
  if (_glowTex) return _glowTex;
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), img = g.createImageData(S, S), d = img.data;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = Math.abs(x / (S - 1) * 2 - 1), v = Math.abs(y / (S - 1) * 2 - 1);
    const r = Math.pow(Math.pow(u, 6) + Math.pow(v, 6), 1 / 6);   // rounded square, 1 at the edge
    const edge = Math.exp(-Math.pow((r - .88) / .05, 2));            // the bright band
    const fill = 0;                                    // a gentle wash inside
    const out = r >= .86 ? Math.max(0, 1 - (r - .86) / .14) : 1;      // fades to nothing at the border
    const a = Math.min(1, Math.max(fill, edge)) * out;
    const k = (y * S + x) * 4; d[k] = d[k + 1] = d[k + 2] = 255; d[k + 3] = a * 255;
  }
  g.putImageData(img, 0, 0);
  _glowTex = new THREE.CanvasTexture(c);
  return _glowTex;
}
const SELB = SELM.map(m => { const c = m.clone(); c.opacity = .6; c.map = glowTex(); return c; });
const GLOW_G = new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2);
// (owner 2026-12-11: "hale gibi yap, gemiye yaklaştır") ship selection: a soft oval halo hugging the hull, not a line
let _haloTex = null;
function haloTex() {
  if (_haloTex) return _haloTex;
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), img = g.createImageData(S, S), d = img.data;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / (S - 1) * 2 - 1, v = y / (S - 1) * 2 - 1, r = Math.sqrt(u * u + v * v);
    const band = Math.exp(-Math.pow((r - .8) / .11, 2)), fill = r < .8 ? .18 * r / .8 : 0;
    const a = r >= 1 ? 0 : Math.min(1, Math.max(band, fill)) * Math.min(1, (1 - r) / .12);
    const k = (y * S + x) * 4; d[k] = d[k + 1] = d[k + 2] = 255; d[k + 3] = a * 255;
  }
  g.putImageData(img, 0, 0);
  _haloTex = new THREE.CanvasTexture(c);
  return _haloTex;
}
const SELH = SELM.map(m => { const c = m.clone(); c.opacity = .7; c.map = haloTex(); return c; });
const PROXY_M = new THREE.MeshBasicMaterial({ visible: false });
const HPM = {
  bg: new THREE.SpriteMaterial({ color: 0x151515, depthTest: false }),
  g: new THREE.SpriteMaterial({ color: 0x4be05a, depthTest: false }),
  y: new THREE.SpriteMaterial({ color: 0xf0c330, depthTest: false }),
  r: new THREE.SpriteMaterial({ color: 0xe8402e, depthTest: false }),
};
// placement ghosts: lit + tinted so the shape reads, with a bright fresnel rim
function ghostMat(hex, emi) {
  const m = new THREE.MeshStandardMaterial({ color: hex, emissive: emi, roughness: .8, metalness: 0, transparent: true, opacity: .55, depthWrite: false });
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n  { float fr = 1.0 - abs(dot(normalize(vViewPosition), normal)); totalEmissiveRadiance += diffuseColor.rgb * (pow(fr, 2.2) * 1.4); }');
  };
  m.customProgramCacheKey = () => 'ghostRim';
  return m;
}
const GHM = [ghostMat(0x7dff95, 0x0f4a1e), ghostMat(0xff6a5a, 0x4a1010)];
const GHOST_SPARE = 120;   // hidden line ghosts kept for the next frame (setGhost); a line is at most 120 tiles
// big farm (sim FARM_CELLS ring order) and its crop colours (instance colours on one white material)
const FARM_CELLS_R = [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2], [1, 2], [0, 2], [0, 1]];
const CROP_MAT = mat(0xffffff, .9);
const CROP_MAT_VC = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9, metalness: 0 });   // (the generated wheat clump: grey shading x stage colour)
const TUFT = new THREE.CylinderGeometry(.3, .5, 1, 6, 1).translate(0, .5, 0);   // a bunch of stalks, blunt top
const FROWS = 7, FPER = 14;
const PLOT_W = .95;   // a plot's share of its farm cell (the rest is the path round it)   // crop rows per plot, plants per row
const _cc = new THREE.Color(), _e = new THREE.Euler();
// tilled soil (owner 2026-11-17: the flat brown plots did not read as earth): a painted texture of dark furrows
// between raised rows (FROWS of them, along the ridges), crumbly clods and a few pebbles
function soilTex(rows, light) {
  const N = 256, cv = document.createElement('canvas'); cv.width = cv.height = N;
  const g = cv.getContext('2d'); let sd = light ? 7 : 3; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  g.fillStyle = light ? '#7a5638' : '#6a4a30'; g.fillRect(0, 0, N, N);
  if (!light) for (let r = 0; r < rows; r++) {   // furrow troughs between the rows
    const x = (r + 1) * N / rows, gr = g.createLinearGradient(x - 12, 0, x + 12, 0);
    gr.addColorStop(0, 'rgba(40,24,14,0)'); gr.addColorStop(.5, 'rgba(40,24,14,.75)'); gr.addColorStop(1, 'rgba(40,24,14,0)');
    g.fillStyle = gr; g.fillRect(x - 12, 0, 24, N); g.fillRect(x - 12 - N, 0, 24, N);
  }
  for (let i = 0; i < 2600; i++) {   // clods: dark and light crumbs
    const x = rnd() * N, y = rnd() * N, r = .6 + rnd() * 2.2, d = rnd();
    g.fillStyle = d < .5 ? `rgba(45,28,16,${.25 + rnd() * .4})` : `rgba(150,112,76,${.15 + rnd() * .35})`;
    g.beginPath(); g.ellipse(x, y, r * 1.3, r, rnd() * 3, 0, 7); g.fill();
  }
  for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(170,160,145,${.5 + rnd() * .4})`; g.beginPath(); g.ellipse(rnd() * N, rnd() * N, 1.2 + rnd() * 1.5, 1 + rnd(), rnd() * 3, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const soilMat = (light) => typeof document === 'undefined' ? mat(light ? 0x6e4f35 : 0x5a3f2a, 1)
  : new THREE.MeshStandardMaterial({ map: soilTex(FROWS, light), roughness: 1, metalness: 0 });
const FM = { path: mat(0x8a7a52, 1), yard: mat(0x7d6b47, 1), bank: mat(0x6f7a3c, 1), soil: soilMat(false), ridge: soilMat(true) };
const CROP_COL = { seed: new THREE.Color(0x9a8a5a), shoot: new THREE.Color(0x5fae3a), ripen: new THREE.Color(0xb9b84a), gold: new THREE.Color(0xe2b63e), stubble: new THREE.Color(0xa88f55) };

// ---------- mesh helpers ----------
function mk(geo, p, m, sx, sy, sz, x, y, z) {
  const o = new THREE.Mesh(geo, m);
  o.scale.set(sx, sy, sz); o.position.set(x, y, z);
  o.castShadow = true; o.receiveShadow = true;
  p.add(o); return o;
}
const bx = (p, m, w, h, d, x, y, z) => mk(G.box, p, m, w, h, d, x, y, z);
const cy = (p, m, r, h, x, y, z) => mk(G.cyl, p, m, r * 2, h, r * 2, x, y, z);
const cn = (p, m, r, h, x, y, z) => mk(G.cone, p, m, r * 2, h, r * 2, x, y, z);
const py = (p, m, w, h, d, x, y, z) => mk(G.pyr, p, m, w, h, d, x, y, z);
const sp = (p, m, r, x, y, z) => mk(G.sph, p, m, r * 2, r * 2, r * 2, x, y, z);
function piv(p, x, y, z) { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; }

// ---------- painted-in light (2026-12-14) ----------
// (owner, next to the generated dock: the procedural camps looked "çok düz") the generated models carry light and
// shade painted into their texture; the procedural buildings were one even colour per material. bake() now gives a
// building's vertices a shade (attribute aSh, 0 = as before): low parts sit in the building's own shade and darkest
// where they meet the ground, undersides (eaves, a roof seen from below) are dark, faces turned to the sky a little
// lighter, and every part (a pole, a plank, a felt cover) its own slightly different tone, so the parts read apart.
// Worked out once when a model is built; the shader only multiplies the colour by it. A look only (the sim never reads
// a model); ?derin=0 turns it off for an A/B look.
const DEPTH_ON = (() => { try { return !/[?&]derin=0\b/.test(location.search); } catch (e) { return true; } })();
const SHADED = new WeakSet();
function shadeMat(m) {
  if (!m || !m.isMaterial || m.isShaderMaterial || SHADED.has(m)) return;
  SHADED.add(m);
  const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey && m.customProgramCacheKey.call(m);
  m.onBeforeCompile = (s, r) => {
    if (prev && prev !== THREE.Material.prototype.onBeforeCompile) prev.call(m, s, r);
    // (a mesh without aSh, e.g. a unit drawn with the same material, reads 0: no change)
    s.vertexShader = 'attribute float aSh;\nvarying float vSh;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vSh = aSh;');
    s.fragmentShader = 'varying float vSh;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= clamp(1.0 - vSh, .35, 1.25);');
  };
  m.customProgramCacheKey = () => (prevKey || '') + '|sh';
  m.needsUpdate = true;
}
// sh: {H: the building's height, slab: true for the ground plate, seed}; part: this part's own tone (+ darker)
function shadeGeo(g, sh, part) {
  const p = g.attributes.position.array, nr = g.attributes.normal ? g.attributes.normal.array : null, n = p.length / 3;
  const out = new Float32Array(n), H = Math.max(.5, sh.H || 0);
  // the part's own bottom and top: every part (a felt wall, a dome, a tent, a post, a bale) is painted lighter at its top
  // and darker at its foot, the way the generated models are painted
  let y0 = Infinity, y1 = -Infinity;
  for (let i = 1; i < p.length; i += 3) { if (p[i] < y0) y0 = p[i]; if (p[i] > y1) y1 = p[i]; }
  const ph = y1 - y0, partK = (ph > .08 ? Math.min(1, ph / .6) : 0) * tn(.55, 1);   // (2026-12-20: the feet of the camps fell to black)
  const tone = g.userData.tone && g.attributes.uv ? g.attributes.uv.array : null;
  for (let i = 0; i < n; i++) {
    let s = part + (tone ? tone[i * 2] : 0);
    if (!sh.slab) {
      const y = p[i * 3 + 1], ny = nr ? nr[i * 3 + 1] : 0, h = Math.min(1, Math.max(0, y / H));
      s += tn(.1, .16) * Math.pow(1 - h, 1.6);                                   // the lower part in the building's own shade
      if (partK) s += partK * (.38 * Math.pow(1 - (y - y0) / ph, 1.4) - .09);   // the part's own top-to-foot gradient
      if (ny > -.6 && ny < .6) s += tn(.14, .2) * (1 - Math.min(1, Math.max(0, y / .3)));   // sides: darkest where they meet the ground
      if (ny < -.4) s += .4 * Math.min(1, (-ny - .4) / .4);          // undersides
      else if (ny > .6) s -= .07;                                     // turned to the sky
    }
    out[i] = s;
  }
  g.setAttribute('aSh', new THREE.BufferAttribute(out, 1));
}

// ---------- hand-made look (2026-12-14) ----------
// (owner: "her şey çok köşeli hissettiriyor. ağaçlar mesela sivri kenarlardan oluşuyor ama smooth hissettiriyor.
// bu yapılar öyle hissettirmiyor. teknoloji tasarım ödevi gibi hissettiriyor") more sides did not help (?yeni, turned
// down): the camps read as drafted because every part is a perfect box, every line ruler-straight and every face one
// flat tone with a hard edge. bake() now gives the parts of a building (not its ground plate) three things, worked
// out once when the model is built:
//  - soft light: each part is lit as if its edges were rounded (its face normals blended with those of the ellipsoid
//    that fills the part's own box: flat across a broad face, turning round at its edges and ends); no new triangles
//  - a hand-made wobble: long faces are split a little and the whole building is bent by a gentle sideways wave, so
//    no wall, eave or rail is ruler-straight (nothing moves at the ground, nothing moves up or down)
//  - thin posts and poles stand a hair off vertical, as if driven in by hand
// A look only: the sizes and the footprint stay (the wave is a few hundredths sideways), the measured height too
// (nothing is raised). ?organik=0 draws the old drafted look for an A/B.
const ORG_ON = (() => { try { return !/[?&]organik=0\b/.test(location.search); } catch (e) { return true; } })();
const ORG = { soft: .72, L: .42, cap: 2, amp: .075, lean: .06, tip: .07 };   // (tip: the most a post's top may move)
const _nm = new THREE.Matrix3(), _im = new THREE.Matrix4(), _lm = new THREE.Matrix4(), _tm = new THREE.Matrix4(), _ov = new THREE.Vector3(), _ax = new THREE.Vector3();
// split every triangle whose longest edge is over L into n x n (n up to cap) smaller ones (position, normal, uv)
function tessellate(g, L, cap) {
  const P = g.attributes.position.array, N = g.attributes.normal.array, U = g.attributes.uv ? g.attributes.uv.array : null, T = P.length / 9;
  let need = 0;
  const ns = new Uint8Array(T);
  for (let t = 0; t < T; t++) {
    const o = t * 9;
    const e = Math.max(Math.hypot(P[o + 3] - P[o], P[o + 4] - P[o + 1], P[o + 5] - P[o + 2]), Math.hypot(P[o + 6] - P[o + 3], P[o + 7] - P[o + 4], P[o + 8] - P[o + 5]), Math.hypot(P[o] - P[o + 6], P[o + 1] - P[o + 7], P[o + 2] - P[o + 8]));
    ns[t] = Math.max(1, Math.min(cap, Math.ceil(e / L))); need += ns[t] * ns[t];
  }
  if (need === T) return g;
  const p = new Float32Array(need * 9), nn = new Float32Array(need * 9), uu = new Float32Array(need * 6);
  let w = 0;
  const put = (t, a, b) => {   // the point at barycentric (1 - a - b, a, b) of triangle t
    const c = 1 - a - b, o = t * 9, q = t * 6;
    for (let i = 0; i < 3; i++) { p[w * 3 + i] = P[o + i] * c + P[o + 3 + i] * a + P[o + 6 + i] * b; nn[w * 3 + i] = N[o + i] * c + N[o + 3 + i] * a + N[o + 6 + i] * b; }
    if (U) for (let i = 0; i < 2; i++) uu[w * 2 + i] = U[q + i] * c + U[q + 2 + i] * a + U[q + 4 + i] * b;
    w++;
  };
  for (let t = 0; t < T; t++) {
    const n = ns[t];
    for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) {
      put(t, i / n, j / n); put(t, (i + 1) / n, j / n); put(t, i / n, (j + 1) / n);
      if (j < n - i - 1) { put(t, (i + 1) / n, j / n); put(t, (i + 1) / n, (j + 1) / n); put(t, i / n, (j + 1) / n); }
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(p, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nn, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uu, 2));
  g.dispose();
  return out;
}
// soft light (see above): g in building space, mw the part's own transform, lb its local box
function softNormals(g, mw, lb, k) {
  const h = [(lb.max.x - lb.min.x) / 2, (lb.max.y - lb.min.y) / 2, (lb.max.z - lb.min.z) / 2];
  if (h[0] < 1e-4 || h[1] < 1e-4 || h[2] < 1e-4) return;   // (a flat sheet: nothing to round)
  const c = [(lb.max.x + lb.min.x) / 2, (lb.max.y + lb.min.y) / 2, (lb.max.z + lb.min.z) / 2];
  _im.copy(mw).invert(); const e = _nm.getNormalMatrix(mw).elements;
  const P = g.attributes.position.array, N = g.attributes.normal.array;
  for (let i = 0; i < P.length; i += 3) {
    _ov.set(P[i], P[i + 1], P[i + 2]).applyMatrix4(_im);
    const ux = (_ov.x - c[0]) / (h[0] * h[0]), uy = (_ov.y - c[1]) / (h[1] * h[1]), uz = (_ov.z - c[2]) / (h[2] * h[2]);
    let wx = e[0] * ux + e[3] * uy + e[6] * uz, wy = e[1] * ux + e[4] * uy + e[7] * uz, wz = e[2] * ux + e[5] * uy + e[8] * uz;
    const wl = Math.hypot(wx, wy, wz); if (wl < 1e-9) continue;
    wx = N[i] * (1 - k) + wx / wl * k; wy = N[i + 1] * (1 - k) + wy / wl * k; wz = N[i + 2] * (1 - k) + wz / wl * k;
    const l = Math.hypot(wx, wy, wz) || 1;
    N[i] = wx / l; N[i + 1] = wy / l; N[i + 2] = wz / l;
  }
}
// the gentle sideways wave (continuous, so parts that meet stay together); none at the ground, full from y = .35.
// Nothing is pushed past the plot's edge (lim, half the building's size) further than it already stood.
const pull = (n, o, lim) => (Math.abs(n) > lim && Math.abs(n) > Math.abs(o)) ? Math.sign(n) * Math.max(lim, Math.abs(o)) : n;
function wobble(g, amp, seed, lim) {
  const P = g.attributes.position.array, s = (seed % 97) * .37;
  for (let i = 0; i < P.length; i += 3) {
    const x = P[i], y = P[i + 1], z = P[i + 2], f = amp * Math.min(1, Math.max(0, y / .35));
    if (!f) continue;
    P[i] = pull(x + f * (Math.sin(1.9 * y + 1.3 * z + s) * .65 + Math.sin(3.7 * z - 2.3 * y + 2.1 * x + s * 1.7) * .35), x, lim);
    P[i + 2] = pull(z + f * (Math.sin(1.7 * y + 1.4 * x + s * 2.3) * .65 + Math.sin(3.3 * x + 2.6 * y - 1.9 * z + s * .7) * .35), z, lim);
  }
}

function bake(group, sh) {
  const by = new Map(), kept = [];
  group.updateMatrixWorld(true);
  let k = 0;
  const rnd = () => { k++; const x = Math.sin(((sh && sh.seed) | 0) * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
  const org = ORG_ON && sh && !sh.slab && !sh.noOrg;
  // (small buildings bend less: the wave is a share of the building's size)
  const amp = ORG.amp * Math.min(1, Math.max(.35, ((sh && sh.size) || 3) / 3));
  group.traverse(o => {
    if (!o.isMesh) return;
    // a generated model's mesh keeps its shared geometry (2026-11-18: copying ~10k triangles per building made each
    // placement a 7-20 ms hitch and kept the static batches from instancing it); it is re-added below with the same
    // world transform (that of the group's own scale too, e.g. a wall's height stretch)
    if (o.userData.glb) { kept.push([o, o.matrixWorld.clone()]); return; }
    let mw = o.matrixWorld;
    if (org && (o.geometry === G.cyl || o.geometry === G.box)) {
      // (a thin post or pole, standing on its foot: tilt it a hair round that foot)
      const sx = _ov.setFromMatrixColumn(mw, 0).length(), sy = _ov.setFromMatrixColumn(mw, 1).length(), sz = _ov.setFromMatrixColumn(mw, 2).length();
      if (sy > .3 && sx < .13 && sz < .13 && Math.abs(mw.elements[5] / sy) > .97) {
        const a = rnd() * PI * 2, t = Math.min(ORG.lean * (.4 + .6 * rnd()), ORG.tip / sy);
        _ax.set(Math.cos(a), 0, Math.sin(a));
        _ov.setFromMatrixPosition(mw);
        _lm.makeTranslation(_ov.x, _ov.y, _ov.z).multiply(_tm.makeRotationAxis(_ax, t)).multiply(_tm.makeTranslation(-_ov.x, -_ov.y, -_ov.z));
        mw = _lm.multiply(mw).clone();
      }
    }
    const hard = !!o.geometry.userData.hard;   // (built of flat pieces: no softened light, each piece its own tone)
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    g.applyMatrix4(mw);
    if (org && g.attributes.normal) {
      g = tessellate(g, ORG.L, ORG.cap);
      if (!hard && o.geometry.attributes.position.count < 400) {   // (not the sculpted heads: they are round already)
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
        softNormals(g, mw, o.geometry.boundingBox, ORG.soft);
      }
      wobble(g, amp, (sh.seed | 0) + 13, ((sh.size || 3) / 2));
    }
    g.userData.tone = !!o.geometry.userData.tone;
    if (sh) shadeGeo(g, sh, (o.userData.sh || 0) + (sh.slab || o.material.userData.team ? 0 : (rnd() - .5) * .14));   // (team colour stays one tone)
    let a = by.get(o.material); if (!a) by.set(o.material, a = []);
    a.push(g);
  });
  group.clear();
  for (const [m, a] of by) {
    let geo = null;
    try { geo = mergeGeometries(a, false); } catch (err) { geo = null; }
    if (!geo) geo = a[0]; else for (const g of a) g.dispose();
    if (sh) shadeMat(m);
    const mesh = new THREE.Mesh(geo, m);
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.userData.own = true; mesh.userData.m0 = m;
    group.add(mesh);
  }
  for (const [o, mw] of kept) {
    mw.decompose(o.position, o.quaternion, o.scale);
    o.userData.m0 = o.material;   // (damage tint, see _tint)
    group.add(o);
  }
}
function disposeBaked(root) {
  root.traverse(o => { if (o.isMesh && o.userData.own) o.geometry.dispose(); });
}

// ---------- building parts ----------
function gable(c, w, h, d, x, y, z, alongX, m) {
  const o = mk(G.groof || G.prism, c.roof, m || c.P.roof, alongX ? d + .22 : w + .22, h, alongX ? w + .22 : d + .22, x, y, z);
  if (alongX) o.rotation.y = PI / 2;
  return o;
}
function cupola(c, x, y, z, r, m) {
  cy(c.roof, MT.white, r * .8, r * .6, x, y, z);
  mk(G.dome, c.roof, m || XM.copper, r * 2, r * 1.3, r * 2, x, y + r * .6, z);
  sp(c.roof, MT.gold, r * .22, x, y + r * 1.95, z);
}
function roofFor(c, w, h, d, x, z, rh, alongX) {
  const P = c.P, e = c.era, L = alongX ? w : d;
  if (e === 1) { // flat mud/reed roof with parapet
    bx(c.roof, P.roof, w + .12, .07, d + .12, x, h, z);
    bx(c.roof, P.wall, w + .14, .12, .08, x, h + .05, z - d / 2); bx(c.roof, P.wall, w + .14, .12, .08, x, h + .05, z + d / 2);
    bx(c.roof, P.wall, .08, .12, d + .14, x - w / 2, h + .05, z); bx(c.roof, P.wall, .08, .12, d + .14, x + w / 2, h + .05, z);
    for (let i = 0; i < 3; i++) { const o = cy(c.roof, P.trim, .03, (alongX ? d : w) + .3, 0, 0, 0); if (alongX) { o.rotation.x = PI / 2; o.position.set(x - w * .3 + i * w * .3, h - .1, z - d / 2 - .15); } else { o.rotation.z = -PI / 2; o.position.set(x - w / 2 - .15, h - .1, z - d * .3 + i * d * .3); } }
    return;
  }
  if (e === 0) { // steep thatch with crossed ridge poles
    gable(c, w, rh * 1.15, d, x, h, z, alongX);
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      const o = bx(c.roof, P.trim, .04, .45, .04, alongX ? x + (i ? 1 : -1) * L * .5 : x, h + rh * 1.15 - .22, alongX ? z : z + (i ? 1 : -1) * L * .5);
      if (alongX) o.rotation.x = j ? .55 : -.55; else o.rotation.z = j ? .55 : -.55;
    }
    return;
  }
  if (e === 2) { gable(c, w, rh * 1.45, d, x, h, z, alongX); return; }
  if (e === 3) {
    gable(c, w, rh, d, x, h, z, alongX);
    if (w >= 1.8 && d >= 1.2) cupola(c, x, h + rh * .7, z, .22);
    return;
  }
  // industrial: low metal roof, glass skylight, smoking stack
  gable(c, w, rh * .55, d, x, h, z, alongX);
  if (alongX) bx(c.roof, XM.sky, L * .6, .07, .3, x, h + rh * .36, z); else bx(c.roof, XM.sky, .3, .07, L * .6, x, h + rh * .36, z);
  if (w >= 1.4) {
    const cx2 = x - w / 2 + .18, cz2 = z - d / 2 + .18, ch = h + rh + .9;
    cy(c.body, MT.brick, .11, ch, cx2, 0, cz2); cy(c.roof, MT.dstone, .13, .07, cx2, ch, cz2); c.chim.push(cx2, ch + .15, cz2);
  }
}
function hall(c, w, h, d, x, z, rh, alongX, wm) {
  const P = c.P;
  bx(c.body, wm || P.wall, w, h, d, x, 0, z);
  roofFor(c, w, h, d, x, z, rh, alongX);
  const fz = z + d / 2;
  bx(c.body, P.trim, .26, Math.min(.46, h * .6), .1, x, 0, fz);   // (stands out past the plinth and the iron band: equal fronts flickered)
  const wmat = c.t >= 2 ? MT.glass : MT.black;
  if (w > .9) {
    bx(c.body, wmat, .15, .16, .04, x - w * .3, h * .5, fz);
    bx(c.body, wmat, .15, .16, .04, x + w * .3, h * .5, fz);
    if (c.era === 3) { bx(c.body, wmat, .09, .05, .04, x - w * .3, h * .5 + .16, fz); bx(c.body, wmat, .09, .05, .04, x + w * .3, h * .5 + .16, fz); bx(c.body, MT.white, .2, .03, .06, x - w * .3, h * .5 - .03, fz); bx(c.body, MT.white, .2, .03, .06, x + w * .3, h * .5 - .03, fz); }
  }
  if (c.era === 0) sp(c.body, XM.bone, .06, x, Math.min(.46, h * .6) + .08, fz + .02);
  if (c.era === 1) { bx(c.body, c.cm, w + .03, .07, d + .03, x, h * .72, z); bx(c.body, MT.bronze, .3, .04, .06, x, Math.min(.46, h * .6), fz); }
  if (c.era === 4) { bx(c.body, MT.iron, w + .07, .05, d + .07, x, h * .55, z); }
  if (d > .9) {
    bx(c.body, wmat, .04, .16, .15, x + w / 2, h * .5, z);
    bx(c.body, wmat, .04, .16, .15, x - w / 2, h * .5, z);
  }
  if (c.era === 0 || c.era === 2) { // timber frame / corner posts
    for (let i = 0; i < 4; i++) {
      bx(c.body, P.trim, .07, h + .02, .07, x + (i & 1 ? 1 : -1) * w / 2, 0, z + (i & 2 ? 1 : -1) * d / 2);
    }
    bx(c.body, P.trim, w + .04, .05, d + .04, x, h - .05, z);
  } else {
    bx(c.body, P.base, w + .06, .12, d + .06, x, 0, z);
    bx(c.body, P.trim, w + .08, .05, d + .08, x, h - .04, z);
  }
}
function merlons(c, w, d, x, y, z, par) {
  const p = par || c.body, m = c.t === 0 ? c.P.trim : c.P.wall === MT.wood ? MT.stone : c.P.wall;
  const nx = Math.max(2, Math.round(w / .28)), nz = Math.max(2, Math.round(d / .28));
  for (let i = 0; i < nx; i += 1) {
    const px = x - w / 2 + (i + .5) * w / nx;
    if (i % 2 === 0 || nx < 4) { bx(p, m, w / nx * .9, .13, .1, px, y, z - d / 2 + .05); bx(p, m, w / nx * .9, .13, .1, px, y, z + d / 2 - .05); }
  }
  for (let i = 1; i < nz - 1; i += 1) {
    const pz = z - d / 2 + (i + .5) * d / nz;
    if (i % 2 === 0) { bx(p, m, .1, .13, d / nz * .9, x - w / 2 + .05, y, pz); bx(p, m, .1, .13, d / nz * .9, x + w / 2 - .05, y, pz); }
  }
}
function banner(c, x, y, z, h) {
  cy(c.roof, c.P.trim, .025, h, x, y, z);
  flag(c.roof, c, .3, .2, x + .02, y + h - .24, z);
  sp(c.roof, MT.bronze, .04, x, y + h + .02, z);
}
function chimney(c, x, y, z, h, w) {
  w = w || .16;
  bx(c.roof, c.t >= 2 ? MT.brick : MT.dstone, w, h + .4, w, x, y - .4, z);
  bx(c.roof, MT.dstone, w + .05, .05, w + .05, x, y + h, z);
  c.chim.push(x, y + h + .1, z);
}
const TOWER_SCALE = 1.5;
function turret(c, w, h, x, z, roofed) {
  const P = c.P;
  if (c.era === 0) {
    for (let i = 0; i < 4; i++) cy(c.body, P.trim, .045, h, x + (i & 1 ? 1 : -1) * w * .42, 0, z + (i & 2 ? 1 : -1) * w * .42);
    bx(c.body, P.wall, w * .8, h * .45, w * .8, x, 0, z);
    bx(c.body, P.wall, w * 1.1, .07, w * 1.1, x, h * .72, z);
    bx(c.body, P.wall2, w * 1.1, .16, w * 1.1, x, h * .79, z);
    py(c.roof, P.roof, w * 1.4, h * .32, w * 1.4, x, h, z);
    return h + h * .32;
  } else {
    const wm = c.t === 1 ? MT.stone : P.wall;
    bx(c.body, P.base, w + .08, .15, w + .08, x, 0, z);
    bx(c.body, wm, w, h, w, x, 0, z);
    bx(c.body, wm, w + .14, .16, w + .14, x, h - .16, z);
    bx(c.body, MT.black, .07, .2, .03, x, h * .6, z + w / 2);
    bx(c.body, MT.black, .03, .2, .07, x + w / 2, h * .6, z);
    const e = c.era;
    if (e === 1) {
      bx(c.body, c.cm, w + .02, .1, w + .02, x, h * .45, z);
      for (let i = 0; i < 4; i++) bx(c.roof, wm, .16, .16, .16, x + (i & 1 ? 1 : -1) * (w / 2), h, z + (i & 2 ? 1 : -1) * (w / 2));
      cy(c.roof, MT.bronze, .08, .05, x, h, z);
      return h + .16;
    }
    if (e === 2) {
      if (roofed) { py(c.roof, P.roof, w + .3, h * .5, w + .3, x, h, z); return h + h * .5; }
      merlons(c, w + .14, w + .14, x, h, z, c.roof); return h + .13;
    }
    if (e === 3) {
      cy(c.roof, wm, w * .42, .14, x, h, z);
      mk(G.dome, c.roof, roofed ? XM.copper : P.roof, w + .1, w * .7, w + .1, x, h + .14, z);
      sp(c.roof, MT.gold, .05, x, h + .14 + w * .7 + .03, z);
      return h + .14 + w * .7;
    }
    if (roofed) { py(c.roof, P.roof, w + .2, h * .16, w + .2, x, h, z); cy(c.roof, MT.iron, .02, .4, x, h + h * .16, z); return h + h * .16; }
    for (let i = 0; i < 4; i++) cy(c.roof, MT.iron, .025, .2, x + (i & 1 ? 1 : -1) * (w / 2 + .04), h, z + (i & 2 ? 1 : -1) * (w / 2 + .04));
    bx(c.roof, MT.iron, w + .16, .03, w + .16, x, h + .18, z);
    cy(c.roof, MT.steel, .09, .14, x, h, z);
    return h + .2;
  }
}
function crate(c, x, z, s) { bx(c.body, MT.lwood, s, s, s, x, 0, z); bx(c.body, MT.dwood, s + .02, .03, s + .02, x, s * .5, z); }
function barrel(c, x, z) { cy(c.body, MT.wood, .09, .22, x, 0, z); cy(c.body, MT.iron, .095, .03, x, .09, z); }
function posts(c, w, d, x, z, h) {
  for (let i = 0; i < 4; i++) cy(c.body, c.P.trim, .04, h, x + (i & 1 ? 1 : -1) * w / 2, 0, z + (i & 2 ? 1 : -1) * d / 2);
}

// ---------- steppe parts (2026-12-13, Turkish myth reskin: "binalarda da türk mitolojisini hissedelim") ----------
// The camps of the early Turks (Göktürk, Oğuz, Uygur): felt yurts (a lattice wall under felt, a domed roof of poles,
// the tündük crown ring at the top), tuğ horsetail standards, balbal stones, bitig stelae on turtle plinths, kilim
// bands in madder red, Gök Tengri blue and gold (dark, muted tones: the bright player colours stay the owner's alone).
// All in design units, base at y = 0, the door on +z. Materials are cached
// (mat) and geometries shared, so the static batches still merge every building per material.
const SM = {
  felt: mat(tn(0xc6a979, 0xebe3cf), .97), felt2: mat(tn(0xb49567, 0xd3c5a5), .97), feltR: mat(tn(0xa5875b, 0xb9a68a), .97),
  gilt: mat(tn(0xb48a48, 0xd9a63a), tn(.65, .45), tn(.12, .45)), red: mat(tn(0x85503a, 0x7a2a20), .9), blue: mat(tn(0x566770, 0x2a4470), .8), sky: mat(tn(0x8d9f9f, 0x8db8d8), .7), ochre: mat(tn(0xb08649, 0xc98a2e), tn(.85, .7), tn(0, .2)),
  door: mat(tn(0x7a5232, 0xb8562c), .8), hair: mat(tn(0x33281f, 0x1e1a17), .95), hairW: mat(tn(0xcdbb97, 0xe8e2d6), .95),
  earth: mat(tn(0xa5875d, 0xb08f62), 1), earth2: mat(tn(0x8c7050, 0x93744e), 1), earthL: mat(tn(0xb49a70, 0xc9b089), 1),
  rug: mat(tn(0x87503c, 0x8e2a25), .95), birch: mat(tn(0xcbbf9f, 0xeae6dc), .85), clay: mat(tn(0x9a6641, 0xa8603a), .9),
  tip: tn(mat(0xb98e48, .6, .15), MT.gold), cloth: tn(mat(0xc9b48c, .95), MT.white), dot: tn(mat(0x8f4f39, .9), MT.red),   // (finials, pale cloth and the targets' red)
  yard: mat(0x83714c, 1), ironL: mat(0x8f8778, .7, .15), horse: mat(0x7a4a2a, .9), horse2: mat(0xd8cbb4, .9),
  // (2026-12-14, the ages apart) the Bozkurt Age's bare lattice wall; the Creation Age's smoke-dark hide and its
  // tent poles
  lattice: mat(0xb08a5c, .9), hideD: mat(0x6e5236, .97), pole: mat(0x5a3f26, .9),
  // the Bozkurt Age's boz (grey) felt and the dark hair ropes over its roofs
  boz: mat(tn(0x9c8259, 0x8f887c), .97), boz2: mat(tn(0xae9468, 0xa59c8c), .97), rope: mat(tn(0x4b3824, 0x2e2620), .95),
  // Ergenekon's iron hoops and stone footings and flagged yards; the Gök Tengri Age's turquoise çini domes and cut
  // stone walls and its pale paving
  hoop: mat(tn(0x64533f, 0x2b2d31), tn(.8, .5), tn(.1, .6)), plinth: mat(tn(0x75695a, 0x6d6a64), .95), pave: mat(tn(0x84745a, 0x8d8579), 1), paveL: mat(tn(0x948365, 0xb9b0a0), 1),
  cini: mat(tn(0x5d8a82, 0x2aa3a8), tn(.85, .55), tn(0, .05)),   // (2026-12-14: .35 / .1: the glaze glared from afar)
  ashlar: mat(tn(0xb7a07a, 0xd9cdb4), .9),
};
// painted detail on the steppe camps' materials (textures.js; on unless ?doku=0)
if (TEX_ON) {
  texturize(SM.lattice, 'lattice', { scale: 2.6, str: .9, mot: .1, bump: .5, far: .6 });
  texturize(SM.hideD, 'hide', { scale: 1.3, str: .55, bump: .5 });
  // (owner 2026-12-14: "çizdiğin modele doku ekle") felt, wood and earth read from the game camera: big sheets / planks / patches, stronger, with a dirt tint
  const FELT_T = TON ? { scale: .75, str: .35, mot: .2, bump: .15, tint: [1.0, .94, .84] } : { scale: .75, str: .75, mot: .45, bump: .35, tint: [1.0, .9, .74] };   // (the pieces carry the tone now; the strong grain read as concrete)
  for (const m of [SM.boz, SM.boz2]) texturize(m, 'felt', { ...FELT_T, tint: [.96, .92, .84] });
  for (const m of [SM.pave, SM.paveL]) texturize(m, 'flag', { scale: .7, str: .6, mot: .3, bump: .25, far: .4 });
  for (const m of [MT.stone, MT.dstone]) texturize(m, 'rock', { scale: 1.1, str: tn(.18, .35), mot: tn(.15, .3), bump: tn(.05, .12) });
  texturize(SM.plinth, 'ashlar', { scale: 2.2, str: .6, mot: .2, bump: .5, far: .7 });
  texturize(SM.ashlar, 'ashlar', { scale: 2.0, str: .55, mot: .25, bump: .5, far: .7 });
  texturize(SM.cini, 'tile', { scale: 1.4, str: tn(.2, .45), mot: .2, bump: tn(.1, .3), far: .75 });   // (3.2: tiles too small, the domes glittered)
  texturize(SM.hoop, 'hide', { scale: 3, str: .3, mot: .2, bump: .3 });
  if (YENI2) texturize(SM.feltR, 'thatch', { ...FELT_T, tint: [1, .95, .85] });   // (the new pack: the shelter roofs are thatch; ?yeni2=0: felt)
  for (const m of [SM.felt, SM.felt2, SM.feltR, MT.canvas, XM.linen]) texturize(m, 'felt', FELT_T);
  for (const m of [MT.wood, MT.dwood, MT.lwood, SM.door, SM.birch]) texturize(m, 'wood', { scale: 1.3, str: tn(.5, .65), mot: tn(.25, .35), bump: .35, tint: [1.04, .9, .72] });   // (bump .6 speckled thin poles up close)
  for (const m of [XM.hide, MT.leather, SM.horse, SM.horse2]) texturize(m, 'hide', { scale: 1.5, str: .5, bump: .6 });
  texturize(XM.fur, 'fur', { scale: 2.2, str: .55, bump: .6 });
  texturize(SM.rug, 'rug', { scale: 2.4, str: .5, mot: .15, bump: .4, far: .6 });
  for (const m of [FM.yard, FM.path, SM.earth, SM.earth2, SM.earthL, SM.yard]) texturize(m, 'earth', { scale: .55, str: .65, mot: .45, bump: .12, tint: [1.02, .9, .76] });
}
G.yw = new THREE.CylinderGeometry(.5, .5, 1, 16).translate(0, .5, 0);   // yurt wall (and its bands)
// the yurt roof: a low dome of poles under felt, open at the top for the tündük (radius .1 there)
G.yroof = new THREE.LatheGeometry([[.5, 0], [.46, .3], [.37, .6], [.24, .85], [.1, 1]].map(([x, y]) => new THREE.Vector2(x, y)), 16);
// (2026-12-14, the ages apart) open hoops and roof bands laid on that roof: G.hoop an open ring (an iron hoop of the
// Ergenekon Age), G.kband the open band of the roof between its 2nd and 3rd profile points (the Oğuz kilim)
if (TON) {
  G.yroof = rowsRound([[.5, 0], [.46, .3], [.37, .6], [.24, .85], [.1, 1]], 15);
  G.ywall = rowsRound([[.5, 0], [.5, 1]], 14, { tuck: 0, tone: .09 });                     // a wall of felt lengths / boards
  G.tentc = rowsRound([[.5, 0], [.36, .28], [.22, .56], [.02, .96]], 10, { drop: .1 });     // hides laid over the poles
  G.fdome = rowsRound([[.5, 0], [.43, .5], [.25, .86], [.03, 1]], 9, { drop: 0, tuck: 0, tone: .06 }).scale(1, .5, 1);   // (G.dome's size: .5 high)
  G.groof = rowsGable(4, 6);
}
G.hoop = new THREE.CylinderGeometry(.5, .5, 1, 16, 1, true).translate(0, .5, 0);
G.kband = new THREE.CylinderGeometry(.5 * .37 / .46, .5, 1, 16, 1, true).translate(0, .5, 0);
if (TON) for (const g of [G.hoop, G.kband, G.yw]) g.userData.hard = true;   // (a band lies flat on the roof: rounding its light blackened its lower half)
// the look of an age: 0 hide and fur, 1 grey felt with red bands, 2 white felt with blue bands and iron, 3 the white
// felt of the Oğuz with red and gold, 4 Gök Tengri: white felt, blue bands, sky-blue crowns, gold
// (2026-12-14, owner: "çağlar arasında daha keskin bir geçiş"; the first three ages looked alike) the ages now differ in
// shape, not only in colour: 0 tent: every yurt is a conical hide tent (alaçık) of poles; 1 lattice: the lower felt is
// rolled up and the wooden kerege shows, boz felt under 8 dark ropes, and every tuğ carries the wolf's head of the
// Bozkurt Age; 2 hoops: iron hoops round the roofs, yurts on stone footings, flagged yards (the iron mountain);
// 3 kroof: a broad kilim band round every roof under a gold crown; 4: permanent work, cut stone walls under turquoise
// çini domes with gold, pale paving. (From the game's camera the roofs are what shows.) A look only (the
// sim never reads a model); test/building-looks-check.js keeps every model inside its old footprint and height.
// (owner 2026-12-18 "her şey birbirine çok benziyor"): the age still shapes a camp, but the roof's colour now tells what it
// is, from the Bozkurt Age on; the turquoise dome is left to the khan's tent and the castle alone. Muted dyes: the
// player's bright colour stays on the bands, cords and flags.
const ROLE = TON ? {   // (2026-12-20: the same hues as earth dyes, see TON; the props tell the camps apart as well)
  house: 0xc2a677, barracks: 0x8c5b46, archery: 0x7d7b4a, stable: 0x835f3c, blacksmith: 0x5d5347, market: 0xb88d4c, storage: 0xa98f62,
  university: 0x5b6d74, siege: 0x705539, academy: 0x7a4f4b, bank: 0xb6955c, lumbercamp: 0x74633b, minecamp: 0x82766a, factory: 0x5d5347, temple: 0x94a096,
} : {
  house: 0xe6dac0, barracks: 0x96302a, archery: 0x5f7f3c, stable: 0x84512e, blacksmith: 0x45474d, market: 0xd18f30, storage: 0xbf9f62,
  university: 0x2e4c8c, siege: 0x6a4a30, academy: 0x74345c, bank: 0xd9a63a, lumbercamp: 0x6f5a2c, minecamp: 0x77746e, factory: 0x45474d, temple: 0x9cc4de,
};
const ROLE_M = new Map();
function roleRoof(type, era) {
  const hex = ROLE[type]; if (hex == null || era < 1) return null;
  const k = type + (era >= 4 ? 't' : 'f'); let m = ROLE_M.get(k);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color: hex, roughness: TON ? .92 : era >= 4 ? .6 : .95, metalness: TON ? 0 : type === 'bank' ? .35 : .02 });   // (its own material: mat() shares one per colour)
    if (TEX_ON) { if (TON) texturize(m, 'felt', { scale: .75, str: .35, mot: .2, bump: .15, tint: [1, .95, .86] }); else if (era >= 4) texturize(m, 'tile', { scale: 1.4, str: .45, mot: .2, bump: .3, far: .75 }); else texturize(m, 'felt', { scale: .75, str: .6, mot: .35, bump: .35, tint: [1, .95, .86] }); }
    ROLE_M.set(k, m);
  }
  return m;
}
function stp(c) {
  const S = stpAge(c), r = roleRoof(c.type, c.era);
  if (r) { S.roof = r; S.role = r; S.awn = r; }
  return S;
}
function stpAge(c) {
  switch (c.era) {
    case 0: return { wall: SM.hideD, roof: XM.hide, band: null, ring: MT.dwood, cap: null, tip: XM.bone, awn: XM.hide, tent: true };
    case 1: return { wall: SM.boz2, roof: SM.boz, band: SM.red, ring: MT.dwood, cap: null, tip: tn(SM.tip, MT.bronze), awn: SM.boz2, lattice: true, wolf: true };
    case 2: return { wall: SM.felt, roof: SM.felt2, band: SM.blue, ring: MT.dwood, cap: tn(SM.hoop, MT.iron), tip: tn(SM.ironL, MT.steel), awn: SM.felt2, hoops: true, plinth: true, yard: SM.pave };
    case 3: return { wall: SM.felt, roof: SM.felt, band: SM.red, ring: SM.gilt, cap: SM.gilt, tip: SM.tip, awn: SM.felt, kroof: true, plinth: true, yard: SM.pave };
    default: return { wall: SM.ashlar, roof: SM.cini, band: SM.gilt, ring: SM.gilt, cap: SM.gilt, tip: SM.tip, awn: SM.felt, plinth: true, yard: SM.paveL };
  }
}
// trodden earth round a camp: a low patch (top .05, the kilims lie on it), its rim uneven and running down into the grass,
// a skirt below for a slope. Unit size, inside the plot's square.
if (TON) G.patch = [0, 1, 2].map(() => {
  const N = 28, rim = [], q = [], e = [];
  for (let i = 0; i < N; i++) { const a = i / N * PI * 2, ca = Math.cos(a), sa = Math.sin(a), sq = Math.pow(Math.pow(Math.abs(ca), 9) + Math.pow(Math.abs(sa), 9), -1 / 9), r = .5 * sq * (.92 + .08 * trnd()); rim.push([ca * r, sa * r]); }
  const at = (i, k, y) => { const [x, z] = rim[(i + N) % N]; return [Math.max(-.5, Math.min(.5, x * k)), y, Math.max(-.5, Math.min(.5, z * k))]; };
  for (let i = 0; i < N; i++) {
    e.push([[0, .05, 0], at(i + 1, .9, .05), at(i, .9, .05), 0]);
    q.push([at(i, .9, .05), at(i + 1, .9, .05), at(i + 1, 1, .005), at(i, 1, .005), .04]);
    q.push([at(i, 1, .005), at(i + 1, 1, .005), at(i + 1, 1, -.6), at(i, 1, -.6), .1]);
  }
  return panelGeo(q, e);
});
// trodden steppe earth instead of the stone plate under the building
function ground(c) {
  if (!c.slab) return;
  c.slab.clear();
  if (TON) { mk(G.patch[(c.seed >>> 0) % G.patch.length], c.slab, stp(c).yard || SM.yard, c.s * .98, 1, c.s * .98, 0, 0, 0).rotation.y = ((c.seed >> 2) & 3) * PI / 2; return; }
  bx(c.slab, stp(c).yard || FM.yard, c.s * .94, .7, c.s * .94, 0, -.64, 0);   // (flagstones from the Ergenekon Age on)
}
// a felt yurt at (x, z): radius r, wall height h, roof rise rh. o: the age's look (stp) plus dw / dh (door size),
// a (door turn, 0 = +z), door: false, smoke. The owner-colour band (kolan) goes round every yurt. Returns its top.
function yurt(c, x, z, r, h, rh, o) {
  o = o || {};
  if (o.tent) return tent(c, x, z, r, h + rh, o);
  const wm = o.wall || SM.felt, rm = o.roof || wm;
  if (o.plinth) mk(G.yw, c.body, SM.plinth, r * 2.12, .1, r * 2.12, x, 0, z);   // a stone footing (it keeps under the eaves)
  mk(G.ywall || G.yw, c.body, wm, r * 2, h, r * 2, x, 0, z);
  if (o.lattice) mk(G.yw, c.body, SM.lattice, r * 2 + .012, h * .4, r * 2 + .012, x, 0, z);   // the bare kerege below the rolled-up felt
  mk(G.yw, c.body, c.cm, r * 2 + .03, Math.max(.07, h * .16), r * 2 + .03, x, h * .46, z);
  mk(G.yroof, c.roof, rm, r * 2.14, rh, r * 2.14, x, h - .02, z);
  if (o.band) mk(G.yw, c.roof, o.band, r * 2.18, .07, r * 2.18, x, h - .09, z);   // kilim at the eaves
  const tr = r * .214 + .02;   // tündük ring (the lathe's top radius .1 of its 2.14 r)
  cy(c.roof, o.ring || MT.dwood, tr, .06, x, h + rh - .05, z);
  if (o.cap) mk(G.fdome || G.dome, c.roof, o.cap, tr * 2, tr * 1.3, tr * 2, x, h + rh, z);
  if (o.door !== false) {
    const a = o.a || 0, s = Math.sin(a), co = Math.cos(a), dz = r - .02, dw = o.dw || Math.min(.26, r * .45), dh = o.dh || Math.min(.42, h * .78);
    const d = bx(c.body, SM.door, dw, dh, .09, x + s * dz, 0, z + co * dz); d.rotation.y = a;
    const l = bx(c.body, o.lintel || MT.dwood, dw + .1, .05, .11, x + s * dz, dh, z + co * dz); l.rotation.y = a;
  }
  {   // roof dressing of the age, laid on G.yroof's profile (its points x a hair outside it)
    const k = r * 2.14, y0 = h - .02;
    // (mk scales a unit-diameter geometry: a profile radius px * k becomes the diameter 2 px k)
    if (o.hoops) for (const [px, py] of [[.46, .3], [.37, .6], [.24, .85]]) mk(G.hoop, c.roof, SM.hoop, 2 * px * k + .03, .045, 2 * px * k + .03, x, y0 + py * rh - .02, z);
    if (o.kroof) {
      mk(G.kband, c.roof, SM.rug, 2 * .46 * k + .02, .3 * rh, 2 * .46 * k + .02, x, y0 + .3 * rh + .005, z);
      for (const [px, py] of [[.46, .3], [.37, .6]]) mk(G.hoop, c.roof, SM.gilt, 2 * px * k + .035, .035, 2 * px * k + .035, x, y0 + py * rh - .015, z);
    }
  }
  if (o.lattice) {
    mk(G.yw, c.body, wm, r * 2 + .05, .06, r * 2 + .05, x, h * .4, z);   // the felt, rolled up above it
    // 8 hair ropes from the eaves up to the tündük, laid on the roof's profile (G.yroof's points, a hair outside it)
    const P = [[.5, 0], [.46, .3], [.37, .6], [.24, .85], [.1, 1]], k = r * 2.14, y0 = h - .02;
    for (let i = 0; i < 8; i++) {
      const a = i * PI / 4 + PI / 8, ca = Math.cos(a), sa = Math.sin(a);
      for (let j = 0; j < 4; j++) {
        const r0 = P[j][0] * k + .012, r1 = P[j + 1][0] * k + .012, h0 = y0 + P[j][1] * rh, h1 = y0 + P[j + 1][1] * rh;
        const L = Math.hypot(r1 - r0, h1 - h0), tilt = Math.atan2(r0 - r1, h1 - h0);
        const g = piv(c.roof, x + ca * (r0 + r1) / 2, (h0 + h1) / 2, z + sa * (r0 + r1) / 2);
        g.rotation.set(0, -a, tilt);   // (XYZ order: the tilt in the radial plane first, then the turn round the yurt)
        bx(g, SM.rope, .035, L, .025, 0, -L / 2, 0);   // (G.box stands on its base: this centres it on the pivot)
      }
    }
  }
  if (o.smoke) c.chim.push(x, h + rh + .08, z);
  return h + rh + (o.cap ? tr * .65 : 0);
}
// (2026-12-14) the Creation Age's tent in place of a yurt of the same size: a cone of smoke-dark hides on a ring of
// poles (alaçık) whose tops stick out of the smoke hole, a fur collar, the owner's cord, stones on the hem, a hide
// door flap. T: its height (the yurt's wall + roof). Returns its top.
function tent(c, x, z, r, T, o) {
  const R = r * 1.04, H = T * .9;
  if (G.tentc) mk(G.tentc, c.body, o.wall || SM.hideD, R * 2, H, R * 2, x, 0, z); else cn(c.body, o.wall || SM.hideD, R, H, x, 0, z);
  cn(c.roof, XM.fur, R * .4, T * .32, x, T * .56, z);   // the fur collar round the smoke hole
  cy(c.body, c.cm, R * .93, .07, x, T * .06, z);   // the owner's cord round the hem
  for (let i = 0; i < 6; i++) {   // poles out of the smoke hole, leaning outward
    const a = i * 1.047 + .25, L = T * .32;
    bx(c.roof, SM.pole, .035, L, .035, x + Math.cos(a) * R * .06, T * .74, z + Math.sin(a) * R * .06).rotation.set(Math.sin(a) * .32, 0, -Math.cos(a) * .32);
  }
  for (let i = 0; i < 8; i++) { const a = i * .785 + .4; mk(G.rock, c.body, MT.dstone, .13, .09, .11, x + Math.cos(a) * R * 1.02, .02, z + Math.sin(a) * R * 1.02).rotation.y = a; }
  if (o.door !== false) {
    const a = o.a || 0, s = Math.sin(a), co = Math.cos(a), dw = o.dw || Math.min(.26, r * .45), dh = o.dh || Math.min(.42, T * .4);
    const dz = R * (1 - dh * .5 / H) + .01;   // (the cone's face at the door's middle height)
    const d = bx(c.body, MT.black, dw, dh, .05, x + s * dz, 0, z + co * dz); d.rotation.y = a;
    const f = bx(c.body, XM.fur, dw * .6, dh * .9, .04, x + s * dz + co * dw * .55, 0, z + co * dz - s * dw * .55); f.rotation.y = a + .5;   // the flap, thrown open
  }
  if (o.smoke) c.chim.push(x, T * .9, z);
  return T * 1.02;
}
// a raised crown over a great tent's tündük (the gold / sky dome of a khan's otağ): returns its top
function crown(c, S, x, y, z, r) {
  cy(c.roof, S.wall, r, r * .9, x, y, z);
  if (S.band) cy(c.roof, S.band, r + .015, .06, x, y + r * .55, z);
  mk(G.fdome || G.dome, c.roof, S.cap || S.roof, r * 2.25, r * 1.5, r * 2.25, x, y + r * .9, z);
  return y + r * 1.65;
}
// an awning on two poles before a tent door (fz: the door's face), its front hem in the owner's colour
function awning(c, S, x, fz, w, h) {
  for (const s of [-1, 1]) cy(c.body, MT.dwood, .03, h, x + s * (w / 2 - .04), 0, fz + .62);
  bx(c.roof, S.awn, w, .04, .8, x, h - .06, fz + .27).rotation.x = .26;
  bx(c.roof, c.cm, w + .02, .09, .03, x, h - .2, fz + .67);
}
// a tuğ: a pole crowned by a finial (a gold wolf's head with o.wolf) over a horsetail plume, with the owner's pennant
// (o.flag === false: none). Returns its top.
function tug(c, x, y, z, h, o) {
  o = o || {};
  cy(c.roof, MT.dwood, .028, h, x, y, z);
  const t = y + h;
  cy(c.roof, o.tip || SM.tip, .055, .05, x, t - .04, z);
  if (o.wolf) wolfHead(c, x, t, z, 1.3, o.tip && o.tip !== XM.bone ? o.tip : SM.tip);
  else cn(c.roof, o.tip || SM.tip, .045, .2, x, t, z);
  cn(c.roof, o.hair || SM.hair, .1, .44, x, t - .03, z).rotation.x = PI;   // the horsetail, hanging down
  if (o.flag !== false) flag(c.roof, c, .3, .19, x + .02, t - .66, z);
  return t + .2;
}
// Bozkurt: a wolf's head finial looking toward +z. (2026-12-14, owner: "kare ve yuvarlaktan ibaret ... gerçek bir kurt
// kafası istiyorum, göze hitap etmeli") the sculpted head of wolf-head.js (ears, a long snout over an open jaw, cheek
// ruffs, a maned neck) with ruby eyes, in place of a box and three cones. It is drawn in a copy of its metal marked fin,
// which groupMaxY skips, and an invisible mark stands at the old finial's top: the building's measured height (its
// click box, its health bar) stays as it was.
const FIN = new Map();
function finMat(m) {
  let f = FIN.get(m);
  if (!f) {
    f = m.clone(); f.userData = Object.assign({}, m.userData, { fin: true });
    // (a polished metal head shows its many faces turned away from the sky as dark: a softer sheen and a little glow of
    // its own keep it reading as gold from the game's camera)
    if (f.metalness > .5) { f.metalness = .75; f.roughness = .35; f.emissive.copy(f.color).multiplyScalar(.2); f.emissiveIntensity = 1; }
    FIN.set(m, f);
  }
  return f;
}
const FIN_MARK = new THREE.MeshBasicMaterial({ visible: false });
const WOLF_EYE = mat(0xd8201a, .3, 0, 0x7a0c00);
function wolfHead(c, x, y, z, s, m, big = 1) {   // (big: the crowns' heads are drawn larger, their mark stays)
  const f = .2 * s * big;
  mk(wolfHeadGeo(big === 1), c.roof, finMat(m), f, f, f, x, y, z).userData.sh = -.18;   // (lighter than the painted-in shade would leave it)
  for (const [ex, ey, ez] of WOLF_EYES) sp(c.roof, finMat(WOLF_EYE), .043 * f, x + ex * f, y + ey * f, z + ez * f);
  bx(c.roof, FIN_MARK, .01, .01, .01, x, y + .19 * s - .01, z);
}
// (owner 2026-12-16: "şunlara da bi el at", a red ring, a brown bowl with a green cap, a box for a door) the Ulu
// Kurgan as a burial mound: a low earth skirt, a smooth grassy mound with a small cairn on its crown, a kerb of rough
// stones round its foot, a stone-framed door (two uprights and a lintel over the dark way in) with low walls along
// its passage, a fire before it, balbals keeping watch round it and the owner's banners at the door. Same footprint
// and height as before.
function kurgan(c) {
  cy(c.body, MT.soil, 1.24, .05, 0, 0, 0);                                                 // the earth it was heaped on
  mk(MOUND.geo, c.body, MT.soil, 2.34, .42, 2.34, 0, .02, 0);                             // the earth showing at its foot
  mk(MOUND.geo, c.body, MOUND.grass, 2.24, 1.32, 2.24, 0, .03, 0);                        // the mound
  mk(MOUND.geo, c.body, MOUND.grass2, 1.3, .55, 1.15, -.3, .3, -.35);                     // (a gentle swell, so it is not one perfect bowl)
  for (const [dx, dz, k, y] of [[0, 0, .32, .62], [.16, .1, .22, .6], [-.15, .09, .2, .6], [.03, -.16, .2, .61], [.04, .03, .18, .78]]) mk(G.rock, c.body, MT.stone, k, k * .8, k, dx, y, dz).rotation.y = dx * 9;   // the cairn
  for (let i = 0; i < 24; i++) {                                                           // the kerb
    const a = i / 24 * PI * 2; if (Math.abs(a - PI / 2) < .2) continue;
    const k = .2 + ((i * 7) % 5) * .02;
    mk(G.rock, c.body, MOUND.kerb, k, k * .75, k * .9, Math.cos(a) * 1.17, .04, Math.sin(a) * 1.17).rotation.y = -a + i;
  }
  // the door: uprights and a lintel over the dark way in, set in the mound's flank, its passage walled
  bx(c.body, MT.black, .26, .34, .1, 0, .03, 1.0);
  for (const sx of [-1, 1]) { bx(c.body, MT.stone, .1, .38, .14, sx * .18, .02, 1.02); bx(c.body, WM.field, .08, .2, .34, sx * .25, .02, 1.17); }
  bx(c.body, MT.dstone, .56, .1, .2, 0, .4, 1.02);
  bx(c.body, MT.stone, .3, .02, .3, 0, .03, 1.2);                                          // the threshold slab
  fire(c, 0, .05, 1.3, .45);
  for (let i = 0; i < 7; i++) { const a = i * PI * 2 / 7 + .45; if (Math.abs(a - PI / 2) < .45 || Math.abs(a - PI * 2.5) < .45) continue; balbal(c, Math.cos(a) * 1.3, Math.sin(a) * 1.3, .32 + (i % 3) * .05, PI / 2 - a); }
  banner(c, .55, .05, 1.08, 1.17); banner(c, -.55, .05, 1.08, 1.17);
}
// a balbal: a rough standing stone carved as a man (head on a body), turned by a
function balbal(c, x, z, h, a) {
  if (!FX_ON) { bx(c.body, MT.stone, .16, h, .11, x, 0, z).rotation.y = a || 0; bx(c.body, MT.dstone, .13, .12, .1, x, h, z).rotation.y = a || 0; return; }
  // (owner 2026-12-16) a carved figure, not two boxes: a body tapering to the shoulders, a belt, the forearms folded
  // over the chest holding a cup, a round head with a heavy brow
  const g = piv(c.body, x, 0, z); g.rotation.y = a || 0;
  bx(g, MT.stone, .17, h * .6, .12, 0, 0, 0); bx(g, MT.stone, .15, h * .42, .11, 0, h * .58, 0);
  bx(g, MT.dstone, .175, .025, .125, 0, h * .5, 0);                             // the belt
  bx(g, MT.dstone, .13, .03, .03, 0, h * .7, .06); sp(g, MT.dstone, .022, .02, h * .74, .075);   // the arms and the cup
  mk(G.sph, g, MT.stone, .13, .15, .12, 0, h + .065, 0);                         // the head
  bx(g, MT.dstone, .1, .018, .02, 0, h + .085, .05);                             // the brow
}
// a bitig taşı (Orkhon stele): a slab on a turtle plinth, a crest on top, rune lines on its face, turned by a
function bitig(c, x, z, h, a) {
  const g = piv(c.body, x, 0, z); g.rotation.y = a || 0;
  mk(G.dome, g, MT.dstone, .5, .3, .62, 0, 0, 0);
  bx(g, MT.stone, .32, h, .1, 0, .1, 0);
  bx(g, MT.dstone, .38, .14, .13, 0, .1 + h, 0);
  for (let i = 0; i < 4; i++) bx(g, MT.black, .2, .018, .012, 0, .28 + i * h * .17, .055);
}
// (owner 2026-12-16: "şu görüntü hiç hoş değil", a grey ball with a flat orange board on it) a smelting kiln: a dome of
// stones on a low ring, a vaulted mouth jutting out in front (a block with a rounded top), dark inside, the fire burning
// on its floor, and a short flue on top where the smoke rises. Same place and size as the old ball.
function kiln(c, x, z, k = 1, m = WM.field) {
  const g = piv(c.body, x, 0, z); g.scale.setScalar(k);                       // (k: its size, 1 = the smelters' kilns)
  cy(g, MT.dstone, .38, .1, 0, .04, 0);                                        // the footing ring
  mk(G.dome, g, m, .72, .72, .72, 0, .13, 0);                                  // the dome
  const mz = .27, md = .16;                                                    // the mouth's housing
  bx(g, m, .3, .2, md, 0, .1, mz + md / 2 - .02);
  mk(G.cyl, g, m, .3, md, .3, 0, .3, mz - .02).rotation.x = PI / 2;            // (its rounded top)
  const fz = mz + md - .01;                                                    // the opening, flush with the front
  bx(g, MT.black, .17, .14, .02, 0, .1, fz);
  mk(G.cyl, g, MT.black, .17, .02, .17, 0, .24, fz - .01).rotation.x = PI / 2;
  mk(G.sph, g, MT.glow, .15, .06, .03, 0, .1, fz + .016);                     // the bed of embers on its floor (just before the dark: the opening is a plate)
  for (const [dx, hh] of [[-.035, .1], [.03, .13], [0, .08]]) mk(G.cone, g, MT.glow, .05, hh, .02, dx, .1, fz + .018);   // its flames
  bx(g, MT.dstone, .34, .03, .07, 0, .07, fz + .02);                           // the sill
  cy(g, MT.dstone, .07, .2, .08, .4, -.04); cy(g, MT.dstone, .085, .03, .08, .6, -.04);   // the flue
  c.chim.push(x + .08 * k, .68 * k, z - .04 * k);
}
// (owner 2026-12-16: "şunlara da bi el at", a stone block with an orange square on top) an open fire: a ring of
// rough stones, two crossed logs, a glowing bed of embers and a few tongues of flame (the fire shader moves them).
// y: what it stands on; k: its size (1: about a third of a tile across).
function fire(c, x, y, z, k = 1, ring = true) {
  if (ring) for (let i = 0; i < 7; i++) { const a = i / 7 * PI * 2 + .3; mk(G.rock, c.body, MT.dstone, .09 * k, .065 * k, .08 * k, x + Math.cos(a) * .15 * k, y + .02 * k, z + Math.sin(a) * .15 * k).rotation.y = a * 2.3; }
  for (const a of [.4, -.7]) { const p = piv(c.body, x, y + .035 * k, z); p.rotation.y = a; mk(G.wheel, p, MT.dwood, .24 * k, .05 * k, .05 * k, 0, 0, 0).rotation.z = .12; }
  mk(G.sph, c.body, MT.glow, .19 * k, .05 * k, .19 * k, x, y + .03 * k, z);
  for (const [dx, dz, h, r] of [[0, 0, .24, .09], [.04, -.03, .17, .07], [-.045, .02, .15, .07], [.01, .05, .12, .06]]) mk(G.cone, c.body, MT.glow, r * k, h * k, r * k, x + dx * k, y + .04 * k, z + dz * k);
  c.chim.push(x, y + .45 * k, z);
}
// (owner 2026-12-16) a round hay bale lying on its side: pressed straw (the thatch texture), two twine bands round it,
// its ends a shade darker where the roll shows. w: its length, d: its thickness; ry: which way it lies.
function bale(c, w, d, x, z, ry) {
  const p = piv(c.body, x, d / 2, z); p.rotation.y = ry || 0;
  mk(BALE.geo, p, MT.hay, w, d, d, 0, 0, 0);
  for (const s of [-1, 1]) {
    mk(G.wheel, p, BALE.twine, .022, d * 1.1, d * 1.1, s * w * .25, 0, 0);
    mk(G.wheel, p, BALE.end, .012, d * .72, d * .72, s * (w / 2 - .002), 0, 0);                 // the rolled end
    for (const r of [.52, .3]) mk(BALE.ringGeo, p, BALE.ring, .25, d * r, d * r, s * (w / 2 + .004), 0, 0);   // (the roll's turns)
  }
}
// a cauldron (kazan) on a tripod over its fire
function kazan(c, x, z) {
  for (let i = 0; i < 3; i++) { const a = i * 2.094; bx(c.body, MT.dwood, .03, .55, .03, x + Math.cos(a) * .15, 0, z + Math.sin(a) * .15).rotation.set(-Math.sin(a) * .28, 0, Math.cos(a) * .28); }
  mk(G.dome, c.body, MT.black, .3, .22, .3, x, .3, z).rotation.x = PI;
  if (FX_ON) fire(c, x, 0, z, .75, false); else { bx(c.body, MT.glow, .16, .07, .16, x, .06, z); c.chim.push(x, .5, z); }
}
// a kilim laid on the ground: a red field, a gold and a blue lozenge
function kilim(c, x, z, w, d, a) {
  const g = piv(c.body, x, .06, z); g.rotation.y = a || 0;
  bx(g, SM.rug, w, .02, d, 0, 0, 0); bx(g, SM.ochre, w * .62, .028, d * .42, 0, 0, 0); bx(g, SM.blue, w * .26, .036, d * .2, 0, 0, 0);
}
// a row of sharpened stakes from (x0, z0) to (x1, z1)
function cit(c, x0, z0, x1, z1, h) {
  const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(2, Math.round(L / .11));
  for (let i = 0; i < n; i++) { const t = (i + .5) / n; wLog(c.body, i % 2 ? MT.wood : WM.log, .05, h * (.9 + (i * 7 % 3) * .06), x0 + (x1 - x0) * t, 0, z0 + (z1 - z0) * t, 0, 0, (i * .37) % 1); }
}
// a rail fence (posts and two rails) from (x0, z0) to (x1, z1)
function rails(c, x0, z0, x1, z1, h) {
  const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(2, Math.round(L / .4)), a = Math.atan2(x1 - x0, z1 - z0);
  for (let i = 0; i <= n; i++) cy(c.body, MT.dwood, .035, h, x0 + (x1 - x0) * i / n, 0, z0 + (z1 - z0) * i / n);
  for (const y of [h * .45, h * .85]) bx(c.body, MT.wood, .04, .04, L, (x0 + x1) / 2, y, (z0 + z1) / 2).rotation.y = a;
}
// four wooden poles at the corners of a w x d rectangle
function poles(c, w, d, x, z, h) {
  for (let i = 0; i < 4; i++) cy(c.body, MT.dwood, .04, h, x + (i & 1 ? 1 : -1) * w / 2, 0, z + (i & 2 ? 1 : -1) * d / 2);
}
// the sacred tree (Ulu Kayın, a birch) hung with prayer rags (çaput) in red, blue and white
function kayin(c, x, z) {
  cy(c.body, SM.birch, .07, 1.15, x, 0, z);
  for (const [dx, dy, dz, s] of [[0, 1.25, 0, .75], [.22, 1.0, .12, .5], [-.2, 1.05, -.1, .5], [.05, 1.5, -.05, .45]]) mk(G.rock, c.body, dy > 1.3 ? MT.green : MT.dgreen, s, s * .85, s, x + dx, dy, z + dz);
  for (let i = 0; i < 6; i++) { const a = i * 1.05 + .3; bx(c.body, i % 3 === 0 ? SM.red : i % 3 === 1 ? SM.blue : SM.cloth, .05, .2, .015, x + Math.cos(a) * .3, .72 + (i % 2) * .08, z + Math.sin(a) * .3).rotation.y = -a; }
  for (const y of [.3, .55, .8]) bx(c.body, MT.black, .1, .025, .145, x, y, z);   // birch bark marks
}
// a sun disc (and with moon: a silver moon below it) on a tall pole facing +z: returns its top
function sunPole(c, x, z, h, moon) {
  cy(c.roof, MT.dwood, .035, h, x, 0, z);
  mk(G.wheel, c.roof, SM.gilt, .04, .46, .46, x, h + .2, z).rotation.y = PI / 2;
  if (moon) mk(G.wheel, c.roof, MT.steel, .04, .26, .26, x, h - .2, z + .01).rotation.y = PI / 2;
  return h + .43;
}

const BUILD = {
  farm() { },
  // Demir Kazık (2026-12-13, the titan hunter): a round stone base carrying a big wooden spear thrower that aims a
  // huge iron stake up at the sky, more stakes stacked beside it and an owner-colour band and banner
  // Ulu Kurgan (titans): a grassy burial mound on a stone ring, a stone-lined door, balbal stones and a Tengri banner
  otuken(c) {
    if (FX_ON) return kurgan(c);
    cy(c.body, MT.dstone, 1.3, .14, 0, 0, 0); cy(c.body, c.cm, 1.32, .05, 0, .12, 0);
    mk(G.sph, c.body, MT.soil, 2.3, 1.3, 2.3, 0, .1, 0); mk(G.sph, c.body, MT.green, 2.1, 1.25, 2.1, 0, .16, 0); mk(G.sph, c.body, MT.dgreen, 1.1, .6, 1.1, .25, .55, -.2);
    bx(c.body, MT.stone, .5, .5, .3, 0, .1, 1.0); bx(c.body, MT.black, .28, .36, .05, 0, .12, 1.16); bx(c.body, MT.dstone, .62, .1, .34, 0, .6, 1.0);
    for (let i = 0; i < 8; i++) { const a = i * PI / 4 + .4; if (Math.abs(a - PI / 2) < .35) continue; bx(c.body, i % 2 ? MT.stone : MT.dstone, .14, .42 + (i % 3) * .08, .1, Math.cos(a) * 1.25, .12, Math.sin(a) * 1.25).rotation.y = -a; }
    bx(c.body, MT.glow, .14, .08, .14, 0, .12, 1.22); banner(c, .55, .12, 1.05, 1.1); banner(c, -.55, .12, 1.05, 1.1);
  },
  kazik(c) {
    cy(c.body, MT.stone, 1.05, .35, 0, 0, 0); cy(c.body, MT.dstone, 1.1, .08, 0, .35, 0); cy(c.body, c.cm, 1.07, .07, 0, .16, 0);
    bx(c.body, MT.dwood, .9, .2, .9, 0, .43, 0); cy(c.body, MT.iron, .12, .35, 0, .6, 0);
    const arm = piv(c.body, 0, .9, 0); arm.rotation.x = -.7;
    bx(arm, MT.dwood, .26, .2, 2.0, 0, 0, 0);
    bx(arm, MT.iron, .15, .15, 2.7, 0, .17, .25);
    cn(arm, MT.steel, .17, .55, 0, .17, 1.85).rotation.x = PI / 2;
    bx(arm, MT.dwood, 1.9, .12, .12, 0, .04, .55);
    for (const s of [1, -1]) { bx(arm, MT.iron, .06, .16, .16, s * .5, .04, .55); bx(arm, MT.iron, .1, .14, .14, s * .93, .04, .55); bx(arm, MT.black, .02, .02, 1.15, s * .47, .04, .02).rotation.y = s * .78; }
    for (let i = 0; i < 4; i++) bx(c.body, MT.iron, .08, .08, 1.3, -.75 + (i & 1) * .12, .47 + (i >> 1) * .1, .55).rotation.y = .15;
    banner(c, .8, .35, -.75, 1.2);
  },
  tower(c) {
    // a 1x1 tower (old saves) is built at 1.5x to stand out; a 3x3 one (mask bit 16) is already drawn at 3x by its
    // footprint, so it keeps its design size (owner 2026-11-14: 4.5x dwarfed the walls). Wall stubs bridge to the walls.
    const ST = STONE_WALLS && !wallStyle(c).pal, TS = (c.mask & 16 ? .9 : TOWER_SCALE) * (ST ? KTW : 1), TY = TS / (ST ? KTW : 1) * (ST ? KT[Math.min(4, c.era | 0)] : 1);   // (3x3: a slim tower about twice the wall height)
    const n0 = c.body.children.length, r0 = c.roof.children.length;
    const ty = towerModel(c);
    c.towerH = ty * TY;   // (top of the tower without its banner: a generated tower model is stretched to it)
    banner(c, 0, ty - .04, 0, .5);
    for (const [g, from] of [[c.body, n0], [c.roof, r0]]) for (const o of g.children.slice(from)) { o.position.set(o.position.x * TS, o.position.y * TY, o.position.z * TS); o.scale.set(o.scale.x * TS, o.scale.y * TY, o.scale.z * TS); }
    // short stubs toward adjacent wall segments
    const m = c.mask & 15, big = !!(c.mask & 16), W = (big ? 1 / 3 : 1) * WALL_T, Hm = (big ? WALL_H / 3 : WALL_H) * (ST ? KW : 1);
    if (m) {
      const S = wallStyle(c);
      for (let i = 0; i < 4; i++) {
        if (!(m & (1 << i))) continue; const d = WDIR[i];
        if (S.pal) { for (const a of [.34, .42, .5]) { const x = d[0] * a, z = d[1] * a; cy(c.body, S.stake, .09 * W, .82 * Hm, x, 0, z); cn(c.body, MT.lwood, .09 * W, .15 * Hm, x, .82 * Hm, z); } }
        else {   // the same courses, walkway and merlons as the wall arm it meets (owner playtest 2: the plain stub was left over)
          const A = (mt, a0, a1, wd, h, y, off) => wArm(c.body, mt, d, a0, a1, wd * W, h * Hm, y * Hm, (off || 0) * W);
          const H = S.h, u = big ? 1 / 3 : 1, a0 = .24;   // u = one tile in tower units
          A(S.base, a0, .5, .78, .3, 0);
          A(S.body, a0, .5, .6, H - .06, 0);
          for (const y of [.46, .72]) A(S.line, a0, .5, .62, .025, y);
          A(S.cap, a0, .5, .66, .05, H - .11); A(S.cap, a0, .5, .72, .06, H - .06);
          if (S.band) A(S.band, a0, .5, .63, .035, H - .2);
          for (const s of [-.32, .32]) {
            A(S.mer, a0, .5, .08, .06, H, s);
            for (let k = 0; k < 8; k++) {   // merlons on the walls' own .25-tile beat, so they run on without a break
              const a = (.125 + .25 * k) * u; if (a - .065 * u < a0 || a + .065 * u > .5) continue;
              A(S.mer, a - .065 * u, a + .065 * u, .08, .16, H + .05, s);
              if (S.merCap) A(S.merCap, a - .075 * u, a + .075 * u, .1, .03, H + .21, s);
            }
          }
        }
      }
    }
  },
  // one wall segment = an arm toward every linked neighbour (c.mask: 1=-z 2=+x 4=+z 8=-x) + a post where the line
  // turns, branches or ends (owner playtest 2: the old slabs read as cardboard boxes). Palisade: one row of sharpened
  // logs of varying height and lean, lashed by two rails, a walkway on posts and braces behind (-x/-z side).
  // Masonry (stone / brick + plaster / brick + iron): a battered plinth, coursed body with blocks of another shade,
  // corbelled walkway, parapet + merlons on both faces; posts are small crenellated towers. Everything is baked
  // per material (all in U.body, so merlons share the body's meshes): a segment stays a handful of meshes.
  wall(c) {
    const m0 = c.mask & 15; let m = m0; if (!m) m = 10; else if (m === 1 || m === 4) m = 5; else if (m === 2 || m === 8) m = 10; // lone / end piece: full straight run
    const straight = m === 5 || m === 10, post = !straight || (m0 && !(m0 & (m0 - 1))), S = wallStyle(c), T = WALL_T;
    const wArm = (p, mt, d, a0, a1, wd, h, y, off) => wArmBase(p, mt, d, a0, a1, wd * T, h, y, (off || 0) * T);   // (thicker across the line only)
    const rnd = wRand(c.seed * 7 + c.era);
    if (S.pal) {
      const H = .9;
      for (let i = 0; i < 4; i++) {
        if (!(m & (1 << i))) continue; const d = WDIR[i];
        // logs every .125 (seamless across tiles), touching, each its own height / lean / turn
        for (let j = 0; j < 4; j++) {
          const a = .0625 + .125 * j, r = .06 + rnd() * .012;
          wLog(c.body, j % 2 ? S.stake : S.stake2, r, H - .06 + rnd() * .16, d[0] * a, 0, d[1] * a, (rnd() - .5) * .09, (rnd() - .5) * .09, rnd());
        }
        wArm(c.body, MT.dwood, d, 0, .5, .15, .045, .28);   // lashing rails, showing on both faces
        wArm(c.body, MT.dwood, d, 0, .5, .15, .045, .64);
        wArm(c.body, S.plank, d, 0, .5, .2, .04, .56, -.2);   // walkway behind on posts, braced to the ground
        const pa = d[0] ? [d[0] * .25, -.28 * T] : [-.28 * T, d[1] * .25];
        bx(c.body, MT.dwood, .045, .56, .045, pa[0], 0, pa[1]);
        const th = Math.atan2(.3 * T, .58), br = bx(c.body, MT.dwood, .04, Math.hypot(.3 * T, .58), .04, d[0] ? d[0] * .4 : -.42 * T, 0, d[1] ? d[1] * .4 : -.42 * T);
        if (d[0]) br.rotation.x = th; else br.rotation.z = -th;
        if (S.foot) wArm(c.body, S.foot, d, 0, .5, .3, .1, 0);
        if (S.band) wArm(c.body, S.band, d, 0, .5, .155, .04, .46);
      }
      if (post) {   // a thick lashed post where the line turns or ends
        wLog(c.body, S.stake2, .13, H + .22, 0, 0, 0, 0, 0, .3);
        for (let i = 0; i < 4; i++) wLog(c.body, S.stake, .075, H + .05 + rnd() * .08, (i & 1 ? 1 : -1) * .12, 0, (i & 2 ? 1 : -1) * .12, 0, 0, rnd());
        cy(c.body, MT.dwood, .2, .05, 0, .62, 0);
        if (S.band) cy(c.body, S.band, .205, .04, 0, .46, 0);
      }
      return;
    }
    const H = S.h, acc = S.acc;
    for (let i = 0; i < 4; i++) {
      if (!(m & (1 << i))) continue; const d = WDIR[i];
      // a linked end: plinth, courses and walkway run .007 past the body's end, so a joint the neighbour does not
      // cover (a wall meeting a 3x3 tower off its middle row, a step in the ground) shows no equal end faces
      const e1 = m0 & (1 << i) ? .507 : .5;
      wTrap(c.body, S.base, d, .8 * T, .3, e1);             // battered plinth (narrows to the body's width)
      wArm(c.body, S.body, d, 0, m0 & (1 << i) ? .5 : .49, .6, H - .06, 0);   // (an open end: the body stops short of the plinth / course / walkway ends, equal end faces flickered)
      for (const y of [.46, .72]) wArm(c.body, S.line, d, 0, e1, .62, .025, y);   // courses
      [[.1, .34], [.24, .6], [.39, .8], [.36, .38], [.06, .8]].slice(0, S.nAcc || 5).forEach(([a, y], k) => wArm(c.body, acc[(k + i) % acc.length], d, a - .09, a + .09, .615, .07, y));
      wArm(c.body, S.cap, d, 0, e1, .66, .05, H - .11);    // corbel + walkway
      wArm(c.body, S.cap, d, 0, e1, .72, .06, H - .06);
      if (S.band) wArm(c.body, S.band, d, 0, e1, .63, .035, H - .2);
      for (const s of [-.32, .32]) {
        wArm(c.body, S.mer, d, 0, .5, .08, .06, H, s);       // parapet + merlons (seamless every .25)
        for (const a of [.125, .375]) {
          wArm(c.body, S.mer, d, a - .065, a + .065, .08, .16, H + .05, s);
          if (S.merCap) wArm(c.body, S.merCap, d, a - .075, a + .075, .1, .03, H + .21, s);
        }
      }
    }
    if (!post) return;
    // corner / junction / end: a small square tower, a little taller and wider than the wall
    const P = Math.min(.98, .74 * T), TH = H + .3, B = P - .1, k = B / 2;
    mk(FRUS_GEO, c.body, S.base, P + .06, .36, P + .06, 0, 0, 0);
    bx(c.body, S.body, B, TH - .1, B, 0, 0, 0);
    if (S.quoin) for (let i = 0; i < 4; i++) bx(c.body, S.quoin, .07, TH - .16, .07, (i & 1 ? 1 : -1) * k, 0, (i & 2 ? 1 : -1) * k);   // (end under the corbel)
    bx(c.body, S.line, B + .02, .03, B + .02, 0, .55, 0);
    bx(c.body, MT.black, .05, .2, B + .02, 0, .64, 0); bx(c.body, MT.black, B + .02, .2, .05, 0, .64, 0);   // arrow slits
    bx(c.body, S.cap, P - .02, .06, P - .02, 0, TH - .16, 0); bx(c.body, S.cap, P + .04, .07, P + .04, 0, TH - .1, 0);
    if (S.roofT) { py(c.body, S.roofT, P + .1, .42, P + .1, 0, TH - .04, 0); if (S.spire) cy(c.body, S.spire, .012, .2, 0, TH + .34, 0); else sp(c.body, MT.bronze, .035, 0, TH + .4, 0); }
    else {
      const q = (P + .04) / 2 - .07;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        if (!i && !j) continue;
        bx(c.body, S.mer, .13, .17, .13, i * q, TH - .03, j * q);   // (on the walkway cap, not level with its side faces)
        if (S.merCap) bx(c.body, S.merCap, .15, .03, .15, i * q, TH + .14, j * q);
      }
      cy(c.body, MT.dwood, .014, .34, 0, TH - .04, 0); flag(c.body, c, .17, .1, .0, TH + .18, 0);   // team pennant
    }
  },
  // gate: a gatehouse along the wall line (from c.mask). A gate is opened 3 tiles wide (game.cmdOpenGate): each piece
  // knows from mask bits 32<<dir which neighbours along the line are gate pieces too, so the three draw as one wide
  // opening: a flanking tower and a door leaf only at the two ends, one bridge with battlements across, arch shoulders
  // at the towers. A lone piece (old saves) keeps both (slimmer) towers and two leaves.
  gate(c) {
    const alongZ = gateAlongZ(c.mask);
    const gL = !!(c.mask & (alongZ ? 128 : 256)), gR = !!(c.mask & (alongZ ? 32 : 64));
    const b0 = c.body.children.length, r0 = c.roof.children.length;
    const S = wallStyle(c), pal = !!S.pal, wm = pal ? MT.wood : S.body, rnd = wRand(c.seed * 13 + 5);
    const lone = !gL && !gR, tw = lone ? .26 : .38, TH = 1.7, BY = .95, BH = .4, D = .74;
    const ends = []; if (!gL) ends.push(-1); if (!gR) ends.push(1);
    bx(c.body, pal ? MT.dwood : S.base, 1.0, .06, D, 0, 0, 0);
    const x0 = gL ? -.5 : -.5 + tw, x1 = gR ? .5 : .5 - tw;
    // bridge ends: run into the next gate piece, but stop inside a flanking tower (their end faces sat a hair proud of
    // the tower's outer face and flickered)
    const bL = gL ? -.501 : -.49, bR = gR ? .501 : .49;
    bx(c.body, MT.black, x1 - x0 + .002, BY - .05, .02, (x0 + x1) / 2, .05, -.2); // dark passage behind the doors
    // the bridge over the opening
    if (pal) {
      bx(c.body, MT.dwood, 1.002, .14, D - .04, 0, BY, 0);
      bx(c.body, S.plank, 1.002, .05, D + .06, 0, BY + .14, 0);
      for (const z of [-(D / 2 - .02), D / 2 - .02]) for (let j = 0; j < 8; j++) wLog(c.roof, j % 2 ? S.stake : S.stake2, .05, .26 + rnd() * .08, -.4375 + .125 * j, BY + .19, z, 0, 0, rnd());
      if (S.band) bx(c.body, S.band, bR - bL, .04, D - .02, (bL + bR) / 2, BY + .05, 0);
    } else {
      bx(c.body, wm, bR - bL, BH - .05, D, (bL + bR) / 2, BY, 0);   // (stops under the walkway cap: equal tops flickered, owner 2026-11-14)
      bx(c.body, S.cap, x1 - x0 + .002, .05, D + .04, (x0 + x1) / 2, BY - .01, 0);   // lintel
      bx(c.body, S.line, bR - bL, .03, D + .01, (bL + bR) / 2, BY + .12, 0);
      bx(c.body, S.cap, bR - bL, .05, D + .06, (bL + bR) / 2, BY + BH - .05, 0);
      if (S.band) bx(c.body, S.band, bR - bL, .035, D + .02, (bL + bR) / 2, BY + .22, 0);
      for (const z of [-(D / 2 - .01), D / 2 - .01]) {
        bx(c.roof, S.mer, 1.002, .06, .08, 0, BY + BH, z);
        for (const x of [-.375, -.125, .125, .375]) {
          bx(c.roof, S.mer, .13, .16, .08, x, BY + BH + .05, z);
          if (S.merCap) bx(c.roof, S.merCap, .15, .03, .1, x, BY + BH + .21, z);
        }
      }
      if (c.era >= 2) bx(c.body, MT.iron, x1 - x0, .07, .05, (x0 + x1) / 2, BY - .07, -.06);   // raised portcullis
    }
    // flanking towers + arch shoulders (or knee braces) at the ends of the opening
    for (const s of ends) {
      const tx = s * (.5 - tw / 2), fx = s * (.5 - tw);
      if (pal) {
        for (const ox of [-tw / 4, tw / 4]) for (const z of [-.3, -.1, .1, .3]) wLog(c.body, (ox > 0) === (z > 0) ? S.stake : S.stake2, .088, 1.3 + rnd() * .1, tx + ox, 0, z, 0, 0, rnd());
        bx(c.body, MT.dwood, tw + .1, .06, D + .14, tx, 1.12, 0);
        for (let i = 0; i < 4; i++) bx(c.body, MT.dwood, .04, .32, .04, tx + (i & 1 ? 1 : -1) * (tw / 2 + .02), 1.12, (i & 2 ? 1 : -1) * (D / 2 + .04));
        py(c.roof, c.P.roof, tw + .2, .34, D + .24, tx, 1.42, 0);
        const kb = mk(G.cbox, c.body, MT.dwood, .05, .3, D - .1, fx - s * .08, BY - .07, 0); kb.rotation.z = s * PI / 4;
      } else {
        mk(FRUS_GEO, c.body, S.base, tw + .08, .34, D + .34, tx, 0, 0);
        bx(c.body, wm, tw, TH, D + .24, tx, 0, 0);
        if (S.quoin) for (let i = 0; i < 4; i++) bx(c.body, S.quoin, .06, TH, .06, tx + (i & 1 ? 1 : -1) * tw / 2, 0, (i & 2 ? 1 : -1) * (D + .24) / 2);
        bx(c.body, S.line, tw + .02, .03, D + .26, tx, .55, 0);
        bx(c.body, MT.black, .05, .2, D + .25, tx, 1.16, 0);   // arrow slit, both faces
        bx(c.body, S.line, tw + .02, .03, D + .26, tx, 1.0, 0);
        // an overhanging head on corbels (owner playtest 2: the plain posts read as boxes)
        for (const z of [-1, 1]) for (const ox of [-tw / 3, 0, tw / 3]) bx(c.body, S.cap, .07, .12, .08, tx + ox, TH - .46, z * ((D + .24) / 2 + .03));
        for (const xs of [-1, 1]) for (const oz of [-.3, 0, .3]) bx(c.body, S.cap, .08, .12, .07, tx + xs * (tw / 2 + .03), TH - .46, oz);
        bx(c.body, wm, tw + .1, .24, D + .34, tx, TH - .34, 0);
        bx(c.body, MT.black, .06, .12, D + .35, tx, TH - .28, 0);   // a loophole in the head
        bx(c.body, S.cap, tw + .14, .06, D + .38, tx, TH - .1, 0); bx(c.body, S.cap, tw + .18, .06, D + .42, tx, TH - .05, 0);
        if (S.roofT) py(c.roof, S.roofT, tw + .22, .4, D + .46, tx, TH + .01, 0);
        else for (const ox of [-1, 1]) for (const z of [-1, 0, 1]) {
          const mx = tx + ox * (tw / 2 - .02), mz = z * (D / 2 + .12);
          bx(c.roof, S.mer, .1, .17, .11, mx, TH, mz);
          if (S.merCap) bx(c.roof, S.merCap, .12, .03, .13, mx, TH + .17, mz);
        }
        const sh = mk(G.cbox, c.body, S.cap, .26, .26, D + .02, fx, BY, 0); sh.rotation.z = PI / 4;   // arch shoulder
        bx(c.body, S.cap, .06, BY, D + .04, fx + s * .01, 0, 0);   // jamb
      }
    }
    const leaf = (hx, s, len) => {   // a door leaf hinged at (hx, .3), swung open outward (s = +1 opens toward +x)
      const a = .55, cx = hx + s * len / 2 * Math.cos(a), cz = .3 + len / 2 * Math.sin(a);
      const d = bx(c.body, pal ? MT.lwood : MT.dwood, len, .84, .06, cx, .06, cz); d.rotation.y = -s * a;
      for (const y of [.3, .7]) { const ir = bx(c.body, pal ? MT.dwood : MT.iron, len * 1.05, .04, .09, cx, y, cz); ir.rotation.y = -s * a; }   // (straps clear of the leaf's faces and ends)
    };
    if (lone) { leaf(x0, 1, .24); leaf(x1, -1, .24); }
    else { if (!gL) leaf(x0, 1, .72); if (!gR) leaf(x1, -1, .72); }
    if (gL === gR) for (const z of [-1, 1]) bx(c.roof, c.cm, .22, .26, .03, 0, BY + .04, z * (D / 2 + .02));   // the banner plaque: lone gate or the middle piece
    if (alongZ) for (const [g, s] of [[c.body, b0], [c.roof, r0]]) for (const o of g.children.slice(s)) { const x = o.position.x, z = o.position.z; o.position.x = z; o.position.z = -x; o.rotation.y += PI / 2; }
  },
  mill(c) {
    const e = c.era, P = c.P, g = new THREE.Group();
    if (e <= 1) { // grinding hut + big wooden wheel
      hall(c, 1.5, .8, 1.4, -.5, -.3, .6, false);
      bx(c.body, P.trim, .1, .8, .1, .62, 0, -.3); bx(c.body, P.trim, .1, .8, .1, 1.32, 0, -.3);
      if (e === 1) bx(c.body, XM.water, .5, .05, 2.0, .97, 0, -.2);
      else { cy(c.body, MT.stone, .3, .12, .3, 0, .9); cy(c.body, MT.dstone, .24, .1, .3, .12, .9); }
      const r = e === 0 ? .5 : .62;
      mk(G.wheel, g, e === 0 ? MT.dwood : MT.wood, .16, r * 2, r * 2, 0, 0, 0);
      for (let i = 0; i < 8; i++) { const b = piv(g, 0, 0, 0); b.rotation.x = i * PI / 4; bx(b, MT.lwood, .36, .12, .05, 0, r - .04, 0); }
      cy(g, e === 1 ? MT.bronze : MT.dwood, .06, .5, 0, 0, 0).rotation.z = PI / 2; g.children[g.children.length - 1].position.x = .25;
      c.spin = { g, x: .97, y: r + .12, z: -.3, axis: 'x', speed: e === 0 ? .8 : 1.3 };
    } else if (e <= 3) { // tower windmill
      bx(c.body, P.base, 1.5, .14, 1.5, -.2, 0, -.3);
      cy(c.body, e === 2 ? P.wall : MT.plaster, .62, 1.0, -.2, 0, -.3); cy(c.body, e === 2 ? P.wall2 : MT.plaster, .52, .75, -.2, 1.0, -.3);
      if (e === 2) cn(c.roof, P.roof, .62, .7, -.2, 1.75, -.3); else { mk(G.dome, c.roof, P.roof, 1.16, .5, 1.16, -.2, 1.75, -.3); sp(c.roof, MT.gold, .05, -.2, 2.28, -.3); }
      bx(c.body, P.trim, .26, .44, .05, -.2, 0, .31); bx(c.body, e === 3 ? MT.glass : MT.black, .14, .16, .05, -.2, 1.2, .2);
      bx(c.body, P.trim, .08, .08, .5, -.2, 1.55, 0);
      for (let i = 0; i < 4; i++) { const b = piv(g, 0, 0, 0); b.rotation.z = i * PI / 2 + .3; bx(b, MT.dwood, .05, 1.25, .04, 0, 0, 0); bx(b, MT.canvas, .26, .95, .02, .15, .28, 0); }
      sp(g, e === 3 ? MT.bronze : MT.dwood, .09, 0, 0, 0);
      c.spin = { g, x: -.2, y: 1.59, z: .3, axis: 'z', speed: .9 };
      hall(c, .9, .6, .8, .95, .75, .4, false, P.wall2);
    } else { // steam mill
      hall(c, 1.8, 1.25, 1.5, -.4, -.4, .6, true);
      cy(c.body, MT.steel, .34, 1.5, .95, 0, -.75); mk(G.dome, c.roof, MT.steel, .68, .3, .68, .95, 1.5, -.75);
      bx(c.body, MT.iron, .5, .4, .7, .85, 0, .35); cy(c.body, MT.bronze, .08, .5, .85, .4, .5);
      mk(G.wheel, g, MT.iron, .08, 1.0, 1.0, 0, 0, 0); mk(G.wheel, g, MT.steel, .1, .22, .22, 0, 0, 0);
      for (let i = 0; i < 3; i++) { const b = piv(g, 0, 0, 0); b.rotation.x = i * PI / 3; bx(b, MT.steel, .1, .9, .06, 0, -.45, 0); }
      c.spin = { g, x: 1.2, y: .6, z: .35, axis: 'x', speed: 3.2 };
    }
    for (let i = 0; i < 4; i++) mk(G.sph, c.body, MT.canvas, .24, .28, .2, -1.15 + (i % 2) * .26, .13 + (i > 1 ? .2 : 0), 1.0 + (i === 3 ? .05 : 0) + (i % 2) * .05);
    mk(G.sph, c.body, MT.wheat, .2, .1, .2, -.6, .05, 1.1);
    bx(c.body, c.cm, .3, .2, .03, -.5, .95, .42);
    banner(c, 1.3, 0, 1.3, 1.2);
  },
  // ---- steppe camps (2026-12-13, Turkish myth reskin; the parts: see "steppe parts" above) ----
  // Kağan Otağı: the khan's great felt tent on a raised earth floor, its door under an awning, the horde's tall tuğ
  // (a gold wolf's head from the Bozkurt Age), two door tuğs and a cauldron on its fire. The camp grows with the ages:
  // a cart, then side yurts and a palisade behind, a raised iron / gold / sky-blue crown, a bitig stele.
  towncenter(c) {
    const S = stp(c), e = c.era, R = 1.2, H = 1.15, RH = 1.05, z0 = -.2, fz = z0 + R;
    ground(c);
    cy(c.body, e ? SM.earth : MT.dstone, 1.36, .12, 0, 0, z0);
    cy(c.body, S.band || MT.dwood, 1.38, .04, 0, .1, z0);
    yurt(c, 0, z0, R, H, RH, Object.assign({}, S, { dw: .42, dh: .72, smoke: e < 2 }));
    if (e >= 2) {
      const top = crown(c, S, 0, H + RH - .05, z0, .36);
      if (e >= 3) wolfHead(c, 0, top - .02, z0, 1.6, SM.tip, 1.5); else cn(c.roof, MT.iron, .05, .3, 0, top - .02, z0);
    }
    awning(c, S, 0, fz, 1.16, .96);
    tug(c, -1.45, 0, 1.2, 2.7, Object.assign({}, S, { wolf: e >= 1 }));
    for (const s of [-1, 1]) tug(c, s * .64, 0, fz + .78, 1.35, S);
    if (e === 0) {   // a ring of stakes hung with skulls round a fire pit
      for (let i = 0; i < 7; i++) { const a = -.6 + i * .5; cy(c.body, MT.dwood, .05, .55 + (i % 3) * .08, Math.cos(a) * 1.75, 0, Math.sin(a) * 1.75 - .2); }
      sp(c.body, XM.bone, .07, 1.75, .6, -.2); sp(c.body, XM.bone, .07, 1.2, .62, 1.1);
      for (let i = 0; i < 6; i++) bx(c.body, MT.dstone, .12, .1, .12, 1.2 + Math.cos(i) * .2, 0, 1.15 + Math.sin(i) * .2);
      if (FX_ON) fire(c, 1.2, 0, 1.15, .8, false); else { bx(c.body, MT.glow, .16, .08, .16, 1.2, .04, 1.15); c.chim.push(1.2, .4, 1.15); }
    } else kazan(c, 1.25, 1.15);
    if (e === 1) {   // a kağnı (ox cart) with two big wheels
      bx(c.body, MT.lwood, .5, .07, .8, 1.35, .28, -1.2);
      for (const s of [-1, 1]) mk(G.wheel, c.body, MT.dwood, .06, .56, .56, 1.35 + s * .3, .28, -1.2);
      for (const s of [-1, 1]) bx(c.body, MT.dwood, .04, .04, .7, 1.35 + s * .12, .3, -.55).rotation.x = .3;
    }
    if (e >= 2) {
      yurt(c, 1.38, -1.3, .42, .42, .4, Object.assign({}, S, { a: -PI / 4, smoke: true }));
      cit(c, -1.85, -1.83, 1.85, -1.83, .6);
    }
    if (e >= 3) yurt(c, -1.38, -1.3, .42, .42, .4, Object.assign({}, S, { a: PI / 4, smoke: true }));
    if (e >= 4) bitig(c, 1.4, .3, .8, -.3);
  },
  // a family yurt (a hide alaçık of poles in the first age), a drying rack beside it
  house(c) {
    const S = stp(c), e = c.era;
    ground(c);
    if (e === 0) {
      cy(c.body, XM.hide, .64, .4, 0, 0, -.05);
      cy(c.body, c.cm, .655, .07, 0, .22, -.05);
      cn(c.roof, XM.fur, .8, .9, 0, .36, -.05);
      for (let i = 0; i < 5; i++) { const a = i * 1.257 + .3; bx(c.roof, MT.dwood, .03, .45, .03, Math.cos(a) * .08, 1.1, -.05 + Math.sin(a) * .08).rotation.set(Math.sin(a) * .35, 0, -Math.cos(a) * .35); }
      bx(c.body, MT.dwood, .24, .36, .08, 0, 0, .57);
      c.chim.push(0, 1.3, -.05);
    } else yurt(c, -.08, -.12, .66, .55, .52, Object.assign({}, S, { smoke: true }));
    // drying rack: a hide in the first ages, a kilim later
    for (const z of [-.25, .55]) cy(c.body, MT.dwood, .03, .62, .74, 0, z);
    bx(c.body, MT.dwood, .04, .04, .9, .74, .58, .15);
    bx(c.body, e >= 2 ? SM.rug : XM.hide, .03, .38, .58, .74, .18, .15);
    if (e >= 2) bx(c.body, SM.ochre, .035, .1, .5, .74, .32, .15);
    if (e >= 1) { mk(G.sph, c.body, MT.leather, .2, .26, .2, -.7, .13, .7); cy(c.body, MT.dwood, .03, .5, .45, 0, .75); }   // a kımız skin, a tethering post
  },
  // Er Otağı: a war yurt and a long felt tent, a rack of spears and shields, a straw dummy, two tuğs
  barracks(c) {
    const S = stp(c), e = c.era, tx = .78, tz = -.45, td = 1.5;
    ground(c);
    yurt(c, -.52, -.45, .8, .75, .72, Object.assign({}, S, { smoke: true }));
    mk(G.groof || G.prism, c.roof, e ? S.roof : XM.hide, .92, 1.0, td, tx, 0, tz);
    bx(c.roof, c.cm, .07, .06, td + .04, tx, .95, tz);   // owner-colour ridge cord
    bx(c.body, MT.black, .24, .5, .02, tx, 0, tz + td / 2 + .006);   // the door flap, open
    if (S.band) for (const s of [-1, 1]) bx(c.roof, S.band, .05, .05, td + .02, tx + s * .42, .08, tz);
    // weapon rack (spears) and round shields in the owner's colour
    bx(c.body, MT.dwood, .8, .05, .05, -.5, .5, 1.0); cy(c.body, MT.dwood, .03, .55, -.88, 0, 1.0); cy(c.body, MT.dwood, .03, .55, -.12, 0, 1.0);
    for (let i = 0; i < 4; i++) { bx(c.body, MT.dwood, .025, .8, .025, -.75 + i * .17, .02, 1.04).rotation.x = -.2; cn(c.body, e ? MT.steel : MT.stone, .025, .1, -.75 + i * .17, .8, .88); }
    if (e >= 1) for (const x of [-.7, -.3]) { mk(G.wheel, c.body, c.cm, .04, .3, .3, x, .3, 1.08).rotation.y = PI / 2; mk(G.wheel, c.body, MT.bronze, .05, .07, .07, x, .3, 1.1).rotation.y = PI / 2; }
    cy(c.body, MT.wood, .04, .6, .7, 0, 1.0); bx(c.body, MT.hay, .2, .26, .14, .7, .32, 1.0); bx(c.body, MT.wood, .5, .05, .05, .7, .46, 1.0);
    sp(c.body, MT.hay, .09, .7, .68, 1.0);
    if (e >= 1) {   // two great crossed swords over the war yurt's door: known from far away (owner 2026-12-18)
      for (const s of [-1, 1]) { const g = piv(c.body, -.52 + s * .02, .95, .46 + s * .02); g.rotation.z = s * .78; bx(g, e >= 2 ? tn(XM.mail, XM.linen) : MT.bronze, .13, 1.1, .04, 0, -.42, 0); bx(g, SM.tip, .32, .07, .07, 0, -.46, 0); bx(g, MT.dwood, .07, .22, .06, 0, -.66, 0); }
      mk(G.wheel, c.body, c.cm, .06, .34, .34, -.52, .93, .5).rotation.y = PI / 2;
    }
    tug(c, -1.25, 0, .5, 1.7, S); tug(c, 1.3, 0, .55, 1.7, S);
    if (e >= 2) cit(c, -1.38, -1.38, 1.38, -1.38, .5);
  },
  // Kemankeş Meydanı: a felt shade over the shooting line, a small yurt, straw targets, a quiver rack
  archery(c) {
    const S = stp(c), e = c.era, ax = -.35, az = -.7, aw = 1.7, ad = 1.0;
    ground(c);
    poles(c, aw, ad, ax, az, .8);
    gable(c, aw, .38, ad, ax, .78, az, true, S.awn);
    if (S.band) bx(c.roof, S.band, aw + .26, .06, .1, ax, 1.12, az);   // a kilim strip along the ridge
    for (const s of [-1, 1]) bx(c.roof, S.band || MT.dwood, aw + .24, .07, .03, ax, .74, az + s * (ad / 2 + .12));
    bx(c.roof, c.cm, aw + .24, .05, .035, ax, .69, az + ad / 2 + .125);
    yurt(c, 1.0, -.78, .42, .45, .42, Object.assign({}, S, { a: -.4 }));
    for (let i = 0; i < 3; i++) {
      const x = -1 + i * .9;
      cy(c.body, MT.dwood, .03, .5, x, 0, 1.15);
      mk(G.wheel, c.body, MT.hay, .08, .44, .44, x, .5, 1.15).rotation.y = PI / 2;
      mk(G.wheel, c.body, SM.cloth, .09, .3, .3, x, .5, 1.16).rotation.y = PI / 2;
      mk(G.wheel, c.body, SM.dot, .1, .13, .13, x, .5, 1.17).rotation.y = PI / 2;
    }
    if (e >= 1) {   // one great target leaning against the shade, turned to the sky: what the place is, seen from above (owner 2026-12-18)
      const g = piv(c.roof, ax, 1.02, az + .42); g.rotation.x = -.62;
      for (const [m, d, t] of [[MT.hay, .84, .05], [SM.cloth, .68, .06], [SM.dot, .46, .07], [SM.cloth, .28, .08], [SM.dot, .13, .09]]) mk(G.wheel, g, m, t, d, d, 0, 0, 0).rotation.y = PI / 2;
    }
    // quivers on a rack under the shade
    bx(c.body, MT.dwood, .9, .04, .04, ax, .5, az - .3);
    for (let i = 0; i < 4; i++) { const x = ax - .3 + i * .2; cy(c.body, MT.leather, .05, .3, x, .2, az - .27); for (let k = 0; k < 3; k++) bx(c.body, MT.lwood, .012, .16, .012, x - .02 + k * .02, .48, az - .27); }
    bx(c.body, MT.hay, .5, .3, .25, .8, 0, .15); bx(c.body, MT.hay, .4, .26, .25, .75, .3, .17);
    tug(c, -1.3, 0, .45, 1.5, S);
  },
  // Çiftlik: an open felt-roofed horse shelter along the back, a fenced corral with two steppe horses, hay and a trough.
  // (2026-12-14, owner: "çiftlikteki atlar rezil duruyor ... oyunda zaten at var koy içine gezsinler") the horses are the
  // cavalry's own horse (makeHorse) and walk about the corral, each in its own half, and graze (live: seaAnimBuilding,
  // drawn like the pasture's sheep). A look only: they stay inside the fence and nothing in the game reads them.
  stable(c) {
    const S = stp(c), e = c.era, sz = -.85;
    ground(c);
    for (let i = 0; i < 4; i++) cy(c.body, MT.dwood, .045, .78, -1.2 + i * .8, 0, sz + .43);
    bx(c.body, MT.wood, 2.42, .76, .08, 0, 0, sz - .4);
    for (let i = 0; i < 3; i++) bx(c.body, MT.dwood, .04, .45, .8, -.8 + i * .8, 0, sz);
    gable(c, 2.45, .48, .9, 0, .76, sz, true, S.role || XM.hide);
    if (S.band) bx(c.roof, S.band, 2.71, .06, .1, 0, 1.2, sz);
    if (S.band) for (const s of [-1, 1]) bx(c.roof, S.band, 2.69, .07, .03, 0, .72, sz + s * .565);
    bx(c.roof, c.cm, 2.69, .05, .035, 0, .67, sz + .57);
    rails(c, -1.35, -.15, -1.35, 1.35, .5); rails(c, -1.35, 1.35, -.3, 1.35, .5); rails(c, .3, 1.35, 1.35, 1.35, .5); rails(c, 1.35, 1.35, 1.35, -.15, .5);
    {
      const live = new THREE.Group(); c.live = live; live.userData.herd = [];
      const coats = [0x7d4c2b, e >= 3 ? 0xb9b2a6 : 0x3b2a20];   // (not SM.horse's 0x7a4a2a: that one is painted as wood)
      for (let i = 0; i < 2; i++) {
        const h = new THREE.Group(), P = {}; live.add(h);
        // (owner 2026-12-16: "gerçekçi olsun") sculpted horses (horse-sculpt.js); ?at=eski: the boxed cavalry horse
        if (SCULPT_HORSE) makeHorseSculpt(h, mat(coats[i], .88), mat(i && e >= 3 ? 0x5a544c : 0x1e1510, .9), mat(0x2a2420, .7), P, .62);
        else makeHorse(h, coats[i], P, .62);
        const x0 = i ? .1 : -1.0, x1 = i ? 1.0 : -.1;   // (its half of the corral; the trough's corner is kept clear)
        h.position.set(i ? .5 : -.55, 0, i ? .45 : .7); h.rotation.y = i ? -2.3 : .9;
        h.userData = { P, coat: coats[i], x0, x1, tx: h.position.x, tz: h.position.z, w: 1.5 + i * 2.2, ph: 0, n: i * 5 };
        live.userData.herd.push(h);
      }
    }
    if (FX_ON) { bale(c, .4, .36, -1.0, -.05, .4); bale(c, .4, .36, -.55, -.1, 0); }
    else { const h1 = mk(G.wheel, c.body, MT.hay, .4, .36, .36, -1.0, .18, -.05); h1.rotation.y = .4; mk(G.wheel, c.body, MT.hay, .4, .36, .36, -.55, .18, -.1); }
    bx(c.body, MT.wood, .7, .16, .22, .8, 0, .95); bx(c.body, XM.water, .62, .02, .16, .8, .15, .95);
    tug(c, 1.15, 0, -.25, 1.5, Object.assign({}, S, { hair: SM.hairW }));
  },
  // Demirci: a clay / stone forge mound with a glowing mouth and leather bellows, an anvil under a felt shade, a yurt
  blacksmith(c) {
    const S = stp(c), e = c.era, fx = .72, fz = -.65;
    ground(c);
    yurt(c, -.65, -.55, .65, .6, .56, Object.assign({}, S));
    if (FX_ON) kiln(c, fx, fz - .05, 1.45, e >= 2 ? WM.field : SM.earth2);   // (the forge: a vaulted kiln, clay at first, stone later)
    else { mk(G.sph, c.body, e >= 2 ? MT.dstone : SM.earth2, 1.05, 1.15, 1.05, fx, .2, fz); cy(c.body, MT.dstone, .14, .45, fx, .62, fz); c.chim.push(fx, 1.15, fz); bx(c.body, MT.glow, .3, .22, .06, fx, .06, fz + .49); }
    mk(G.sph, c.body, MT.leather, .42, .18, .3, fx + .52, .3, fz + .3); bx(c.body, MT.dwood, .46, .03, .32, fx + .5, .4, fz + .3);
    for (let i = 0; i < 4; i++) cy(c.body, MT.dwood, .04, .72, .25 + (i & 1) * 1.0, 0, .2 + (i & 2 ? .85 : 0));
    py(c.roof, S.awn, 1.3, .4, 1.15, .75, .7, .62);
    if (S.band) bx(c.roof, S.band, 1.32, .06, .03, .75, .68, 1.2);
    bx(c.roof, c.cm, 1.32, .05, .035, .75, .63, 1.205);
    bx(c.body, MT.wood, .16, .22, .16, .7, 0, .55); bx(c.body, MT.iron, .32, .1, .14, .7, .22, .55); bx(c.body, MT.iron, .12, .06, .1, .9, .26, .55);
    barrel(c, 1.15, .95);
    for (let i = 0; i < 5; i++) bx(c.body, e ? MT.iron : MT.bronze, .22, .06, .09, -.2 + (i % 3) * .05, .06 + (i > 2 ? .06 : 0), .95 + (i % 3) * .1);
    tug(c, -1.25, 0, .65, 1.5, S);
  },
  // Pazar: stalls under cloths in the owner's colour, felt and blue, kilims laid out with pots and sacks, a merchant's yurt
  market(c) {
    const S = stp(c), e = c.era, cols = [c.cm, e ? SM.felt : XM.hide, e ? SM.red : XM.fur];
    ground(c);
    for (let i = 0; i < 3; i++) {
      const x = -.95 + i * .95, z = i === 1 ? -.75 : .55;
      poles(c, .75, .7, x, z, .7);
      py(c.roof, cols[i], 1.0, .4, .95, x, .68, z);
      kilim(c, x, z + .12, .62, .42, 0);
      mk(G.sph, c.body, SM.clay, .16, .2, .16, x - .18, .18, z + .1); mk(G.sph, c.body, SM.clay, .13, .17, .13, x + .02, .16, z + .02);
      mk(G.sph, c.body, MT.canvas, .2, .24, .18, x + .2, .16, z + .14); sp(c.body, i === 0 ? MT.red : i === 1 ? MT.gold : MT.wheat, .06, x + .2, .3, z + .14);
    }
    yurt(c, .95, -.82, .5, .48, .45, Object.assign({}, S));
    crate(c, -1.1, -.75, .26); crate(c, -.82, -1.0, .2); barrel(c, -.2, .1); barrel(c, .4, 1.2);
    tug(c, -1.3, 0, -1.3, 1.6, S);
  },
  // Depo: a storage yurt, sacks and crates, a kağnı (ox cart) on its two big wheels
  storage(c) {
    const S = stp(c), e = c.era;
    ground(c);
    yurt(c, -.22, -.22, .6, .55, .5, Object.assign({}, S, { cap: null, dw: .34, dh: .44 }));
    for (let i = 0; i < 4; i++) mk(G.sph, c.body, MT.canvas, .24, .28, .2, -.75 + (i % 2) * .25, .13 + (i > 1 ? .2 : 0), .65 + (i % 2) * .05);
    crate(c, .1, .72, .22); barrel(c, .38, .75);
    bx(c.body, MT.lwood, .36, .06, .66, .66, .3, -.4);
    for (const s of [-1, 1]) { mk(G.wheel, c.body, MT.dwood, .05, .56, .56, .66 + s * .22, .28, -.45); bx(c.body, MT.dwood, .04, .04, .55, .66 + s * .1, .3, .1).rotation.x = .35; }
    mk(G.sph, c.body, MT.canvas, .22, .2, .2, .62, .42, -.55); mk(G.sph, c.body, MT.canvas, .2, .18, .2, .72, .42, -.3);
    if (e >= 2) tug(c, -.82, 0, .2, 1.1, S);
  },
  // Tapınak: the sacred ground of Gök Tengri. First age: a ring of standing stones round a fire. Later: the sacred
  // birch hung with prayer rags, a stone altar with its fire, a row of balbals; a kam's yurt, a bitig stele and the
  // sun (and moon) on a tall pole in the later ages
  temple(c) {
    const S = stp(c), e = c.era;
    ground(c);
    if (e === 0) {
      for (let i = 0; i < 8; i++) { const a = i * PI / 4 + .2, h = .75 + ((i * 5) % 3) * .2; const o = bx(c.body, i % 2 ? MT.stone : MT.dstone, .3, h, .2, Math.cos(a) * 1.1, 0, Math.sin(a) * 1.1); o.rotation.y = -a + PI / 2; }
      bx(c.roof, MT.stone, 1.0, .16, .26, Math.cos(.2 + PI / 8) * 1.08, .95, Math.sin(.2 + PI / 8) * 1.08).rotation.y = -(.2 + PI / 8) + PI / 2;
      if (FX_ON) { cy(c.body, MT.dstone, .36, .08, 0, 0, 0); fire(c, 0, .06, 0, 1.3); }   // (the fire pit in the ring)
      else { cy(c.body, MT.dstone, .32, .3, 0, 0, 0); bx(c.body, MT.glow, .2, .12, .2, 0, .3, 0); c.chim.push(0, .7, 0); }
      sp(c.body, XM.bone, .07, .25, .34, .2); tug(c, .2, 0, -.55, 1.3, S);
      return;
    }
    kayin(c, -.62, -.5);
    if (FX_ON) { bx(c.body, WM.field, .55, .3, .42, .3, 0, .3); bx(c.body, SM.pave, .64, .06, .5, .3, .3, .3); fire(c, .3, .36, .3, .85, false); }   // (the altar: stacked stones, a slab, the fire on it)
    else { bx(c.body, MT.dstone, .55, .3, .42, .3, 0, .3); bx(c.body, MT.stone, .64, .06, .5, .3, .3, .3); bx(c.body, MT.glow, .2, .1, .16, .3, .36, .3); c.chim.push(.3, .65, .3); }
    for (let i = 0; i < 5; i++) balbal(c, -1.2 + i * .34, 1.2, .38 + (i % 2) * .08, (i - 2) * .08);
    if (e >= 2) { yurt(c, .9, -.85, .48, .45, .45, Object.assign({}, S, { a: -.5 })); bitig(c, -1.1, .35, .75, .35); }
    else tug(c, .95, 0, -.8, 1.5, S);
    sunPole(c, 1.15, .45, e >= 3 ? 2.2 : 1.7, e >= 4);
    flag(c.roof, c, .3, .19, 1.17, e >= 3 ? 1.75 : 1.25, .45);   // the owner's pennant on the sun pole
  },
  // Baltacı Yurdu: a felt lean-to on poles, stacked logs, a saw horse, a stump with an axe
  lumbercamp(c) {
    const S = stp(c), e = c.era;
    ground(c);
    poles(c, 1.2, .85, -.25, -.4, .8);
    bx(c.roof, S.role || XM.hide, 1.45, .06, 1.15, -.25, .74, -.4).rotation.x = .3;
    if (S.band) bx(c.roof, S.band, 1.47, .07, .03, -.25, .5, .18);
    if (e >= 2) for (let i = 0; i < 4; i++) { const l = cy(c.body, i % 2 ? MT.wood : MT.dwood, .09, 1.2, 0, 0, 0); l.rotation.z = PI / 2; l.position.set(-.25, .09 + i * .17, -.86); }
    for (let i = 0; i < 6; i++) { const row = i < 3 ? 0 : i < 5 ? 1 : 2, k = i - (row === 0 ? 0 : row === 1 ? 3 : 5); const l = cy(c.body, i % 2 ? MT.wood : MT.dwood, .09, 1.0, 0, 0, 0); l.rotation.z = PI / 2; l.position.set(.2, .09 + row * .16, .45 + k * .19 + row * .095); }
    for (let i = 0; i < 2; i++) { const xx = .55 + i * .35; bx(c.body, MT.dwood, .04, .42, .04, xx, 0, .55).rotation.x = .4; bx(c.body, MT.dwood, .04, .42, .04, xx, 0, .85).rotation.x = -.4; }
    const lg = cy(c.body, MT.wood, .07, .7, 0, 0, 0); lg.rotation.z = PI / 2; lg.position.set(1.08, .36, .7);
    bx(c.body, e === 0 ? MT.stone : e === 1 ? MT.bronze : MT.steel, .3, .12, .015, .72, .36, .7);
    cy(c.body, MT.wood, .13, .2, .7, 0, -.55); bx(c.body, MT.lwood, .03, .34, .03, .7, .2, -.55).rotation.z = .5; bx(c.body, e === 0 ? MT.stone : e === 1 ? MT.bronze : MT.steel, .1, .08, .02, .56, .44, -.55);
    tug(c, -.88, 0, .12, 1.05, S);
  },
  // Maden Ocağı: a rock mound with a timbered adit, an ore cart, a pick rack; a felt hood over the adit later and a
  // wooden windlass in the last age
  minecamp(c) {
    const S = stp(c), e = c.era, fm = MT.dwood;
    ground(c);
    mk(G.rock, c.body, MT.dstone, 1.5, 1.1, 1.2, -.2, .3, -.45).rotation.set(.3, .6, .1);
    mk(G.rock, c.body, MT.stone, .8, .6, .7, .55, .2, -.6).rotation.set(1, .2, .4);
    bx(c.body, MT.black, .5, .6, .3, -.2, 0, .08);
    bx(c.body, fm, .1, .72, .14, -.5, 0, .22); bx(c.body, fm, .1, .72, .14, .1, 0, .22); bx(c.body, fm, .8, .1, .16, -.2, .7, .22);
    if (e === 0) { sp(c.body, XM.bone, .07, -.2, .88, .24); bx(c.body, XM.bone, .03, .26, .03, -.56, .7, .24).rotation.z = .5; bx(c.body, XM.bone, .03, .26, .03, .16, .7, .24).rotation.z = -.5; }
    else if (e === 1) { bx(c.body, c.cm, .82, .06, .17, -.2, .62, .22); bx(c.body, MT.bronze, .12, .12, .03, -.2, .7, .32); }
    else { mk(G.prism, c.roof, S.roof, .95, .3, .5, -.2, .8, .2); if (S.band) bx(c.roof, S.band, .9, .05, .03, -.2, .8, .46); }
    if (e >= 4) {   // a wooden windlass over a shaft
      for (const s of [-1, 1]) bx(c.body, MT.dwood, .06, .75, .06, .55 + s * .22, 0, -.05);
      bx(c.body, MT.wood, .5, .05, .05, .55, .7, -.05); mk(G.wheel, c.body, MT.dwood, .05, .34, .34, .55, .7, -.05);
      cy(c.body, MT.black, .18, .03, .55, .04, -.05);
    }
    bx(c.body, MT.wood, .34, .2, .46, .62, .1, .55); bx(c.body, MT.dwood, .36, .03, .48, .62, .28, .55);
    for (let i = 0; i < 4; i++) mk(G.wheel, c.body, MT.dwood, .04, .16, .16, .62 + (i & 1 ? 1 : -1) * .19, .08, .55 + (i & 2 ? 1 : -1) * .15);
    mk(G.rock, c.body, MT.gold, .12, .1, .12, .58, .34, .5); mk(G.rock, c.body, MT.stone, .14, .12, .14, .68, .33, .62); mk(G.rock, c.body, MT.gold, .1, .09, .1, .64, .36, .45);
    cy(c.body, MT.dwood, .025, .5, -.9, 0, .6); cy(c.body, MT.dwood, .025, .5, -.9, 0, .95); bx(c.body, MT.dwood, .04, .04, .4, -.9, .46, .775);
    const pm = e === 0 ? MT.stone : e === 1 ? MT.bronze : MT.iron;
    for (let i = 0; i < 3; i++) { bx(c.body, MT.lwood, .025, .46, .025, -.86, .04, .66 + i * .11).rotation.z = -.25; bx(c.body, pm, .03, .04, .2, -.76, .44, .66 + i * .11); }
    tug(c, .88, 0, -.85, 1.05, S);
  },
  // Bilgeler Otağı: the sages' white tent with a raised crown, bitig stelae of the Orkhon runes before it, the sun and
  // moon on a tall pole behind
  university(c) {
    const S = stp(c), e = c.era, R = .88, H = .85, RH = .85, z0 = -.35;
    ground(c);
    cy(c.body, SM.earth, 1.0, .1, 0, 0, z0);
    yurt(c, 0, z0, R, H, RH, Object.assign({}, S, { dw: .34, dh: .56 }));
    const top = crown(c, S, 0, H + RH - .05, z0, .28);
    cn(c.roof, S.tip, .04, .26, 0, top - .02, z0);
    bitig(c, -.62, .78, .7, .25); bitig(c, .62, .78, .7, -.25); bitig(c, -1.15, .3, .6, .6); bitig(c, 1.15, .3, .6, -.6);
    sunPole(c, 1.1, -1.1, 2.3, true);
    tug(c, -1.15, 0, -1.05, 1.7, S);
  },
  // Kale: a steppe fortress of rammed earth in layers (like Ordu-Balık), round corner bastions with timber parapets
  // and tuğs, a timber gate, the khan's otağ with its crown rising inside
  castle(c) {
    const S = stp(c), e = c.era, W = 1.5, T = .28, H = 1.05, gw = .38, em = e >= 3 ? SM.earthL : SM.earth;
    ground(c);
    const wall = (x, z, lx, lz) => {   // a wall body with two protruding layer lines and a row of timber crenels
      bx(c.body, em, lx, H, lz, x, 0, z);
      for (const y of [.34, .7]) bx(c.body, SM.earth2, lx > lz ? lx - .006 : lx + .03, .035, lz > lx ? lz - .006 : lz + .03, x, y, z);
      const n = Math.max(1, Math.round(Math.max(lx, lz) / .3));
      for (let i = 0; i < n; i++) { const t = (i + .5) / n - .5; bx(c.body, MT.dwood, lx > lz ? .14 : T + .02, .16, lx > lz ? T + .02 : .14, x + (lx > lz ? t * lx : 0), H, z + (lx > lz ? 0 : t * lz)); }
    };
    wall(0, -W, 2 * W, T); wall(-W, 0, T, 2 * W); wall(W, 0, T, 2 * W);
    for (const s of [-1, 1]) wall(s * (W + gw) / 2, W, W - gw, T);
    for (let i = 0; i < 4; i++) {
      const x = (i & 1 ? 1 : -1) * W, z = (i & 2 ? 1 : -1) * W;
      cy(c.body, em, .36, H + .35, x, 0, z); cy(c.body, SM.earth2, .37, .04, x, .7, z);
      cy(c.body, MT.dwood, .39, .14, x, H + .35, z);
      if (i & 2) tug(c, x, H + .49, z, 1.1, S);
    }
    // the gate: a timber frame, two leaves standing open, the owner's banners either side
    for (const s of [-1, 1]) { bx(c.body, MT.dwood, .1, H + .25, T + .12, s * (gw + .04), 0, W); bx(c.body, MT.lwood, .36, H - .2, .06, s * (gw - .05), 0, W + .25).rotation.y = s * 1.1; }
    bx(c.body, MT.dwood, 2 * gw + .34, .14, T + .14, 0, H + .1, W);
    for (const s of [-1, 1]) bx(c.body, c.cm, .4, .62, .03, s * .9, .3, W + T / 2 + .016);
    yurt(c, 0, -.35, .85, .9, .85, Object.assign({}, S, { door: true }));
    const top = crown(c, S, 0, .9 + .85 - .05, -.35, .3);
    if (e >= 3) wolfHead(c, 0, top - .02, -.35, 1.4, SM.tip, 1.5); else cn(c.roof, S.tip, .05, .28, 0, top - .02, -.35);
    yurt(c, -.85, .7, .32, .34, .3, Object.assign({}, S, { cap: null, a: .6 })); yurt(c, .85, .7, .32, .34, .3, Object.assign({}, S, { cap: null, a: -.6 }));
  },
  // Mancınık Ocağı: an open timber shed under felt, beams and wheels for the engines, a half-built mancınık
  siege(c) {
    const S = stp(c), e = c.era;
    ground(c);
    poles(c, 2.2, 1.6, 0, -.3, 1.0);
    gable(c, 2.3, .6, 1.7, 0, 1.0, -.3, true, S.roof);
    if (S.band) bx(c.roof, S.band, 2.55, .06, .04, 0, 1.0, .58);
    bx(c.body, MT.wood, 2.2, 1.0, .1, 0, 0, -1.1);
    yurt(c, -.9, .85, .42, .45, .42, Object.assign({}, S, { a: .5 }));
    mk(G.wheel, c.body, MT.wood, .08, .7, .7, .3, .35, .75).rotation.y = PI / 2 + .3;
    mk(G.wheel, c.body, MT.wood, .08, .6, .6, .9, .3, .95).rotation.y = PI / 2 - .2;
    for (let i = 0; i < 3; i++) { const l = cy(c.body, MT.wood, .08, 1.3, -.2 + i * .18, .09, -.3); l.rotation.x = PI / 2; l.position.z = -.9; }
    for (const s of [-1, 1]) bx(c.body, MT.dwood, .08, 1.0, .08, .5 + s * .25, 0, -.3).rotation.z = -s * .25;   // the mancınık's A-frame
    bx(c.body, MT.lwood, .1, .1, .1, .5, .92, -.3); bx(c.body, MT.lwood, 1.2, .07, .07, .5, .95, -.3).rotation.z = .5;
    bx(c.body, MT.dstone, .26, .22, .22, .0, 0, -.3);
    tug(c, 1.2, 0, 1.2, 1.4, S);
  },
  // Ergenekon Ocağı: the iron mountain of the legend, molten along a glowing cleft where the bellows' fires opened it,
  // a ring of leather bellows round the lava pool, two forges, and the gold wolf's head on a tuğ at the summit
  factory(c) {
    const S = stp(c);
    ground(c);
    mk(G.rock, c.body, MT.dstone, 2.7, 2.3, 2.1, -.35, .75, -.75).rotation.set(.2, .5, .1);
    mk(G.rock, c.body, WM.mstone, 1.6, 1.4, 1.4, .95, .45, -1.05).rotation.set(.8, .3, .2);
    mk(G.rock, c.body, MT.iron, 1.0, .9, .9, -1.35, .3, -.95).rotation.set(.4, 1.2, .3);
    if (FX_ON) { mk(lavaFlowGeo(), c.body, LAVA, 1, 1, 1, 0, 0, 0); mk(lavaPoolGeo(), c.body, LAVA, 1, 1, 1, -.3, 0, .55); cy(c.body, MT.dstone, .45, .03, -.3, .05, .55); }
    else { bx(c.body, LAVA, .16, 1.25, .5, -.3, .05, .05).rotation.z = .18; cy(c.body, LAVA, .34, .05, -.3, .04, .55); cy(c.body, MT.dstone, .4, .04, -.3, .02, .55); }
    for (let i = 0; i < 5; i++) {
      const a = PI * (.15 + i * .175), x = -.3 + Math.cos(a) * .8, z = .55 + Math.sin(a) * .62;
      mk(G.sph, c.body, MT.leather, .34, .16, .26, x, .2, z).rotation.y = -a;
      bx(c.body, MT.dwood, .36, .03, .26, x, .29, z).rotation.y = -a;
    }
    for (const fx of [-1.35, 1.25]) {
      if (FX_ON) kiln(c, fx, .95);
      else { mk(G.sph, c.body, MT.dstone, .7, .75, .7, fx, .15, .95); bx(c.body, MT.glow, .2, .16, .05, fx, .08, 1.29); c.chim.push(fx, .65, .95); }
    }
    for (let i = 0; i < 6; i++) bx(c.body, MT.iron, .26, .07, .1, .55 + (i % 3) * .06, .06 + (i > 2 ? .07 : 0), .5 + (i % 3) * .12);
    bx(c.body, MT.wood, .16, .22, .16, .3, 0, 1.3); bx(c.body, MT.iron, .32, .1, .14, .3, .22, 1.3);
    c.chim.push(-.35, 2.0, -.7);
    tug(c, -.4, 1.55, -.75, 1.25, Object.assign({}, S, { wolf: true }));
    yurt(c, 1.3, -.05, .42, .45, .42, Object.assign({}, S, { a: -.8 }));
  },
  // Kurultay: the great assembly tent with a raised crown and an awning, the clans' tuğs in a ring before it, kilims laid
  // out for the beys between them
  academy(c) {
    const S = stp(c), R = .85, z0 = -.55;
    ground(c);
    yurt(c, 0, z0, R, .85, .8, Object.assign({}, S, { dw: .38, dh: .6 }));
    const top = crown(c, S, 0, .85 + .8 - .05, z0, .3);
    wolfHead(c, 0, top - .02, z0, 1.3, SM.tip, 1.5);
    awning(c, S, 0, z0 + R, 1.1, .9);
    for (let i = 0; i < 7; i++) {
      const a = PI * (.08 + .84 * i / 6);
      tug(c, Math.cos(a) * 1.18, 0, .32 + Math.sin(a) * .98, 1.25 + (i % 2) * .15, Object.assign({}, S, { hair: i % 2 ? SM.hairW : SM.hair, flag: i === 0 || i === 6 || i === 3 }));
    }
    kilim(c, 0, .62, .8, .45, 0); kilim(c, -.55, .42, .5, .34, .7); kilim(c, .55, .42, .5, .34, -.7);
  },
  // Hazine: the treasury yurt with gold bands and crown on a stone floor, chests of gold and ingots before it, guarded by
  // four balbals
  bank(c) {
    const S = stp(c);
    ground(c);
    cy(c.body, MT.dstone, .95, .12, 0, 0, -.35);
    const top = yurt(c, 0, -.35, .8, .75, .7, Object.assign({}, S, { band: SM.gilt, ring: SM.gilt, cap: SM.gilt, dw: .32, dh: .5 }));
    cn(c.roof, MT.gold, .05, .25, 0, top - .02, -.35);
    for (const x of [-.45, .45]) { bx(c.body, MT.dwood, .32, .2, .22, x, .06, .8); bx(c.body, MT.gold, .28, .06, .18, x, .26, .8); mk(G.rock, c.body, MT.gold, .16, .1, .14, x + .04, .32, .78); }
    for (let i = 0; i < 3; i++) bx(c.body, MT.gold, .16, .06, .08, -.05 + (i === 2 ? .04 : 0), .06 + (i === 2 ? .06 : 0), 1.1 + (i === 2 ? .05 : i * .1));
    for (let i = 0; i < 4; i++) balbal(c, (i & 1 ? 1 : -1) * 1.15, (i & 2 ? 1 : -1) * 1.1, .48, (i & 1 ? -1 : 1) * .5);
    tug(c, -1.2, 0, .0, 1.6, S);
  },
};

// ---------- joined walls ----------
// neighbour directions, bit i of a link mask: 1=-z 2=+x 4=+z 8=-x
const WDIR = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const LINKS = { wall: 1, gate: 1, tower: 1, castle: 1 };
const MASKED = { wall: 1, gate: 1, tower: 1, dock: 1 };
// a building's own quarter turn (b.rot 0..3, players turn them: view only, footprints are square); pieces whose
// model follows their links / the water / the field layout keep theirs
const NO_TURN = { wall: 1, gate: 1, tower: 1, dock: 1, farm: 1 };
const bYaw = (type, rot) => NO_TURN[type] ? 0 : ((rot | 0) & 3) * PI / 2;
// box from distance a0 to a1 (0 = tile centre, .5 = tile edge) along direction d, width w across it, offset off across it
function wArmBase(p, m, d, a0, a1, w, h, y, off) {
  const L = a1 - a0, ca = (a0 + a1) / 2; off = off || 0;
  return d[0] ? bx(p, m, L + .002, h, w, d[0] * ca, y, off) : bx(p, m, w, h, L + .002, off, y, d[1] * ca);
}
const wArm = wArmBase;
// walls are WALL_T thicker across the line than their design (owner 2026-11-14), stubs and gates follow
const WALL_T = 1.6;   // (2026-11-25: 1.4 -> 1.6 with the taller walls)
// era look: palisade (ages 0-1), stone (2), brick + plaster (3), brick + iron (4).
// pal: stake/stake2 log woods, plank walkway, foot stone footing, band team-colour lashing. Masonry: body/base(plinth)/
// cap(walkway)/line(courses)/acc(blocks of another shade, nAcc of them)/mer(merlons)/merCap/band/quoin(corner strips)/
// roofT(post + gate tower roof)/spire
function wallStyle(c) {
  const e = c.era, P = c.P;
  // (owner 2026-12-16, stone walls) the Bozkurt and Ergenekon Ages: rough fieldstone laid dry, a timber walkway, the
  // owner's colour as a felt band under it; the Oğuz Age on as before
  if (e <= 1 && STONE_WALLS) return { body: WM.field, base: MT.dstone, cap: MT.dwood, line: MT.dstone, acc: [WM.lstone, WM.mstone], mer: WM.field, band: c.cm, h: .95 };
  if (e === 2 && STONE_WALLS) return { body: WM.field2, base: MT.dstone, cap: MT.dstone, line: MT.dstone, acc: [WM.lstone, WM.mstone], mer: WM.field2, h: .95 };
  // (the brick + plaster of the later ages read as a European castle) the Oğuz Age: dressed stone with darker courses;
  // the Gök Tengri Age: pale cut stone with a band of turquoise çini and çini caps on the towers
  if (e === 3 && STONE_WALLS) return { body: WM.field2, base: MT.dstone, cap: MT.dstone, line: WM.mstone, acc: [WM.lstone, WM.mstone], mer: WM.field2, quoin: WM.lstone, h: .95 };
  if (STONE_WALLS) return { body: WM.cut, base: MT.dstone, cap: WM.lstone, line: WM.lstone, acc: [WM.lstone], nAcc: 3, mer: WM.cut, band: SM.cini, quoin: WM.lstone, roofT: SM.cini, h: .95 };
  if (e <= 1) return e === 0
    ? { pal: 1, stake: MT.wood, stake2: WM.log, plank: MT.dwood }
    : { pal: 1, stake: MT.lwood, stake2: MT.wood, plank: MT.wood, foot: P.base, band: c.cm };
  if (e === 2) return { body: MT.stone, base: MT.dstone, cap: MT.dstone, line: MT.dstone, acc: [WM.lstone, WM.mstone], mer: MT.stone, h: .95 };
  if (e === 3) return { body: MT.plaster, base: MT.brick, cap: MT.brick, line: MT.brick, acc: [WM.plaster2], mer: MT.brick, merCap: MT.tile, quoin: MT.brick, roofT: MT.tile, h: 1.0 };
  return { body: P.wall, base: P.base, cap: P.wall2, line: P.wall2, acc: [MT.brick], nAcc: 3, mer: P.wall, merCap: P.wall2, quoin: P.base, roofT: P.roof, spire: MT.iron, h: 1.0 };
}
// (stone walls, 2026-12-16) the stone pieces are squashed / stretched upward to the heights the palisade files had
// (measured in game: wall 3.42, gate 5.4, tower 11.47 and 7.83 in the Bozkurt Age), so the click target and the health
// bar stay where they were. KW walls (and the towers' wall stubs), KG gates, KT towers; KTW widens the towers a little
const KW = .818, KG = .96, KT = [1.17, 1.71, 1.71, 1.71, 1.31], KTW = 1.3;
const WM = { log: mat(0x74512f, .9), lstone: mat(tn(0xa69a83, 0xaba699), .95), mstone: mat(tn(0x82786a, 0x858076), .95), plaster2: mat(0xd6c8a8, .9),
  field: mat(tn(0x8c7f6b, 0x8f877a), .97), field2: mat(tn(0x978a74, 0x9d968a), .95), cut: mat(tn(0xb3a27f, 0xcfc3a8), .92) };   // (stone walls: the stacked-stone texture, see textures.js HAND.ashlar)
if (TEX_ON) { texturize(WM.field, 'ashlar', { scale: 1.6, str: tn(.55, .7), mot: tn(.2, .3), bump: tn(.15, .3), far: .5 }); texturize(WM.field2, 'ashlar', { scale: 1.8, str: tn(.48, .6), mot: tn(.15, .25), bump: tn(.15, .3), far: .5 }); texturize(WM.cut, 'ashlar', { scale: 2.0, str: tn(.42, .5), mot: tn(.15, .2), bump: tn(.15, .3), far: .6 }); for (const m of [WM.lstone, WM.mstone]) texturize(m, 'rock', { scale: 1.1, str: tn(.18, .35), mot: tn(.15, .3), bump: tn(.05, .12) }); texturize(WM.log, 'bark', { scale: 1.6, str: .55, bump: .4 }); }
// faceted wall pieces (flat normals, base at y=0): a sharpened 6-sided log, a prism with a battered (trapezoid)
// cross-section along x, and a square frustum
function flatGeo(tris) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(tris, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(tris.length / 3 * 2), 2));
  g.computeVertexNormals();
  return g;
}
function frustumGeo(kx, kz) {
  const t = [], b = (sx, sz) => [sx * .5, 0, sz * .5], u = (sx, sz) => [sx * .5 * kx, 1, sz * .5 * kz];
  const q = (a, b2, c2, d) => t.push(...a, ...b2, ...c2, ...a, ...c2, ...d);
  q(u(-1, -1), u(-1, 1), u(1, 1), u(1, -1));            // top
  q(b(-1, 1), b(1, 1), u(1, 1), u(-1, 1));              // +z
  q(b(1, -1), b(-1, -1), u(-1, -1), u(1, -1));          // -z
  q(b(1, 1), b(1, -1), u(1, -1), u(1, 1));              // +x
  q(b(-1, -1), b(-1, 1), u(-1, 1), u(-1, -1));          // -x
  return flatGeo(t);
}
const LOG_GEO = (() => {
  const a = new THREE.CylinderGeometry(.5, .5, .84, 6, 1, true).translate(0, .42, 0).toNonIndexed();
  const b = new THREE.ConeGeometry(.5, .16, 6, 1, true).translate(0, .92, 0).toNonIndexed();
  const p = mergeGeometries([a, b], false).getAttribute('position').array;
  a.dispose(); b.dispose();
  return flatGeo(Array.from(p));
})();
const TRAP_GEO = frustumGeo(1, .78), FRUS_GEO = frustumGeo(.86, .86), SHAFT_GEO = frustumGeo(.9, .9);
// the tower building (owner playtest 2: the old one was a plain box). Design size: about .62 wide, 1.9 to the roof;
// tower() scales it. Palisade ages: a wooden watchtower on four leaning legs, a log parapet, a thatched roof and a
// ladder. Masonry ages: a battered plinth, a slightly tapering shaft with string courses, odd blocks and arrow slits,
// a door, corbels under an overhanging gallery; stone gets merlons, brick + plaster a tiled roof on a drum, brick +
// iron a steep roof and an iron spire. No two faces share a plane (that flickers). Returns the top (banner height).
function towerModel(c) {
  const S = wallStyle(c), rnd = wRand(c.seed * 11 + c.era + 3);
  if (S.pal) {
    const L = .3, top = 1.4, E = L + .15;
    for (let i = 0; i < 4; i++) { const sx = i & 1 ? 1 : -1, sz = i & 2 ? 1 : -1; wLog(c.body, i % 3 ? S.stake : S.stake2, .06, top + .46, sx * L, 0, sz * L, -sz * .06, sx * .06, rnd()); if (S.foot) cy(c.body, S.foot, .11, .1, sx * L, 0, sz * L); }
    for (const s of [-1, 1]) for (const y of [.42, .92]) { bx(c.body, MT.dwood, 2 * L + .06, .05, .05, 0, y, s * (L - .03)); bx(c.body, MT.dwood, .05, .05, 2 * L + .04, s * (L - .03), y + .03, 0); }
    for (const s of [-1, 1]) { const br = bx(c.body, MT.dwood, .04, .62, .04, 0, .4, s * (L - .05)); br.rotation.z = s * .8; const b2 = bx(c.body, MT.dwood, .04, .62, .04, s * (L - .05), .4, 0); b2.rotation.x = s * .8; }
    for (const s of [-1, 1]) bx(c.body, MT.dwood, 2 * E + .04, .06, .08, 0, top - .06, s * (L + .02));   // joists
    bx(c.body, S.plank, 2 * E, .07, 2 * E, 0, top, 0);                                              // platform
    for (let k = 0; k < 4; k++) {                                                                   // log parapet
      const d = WDIR[k];
      for (let j = 0; j < 6; j++) { const a = -E + .1 + j * (2 * E - .2) / 5, x = d[0] ? d[0] * (E - .04) : a, z = d[1] ? d[1] * (E - .04) : a; wLog(c.body, j % 2 ? S.stake : S.stake2, .042, .34 + rnd() * .06, x, top + .07, z, 0, 0, rnd()); }
    }
    if (S.band) for (const s of [-1, 1]) bx(c.body, S.band, 2 * E - .04, .07, .02, 0, top + .2, s * (E - .005));   // team colour lashing
    py(c.roof, c.P.roof, 2 * E + .26, .46, 2 * E + .26, 0, top + .52, 0);                           // thatch
    for (const x of [-.09, .09]) bx(c.body, MT.lwood, .03, top + .05, .03, x, 0, -(L + .1));       // ladder
    for (let y = .18; y < top; y += .2) bx(c.body, MT.lwood, .2, .025, .025, 0, y, -(L + .1));
    return top + .52 + .46;
  }
  const w = .66, H = 1.72, Hb = .3, wb = (y) => w * (1 - .1 * y / H);   // shaft width at height y
  mk(FRUS_GEO, c.body, S.base, w + .24, Hb, w + .24, 0, 0, 0);
  mk(SHAFT_GEO, c.body, S.body, w, H - .02, w, 0, 0, 0);   // (its top stays under the gallery's)
  for (const y of [.62, 1.18]) bx(c.body, S.line, wb(y) + .024, .03, wb(y) + .024, 0, y, 0);   // string courses
  for (let k = 0; k < 7; k++) {   // odd blocks of another shade, on all faces
    const f = WDIR[k % 4], y = .36 + rnd() * 1.1, a = (rnd() - .5) * .36, o = wb(y + .04) / 2 + .002;
    if ((y > .52 && y < .67) || (y > 1.08 && y < 1.23)) continue;   // (clear of the string courses: same plane, flickered)
    if (Math.abs(a) < .12 && ((y > .72 && y < 1.0) || (y > 1.28 && y < 1.56))) continue;   // (and of the arrow slits)
    bx(c.body, S.acc[k % S.acc.length], f[0] ? .02 : .15, .08, f[0] ? .15 : .02, f[0] ? f[0] * o : a, y, f[1] ? f[1] * o : a);
  }
  for (const y of [.8, 1.36]) for (const f of WDIR) {   // arrow slits
    const o = wb(y + .1) / 2 + .004; bx(c.body, MT.black, f[0] ? .02 : .05, .2, f[0] ? .05 : .02, f[0] * o, y, f[1] * o);
  }
  bx(c.body, MT.dwood, .2, .27, .05, 0, 0, (w + .24) / 2 - .02); bx(c.body, S.cap, .28, .05, .06, 0, .27, (w + .24) / 2 - .03);   // door + lintel in the plinth
  const tw = wb(H) / 2;
  for (const f of WDIR) for (const a of [-.21, 0, .21]) bx(c.body, S.cap, f[0] ? .1 : .07, .12, f[0] ? .07 : .1, f[0] ? f[0] * (tw + .04) : a, H - .2, f[1] ? f[1] * (tw + .04) : a);   // corbels
  const G2 = w + .2;
  bx(c.body, S.cap, G2, .08, G2, 0, H - .08, 0);   // gallery floor
  if (S.band) bx(c.body, S.band, G2 + .01, .03, G2 + .01, 0, H - .14, 0);
  // crenellated parapet round the gallery (every masonry age)
  for (let k = 0; k < 4; k++) { const f = WDIR[k], q = G2 / 2 - .04; bx(c.body, S.mer, f[0] ? .08 : G2 - (k & 1 ? .16 : 0), .07, f[0] ? G2 - .002 : .08, f[0] * q, H, f[1] * q); }
  const q = G2 / 2 - .045;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    if (!i && !j) continue;
    const e = !i || !j ? [.13, .1] : [.11, .11];
    bx(c.body, S.mer, i ? .1 : e[0], .17, j ? .1 : e[0], i * q, H + .065, j * q);
    if (S.merCap) bx(c.body, S.merCap, i ? .12 : e[0] + .02, .03, j ? .12 : e[0] + .02, i * q, H + .235, j * q);
  }
  if (!S.roofT) return H + .24;   // stone: an open fighting top
  // brick eras: a narrower drum with windows rises inside the battlements, under a roof
  const dw = wb(H) - .2, dh = .36;
  bx(c.body, S.body, dw, dh, dw, 0, H, 0);
  if (S.quoin) for (let i = 0; i < 4; i++) bx(c.body, S.quoin, .05, dh - .01, .05, (i & 1 ? 1 : -1) * dw / 2, H, (i & 2 ? 1 : -1) * dw / 2);
  for (const f of WDIR) bx(c.body, MT.black, f[0] ? .02 : .09, .13, f[0] ? .09 : .02, f[0] * (dw / 2 + .006), H + .16, f[1] * (dw / 2 + .006));
  bx(c.body, S.cap, dw + .1, .04, dw + .1, 0, H + dh, 0);   // eaves
  const steep = c.era >= 4 ? .56 : .4;
  py(c.roof, S.roofT, dw + .16, steep, dw + .16, 0, H + dh + .04, 0);
  const ry = H + dh + .04 + steep;
  if (S.spire) { cy(c.roof, S.spire, .016, .34, 0, ry - .04, 0); return ry + .3; }
  sp(c.roof, MT.bronze, .04, 0, ry, 0);
  return ry + .04;
}
// small seeded random (segments of one line differ, the same tile always looks the same)
function wRand(seed) { let s = (seed | 0) * 2654435761 + 12345 >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
// a log standing at (x, y, z): radius r, height h, leaning lx/lz (radians), turned by turn (0..1)
function wLog(p, m, r, h, x, y, z, lx, lz, turn) {
  const o = mk(LOG_GEO, p, m, r * 2, h, r * 2, x, y, z);
  o.rotation.set(lx, turn * PI, lz);
  return o;
}
// battered plinth along direction d from the tile centre to its edge: bottom width w across the line, height h
function wTrap(p, m, d, w, h, a1 = .5) {
  const o = mk(TRAP_GEO, p, m, a1 + .002, h, w, d[0] * a1 / 2, 0, d[1] * a1 / 2);
  if (!d[0]) o.rotation.y = PI / 2;
  return o;
}
// foundation of a wall segment: a row of stakes + scaffold poles, joined along the line
function wallScaf(c, scaf) {
  let m = c.mask & 15; if (!m) m = 10; else if (m === 1 || m === 4) m = 5; else if (m === 2 || m === 8) m = 10;
  cy(scaf, MT.dwood, .05, .3, 0, 0, 0);
  for (let i = 0; i < 4; i++) {
    if (!(m & (1 << i))) continue; const d = WDIR[i];
    for (const a of [.25, .5]) { if (a === .5 && !(d[0] > 0 || d[1] > 0)) continue; cy(scaf, MT.dwood, .05, .3, d[0] * a, 0, d[1] * a); }
    for (const s of [-.48, .48]) { cy(scaf, MT.lwood, .025, 1.3, d[0] ? d[0] * .3 : s, 0, d[1] ? d[1] * .3 : s); wArm(scaf, MT.lwood, d, 0, .5, .03, .03, .7, s); wArm(scaf, MT.lwood, d, 0, .5, .03, .03, 1.15, s); }
    wArm(scaf, MT.lwood, d, 0, .5, .3, .025, .2, 0); // string line
  }
}

// walls and gates: WALL_H x taller on their 1-tile footprint (same thickness everywhere, so straight runs, corners and
// junctions still meet flush); towers grow through their 3x3 footprint instead (data.js BUILDING_SIZES)
const WALL_H = 3.6;   // (owner 2026-11-25: 2.5 -> 3.6, walls had fallen behind the grown buildings)
// Gate axis from mask: explicit axis bits (1024 = Z, 2048 = X), else gate-neighbour pair, else wall-neighbour fallback.
// Keeps a gate oriented and visible even when a second wall or gate stands right beside it.
function gateAlongZ(mask) {
  if (mask & 1024) return true;
  if (mask & 2048) return false;
  const gz = mask & 160, gx = mask & 320;
  if (gz === 160 && gx !== 320) return true;
  if (gx === 320 && gz !== 160) return false;
  if (gz && !gx) return true;
  if (gx && !gz) return false;
  const m = mask & 15;
  return !!((m & 5) && !(m & 10));
}
function bigScale(type, mask) {
  if (type === 'wall') return [1, WALL_H, 1];   // (thickness is built into wall() itself so corners still meet flush)
  if (type !== 'gate') return null;
  const alongZ = gateAlongZ(mask), t = WALL_T * .6 / .7;   // the gate's .7 depth -> the wall's thickness
  return alongZ ? [t, WALL_H, 1] : [1, WALL_H, t];
}
// generated wall pieces (see makeBuilding). Sizes are before bigScale stretches walls / gates WALL_H x upward.
const glbKey = (type) => type === 'wall' ? 'wallseg' : type === 'gate' ? 'gatehouse' : type === 'farm' ? 'farmmill' : type;
// (2026-12-22) the ages' own wall models, made tile by tile: a straight tile, a half arm, a corner tower, a gatehouse three
// tiles wide. Drawn as they are but slimmer across the line (WX: like the earlier walls, so a unit walking along a wall
// stays clear of it)
const WX = { seg: .84, post: .8, gate: .82 };
function ownPiece(c, type, era, color, x, z, rot, sx = 1, sy = 1, sz = 1) {
  if (!addGlbOwn(c.body, type, era, color, x, z, rot)) return false;
  c.body.children[c.body.children.length - 1].scale.set(sx, sy, sz); return true;
}
function ownWall(c, type, era, color) {
  if (type === 'gate') {
    if (c.mask & 512) return;   // (an end piece: the middle one draws the whole gatehouse)
    const alongZ = gateAlongZ(c.mask), three = (c.mask & (alongZ ? 128 : 256)) && (c.mask & (alongZ ? 32 : 64));
    ownPiece(c, 'gatehouse', era, color, 0, 0, alongZ ? PI / 2 : 0, three ? 1 : .36, three ? 1 : .8, WX.gate);
    return;
  }
  const m0 = c.mask & 15; let m = m0; if (!m) m = 10; else if (m === 1 || m === 4) m = 5; else if (m === 2 || m === 8) m = 10;
  const straight = m === 5 || m === 10, post = !straight || (m0 && !(m0 & (m0 - 1)));
  if (!post) { ownPiece(c, 'wallseg', era, color, 0, 0, m === 5 ? PI / 2 : 0, 1, 1, WX.seg); return; }
  for (let i = 0; i < 4; i++) if (m & (1 << i)) ownPiece(c, 'wallhalf', era, color, 0, 0, [PI / 2, 0, -PI / 2, PI][i], 1, 1, WX.seg);
  ownPiece(c, 'wallpost', era, color, 0, 0, 0, WX.post, 1, WX.post);
}
function ownTower(c, era, color) {
  const u = c.mask & 16 ? 1 / 3 : .5;   // (one tile in tower units: a 3x3 tower is drawn at 3x)
  ownPiece(c, 'tower', era, color, 0, 0, 0, u, u, u);
  for (let i = 0; i < 4; i++) if (c.mask & (1 << i)) { const d = WDIR[i]; ownPiece(c, 'wallseg', era, color, d[0] * u, d[1] * u, d[0] ? 0 : PI / 2, u, u, u * WX.seg); }   // (the wall runs on from the plot's edge to the tower)
}
function glbWall(c, type, era, color) {
  const H = .95, D = .6 * WALL_T;   // the procedural masonry wall's body height and thickness
  if (type === 'gate') {
    const alongZ = gateAlongZ(c.mask);
    if (c.mask & 512) return;   // an end piece of a 3-wide gate: the middle piece draws the whole gatehouse
    const gL = !!(c.mask & (alongZ ? 128 : 256)), gR = !!(c.mask & (alongZ ? 32 : 64));
    // (depth: bigScale stretches a gate WALL_T * .6 / .7 across the line, so D / that = exactly the wall's thickness)
    // (owner 2026-11-18: the gatehouse sat oddly in its wall. Its towers narrow above their foot, so at their full width
    //  of three tiles they stood a little apart from the walls: it is drawn a bit wider, the towers' sides running into
    //  the wall ends, and a bit deeper, the towers standing proud of the wall faces like a real gatehouse)
    // (the Bronze Age gate keeps its first fit: the owner liked it as it was)
    const k = wallEra(era) >= 2 ? 1 : 0;   // (the fit of the file it is drawn from, see glb-models.js PALISADE)
    addGlbPiece(c.body, 'gatehouse', era, color, (gL && gR) ? (k ? 3.22 : 3.02) : (k ? 1.1 : 1.02), 1.5, (k ? 1.2 : 1) * D / (WALL_T * .6 / .7), 0, 0, alongZ ? PI / 2 : 0);
    return;
  }
  const m0 = c.mask & 15; let m = m0; if (!m) m = 10; else if (m === 1 || m === 4) m = 5; else if (m === 2 || m === 8) m = 10;
  const straight = m === 5 || m === 10, post = !straight || (m0 && !(m0 & (m0 - 1)));
  // (pieces overlap their neighbours a little: the models' ends are not perfectly flat, so butted pieces left slits)
  if (!post) { addGlbPiece(c.body, 'wallseg', era, color, 1.08, H, D, 0, 0, m === 5 ? PI / 2 : 0); return; }
  for (let i = 0; i < 4; i++) {
    if (!(m & (1 << i))) continue; const d = WDIR[i];
    addGlbPiece(c.body, 'wallseg', era, color, .58, H, D, d[0] * .25, d[1] * .25, d[0] ? 0 : PI / 2);
  }
  const P = Math.min(.98, .74 * WALL_T);
  addGlbPiece(c.body, 'wallpost', era, color, P, H + .3, P, 0, 0, 0);
}
// a generated tower: scaled evenly to the Bronze Age tower's height (owner 2026-11-17: the Middle and Gunpowder Age
// towers came out huge; a squat model is still stretched up to it), with a wall piece from its foot to the edge of
// its plot toward every linked wall (owner: a tower next to a wall stood apart from it). False if a piece is missing.
const TOWER_FIT = { 1: 1, 4: 1 };   // (owner 2026-11-20: a model fills its plot, no more)
const TOWER_GROW = 1.85;   // (owner 2026-11-25: see glbTower)
const TOWER_WIDE = 2.0;   // the wide-footed Bronze / Industrial models: width only
function glbTower(c, era, size, color, H) {
  // (.62: about the Bronze Age tower's girth. The Bronze and Industrial models have a wide foot and a shaft under half
  // their width, so they came out toothpick-thin (owner 2026-11-17): they fill the plot instead, squashed to the height)
  // (owner 2026-11-25: towers looked small) every other building grew about 1.4x after 0.9.0 (town center 6 -> 9,
  // barracks 5 -> 7) but the tower kept its 3x3 plot, which walls meet in the middle. The plot stays; the model is drawn
  // 1.4x wider and taller over it
  const T = TOWER_FIT[wallEra(era)], K = TOWER_GROW;
  if (T) addGlbBuilding(c.body, 'tower', era, size * TOWER_WIDE, color, T, H * K, 'exact');   // (owner 2026-11-25: the Bronze and Industrial shafts as wide as the Middle / Gunpowder ones, same height)
  else addGlbBuilding(c.body, 'tower', era, size * K, color, .62, H * K, true);
  const m = c.mask & 15, u = c.mask & 16 ? 1 / 3 : 1;   // u = one tile in tower units (a 3x3 tower is drawn at 3x)
  let ok = true;
  for (let i = 0; i < 4; i++) {
    if (!(m & (1 << i))) continue; const d = WDIR[i], a0 = .16, a1 = .5 + .02 * u, L = a1 - a0, ca = (a0 + a1) / 2;
    ok = addGlbPiece(c.body, 'wallseg', era, color, L, .95 * WALL_H * u, .6 * WALL_T * u, d[0] * ca, d[1] * ca, d[0] ? 0 : PI / 2) && ok;
  }
  return ok;
}
// generated building models fill their footprint exactly (owner 2026-11-20: the foundation, the selection square and
// the building must match). The models keep the size they had on 2026-11-17 (drawn 1.44x the old footprints, the
// stable 2.16x): the footprints grew to them instead (BUILDING_SIZES, src/data.js), the bank's smaller look is its 5x5.
const glbFit = () => 1;
// height of the procedural 3x3 Bronze Age tower (without its banner), measured once (glb towers take this height)
let TOWER_H1 = 0;
function towerH1() {
  if (!TOWER_H1) {
    const r = makeBuilding('tower', (BUILDINGS.tower && BUILDINGS.tower.baseSize) || 1, 1, 0xffffff, 16, 0, true);
    TOWER_H1 = r.userData.towerH || 2;
    disposeBaked(r);
  }
  return TOWER_H1;
}
// the dock model pushed out along its water side (owner 2026-11-25: on a pond edge and on an open coast alike the
// pier has to stand over the water): stepped out until the tile under the pier tip is water, but never so far that the
// back of the hut leaves the land by more than about a tile
function dockPush(map, e, U, size, k = 1) {
  // (by the ground height, not the tile type: shallow water down to about -1 still reads as beach on screen)
  const h = (x, z) => { try { return map.heightAt(x, z); } catch (err) { return 0; } };
  // (a pond is shallow all over: then the first shallower depth any side reaches)
  let deep = -1;
  const wet = (x, z) => h(x, z) < deep, dry = (x, z) => h(x, z) > 0;
  let half = size * 1.15 * SEA_K / 2;
  // for one side: the push (in tenths of the size, up to 8) that puts the pier tip over water with the hut's back still
  // on land (-1: none does)
  const need = (ry) => {
    const dx = Math.sin(ry), dz = Math.cos(ry);
    for (let k = 0; k <= 8; k++) {
      const o = size * .1 * k;
      if (k > 0 && !dry(e.x - dx * (half - o - 1), e.z - dz * (half - o - 1))) return -1;   // the hut would float out
      if (wet(e.x + dx * (half - .1 + o), e.z + dz * (half - .1 + o))) return k;
    }
    return -1;
  };
  // the mask's side first; another side only when it needs a shorter push (the pier toward the nearest open water)
  // (SEA_K, owner 2026-11-25: 3x bigger) on a small pond the big model's pier reached over to the far bank and
  // covered the whole pond: there it is drawn smaller, the first size (SEA_K, halfway, 1x) whose pier finds water
  let ry = U.dockRy, best = -1, sk = SEA_K;
  for (const k0 of [SEA_K, (SEA_K + 1) / 2, 1]) {
    sk = k0; half = size * 1.15 * k0 / 2;
    for (const d of [-1, -.5, -.3, -.15]) {
      deep = d; ry = U.dockRy; best = need(ry);
      for (const r of [Math.PI, Math.PI / 2, 0, -Math.PI / 2]) {
        if (r === U.dockRy) continue;
        const k = need(r);
        if (k >= 0 && (best < 0 || k < best)) { best = k; ry = r; }
      }
      if (best >= 0) break;
    }
    if (best >= 0) break;
  }
  if (best < 0) { ry = U.dockRy; sk = SEA_K; }
  if (sk !== SEA_K) U.dockM.scale.multiplyScalar(sk / SEA_K);
  const off = size * .1 * Math.max(0, best) / (k || 1);
  U.dockM.rotation.y = ry;
  U.dockM.position.x += Math.sin(ry) * off; U.dockM.position.z += Math.cos(ry) * off;
}
// the horses of the later ages' stables (their models had still ones carved in): where they stand in the file, x / z in its
// units, heading, size, coat; in the pen they graze, in the stalls they look out over the bar
const STABLE_HORSES = (() => {
  const PI2 = PI / 2, bay = 0x7d4c2b, dun = 0xc9a06a, dark = 0x3b2a20, grey = 0xb9b2a6;
  const a = [[.42, .62, .2, .82, dun], [.66, .06, PI + .35, .8, bay]];
  return { 1: a, 2: a, 3: [[-.02, -.56, -PI2, .74, dark, 1], [.42, .64, .2, .82, dun], [.66, .12, PI + .35, .8, bay]],
    4: [[-.99, -.5, -PI2 - .12, .76, bay, 1], [-.36, -.5, -PI2 + .1, .76, grey, 1], [.36, -.5, -PI2 - .08, .76, dark, 1], [.99, -.5, -PI2 + .12, .76, bay, 1], [-.62, .6, -.22, .86, dun], [.5, .68, PI + .42, .82, grey]] };
})();
function stableHorses(era, size) {
  const live = new THREE.Group(), k = size / 3; live.userData.herd = [];
  for (const [x, z, a, s, coat, stall] of STABLE_HORSES[era] || []) {
    const h = new THREE.Group(), P = {}, q = s * .78 * k; live.add(h);
    makeHorseSculpt(h, mat(coat, .88), mat(coat === 0xb9b2a6 ? 0x5a544c : 0x1e1510, .9), mat(0x2a2420, .7), P, q);
    h.position.set(x * k, 0, z * k); h.rotation.y = a + PI / 2;
    h.userData = { P, coat, k: q, stay: true, stall: !!stall, ph: 0 };
    live.userData.herd.push(h);
  }
  return live;
}
export function makeBuilding(type, size, age, color, mask, seed, noGlb) {
  const root = new THREE.Group();
  const era = Math.max(0, Math.min(4, age | 0));
  const t = era <= 1 ? 0 : era - 1;
  const body = new THREE.Group(), roof = new THREE.Group(), slab = new THREE.Group(), scaf = new THREE.Group();
  root.add(slab, body, roof, scaf);
  const c = { type, body, roof, slab, P: PAL[era], t, era, s: size, cm: ((m) => (m.userData.team = true, m))(mat(color, .8, 0)), chim: [], spin: null, mask: mask | 0, seed: seed | 0 };
  const U = root.userData;
  if (type === 'farm' && size >= 9) {
    // the big farm: 3x3 cells, a granary in the middle, 8 plots around it (ring order = sim FARM_CELLS)
    const P = size / 3;
    // everything sits almost flush with the ground: worn dirt paths between the plots, no raised blocks
    bx(slab, FM.path, size * .985, .7, size * .985, 0, -.685, 0);                       // trodden paths (top +.015)
    bx(slab, FM.yard, P * .9, .7, P * .9, 0, -.675, 0);                                 // yard round the granary (top +.025)
    const furs = [], fur = new THREE.Group(); root.add(fur);
    FARM_CELLS_R.forEach(([cx, cz], i) => {
      const ox = (cx - 1) * P, oz = (cz - 1) * P, w = P * PLOT_W;   // (owner 2026-11-17: narrow paths, a field not a garden)
      bx(slab, FM.bank, w + .06, .7, w + .06, ox, -.678, oz);                            // grassy bank round the plot
      bx(slab, FM.soil, w, .7, w, ox, -.675, oz);                                        // tilled soil (top +.025)
      const g = new THREE.Group(); fur.add(g);
      for (let r = 0; r < FROWS; r++) bx(g, FM.ridge, w / FROWS * .55, .035, w * .94, ox - w / 2 + (r + .5) * w / FROWS, .01, oz);   // ridges the crops grow on
      bake(g); furs.push(g);
    });
    // low fence along the outside, a gap in the middle of every side
    for (const s of [-1, 1]) for (const along of [0, 1]) {
      for (const seg of [-1, 1]) {
        const a0 = seg * size * .25, x = along ? a0 : s * size * .495, z = along ? s * size * .495 : a0;
        bx(slab, MT.wood, along ? size * .4 : .05, .04, along ? .05 : size * .4, x, .3, z);
        bx(slab, MT.wood, along ? size * .4 : .05, .04, along ? .05 : size * .4, x, .16, z);
        for (const e of [-1, 0, 1]) cy(slab, MT.dwood, .045, .38, along ? a0 + e * size * .2 : x, 0, along ? z : a0 + e * size * .2);
      }
    }
    // the granary with sacks and barrels by its doors
    // the farm's middle building is the mill (owner 2026-11-14: the mill's upgrades live here; its look too):
    // the same model the mill building has in this era, sails/wheel turning, with sacks and a hay bale by it
    const ownMill = !noGlb && hasOwnT('farmmill', era) && addGlbOwn(c.body, 'farmmill', era, color);   // (the granary of its age, its sacks and tools on the model)
    if (ownMill) U.glb = true;
    else if (!noGlb && hasGlb('farmmill', era)) { addGlbBuilding(c.body, 'farmmill', era, P * .82 * 1.5, color); U.glb = true; }   // (owner 2026-11-20: the mill keeps its big 2026-11-17 look)   // (generated granary / mill, glb-models.js)
    else BUILD.mill(c);
    if (!ownMill) bx(c.body, MT.hay, .5, .28, .5, 1.35, 0, -1.35); if (!ownMill) { bx(c.body, MT.canvas, .26, .2, .2, -1.4, 0, 1.3); bx(c.body, MT.canvas, .22, .18, .2, -1.15, 0, 1.45); }
    const crops = new THREE.InstancedMesh(TUFT, CROP_MAT, FARM_CELLS_R.length * FROWS * FPER);
    crops.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .4, 0), size * .75 + 1);
    crops.castShadow = true; crops.receiveShadow = true; crops.frustumCulled = true; crops.count = 0;
    root.add(crops);
    U.fur = fur; U.furs = furs; U.crops = crops; U.plotted = true; U.plotSize = P;
  } else if (type === 'farm') {
    bx(slab, MT.soil, size * .96, .7, size * .96, 0, -.62, 0);
    for (let i = 0; i < 4; i++) cy(slab, MT.dwood, .04, .3, (i & 1 ? 1 : -1) * size * .47, .05, (i & 2 ? 1 : -1) * size * .47);
    for (let i = 0; i < 2; i++) { bx(slab, MT.wood, size * .94, .03, .03, 0, .25, (i ? 1 : -1) * size * .47); }
    bx(slab, c.cm, .12, .1, .02, -size * .47, .36, size * .47);
    const fur = new THREE.Group(); root.add(fur);
    for (let i = 0; i < 6; i++) bx(fur, MT.soil2, .2, .06, size * .86, -size * .43 + .22 + i * (size * .86 - .44) / 5, .08, 0);
    bake(fur);
    const crops = new THREE.InstancedMesh(G.box, MT.sprout, 72);
    crops.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .4, 0), size * .75 + 1);
    crops.castShadow = true; crops.receiveShadow = true; crops.frustumCulled = true; crops.count = 0;
    root.add(crops);
    U.fur = fur; U.crops = crops;
  } else {
    if (type === 'wall' || type === 'gate') { const pal = type === 'wall' && !!wallStyle(c).pal, k = pal ? .14 : .8; bx(slab, pal ? MT.dwood : c.P.base, size * k, .7, size * k, 0, -.66, 0); } // arms carry their own footing: keep the slab hidden under the core (a palisade's log row is thin)
    else if (type === 'tower' && wallStyle(c).pal) bx(slab, MT.dwood, size * .14, .7, size * .14, 0, -.66, 0);   // a watchtower stands on its legs (no stone plate)
    else if (DEPTH_ON) {
      // (2026-12-14, painted-in light) the plate as before (top +.06) with a lower, darker rim round it (top +.035,
      // the same outer edge): the step catches the light and the yard stops reading as one flat sheet
      bx(slab, c.P.base, size * .86, .7, size * .86, 0, -.64, 0).userData.sh = -.03;
      bx(slab, c.P.base, size * .94, .7, size * .94, 0, -.665, 0).userData.sh = .16;
    } else bx(slab, c.P.base, size * .94, .7, size * .94, 0, -.64, 0);
    // (a building drawn from a generated model below skips the procedural one: it was built and thrown away)
    const glbNext = !noGlb && !SEA_BUILD[type] && hasGlb((type === 'wall' || type === 'gate') ? glbKey(type) : type, era);
    if (!glbNext) try { if (SEA_BUILD[type]) { SEA_BUILD[type](c); if (c.noSlab) slab.clear(); } else (BUILD[type] || BUILD.house)(c); if (c.live) { root.add(c.live); U.live = c.live; } }
    catch (err) {
      console.warn('[entities] building model failed:', type, era, err);
      body.clear(); roof.clear(); c.chim.length = 0; c.spin = null;
      bx(body, c.P.wall, size * .8, .8, size * .8, 0, 0, 0); py(roof, c.P.roof, size * .9, .5, size * .9, 0, .8, 0);
      bx(body, c.cm, .3, .2, .03, 0, .5, size * .4 + .01);
    }
    // (stone walls) a stone wall / gate takes the height its palisade file had: its pieces are squashed upward (the
    // groups' own y scale is the construction rise, see update)
    if (!glbNext && STONE_WALLS && (type === 'wall' || type === 'gate') && !wallStyle(c).pal) {
      const k = type === 'wall' ? KW : KG;
      for (const g of [body, roof]) for (const o of g.children) { o.position.y *= k; o.scale.y *= k; }
    }

    // walls and gates from generated pieces (glb-models.js), laid out like the procedural ones: a straight run is one
    // wall piece, a corner / junction / end a small tower with a half piece toward every linked neighbour; a 3-wide
    // gate is one gatehouse drawn by its middle piece (the two end pieces stay empty, a lone gate gets a short one)
    if (!noGlb && (type === 'wall' || type === 'gate') && hasGlb(glbKey(type), era)) {
      body.clear(); roof.clear(); c.chim.length = 0; c.spin = null;
      if (hasOwnT(glbKey(type), era)) { slab.clear(); ownWall(c, type, era, color); U.ownW = true; }
      else glbWall(c, type, era, color);
      U.glb = true;
    }
    // the dock's generated model (glb-models.js, sea set), its pier turned to the water like the procedural one
    if (type === 'dock' && !noGlb) {
      const ownDock = hasOwnT('dock', era) && hasGlb('dock', era);
      if (!ownDock) try { loadSea(); } catch (err) { /* procedural dock */ }
      if (ownDock || hasSea(dockFile(era))) {
        body.clear(); roof.clear(); slab.clear(); c.chim.length = 0; c.spin = null;
        let d = 2; for (let i = 0; i < 4; i++) if ((mask & 15) === 1 << i) d = i;
        const ry = [Math.PI, Math.PI / 2, 0, -Math.PI / 2][d];
        let dm = null;
        if (ownDock) { addGlbOwn(body, 'dock', era, color, 0, 0, ry, -.35); dm = body.children[body.children.length - 1]; }   // (as long as the earlier model, its pier along +z too)
        else dm = addSeaModel(body, dockFile(era), color, size * 1.15 * SEA_K, -.35, ry);
        // (owner 2026-11-25: "biraz daha suya doğru") the model is pushed out over the water side
        // (owner 2026-11-25, open sea: a dock mostly on water floated out) how far depends on the land in its footprint,
        // set by EntityView (dockPush) once the map is known; U.dockM / U.dockRy carry the mesh and its turn
        if (dm) { U.dockM = dm; U.dockRy = ry; }
        U.glb = true;
      }
    }
    // a generated 3D model for this type and era (glb-models.js): it replaces the procedural body, roof and pad
    // (the model stands on its own grass base); chimney smoke and spinning parts belong to the old model
    else if (!noGlb && hasGlb(type, era)) {
      // towers keep the procedural tower's height in every age (owner 2026-11-17: the models came out short):
      // the model is stretched upward to it
      // (owner 2026-11-17: the Bronze Age tower's height is right; the later procedural towers grow too tall, so every
      // age's tower model takes the Bronze Age one's height)
      const tall = type === 'tower' ? towerH1() : 0;
      body.clear(); roof.clear(); slab.clear(); c.chim.length = 0; c.spin = null;
      if (type === 'tower' && hasOwnT('tower', era)) { ownTower(c, era, color); U.glb = true; }
      else if (type === 'tower') U.glb = glbTower(c, era, size, color, tall);
      else { addGlbBuilding(body, type, era, size, color, glbFit(type), tall); U.glb = true; const ch = glbChimneys(type, era, size, glbFit(type)); if (ch) c.chim.push(...ch); if (type === 'stable') { U.live = stableHorses(era, size); root.add(U.live); } }
      if (type === 'factory' && FX_ON) mk(lavaOwnGeo(), body, LAVA, 1, 1, 1, 0, 0, 0);
    }
    const hs = size * .46;
    if (type === 'wall') { wallScaf(c, scaf); U.wallScaf = true; }
    else if (type === 'pasture') { // light site: low corner stakes and a marking string, no tall scaffold
      for (let i = 0; i < 4; i++) cy(scaf, MT.lwood, .03, .35, (i & 1 ? 1 : -1) * hs, 0, (i & 2 ? 1 : -1) * hs);
      for (const sg of [-1, 1]) { bx(scaf, MT.lwood, size * .92, .015, .015, 0, .28, sg * hs); bx(scaf, MT.lwood, .015, .015, size * .92, sg * hs, .28, 0); }
    } else {
      for (let i = 0; i < 4; i++) {
        cy(scaf, MT.lwood, .03, 1.5, (i & 1 ? 1 : -1) * hs, 0, (i & 2 ? 1 : -1) * hs);
      }
      bx(scaf, MT.lwood, size * .92, .03, .03, 0, .7, hs); bx(scaf, MT.lwood, size * .92, .03, .03, 0, 1.2, -hs);
      bx(scaf, MT.lwood, .03, .03, size * .92, hs, .9, 0); bx(scaf, MT.lwood, .03, .03, size * .92, -hs, 1.3, 0);
    }
    bake(scaf);
  }
  // walls and gates stand 3x taller (bigScale). Baked into the geometry, so animations that set the
  // group scales (construction rise, finish bounce) are unaffected.
  const big = bigScale(type, mask);
  if (big) for (const g of U.ownW ? [scaf] : [body, roof, scaf]) g.scale.set(big[0], big[1], big[2]);   // (own wall models stand at their real height)
  // (painted-in light, see shadeGeo; the building's height from its parts before they are merged)
  let SH = null;
  if (DEPTH_ON) { const hb = new THREE.Box3().setFromObject(body).union(new THREE.Box3().setFromObject(roof)); SH = { H: hb.isEmpty() ? 1 : hb.max.y, seed: (seed | 0) + size * 7 + era * 131, size, noOrg: type === 'wall' || type === 'gate' }; }   // (walls and gates join their neighbours: no wave, it would open the joins)
  bake(slab, SH && Object.assign({}, SH, { slab: true })); bake(body, SH); bake(roof, SH); if (big) bake(scaf);   // (scaffold too: it rises with the wall)
  if (big) for (const g of [body, roof, scaf]) g.scale.set(1, 1, 1);
  U.slab = slab; U.body = body; U.roof = roof; U.scaf = scaf; U.chim = c.chim; U.spin = null; U.towerH = c.towerH || 0;
  if (c.spin) {
    try {
      const sg = c.spin.g; bake(sg);
      sg.position.set(c.spin.x, c.spin.y, c.spin.z); root.add(sg);
      U.spin = sg; U.spinAxis = c.spin.axis; U.spinSpeed = c.spin.speed;
    } catch (err) { U.spin = null; }
  }
  return root;
}

// ---------- resources ----------
// Stone and gold deposits (owner 2026-11-14: they read as scattered pebbles): every tile is a chunky clump of
// faceted boulders, so a compact group of tiles reads as one mine. Gold: dark ore rock with veins of bright gold
// nuggets that glint now and then. Cheap: a few variants per type are built once and shared (one vertex-coloured
// rock mesh + one gold mesh per tile, never disposed per entity).
const MINE_VARIANTS = 4;
const MINE_T = { value: 0 };   // glint clock (EntityView.update)
const MINE_ROCK = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .93, metalness: 0, flatShading: true });
texturize(MINE_ROCK, 'rock', { scale: 1.1, str: .38, mot: .3, bump: .15 });   // (stone and gold heaps; no-op with ?doku=0)
const MINE_GOLD = (() => {
  const m = new THREE.MeshStandardMaterial({ color: 0xffc634, roughness: .3, metalness: .75, emissive: 0x7a5208, emissiveIntensity: .55, flatShading: true });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uMineT = MINE_T;
    sh.vertexShader = 'varying vec3 vMineW;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvMineW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    // a short bright glint per nugget, each at its own moment (phase from the world position)
    sh.fragmentShader = 'uniform float uMineT;\nvarying vec3 vMineW;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\nfloat gl1 = pow(max(sin(uMineT * 1.7 + dot(floor(vMineW * 6.0), vec3(1.31, 2.17, 0.73))), 0.0), 40.0);\ntotalEmissiveRadiance += vec3(1.0, 0.86, 0.45) * gl1 * 1.6;');
  };
  m.customProgramCacheKey = () => 'otuken_mine_gold';
  return m;
})();
// bor (2026-12-13): white-blue crystals that glow faintly
const MINE_BOR = new THREE.MeshStandardMaterial({ color: 0xdff6ff, roughness: .2, metalness: .1, emissive: 0x3fb6d8, emissiveIntensity: .45, flatShading: true });
const MINE_GEO = new Map();
function mineGeo(type, variant) {
  const key = type + variant;
  let r = MINE_GEO.get(key);
  if (r) return r;
  let s = (variant * 7919 + (type === 'gold' ? 104729 : type === 'bor' ? 77711 : 31337)) % 233280;
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  const gold = type === 'gold', bor = type === 'bor';
  const rock = [], ore = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color();
  const tones = gold ? [0x766a5a, 0x655b4e, 0x857660, 0x5a5146] : bor ? [0xa89c88, 0x968a78, 0xb6ab96, 0x857a6a] : [0x9a9a95, 0x84868a, 0xaba9a1, 0x75777b];
  // one boulder: a faceted dodecahedron, each face its own shade (light from above, darker underneath)
  const stone = (sx, sy, sz, x, y, z, tone) => {
    const g = G.rock.index ? G.rock.toNonIndexed() : G.rock.clone();
    e.set(rnd() * 3, rnd() * 6.28, rnd() * 3); q.setFromEuler(e);
    m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx, sy, sz)); g.applyMatrix4(m);
    g.computeVertexNormals();
    const n = g.attributes.normal.array, cnt = g.attributes.position.count, col = new Float32Array(cnt * 3);
    for (let f = 0; f < cnt; f += 3) {
      c.setHex(tones[tone]);
      const k = .82 + rnd() * .2 + n[f * 3 + 1] * .1;
      for (let v = 0; v < 3; v++) { col[(f + v) * 3] = c.r * k; col[(f + v) * 3 + 1] = c.g * k; col[(f + v) * 3 + 2] = c.b * k; }
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.deleteAttribute('uv');
    rock.push(g);
  };
  const nugget = (r, x, y, z) => {
    const g = G.rock.index ? G.rock.toNonIndexed() : G.rock.clone();
    e.set(rnd() * 3, rnd() * 3, rnd() * 3); q.setFromEuler(e);
    m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(r * 2, r * 1.6, r * 2)); g.applyMatrix4(m);
    g.deleteAttribute('uv');
    ore.push(g);
  };
  // the main boulder fills most of the tile; two or three more around it; rubble at the foot
  const bw = .92 + rnd() * .18, bh = .62 + rnd() * .22, bd = .82 + rnd() * .16;
  stone(bw, bh, bd, (rnd() - .5) * .1, bh * .3, (rnd() - .5) * .1, 0);
  const side = 2 + (rnd() < .5 ? 1 : 0), a0 = rnd() * 6.28;
  const sides = [];
  for (let i = 0; i < side; i++) {
    const a = a0 + i * 6.28 / side + (rnd() - .5) * .6, d = .36 + rnd() * .1, w = .42 + rnd() * .2, h = .34 + rnd() * .22;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    stone(w, h, w * (.8 + rnd() * .3), x, h * .28, z, 1 + (i % 3));
    sides.push([x, h, z, w]);
  }
  for (let i = 0; i < 4; i++) { const a = rnd() * 6.28, d = .42 + rnd() * .1, r = .12 + rnd() * .08; stone(r * 1.3, r, r * 1.2, Math.cos(a) * d, r * .25, Math.sin(a) * d, (i + 1) & 3); }
  if (!gold && !bor && variant % 2 === 0) {   // a quarry: a couple of cut blocks next to the rock
    const a = a0 + 3.14 / side, x = Math.cos(a) * .4, z = Math.sin(a) * .4;
    const blk = (w, h, d, bx, by, bz, ry) => {
      const g = G.box.toNonIndexed(); q.setFromEuler(e.set(0, ry, 0));
      m.compose(new THREE.Vector3(bx, by, bz), q, new THREE.Vector3(w, h, d)); g.applyMatrix4(m);
      const cnt = g.attributes.position.count, col = new Float32Array(cnt * 3), n = g.attributes.normal.array;
      for (let v = 0; v < cnt; v++) { c.setHex(0xc9c2b2); const k = .86 + n[v * 3 + 1] * .12; col[v * 3] = c.r * k; col[v * 3 + 1] = c.g * k; col[v * 3 + 2] = c.b * k; }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.deleteAttribute('uv'); rock.push(g);
    };
    blk(.22, .16, .16, x, 0, z, a); blk(.2, .14, .15, x + .05, .16, z - .02, a + .4);
  }
  if (gold) {
    // veins: rows of nuggets running over the boulder's upper surface (an arc on its ellipsoid), plus a few
    // set in the side rocks and lying at the foot
    const veins = 2 + (rnd() < .5 ? 1 : 0);
    for (let v = 0; v < veins; v++) {
      const az = rnd() * 6.28, tilt = (rnd() - .5) * 1.2, steps = 6 + ((rnd() * 3) | 0);
      for (let i = 0; i < steps; i++) {
        const t = (i / (steps - 1) - .5) * 2.0, th = .35 + Math.abs(t) * .75, ph = az + t * .9 + tilt * t * t;
        const x = Math.cos(ph) * Math.sin(th) * bw * .47, z = Math.sin(ph) * Math.sin(th) * bd * .47, y = bh * .3 + Math.cos(th) * bh * .47;
        nugget(.045 + rnd() * .035, x, y, z);
      }
    }
    for (const [x, h, z, w] of sides) { nugget(.05 + rnd() * .03, x, h * .28 + h * .4, z); nugget(.04 + rnd() * .02, x + w * .25, h * .28 + h * .25, z + w * .1); }
    for (let i = 0; i < 4; i++) { const a = rnd() * 6.28, d = .38 + rnd() * .14; nugget(.04 + rnd() * .03, Math.cos(a) * d, .03, Math.sin(a) * d); }
  }
  if (bor) {
    // crystal clusters: long six-pointed prisms (stretched octahedra) leaning out of the top and the side rocks
    const crystal = (r, len, x, y, z) => {
      const g = new THREE.OctahedronGeometry(1, 0);
      e.set((rnd() - .5) * .9, rnd() * 6.28, (rnd() - .5) * .9); q.setFromEuler(e);
      m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(r, len, r)); g.applyMatrix4(m);
      g.deleteAttribute('uv'); ore.push(g);
    };
    const spots = [[0, bh * .72, 0]].concat(sides.map(([x, h, z]) => [x, h * .6, z]));
    for (const [x, y, z] of spots) { const n = 3 + ((rnd() * 3) | 0); for (let i = 0; i < n; i++) crystal(.05 + rnd() * .03, .16 + rnd() * .14, x + (rnd() - .5) * .22, y, z + (rnd() - .5) * .22); }
  }
  r = { rock: mergeGeometries(rock, false), ore: ore.length ? mergeGeometries(ore, false) : null };
  for (const g of rock) g.dispose(); for (const g of ore) g.dispose();
  if (r.ore) r.ore.computeVertexNormals();
  MINE_GEO.set(key, r);
  return r;
}
function makeMine(e, g) {
  const v = mineGeo(e.type, ((e.variant | 0) + e.id) % MINE_VARIANTS);
  const a = new THREE.Mesh(v.rock, MINE_ROCK); a.castShadow = true; a.receiveShadow = true; g.add(a);
  if (v.ore) { const b = new THREE.Mesh(v.ore, e.type === 'bor' ? MINE_BOR : MINE_GOLD); b.castShadow = false; b.receiveShadow = true; g.add(b); }
}

function makeResource(e) {
  const root = new THREE.Group(), g = new THREE.Group(); root.add(g);
  let s = (e.id * 9301 + 49297) % 233280;
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  if (e.type === 'fish') { try { return makeFish(e); } catch (err) { /* fall through to a plain marker */ } }
  if (e.type === 'stone' || e.type === 'gold' || e.type === 'bor') {
    try { makeMine(e, g); root.userData.g = g; return root; }   // (shared geometry: not baked, not disposed)
    catch (err) { g.clear(); for (let i = 0; i < 3; i++) mk(G.rock, g, MT.stone, .7, .5, .6, (i - 1) * .3, .15, 0); }
  } else if (e.type === 'berries') {
    for (let i = 0; i < 4; i++) { const a = i * 1.57 + rnd(); sp(g, i % 2 ? MT.green : MT.dgreen, .26 + rnd() * .08, Math.cos(a) * .17, .22 + rnd() * .1, Math.sin(a) * .17); }
    for (let i = 0; i < 12; i++) { const a = rnd() * 6.28, d = .2 + rnd() * .22; sp(g, MT.berry, .04, Math.cos(a) * d, .25 + rnd() * .25, Math.sin(a) * d); }
  }
  bake(g);
  root.userData.g = g;
  return root;
}

// ---------- units ----------
const KIT = {
  villager: { villager: 1 },
  // (owner 2026-12-16) specialist villagers: the plain villager with the gear of the one job, readable from the camera
  oduncu: { villager: 1, spec: 'wood' },    // a big axe across the back, a red sash
  madenci: { villager: 1, spec: 'mine' },   // a pick across the back, a leather apron
  spearman: { weapon: 'spear', shield: 1, helm: 'cap' },
  swordsman: { weapon: 'sword', shield: 1, helm: 'bronze' },
  archer: { weapon: 'bow', helm: 'hood' },
  // (friends' notes 2026-12-14: "karakterler arası farklılıklar") each unit its own gear, readable from the RTS camera
  heavyinf: { weapon: 'axe', helm: 'band' },   // Serdengeçti: two-handed axe, no shield, a red headband and a feather
  crossbow: { weapon: 'xbow', helm: 'steel' },
  longbow: { weapon: 'longbow', helm: 'hood', legs: 0x3d5a2e },   // Tirendaz: a bow as tall as himself
  sharpshooter: { weapon: 'bow', helm: 'veil', falcon: 1, legs: 0x4a5236 },   // Çakır Göz: veiled, a falcon on the shoulder
  bayonet: { weapon: 'pike', shield: 'tower', helm: 'sivri', legs: 0x22324f },   // Kargı Başı: long pike, tall shield
  guardsman: { armor: 1, weapon: 'mace', shield: 1, helm: 'bostanci', legs: 0x5a1f1f, big: 1.1 },   // Bostancı: tall red cap, gürz
  // (2026-12-13, Turkish names) the Yeniçeri wears the white börk, the Mehmetçik the fur kalpak, the Serdengeçti,
  // Sipahi and Silahtar the pointed turbaned helmet (sivri miğfer) from the Middle Ages on (see makeHuman's head styles)
  musketeer: { kaftan: 1, weapon: 'bow', helm: 'bork' },
  rifleman: { weapon: 'bow', helm: 'wolf', legs: 0x2f3540 },   // Gökbörü Okçusu: a wolf-pelt hood
  lightcav: { cav: 1, weapon: 'spear', helm: 'cap', pennant: 1, coat: 0x8a5a35 },   // Akıncı: light, a pennant on the lance
  knight: { cav: 1, armor: 1, weapon: 'spear', shield: 1, helm: 'sivri', plume: 1, coat: 0x54453a, barding: 1 },
  cuirassier: { cav: 1, armor: 1, weapon: 'sword', helm: 'sivri', coat: 0x2a2420, barding: 1, tug: 1 },   // Kapıkulu: armoured horse, a horse-tail tuğ
  healer: { healer: 1 },
  // (owner 2026-12-14) the temple's shaman warriors and the melee / mounted Yeniçeri
  karakam: { robe: 1, weapon: 'staff', helm: 'kamcap', fringe: 1, legs: 0x2b2a30 },   // Kara Kam: a fringed shaman cap over the eyes, a staff with a spirit fire
  baksi: { robe: 1, weapon: 'drum', helm: 'kamcap', legs: 0x5a3a22 },   // Baksı: a big frame drum and its stick
  yeniceri: { kaftan: 1, weapon: 'sword', shield: 1, helm: 'bork', legs: 0x7a1f1a },
  atliyeniceri: { cav: 1, kaftan: 1, weapon: 'sword', helm: 'bork', coat: 0x6b4a2e },
  // Turkish myth / steppe units (2026-12-13); the Bozkurt has its own quadruped (makeBozkurt, rig 'deer')
  atliokcu: { cav: 1, weapon: 'bow', helm: 'steppe', coat: 0xc9a06a },
  // titans (2026-12-13) stand well above every soldier
  tepegoz: { tepegoz: 1, big: 2.3 },
  sahmaran: { sahmaran: 1, big: 1.8 },
  evren: { evren: 1, big: 2.5 },
  // (owner 2026-12-23) Erlik Han of the underworld, the Körmös he raises, the Levent of the dock
  erlik: { erlik: 1, big: 2.1, mounted: 1 },
  kormos: { kormos: 1 },
  levent: { weapon: 'sword', shield: 1, helm: 'band', legs: 0x2f4a5e },
};
const CARRY_M = { wood: MT.wood, food: MT.red, stone: MT.stone, gold: MT.gold, bor: MINE_BOR };

// (friends' notes 2026-12-14: "genel karakter çok benzer başka bir karakterle değişecek", every unit) Ötüken's own
// body on the same rig and the same sizes (so picking, carrying and every animation stay as they were): a round head
// with eyes, moustache and a braid, a chest narrowing to the waist over a short kaftan skirt, round limbs with
// shoulder caps, boots. The default since the owner said "Evet, uygula" (2026-12-14); ?karakter=eski shows the old one.
const NEW_BODY = !(typeof location !== 'undefined' && /[?&]karakter=eski\b/.test(location.search));
// (2026-12-22) people, horses and beasts in the dress of the new buildings: see unit-dress.js. ?birim=eski: as before
const DRESS = !(typeof location !== 'undefined' && /[?&]birim=eski\b/.test(location.search));
dressInit({ mat, mk, bx, cy, cn, sp, piv, G });
const BOOT_M = mat(0x3b2a1d, .9, 0);
const SG = { wetfelt: mat(0x6e6252, .97, 0) };   // siege gear (2026-12-14)
const UG = { robe: mat(0x3a2c26, .95, 0), fire: mat(0xff8a2a, .5, 0, 0xff5a10), red: mat(0xa3201c, .85, 0), wolf: mat(0x8d8b86, .95, 0), dark: mat(0x2b2a30, .9, 0), falcon: mat(0x7a5634, .9, 0) };   // unit gear
const BG = {
  head: new THREE.SphereGeometry(.5, 8, 6),
  sph: new THREE.SphereGeometry(.5, 6, 4),   // (shoulder caps and hands: small, so few faces)
  limb: new THREE.CylinderGeometry(.5, .5, 1, 6, 1, true).translate(0, .5, 0),   // open: its ends sit in a cap, a hand, the skirt or a boot
  boot: new THREE.CylinderGeometry(.5, .5, 1, 6).translate(0, .5, 0),
  chest: new THREE.CylinderGeometry(.5, .38, 1, 8).translate(0, .5, 0),   // wide at the shoulders, narrow at the waist
  skirt: new THREE.CylinderGeometry(.4, .5, 1, 8).translate(0, .5, 0),
};
function newBodyLegs(P, legM) {
  for (const leg of [P.legL, P.legR]) {
    mk(BG.limb, leg, legM, .1, .3, .11, 0, -.3, 0);
    mk(BG.boot, leg, BOOT_M, .115, .14, .12, 0, -.38, 0);    // boot
    bx(leg, BOOT_M, .09, .045, .07, 0, -.38, .06);           // toe
  }
}
function newBodyTorso(P, torsoM, skirtM) {
  mk(BG.chest, P.torso, torsoM, .31, .36, .19, 0, 0, 0);
  mk(BG.skirt, P.torso, skirtM, .3, .17, .21, 0, -.15, 0);   // the kaftan's skirt over the thighs
}
function newBodyHead(P, V) {
  mk(BG.head, P.head, MT.skin, .17, .185, .17, 0, .085, 0);
  bx(P.head, MT.black, .026, .022, .01, .036, .1, .083);   // eyes (the face looks to +z)
  bx(P.head, MT.black, .026, .022, .01, -.036, .1, .083);
  if (!V) bx(P.head, XM.hair, .08, .02, .012, 0, .055, .085);   // moustache
  bx(P.head, XM.hair, .04, .16, .03, 0, -.05, -.08);   // braid down the back
}
function newBodyArm(arm, armM) {
  mk(BG.sph, arm, armM, .11, .1, .11, 0, -.02, 0);   // shoulder cap
  mk(BG.limb, arm, armM, .085, .32, .085, 0, -.32, 0);
  mk(BG.sph, arm, MT.skin, .075, .075, .075, 0, -.34, 0);   // hand
}

// the specialist's own gear (KIT spec), on the villager's body
function specGear(P, spec, A) {
  const wood = A === 0 ? MT.dwood : MT.wood, blade = A === 0 ? MT.stone : A === 1 ? MT.bronze : MT.steel;
  if (spec === 'wood') {
    const ax = piv(P.torso, .0, .08, -.14); ax.rotation.z = .65;
    bx(ax, wood, .035, .56, .035, 0, 0, 0);
    bx(ax, blade, .03, .15, .16, 0, .22, .07);
    bx(P.torso, UG.red, .32, .05, .205, 0, -.05, 0);                                         // red sash
  } else if (spec === 'mine') {
    const pk = piv(P.torso, .0, .08, -.14); pk.rotation.z = -.65;
    bx(pk, wood, .035, .52, .035, 0, 0, 0);
    const hd = bx(pk, blade, .04, .04, .44, 0, .24, 0); hd.rotation.x = .12;
    bx(P.torso, MT.leather, .26, .26, .03, 0, -.07, .1);                                    // leather apron
  }
}

function makeHuman(g, color, k, P, age, type) {
  if (DRESS && !k.kormos && dressed(type, k)) return dressHuman(g, color, type, k, P, age);
  const AR = Math.max(0, Math.min(4, age | 0)), V = !!k.villager;
  if (k.healer) return makeHealer(g, color, P, AR);
  if (DRESS && k.tepegoz) return dressTepegoz(g, color, P, AR);
  if (DRESS && k.sahmaran) return dressSahmaran(g, color, P, AR);
  if (DRESS && k.evren) return dressEvren(g, color, P, AR);
  if (k.erlik) return dressErlik(g, color, P, AR); if (k.kormos) return dressKormos(g, color, P);
  if (k.tepegoz) return makeTepegoz(g, color, P, AR);
  if (k.sahmaran) return makeSahmaran(g, color, P, AR);
  if (k.evren) return makeEvren(g, color, P, AR);
  // (2026-12-13, Turkish myth: no gunpowder uniforms) people dress as in the Ergenekon Age (2) in the last two ages too;
  // the Turkish head styles below still follow the real age (AR)
  const A = Math.min(AR, 2);
  const cloth = mat(color, .85, 0);
  const legM = A <= 1 ? MT.skin : A === 2 ? XM.hose : mat(k.legs || (A === 4 ? 0x2f3540 : 0x5a4632), .9);
  let torsoM, armM;
  if (V) { torsoM = A === 0 ? XM.fur : (A === 1 || A === 3) ? XM.linen : A === 4 ? MT.white : cloth; armM = A <= 1 ? MT.skin : A === 3 ? XM.linen : A === 4 ? MT.white : cloth; }
  else if (A === 0) { torsoM = XM.hide; armM = MT.skin; }
  else if (A === 1) { torsoM = k.armor ? MT.bronze : cloth; armM = MT.skin; }
  else if (A === 2) { torsoM = k.armor ? MT.steel : XM.mail; armM = torsoM; }
  else if (A === 3) { torsoM = MT.steel; armM = cloth; }
  else { torsoM = k.armor ? MT.steel : cloth; armM = cloth; }
  // (2026-12-14) dress that wins over the age's armour: the shamans' dark robe, the Yeniçeri's kaftan with red sleeves
  if (k.robe) { torsoM = UG.robe; armM = UG.robe; } else if (k.kaftan) { torsoM = cloth; armM = UG.red; }
  P.legL = piv(g, .075, .38, 0); P.legR = piv(g, -.075, .38, 0);
  if (NEW_BODY) newBodyLegs(P, legM);
  else { bx(P.legL, legM, .1, .38, .11, 0, -.38, 0); bx(P.legR, legM, .1, .38, .11, 0, -.38, 0); }
  if (NEW_BODY) { /* (boots) */ } else if (A >= 3) { bx(P.legL, MT.black, .11, .14, .12, 0, -.38, 0); bx(P.legR, MT.black, .11, .14, .12, 0, -.38, 0); }
  else if (A === 0) { bx(P.legL, XM.fur, .11, .08, .12, 0, -.38, 0); bx(P.legR, XM.fur, .11, .08, .12, 0, -.38, 0); }
  P.torso = piv(g, 0, .38, 0);
  if (NEW_BODY) newBodyTorso(P, torsoM, torsoM === MT.steel || torsoM === MT.bronze || torsoM === XM.mail || torsoM === UG.robe ? cloth : torsoM);
  else bx(P.torso, torsoM, .3, .36, .18, 0, 0, 0);
  bx(P.torso, A === 1 && !V ? MT.bronze : MT.leather, .315, .04, .2, 0, .06, 0);   // belt (no side flush with the torso or a band)
  if (A <= 1 && !NEW_BODY) bx(P.torso, A === 0 ? (V ? XM.fur : XM.hide) : (V ? XM.linen : cloth), .32, .13, .2, 0, -.1, 0);
  // owner colour stays readable in every age
  if (A === 0) { const sh = bx(P.torso, cloth, .08, .4, .195, .13, .0, 0); sh.rotation.z = .6; }
  else if (A === 1) { if (V || k.armor) bx(P.torso, cloth, .31, .06, .195, 0, .13, 0); }
  else if (A === 2) { if (!V) bx(P.torso, cloth, .15, .3, .195, 0, .03, 0); }
  else if (A === 3) { if (V) { bx(P.torso, cloth, .22, .24, .195, 0, .03, 0); bx(P.torso, MT.white, .2, .04, .2, 0, .33, 0); } else { bx(P.torso, cloth, .33, .09, .205, 0, -.02, 0); if (k.armor) bx(P.torso, MT.gold, .04, .2, .19, 0, .12, 0); } }
  else if (V) { bx(P.torso, cloth, .1, .3, .195, .105, .03, 0); bx(P.torso, cloth, .1, .3, .195, -.105, .03, 0); bx(P.torso, cloth, .31, .3, .05, 0, .03, -.07); }
  else { const b1 = bx(P.torso, MT.white, .045, .4, .195, .13, .0, 0); b1.rotation.z = .6; bx(P.torso, MT.gold, .03, .22, .19, 0, .08, 0); bx(P.torso, MT.leather, .2, .18, .07, 0, .12, -.12); }
  P.head = piv(P.torso, 0, .37, 0);
  if (NEW_BODY) newBodyHead(P, V); else bx(P.head, MT.skin, .17, .17, .17, 0, 0, 0);
  let hs;
  if (V) hs = 'v' + A;
  else if (A === 0) hs = 'hide';
  else if (A === 1) hs = 'bronze';
  else if (A === 2) hs = k.armor ? 'great' : k.helm === 'hood' ? 'hood' : 'kettle';
  else if (A === 3) hs = k.helm === 'hat' ? 'hat' : 'morion';
  else hs = k.helm === 'kepi' ? 'kepi' : 'shako';
  // Turkish head styles (2026-12-13), each from the age its unit belongs to
  if (!V) {
    if (k.helm === 'steppe') hs = 'steppe';
    else if (k.helm === 'bork' && AR >= 3) hs = 'bork';
    else if (k.helm === 'kalpak' && AR >= 4) hs = 'kalpak';
    else if (k.helm === 'sivri' && A >= 2) hs = 'sivri';
    if (k.helm === 'band' || k.helm === 'bostanci' || k.helm === 'wolf' || k.helm === 'veil' || k.helm === 'kamcap') hs = k.helm;
    if (k.helm === 'bork') hs = 'bork';   // every Yeniçeri wears the börk, whatever the age
  }
  if (hs === 'kamcap') {   // shaman cap: dark felt, owl feathers standing up, for the Kara Kam a fringe hanging over the eyes
    cy(P.head, UG.dark, .105, .08, 0, .11, 0); cn(P.head, UG.dark, .1, .1, 0, .19, 0);
    for (const x of [-.05, 0, .05]) bx(P.head, MT.white, .022, .16, .02, x, .22, -.03).rotation.z = x * 4;
    if (k.fringe) for (const x of [-.06, -.02, .02, .06]) bx(P.head, UG.dark, .025, .07, .015, x, .05, .09);
  } else if (hs === 'band') {   // Serdengeçti: a red headband, a white feather standing up at the back
    cy(P.head, UG.red, .1, .045, 0, .11, 0); bx(P.head, MT.white, .025, .17, .03, 0, .17, -.07).rotation.x = -.35;
  } else if (hs === 'bostanci') {   // Bostancı: the tall red felt cap with a gold band
    cy(P.head, UG.red, .1, .06, 0, .12, 0); cn(P.head, UG.red, .09, .32, 0, .17, -.01); cy(P.head, MT.gold, .102, .02, 0, .16, 0);
  } else if (hs === 'wolf') {   // Gökbörü: a grey wolf pelt over the head, ears up, the snout over the brow
    mk(G.dome, P.head, UG.wolf, .21, .17, .21, 0, .1, 0); bx(P.head, UG.wolf, .07, .05, .1, 0, .17, .08);
    cn(P.head, UG.wolf, .03, .08, .05, .2, -.01); cn(P.head, UG.wolf, .03, .08, -.05, .2, -.01);
    bx(P.head, UG.wolf, .12, .2, .04, 0, -.04, -.1);   // the pelt down the back
  } else if (hs === 'veil') {   // Çakır Göz: a dark hood and a veil under the eyes
    bx(P.head, UG.dark, .19, .09, .19, 0, .12, -.01); bx(P.head, UG.dark, .19, .16, .04, 0, 0, -.09); bx(P.head, UG.dark, .17, .055, .02, 0, .03, .088);
  } else if (hs === 'steppe') {   // horse archer: a pointed felt cap in the owner's colour over a fur brim
    cy(P.head, XM.fur, .11, .06, 0, .12, 0); cn(P.head, cloth, .095, .2, 0, .17, 0);
    if (AR >= 2) sp(P.head, AR >= 3 ? MT.gold : MT.bronze, .02, 0, .37, 0);
  } else if (hs === 'bork') {   // Yeniçeri: the tall white felt börk falling back, a gold spoon-holder in front
    cy(P.head, MT.white, .1, .07, 0, .12, 0);
    bx(P.head, MT.white, .15, .3, .06, 0, .15, -.04).rotation.x = -.45;
    bx(P.head, MT.gold, .035, .1, .015, 0, .15, .1);
  } else if (hs === 'kalpak') {   // Mehmetçik: the fur kalpak with a cloth top
    cy(P.head, mat(0x4a3d30, 1), .105, .14, 0, .12, 0); cy(P.head, cloth, .085, .012, 0, .26, 0);
  } else if (hs === 'sivri') {   // pointed steel helmet wrapped in a turban, mail at the neck
    mk(G.dome, P.head, MT.steel, .2, .16, .2, 0, .11, 0); cn(P.head, MT.steel, .035, .16, 0, .17, 0);
    cy(P.head, MT.white, .107, .045, 0, .1, 0); bx(P.head, XM.mail, .19, .13, .03, 0, -.02, -.095);
    if (k.plume) bx(P.head, cloth, .03, .1, .03, 0, .31, 0);
  } else if (hs === 'v0') bx(P.head, XM.hair, .18, .05, .18, 0, .15, 0);
  else if (hs === 'v1') { bx(P.head, XM.hair, .18, .04, .18, 0, .15, 0); bx(P.head, cloth, .185, .035, .185, 0, .1, 0); }
  else if (hs === 'v2' || hs === 'hood') { bx(P.head, cloth, .19, .09, .19, 0, .12, -.01); bx(P.head, cloth, .19, .16, .04, 0, 0, -.09); }
  else if (hs === 'v3') { cy(P.head, MT.hay, .17, .02, 0, .16, 0); cy(P.head, MT.hay, .085, .07, 0, .17, 0); bx(P.head, cloth, .175, .02, .175, 0, .18, 0); }
  else if (hs === 'v4') { bx(P.head, XM.capg, .19, .045, .2, 0, .16, .01); bx(P.head, XM.capg, .14, .015, .06, 0, .16, .12); }
  else if (hs === 'hide') { bx(P.head, MT.leather, .18, .06, .18, 0, .14, 0); bx(P.head, XM.bone, .03, .08, .03, .08, .18, 0); bx(P.head, XM.bone, .03, .08, .03, -.08, .18, 0); }
  else if (hs === 'bronze') { mk(G.dome, P.head, MT.bronze, .21, .2, .21, 0, .1, 0); bx(P.head, cloth, .03, .1, .17, 0, .27, -.01); bx(P.head, MT.bronze, .03, .1, .02, 0, .03, .09); }
  else if (hs === 'kettle') { mk(G.dome, P.head, MT.steel, .2, .14, .2, 0, .12, 0); cy(P.head, MT.steel, .145, .015, 0, .115, 0); }
  else if (hs === 'great') { bx(P.head, MT.steel, .2, .22, .2, 0, -.02, 0); bx(P.head, MT.black, .14, .02, .01, 0, .1, .1); bx(P.head, MT.gold, .02, .14, .01, 0, .02, .101); if (k.plume) bx(P.head, cloth, .04, .12, .14, 0, .2, -.02); }
  else if (hs === 'morion') { mk(G.dome, P.head, MT.steel, .2, .16, .2, 0, .11, 0); bx(P.head, MT.steel, .18, .015, .32, 0, .11, 0); bx(P.head, MT.steel, .02, .05, .2, 0, .25, 0); if (k.plume) bx(P.head, cloth, .04, .12, .1, 0, .28, -.06); }
  else if (hs === 'hat') { cy(P.head, MT.black, .16, .02, 0, .16, 0); cy(P.head, MT.black, .085, .08, 0, .17, 0); bx(P.head, cloth, .03, .1, .03, .07, .2, 0); }
  else if (hs === 'kepi') { cy(P.head, cloth, .09, .08, 0, .16, 0); bx(P.head, MT.black, .12, .015, .08, 0, .16, .1); }
  else { cy(P.head, MT.black, .085, .15, 0, .16, 0); bx(P.head, MT.black, .12, .015, .07, 0, .16, .1); sp(P.head, cloth, .035, 0, .34, 0); bx(P.head, MT.gold, .05, .05, .01, 0, .2, .086); }
  P.armL = piv(P.torso, .2, .33, 0); P.armR = piv(P.torso, -.2, .33, 0);
  if (NEW_BODY) { newBodyArm(P.armL, armM); newBodyArm(P.armR, armM); }
  else { bx(P.armL, armM, .085, .32, .085, 0, -.32, 0); bx(P.armL, MT.skin, .07, .06, .07, 0, -.36, 0); bx(P.armR, armM, .085, .32, .085, 0, -.32, 0); bx(P.armR, MT.skin, .07, .06, .07, 0, -.36, 0); }
  if (!V && A === 1) { bx(P.armL, MT.bronze, .095, .08, .095, 0, -.3, 0); bx(P.armR, MT.bronze, .095, .08, .095, 0, -.3, 0); }
  if (A === 4 && !V) { bx(P.armL, MT.white, .095, .04, .095, 0, -.31, 0); bx(P.armR, MT.white, .095, .04, .095, 0, -.31, 0); }
  const w = k.weapon, wm = A === 0 ? MT.stone : A === 1 ? MT.bronze : MT.steel;
  if (w === 'spear') { cy(P.armR, MT.wood, .014, 1.2, 0, -.9, .03); cn(P.armR, wm, .03, .14, 0, -.9, .03).rotation.x = PI; if (A >= 3) bx(P.armR, cloth, .02, .08, .1, 0, -.72, .08); }
  else if (w === 'sword') { bx(P.armR, wm, A === 0 ? .04 : .025, .05, A === 0 ? .36 : .46, 0, -.36, A === 0 ? .22 : .27); bx(P.armR, A === 0 ? MT.wood : A >= 3 ? MT.gold : MT.bronze, .12, .03, .03, 0, -.35, .05); }
  else if (w === 'bow') { mk(G.bow, P.armL, MT.wood, 1.3, 1.3, 1.3, 0, -.34, 0); P.bow = 1; bx(P.torso, MT.leather, .08, .28, .06, -.06, .08, -.12); }
  else if (w === 'staff') { cy(P.armR, MT.wood, .016, 1.15, 0, -.6, .03); mk(BG.sph, P.armR, UG.fire, .11, .13, .11, 0, .6, .03); }   // Kara Kam: spirit fire on the staff
  else if (w === 'drum') { mk(G.wheel, P.armL, XM.hide, .06, .42, .42, .08, -.3, .04); mk(G.wheel, P.armL, MT.dwood, .07, .44, .44, .078, -.3, .04); cy(P.armR, MT.wood, .013, .32, 0, -.56, .06); }   // Baksı: frame drum, stick
  else if (w === 'axe') { cy(P.armR, MT.wood, .018, 1.05, 0, -.75, .03); bx(P.armR, wm, .025, .26, .22, 0, .02, .14); bx(P.armR, wm, .025, .07, .08, 0, .1, -.07); }   // two-handed axe held up, a broad blade over the shoulder
  else if (w === 'mace') { cy(P.armR, MT.wood, .02, .62, 0, -.42, .03); mk(BG.sph, P.armR, MT.steel, .17, .17, .17, 0, .22, .03); cy(P.armR, MT.gold, .035, .035, 0, .1, .03); }   // gürz held up, its ball over the shoulder
  else if (w === 'pike') { cy(P.armR, MT.wood, .016, 1.75, 0, -.5, .03); cn(P.armR, wm, .035, .2, 0, 1.25, .03); }   // a pike standing well over his head
  else if (w === 'longbow') { mk(G.bow, P.armL, MT.wood, 1.9, 1.9, 1.9, 0, -.34, 0); P.bow = 1; bx(P.torso, MT.leather, .08, .32, .06, -.06, .06, -.12); }
  else if (w === 'xbow') { bx(P.armR, MT.wood, .04, .42, .05, 0, -.72, 0); bx(P.armR, MT.steel, .34, .03, .03, 0, -.7, 0); P.gun = 1; }
  else if (w === 'gun') { bx(P.armR, MT.wood, .04, .3, .05, 0, -.5, 0); cy(P.armR, MT.iron, .014, .42, 0, -.9, 0); if (A >= 4) cn(P.armR, MT.steel, .012, .12, 0, -.9, 0).rotation.x = PI; P.gun = 1; }
  if (k.shield === 'tower') { bx(P.armL, MT.wood, .035, .55, .3, .07, -.6, .02); bx(P.armL, cloth, .04, .45, .22, .072, -.55, .02); bx(P.armL, MT.steel, .045, .06, .3, .074, -.36, .02); }
  else if (k.shield) {
    if (A === 0) { mk(G.wheel, P.armL, MT.dwood, .03, .3, .3, .07, -.24, .02); bx(P.armL, XM.hide, .035, .14, .14, .072, -.31, .02); }
    else if (A === 1) { mk(G.wheel, P.armL, MT.bronze, .03, .34, .34, .07, -.24, .02); mk(G.wheel, P.armL, cloth, .036, .25, .25, .07, -.24, .02); sp(P.armL, MT.bronze, .035, .09, -.24, .02); }
    else if (A === 2) { bx(P.armL, MT.wood, .035, .3, .26, .065, -.36, .02); bx(P.armL, MT.wood, .035, .08, .15, .065, -.43, .02); bx(P.armL, cloth, .04, .2, .2, .07, -.31, .02); bx(P.armL, MT.white, .05, .2, .04, .07, -.31, .02); }
    else if (A === 3) { mk(G.wheel, P.armL, MT.steel, .03, .22, .22, .07, -.26, .02); sp(P.armL, MT.gold, .03, .085, -.26, .02); }
  }
  if (k.falcon) { mk(BG.sph, P.torso, UG.falcon, .13, .15, .16, .21, .5, 0); mk(BG.sph, P.torso, UG.falcon, .08, .08, .08, .21, .6, .03); bx(P.torso, MT.gold, .02, .02, .04, .21, .59, .07); bx(P.torso, UG.falcon, .2, .03, .1, .21, .5, -.04); }   // Çakır Göz's falcon
  if (k.pennant) bx(P.armR, cloth, .012, .1, .18, 0, .14, -.09);   // Akıncı: a pennant near the lance's butt, flying back
  if (k.tug) { cy(P.torso, MT.wood, .012, .75, 0, .05, -.13); mk(G.cone, P.torso, MT.white, .1, .26, .1, 0, .54, -.13); sp(P.torso, MT.gold, .03, 0, .82, -.13); }   // Kapıkulu: the horse-tail tuğ on the back
  if (V) {
    P.tools = {};
    const names = ['axe', 'pick', 'hoe', 'hammer'];
    const hm = A === 0 ? MT.stone : A === 1 ? MT.bronze : null;
    for (let i = 0; i < 4; i++) {
      const tg = piv(P.armR, 0, -.34, 0); tg.visible = false; P.tools[names[i]] = tg;
      bx(tg, A === 0 ? MT.dwood : MT.wood, .028, .028, .42, 0, -.014, .2);
      if (i === 0) bx(tg, hm || MT.steel, .025, .14, .1, 0, -.1, .36);
      else if (i === 1) bx(tg, hm || MT.iron, .03, .32, .04, 0, -.16, .4);
      else if (i === 2) bx(tg, hm || MT.iron, .13, .1, .025, 0, -.1, .41);
      else bx(tg, hm || MT.iron, .09, .09, .15, 0, -.045, .36);
    }
    P.bundle = bx(P.torso, MT.wood, .24, .22, .14, 0, .1, -.16); P.bundle.visible = false; P.bundle.userData.dyn = 1; // material swapped per load
    if (k.spec) specGear(P, k.spec, A);
  }
}
// Büyücü (healer): a woman in a long hooded robe in the owner's colour with a staff topped by a glowing orb. Same rig
// as makeHuman (legL/legR/torso/head/armL/armR) so _animHuman drives her; the legs are only feet under the hem.
function makeHealer(g, color, P, A) {
  const cloth = mat(color, .85, 0);
  const robeM = A === 4 ? XM.robe4 : cloth;
  const trimM = [XM.fur, XM.linen, XM.emb, MT.gold, MT.white][A];
  const sashM = [XM.hide, MT.leather, XM.emb, MT.gold, MT.black][A];
  const footM = A >= 3 ? MT.black : MT.leather;
  P.legL = piv(g, .06, .38, 0); bx(P.legL, footM, .07, .06, .11, 0, -.38, .01);
  P.legR = piv(g, -.06, .38, 0); bx(P.legR, footM, .07, .06, .11, 0, -.38, .01);
  // the skirt down to the ground (static: merged into the body), its hem in the age's trim
  mk(G.robe, g, robeM, .44, .44, .32, 0, 0, 0);
  mk(G.cyl, g, trimM, .45, .05, .33, 0, 0, 0);
  if (A === 4) bx(g, cloth, .1, .44, .02, 0, 0, .162).rotation.x = -.144;   // owner-colour stole down the front of the dark robe
  P.torso = piv(g, 0, .38, 0); bx(P.torso, robeM, .26, .34, .16, 0, 0, 0);
  bx(P.torso, sashM, .27, .045, .17, 0, .05, 0);
  bx(P.torso, cloth, .3, .08, .19, 0, .27, 0);   // shoulder mantle (owner colour in every age)
  if (A === 0) { bx(P.torso, XM.fur, .31, .05, .2, 0, .32, 0); bx(P.torso, MT.leather, .015, .1, .01, 0, .17, .085); bx(P.torso, XM.bone, .035, .06, .02, 0, .12, .09); }
  else if (A === 1) sp(P.torso, MT.bronze, .03, 0, .3, .095);
  else if (A === 2) bx(P.torso, XM.emb, .05, .26, .02, 0, 0, .08);
  else if (A === 3) sp(P.torso, MT.gold, .03, 0, .3, .095);
  else { bx(P.torso, cloth, .12, .26, .02, 0, 0, .08); bx(P.torso, MT.white, .025, .26, .022, .06, 0, .08); bx(P.torso, MT.white, .025, .26, .022, -.06, 0, .08); }
  // head with the hood up (face open to the front, +z), fringe and long strands of hair falling over the chest
  P.head = piv(P.torso, 0, .36, 0); bx(P.head, MT.skin, .15, .16, .15, 0, 0, 0);
  bx(P.head, cloth, .2, .06, .2, 0, .15, -.015);
  bx(P.head, cloth, .025, .2, .19, .09, -.04, -.02); bx(P.head, cloth, .025, .2, .19, -.09, -.04, -.02);
  bx(P.head, cloth, .2, .24, .04, 0, -.06, -.1);
  py(P.head, cloth, .14, .1, .14, 0, .2, -.04).rotation.x = -.5;
  bx(P.head, A === 3 ? cloth : trimM, .205, .03, .03, 0, .145, .08);   // hood rim
  bx(P.head, XM.hairF, .15, .03, .02, 0, .125, .076);
  // (the long strands hang from the torso, at the head's rest place (pivot y .36): on the head they cut into the chest
  // when the idle head turns)
  bx(P.torso, XM.hairF, .045, .26, .035, .055, .12, .085); bx(P.torso, XM.hairF, .04, .16, .03, -.055, .22, .085);
  // slim arms in wide sleeves
  const sl = robeM, cuff = A === 3 ? cloth : trimM;
  P.armL = piv(P.torso, .165, .3, 0); bx(P.armL, sl, .08, .3, .08, 0, -.3, 0); bx(P.armL, cuff, .1, .07, .1, 0, -.3, 0); bx(P.armL, MT.skin, .06, .06, .06, 0, -.35, 0);
  P.armR = piv(P.torso, -.165, .3, 0); bx(P.armR, sl, .08, .3, .08, 0, -.3, 0); bx(P.armR, cuff, .1, .07, .1, 0, -.3, 0); bx(P.armR, MT.skin, .06, .06, .06, 0, -.35, 0);
  // the staff in her right hand: tilted against the arm's resting angle (-.3, see _animHuman) so it stands upright
  const st = piv(P.armR, 0, -.33, .03); st.rotation.x = .3;
  cy(st, A === 0 ? MT.dwood : MT.wood, .016, 1.0, 0, -.32, 0);
  const cm = [XM.bone, MT.bronze, MT.dwood, MT.gold, MT.steel][A];
  cy(st, cm, .03, .04, 0, .64, 0);
  bx(st, cm, .018, .12, .018, .035, .66, 0); bx(st, cm, .018, .12, .018, -.035, .66, 0);
  bx(st, cm, .018, .12, .018, 0, .66, .035); bx(st, cm, .018, .12, .018, 0, .66, -.035);
  if (A === 0) bx(st, MT.leather, .04, .07, .04, 0, .5, 0);
  else if (A === 2) bx(st, XM.emb, .038, .05, .038, 0, .52, 0);
  sp(st, XM.orb, .045, 0, .74, 0);
  P.staff = 1;
}
// ---- Turkish myth units (2026-12-13). Same rig as makeHuman (legL/legR/torso/head/armL/armR, no rest rotation on
// those pivots) so _animHuman drives them and the GPU pose path takes them; everything else hangs static under them.
const TM = {
  giant: mat(0xb08462, .85), venom: mat(0x9cff5a, .35, 0, 0x3fae1a), snake: mat(0x3f6e34, .55, .1),
  belly: mat(0xd8c27a, .7), spot: mat(0xc9a83a, .5, .2), hairD: mat(0x1e1a16, .9),
  wolf: mat(0x8d949c, .95), wolfD: mat(0x4a4f57, .95), wolfL: mat(0xcdd0d4, .95), amber: mat(0xffc83a, .4, 0, 0x664000),
  dragon: mat(0xa8231c, .7), dragonD: mat(0x5a1410, .8), fire: mat(0xff7a1a, .5, 0, 0x8a3000),
  evren: mat(0x1f6e52, .55, .1), evrenD: mat(0x123f30, .7), evrenB: mat(0xd9b44a, .5, .2),
};
// Tepegöz (Dede Korkut's one-eyed giant): a heavy body in a hide loincloth, one big eye in the forehead, a club.
// Drawn at human size; makeUnitRaw scales him up (KIT.tepegoz.big).
function makeTepegoz(g, color, P, A) {
  const cloth = mat(color, .85, 0), skin = TM.giant, band = [XM.bone, MT.bronze, MT.iron, MT.iron, MT.steel][A];
  P.legL = piv(g, .09, .38, 0); bx(P.legL, skin, .13, .38, .14, 0, -.38, 0); bx(P.legL, XM.fur, .145, .1, .155, 0, -.38, 0);
  P.legR = piv(g, -.09, .38, 0); bx(P.legR, skin, .13, .38, .14, 0, -.38, 0); bx(P.legR, XM.fur, .145, .1, .155, 0, -.38, 0);
  P.torso = piv(g, 0, .38, 0);
  bx(P.torso, skin, .38, .4, .24, 0, 0, 0);
  bx(P.torso, skin, .3, .16, .05, 0, .02, .12);                  // belly
  bx(P.torso, XM.fur, .4, .15, .26, 0, -.08, 0);                 // hide loincloth
  bx(P.torso, MT.leather, .42, .05, .28, 0, .06, 0);           // belt
  const sh = bx(P.torso, cloth, .09, .52, .25, .1, -.02, 0); sh.rotation.z = .6;   // owner-colour sash
  if (A >= 2) { sp(P.torso, band, .035, .12, .3, .125); sp(P.torso, band, .035, -.12, .3, .125); bx(P.torso, band, .26, .025, .01, 0, .31, .125); }   // chained shoulder rings
  if (A >= 3) sp(P.torso, MT.gold, .03, 0, .34, .125);
  P.head = piv(P.torso, 0, .4, 0);
  bx(P.head, skin, .22, .22, .21, 0, 0, 0);
  sp(P.head, MT.white, .058, 0, .135, .1); sp(P.head, MT.black, .028, 0, .135, .148);   // the one eye
  bx(P.head, XM.hair, .17, .03, .04, 0, .185, .095);                // brow
  bx(P.head, XM.hair, .235, .07, .225, 0, .2, -.01);                // wild hair
  bx(P.head, XM.hair, .2, .09, .05, 0, -.04, .095);                 // beard
  bx(P.head, MT.black, .09, .02, .01, 0, .055, .106);              // mouth
  bx(P.head, XM.bone, .02, .04, .02, .055, .04, .11); bx(P.head, XM.bone, .02, .04, .02, -.055, .04, .11);   // tusks
  P.armL = piv(P.torso, .25, .36, 0); bx(P.armL, skin, .11, .36, .11, 0, -.36, 0); bx(P.armL, skin, .1, .08, .1, 0, -.42, 0);
  P.armR = piv(P.torso, -.25, .36, 0); bx(P.armR, skin, .11, .36, .11, 0, -.36, 0); bx(P.armR, skin, .1, .08, .1, 0, -.42, 0);
  if (A >= 1) { bx(P.armL, band, .13, .07, .13, 0, -.3, 0); bx(P.armR, band, .13, .07, .13, 0, -.3, 0); }
  // the club, held forward like the swordsman's blade: a shaft and a thick knotted head, studded from the Middle Ages
  bx(P.armR, MT.dwood, .05, .05, .55, 0, -.4, .25);
  bx(P.armR, MT.dwood, .12, .12, .22, 0, -.44, .5);
  if (A >= 2) for (const [x, y] of [[.065, -.38], [-.065, -.38], [0, -.31]]) sp(P.armR, MT.iron, .022, x, y, .55);
}
// Şahmaran (queen of the snakes): a crowned woman rising from a coiled serpent body, poison light in her hand.
// Her legs are empty pivots (the rig needs them; the coil does not walk).
function makeSahmaran(g, color, P, A) {
  const cloth = mat(color, .85, 0), sn = TM.snake, trim = [XM.bone, MT.bronze, MT.bronze, MT.gold, MT.gold][A];
  // the coil (static), wide at the ground, and a tail curling out behind
  cy(g, sn, .3, .1, 0, 0, 0); cy(g, TM.belly, .27, .02, 0, .1, 0);
  cy(g, sn, .24, .1, 0, .1, 0); cy(g, sn, .17, .16, 0, .2, 0);
  for (let i = 0; i < 6; i++) { const a = i * 1.05; sp(g, TM.spot, .03, Math.cos(a) * .29, .06, Math.sin(a) * .29); sp(g, TM.spot, .025, Math.cos(a + .5) * .23, .16, Math.sin(a + .5) * .23); }
  bx(g, sn, .1, .08, .22, .16, 0, -.36).rotation.y = .5;
  bx(g, sn, .08, .07, .18, .3, 0, -.5).rotation.y = 1.1;
  cn(g, sn, .035, .16, .4, .035, -.56).rotation.z = -PI / 2;
  P.legL = piv(g, .06, .38, 0); P.legR = piv(g, -.06, .38, 0);
  P.torso = piv(g, 0, .38, 0);
  bx(P.torso, sn, .25, .12, .16, 0, -.06, 0);                       // scales up to the waist
  bx(P.torso, MT.skin, .23, .34, .14, 0, 0, 0);
  bx(P.torso, cloth, .25, .15, .16, 0, .15, 0);                     // owner-colour bodice
  bx(P.torso, trim, .26, .03, .17, 0, .1, 0);                    // jewelled belt
  sp(P.torso, trim, .03, 0, .29, .075);                             // necklace
  // two small serpents rising from her shoulders
  for (const x of [.14, -.14]) { bx(P.torso, sn, .04, .22, .04, x, .3, -.05); sp(P.torso, sn, .04, x, .54, -.03); sp(P.torso, TM.venom, .012, x, .55, .005); }
  P.head = piv(P.torso, 0, .36, 0);
  bx(P.head, MT.skin, .15, .16, .15, 0, 0, 0);
  bx(P.head, TM.hairD, .18, .05, .18, 0, .14, -.005);
  bx(P.head, TM.hairD, .17, .3, .05, 0, -.16, -.08);                // long black hair down the back
  bx(P.head, MT.black, .025, .02, .01, .035, .08, .076); bx(P.head, MT.black, .025, .02, .01, -.035, .08, .076);
  cy(P.head, MT.gold, .085, .04, 0, .16, 0);                         // crown
  for (let i = 0; i < 5; i++) { const a = i * 1.2566; cn(P.head, MT.gold, .016, .07, Math.sin(a) * .08, .2, Math.cos(a) * .08); }
  sp(P.head, TM.venom, .02, 0, .18, .088);
  P.armL = piv(P.torso, .165, .3, 0); bx(P.armL, MT.skin, .07, .3, .07, 0, -.3, 0); bx(P.armL, trim, .09, .04, .09, 0, -.26, 0);
  P.armR = piv(P.torso, -.165, .3, 0); bx(P.armR, MT.skin, .07, .3, .07, 0, -.3, 0); bx(P.armR, trim, .09, .04, .09, 0, -.26, 0);
  sp(P.armR, TM.venom, .05, 0, -.4, .04);                            // the poison light she throws
}
// Evren (the dragon serpent of Turkish myth, coiled around the sky): a scaled coil and tail on the ground, a long
// neck rising from it, owner-colour wings, a horned head with fire in its jaws. Pivots as the Şahmaran's (legs empty).
function makeEvren(g, color, P, A) {
  const cloth = mat(color, .85, 0), ev = TM.evren, dk = TM.evrenD, gb = TM.evrenB, trim = [XM.bone, MT.bronze, MT.bronze, MT.gold, MT.gold][A];
  cy(g, ev, .34, .12, 0, 0, 0); cy(g, gb, .31, .02, 0, .12, 0); cy(g, ev, .27, .12, 0, .12, 0); cy(g, ev, .19, .14, 0, .23, 0);
  for (let i = 0; i < 7; i++) { const a = i * .9; sp(g, gb, .028, Math.cos(a) * .33, .07, Math.sin(a) * .33); }
  bx(g, ev, .12, .1, .26, .2, 0, -.4).rotation.y = .5;
  bx(g, ev, .1, .08, .22, .36, 0, -.56).rotation.y = 1.1;
  cn(g, dk, .045, .2, .5, .04, -.62).rotation.z = -PI / 2;
  P.legL = piv(g, .06, .38, 0); P.legR = piv(g, -.06, .38, 0);
  P.torso = piv(g, 0, .38, 0);
  bx(P.torso, ev, .21, .32, .19, 0, 0, 0);
  bx(P.torso, gb, .15, .3, .02, 0, 0, .1);                           // golden belly plates
  const n2 = bx(P.torso, ev, .17, .28, .16, 0, .27, .04); n2.rotation.x = .25;
  bx(P.torso, gb, .12, .26, .02, 0, .27, .125).rotation.x = .25;
  for (let i = 0; i < 5; i++) cn(P.torso, dk, .03, .09, 0, -.1 + i * .11, -.1 - (i > 2 ? (i - 2) * .02 : 0)).rotation.x = -.5;   // back spines
  // owner-colour wings on bone spars
  for (const s of [1, -1]) {
    const w = piv(P.torso, s * .1, .14, -.05); w.rotation.z = s * .5; w.rotation.y = s * -.35;
    bx(w, cloth, .46, .26, .02, s * .25, .06, 0);
    bx(w, XM.bone, .5, .035, .035, s * .25, .2, 0);
    bx(w, XM.bone, .03, .26, .03, s * .48, .07, 0);
  }
  bx(P.torso, trim, .2, .035, .2, 0, .14, 0);                         // a ring of the khan's metal round the neck
  P.head = piv(P.torso, 0, .46, .1);
  bx(P.head, ev, .2, .15, .24, 0, 0, 0);
  bx(P.head, ev, .15, .09, .16, 0, -.02, .19);                        // snout
  bx(P.head, dk, .14, .04, .15, 0, -.08, .17);                        // jaw
  sp(P.head, TM.fire, .045, 0, -.05, .27);                            // fire in the jaws
  bx(P.head, TM.amber, .04, .025, .01, .055, .03, .121); bx(P.head, TM.amber, .04, .025, .01, -.055, .03, .121);   // eyes
  for (const s of [1, -1]) { const h = cn(P.head, XM.bone, .025, .16, s * .07, .1, -.08); h.rotation.x = -1.0; h.rotation.z = s * -.25; }   // horns
  bx(P.head, dk, .02, .02, .12, .05, -.05, .3).rotation.y = .4; bx(P.head, dk, .02, .02, .12, -.05, -.05, .3).rotation.y = -.4;   // whiskers
  bx(P.head, dk, .05, .1, .05, 0, .09, -.06);                         // mane
  P.armL = piv(P.torso, .13, .1, .07); bx(P.armL, ev, .06, .2, .06, 0, -.12, .02); bx(P.armL, XM.bone, .07, .03, .07, 0, -.23, .04);
  P.armR = piv(P.torso, -.13, .1, .07); bx(P.armR, ev, .06, .2, .06, 0, -.12, .02); bx(P.armR, XM.bone, .07, .03, .07, 0, -.23, .04);
}
// Bozkurt (the grey wolf of the Göktürk legend): a quadruped with the horse's pivots (hbody / hhead / hl) so
// _animHorse walks it; an owner-colour collar, studded from the Bronze Age.
function makeBozkurt(g, color, P, A, sc) {
  const cloth = mat(color, .85, 0), m = TM.wolf, dk = TM.wolfD, lt = TM.wolfL;
  P.hbody = piv(g, 0, 0, 0);
  bx(P.hbody, m, .3, .3, .72, 0, .42, 0);                    // body
  bx(P.hbody, lt, .34, .28, .2, 0, .4, .28);                 // chest ruff
  bx(P.hbody, dk, .2, .05, .62, 0, .7, -.03);                // dark back
  bx(P.hbody, m, .2, .26, .18, 0, .56, .36).rotation.x = .6;    // neck
  bx(P.hbody, cloth, .24, .07, .2, 0, .6, .38).rotation.x = .6;  // collar
  if (A >= 1) { const st = A >= 3 ? MT.gold : A === 2 ? MT.steel : MT.bronze; sp(P.hbody, st, .025, .12, .66, .42); sp(P.hbody, st, .025, -.12, .66, .42); sp(P.hbody, st, .03, 0, .62, .5); }
  P.hhead = piv(P.hbody, 0, .74, .48);
  bx(P.hhead, m, .2, .18, .22, 0, -.06, .04);
  bx(P.hhead, lt, .11, .09, .18, 0, -.07, .22);               // snout
  bx(P.hhead, MT.black, .05, .04, .03, 0, -.01, .31);         // nose
  py(P.hhead, dk, .07, .12, .05, .06, .11, 0); py(P.hhead, dk, .07, .12, .05, -.06, .11, 0);   // ears
  bx(P.hhead, TM.amber, .035, .02, .01, .05, .03, .15); bx(P.hhead, TM.amber, .035, .02, .01, -.05, .03, .15);
  const tail = bx(P.hbody, m, .1, .38, .1, 0, .52, -.36); tail.rotation.x = -2.0;   // bushy, hanging back
  P.hl = [];
  for (let i = 0; i < 4; i++) {
    const l = piv(P.hbody, (i & 1 ? 1 : -1) * .1, .42, (i & 2 ? -1 : 1) * .25);
    bx(l, m, .08, .42, .09, 0, -.42, 0); bx(l, dk, .11, .06, .12, 0, -.42, .012);
    P.hl.push(l);
  }
  P.wolfU = 1;
  if (sc) P.hbody.scale.setScalar(sc);
}
const SCULPT_HORSE = (() => { try { return !/[?&]at=eski\b/.test(location.search); } catch (e) { return true; } })();
function makeHorse(g, coatHex, P, sc) {
  const m = mat(coatHex, .9), dk = mat(0x241a12, .9);
  P.hbody = piv(g, 0, 0, 0);
  bx(P.hbody, m, .3, .32, .8, 0, .46, 0);
  // (owner 2026-12-16, hand-made horses) a deep chest and a round rump on the barrel, a neck thick at the withers, a
  // muzzle, a mane down the neck and a full tail, thick thighs and shoulders over the legs: a steppe horse rather than
  // a box on sticks. Same pivots, the same height and length (all inside the old body's bounds or the head's)
  bx(P.hbody, m, .32, .3, .26, 0, .44, .26); bx(P.hbody, m, .33, .3, .28, 0, .5, -.25);
  const neck = bx(P.hbody, m, .16, .42, .2, 0, .62, .38); neck.rotation.x = .5;
  bx(P.hbody, m, .2, .22, .24, 0, .66, .3).rotation.x = .5;
  P.hhead = piv(P.hbody, 0, .98, .58); bx(P.hhead, m, .15, .16, .34, 0, -.06, .08);
  bx(P.hhead, m, .12, .12, .12, 0, -.08, .22);   // muzzle
  bx(P.hhead, dk, .03, .08, .03, .05, .1, 0); bx(P.hhead, dk, .03, .08, .03, -.05, .1, 0);
  bx(P.hbody, dk, .06, .3, .07, 0, .7, .36).rotation.x = .5;
  bx(P.hhead, dk, .05, .06, .1, 0, .06, -.04);   // forelock / mane top
  const tail = bx(P.hbody, dk, .08, .38, .08, 0, .4, -.42); tail.rotation.x = -.3;
  bx(P.hbody, dk, .07, .1, .07, 0, .7, -.4);    // tail root
  P.hl = [];
  for (let i = 0; i < 4; i++) {
    const l = piv(P.hbody, (i & 1 ? 1 : -1) * .1, .48, (i & 2 ? -1 : 1) * .3);
    bx(l, m, .08, .48, .09, 0, -.48, 0); bx(l, dk, .092, .07, .102, 0, -.48, 0);   // (hoof clear of the leg's faces)
    bx(l, m, .1, .2, .13, 0, -.18, 0);   // thigh / shoulder
    P.hl.push(l);
  }
  if (sc) P.hbody.scale.setScalar(sc);
}
// (owner 2026-11-23: "ayıyı düzelt", the stretched horse read as a horse) a bear of its own: heavy low body with a
// shoulder hump, no neck, a big head with round ears and a lighter snout, short thick legs. Same pivots as makeHorse
// (hbody / hhead / hl) so _animHorse walks it.
function makeBear(g, P, sc) {
  const m = mat(0x4a3322, .95), dk = mat(0x2a1c12, .95), sn = mat(0x8a6a4a, .9);
  P.hbody = piv(g, 0, 0, 0);
  bx(P.hbody, m, .5, .42, .82, 0, .5, 0);            // body
  bx(P.hbody, m, .46, .16, .3, 0, .76, .18);          // shoulder hump
  bx(P.hbody, m, .44, .36, .24, 0, .48, -.38);        // rump
  P.hhead = piv(P.hbody, 0, .6, .46);
  bx(P.hhead, m, .32, .28, .28, 0, 0, .08);            // head
  bx(P.hhead, sn, .16, .13, .16, 0, -.05, .28);        // snout
  bx(P.hhead, dk, .07, .05, .04, 0, .0, .37);          // nose
  bx(P.hhead, m, .09, .09, .05, .11, .17, .02); bx(P.hhead, m, .09, .09, .05, -.11, .17, .02);   // ears
  bx(P.hbody, m, .1, .1, .08, 0, .58, -.52);           // stubby tail
  P.hl = [];
  for (let i = 0; i < 4; i++) {
    const l = piv(P.hbody, (i & 1 ? 1 : -1) * .16, .4, (i & 2 ? -1 : 1) * .27);
    bx(l, m, .15, .36, .16, 0, -.2, 0); bx(l, dk, .16, .06, .2, 0, -.38, .02);   // leg + paw
    P.hl.push(l);
  }
  if (sc) P.hbody.scale.setScalar(sc);
}
function makeWheels(g, P, r, hw, z1, z2, age) {
  P.wheels = [];
  for (let i = 0; i < 4; i++) {
    if (z2 === null && i > 1) break;
    const w = mk(G.wheel, g, age >= 4 ? MT.iron : MT.wood, .07, r * 2, r * 2, (i & 1 ? 1 : -1) * hw, r, i > 1 ? z2 : z1);
    bx(w, age >= 4 ? MT.steel : MT.dwood, 1.15, .14, .9, 0, -.07, 0);
    if (age === 3) mk(G.wheel, w, MT.iron, .5, 1.07, 1.07, 0, 0, 0);
    P.wheels.push(w);
  }
}
const USCALE = 1.25;
function makeUnit(type, color, age, own) {   // (own: the caller draws the steppe horse itself, see horse-batch.js)
  const A = Math.max(0, Math.min(4, age | 0));
  try {
    const u = makeUnitRaw(type, color, A, own);
    if (u.P.glb) return u;   // (a generated ship model: its own textured mesh, drawn as it is)
    try { bakeUnit(u, type + '|' + A + '|' + color + (u.P.steppe ? '|at' : '')); return u; }
    catch (err) {
      if (!_ubakeWarned) { _ubakeWarned = true; console.warn('[entities] unit bake failed, drawing unmerged:', type, A, err); }
      return makeUnitRaw(type, color, A);
    }
  }
  catch (err) {
    console.warn('[entities] unit model failed:', type, age, err);
    try { return makeUnitRaw(type, color, -1); }
    catch (err2) {
      const root = new THREE.Group(), inner = new THREE.Group(); root.add(inner);
      const P = {}; makeHuman(inner, color, KIT.villager, P, 2); inner.scale.setScalar(.72 * USCALE);
      return { root, inner, P, rig: 'human', h: .8 * USCALE, pw: .5 * USCALE, pd: .5 * USCALE };
    }
  }
}
// (rig, height and picking box of the siege engines, as their old models below)
const SIEGE_BOX = { ram: ['ram', .9, .8, 1.3], catapult: ['catapult', 1.5, .8, 1.3], artillery: ['catapult', 1.8, .96, 1.56], cannon: ['catapult', .9, .9, 1.3], okaraba: ['catapult', 1, .9, 1.3], neftatan: ['catapult', .95, .85, 1.4], gokates: ['catapult', 1.35, 1, 1.4], demirkoc: ['ram', 1.05, .9, 1.5] };
function makeUnitRaw(type, color, age, own) {
  const legacy = age < 0, A = legacy ? 2 : age;
  const root = new THREE.Group(), inner = new THREE.Group(); root.add(inner);
  const P = {}; let rig = 'human', h = .8, pw = .5, pd = .5;
  const cloth = mat(color, .85, 0);
  const k = KIT[type];
  if (k && !k.cav) {
    makeHuman(inner, color, k, P, A, type); inner.scale.setScalar(.72);
    if (k.big) { inner.scale.multiplyScalar(k.big); h *= k.big; pw *= k.big; pd *= k.big; P.big = k.big; if (k.mounted) { h *= 1.75; pw *= 1.3; pd *= 2; } }   // (Tepegöz; Erlik Han on his bull)
  }
  else if (k && k.cav) {
    rig = 'cav'; h = 1.25; pw = .6; pd = 1.0;
    if (own && DRESS && horseReady()) {   // (its pivots stay for the rider and the pose code, with nothing on them)
      P.hbody = piv(inner, 0, 0, 0); P.hhead = piv(P.hbody, 0, .98, .58); P.hl = [0, 1, 2, 3].map((i) => piv(P.hbody, (i & 1 ? 1 : -1) * .1, .48, (i & 2 ? -1 : 1) * .3));
      const D = ageDress(A); P.steppe = horseLook(k.coat, k.barding ? 2 : 1, new THREE.Color(color).multiplyScalar(.8), D.trim.color, D.plate.color);
    } else if (DRESS) dressHorse(inner, k.coat, P, 0, { k, A, color }); else makeHorse(inner, k.coat, P);
    if (DRESS) { /* (its tack is on it) */ }
    else if (A === 0) { bx(P.hbody, MT.leather, .31, .03, .05, 0, .78, .1); }
    else if (A === 1) { bx(P.hbody, cloth, .32, .05, .36, 0, .78, -.02); bx(P.hbody, MT.bronze, .16, .03, .05, 0, 1.0, .7); }
    else if (A === 2) {
      if (k.barding) { bx(P.hbody, cloth, .33, .3, .6, 0, .44, -.05); bx(P.hbody, MT.steel, .17, .1, .2, 0, .98, .6); bx(P.hbody, MT.steel, .2, .2, .1, 0, .6, .42); }
      else { bx(P.hbody, cloth, .32, .05, .3, 0, .78, -.02); bx(P.hbody, MT.leather, .2, .06, .26, 0, .8, -.02); }
    } else {
      bx(P.hbody, cloth, .33, .04, .44, 0, .775, -.05); bx(P.hbody, MT.leather, .2, .07, .3, 0, .8, -.02);
      bx(P.hbody, MT.black, .05, .15, .07, .17, .62, .2); bx(P.hbody, MT.black, .05, .15, .07, -.17, .62, .2);
      if (k.barding && A === 3) bx(P.hbody, MT.steel, .17, .1, .2, 0, .98, .6);
      if (A === 4) bx(P.hbody, MT.canvas, .3, .09, .1, 0, .82, -.24);
    }
    const r = piv(P.hbody, 0, .42, -.02); makeHuman(r, color, k, P, A, type);
    P.legL.rotation.set(-1.1, 0, .45); P.legR.rotation.set(-1.1, 0, -.45);
    inner.scale.setScalar(.72);
  } else if (SIEGE_BOX[type] && (DRESS || type === 'okaraba' || type === 'neftatan' || type === 'gokates' || type === 'demirkoc')) {
    const q = SIEGE_BOX[type]; rig = q[0]; h = q[1]; pw = q[2]; pd = q[3];
    dressSiege(type, inner, color, P, A);
    if (type === 'artillery') inner.scale.setScalar(1.2); else if (type === 'demirkoc') inner.scale.setScalar(1.15);
  } else if (type === 'ram') {
    // (friends' notes 2026-12-14: new siege designs) a ram under a roof of wet felt on wooden ribs; an iron ram's head on the log
    rig = 'ram'; h = .9; pw = .8; pd = 1.3;
    makeWheels(inner, P, .16, .34, .4, -.4, A);
    bx(inner, MT.dwood, .6, .06, 1.2, 0, .2, 0);
    for (let i = 0; i < 4; i++) cy(inner, MT.wood, .03, .5, (i & 1 ? 1 : -1) * .28, .22, (i & 2 ? 1 : -1) * .5);
    mk(G.prism, inner, SG.wetfelt, .82, .32, 1.34, 0, .7, 0);
    for (const z of [-.5, -.17, .17, .5]) mk(G.prism, inner, MT.dwood, .86, .33, .05, 0, .695, z);   // ribs over the felt
    bx(inner, cloth, .5, .2, .02, 0, .55, .67);   // the team's felt hanging at the front
    P.log = piv(inner, 0, .45, 0);
    const l = cy(P.log, MT.wood, .09, 1.5, 0, 0, -.7); l.rotation.x = PI / 2;
    const cap = cy(P.log, MT.iron, .11, .2, 0, 0, .78); cap.rotation.x = PI / 2;
    sp(P.log, MT.iron, .1, 0, 0, .98);   // the ram's head
    for (const x of [-1, 1]) { const hn = cn(P.log, MT.iron, .04, .2, x * .08, .04, .9); hn.rotation.set(-1.9, 0, x * .6); }   // curled horns
  } else if (type === 'catapult' || type === 'artillery') {
    // (friends' notes 2026-12-14: "fikri de değişsin") real Turkish engines, no dragon heads:
    // Mancınık: a traction trebuchet, men haul the ropes at the short end; Büyük Mancınık: a counterweight trebuchet, a
    // box of weight at the short end. Both throw with the long arm (P.arm, the catapult rig's swing)
    rig = 'catapult'; h = 1.5; pw = .8; pd = 1.3;
    const big = type === 'artillery', fm = big ? MT.iron : MT.dwood;
    makeWheels(inner, P, .16, .34, .42, -.42, A);
    bx(inner, MT.wood, .66, .08, 1.15, 0, .2, 0);
    for (const x of [-.26, .26]) {   // the A-frame towers
      bx(inner, MT.wood, .07, 1.05, .08, x, .24, .34).rotation.x = -.28;   // front post leaning back
      bx(inner, MT.wood, .07, 1.05, .08, x, .24, -.22).rotation.x = .28;   // back post leaning forward: they meet under the axle
    }
    const ax = cy(inner, fm, .045, .66, .33, 1.24, .06); ax.rotation.z = PI / 2;   // axle, across the two towers
    if (big) for (const z of [.5, -.5]) bx(inner, MT.iron, .7, .09, .06, 0, .19, z);
    P.arm = piv(inner, 0, 1.24, .06);
    bx(P.arm, MT.lwood, .07, .07, 1.45, 0, -.035, -.72);
    bx(P.arm, MT.lwood, .07, .07, .45, 0, -.035, .22);
    bx(P.arm, MT.leather, .14, .05, .16, 0, -.03, -1.45);   // the sling
    sp(P.arm, MT.stone, .08, 0, .06, -1.45);
    if (big) {   // the counterweight box, iron-banded
      bx(P.arm, MT.dwood, .36, .34, .3, 0, -.4, .38); bx(P.arm, MT.iron, .38, .05, .32, 0, -.3, .38); bx(P.arm, MT.iron, .38, .05, .32, 0, -.15, .38);
      bx(P.arm, cloth, .02, .2, .16, .19, -.33, .38);
    } else {   // hauling ropes with their grips
      for (const x of [-.06, -.02, .02, .06]) cy(P.arm, MT.leather, .008, .75, x, -.78, .42);
      bx(P.arm, cloth, .16, .1, .02, 0, -.2, .45);
    }
    P.arm.rotation.x = -.4;
    if (big) { inner.scale.setScalar(1.2); h *= 1.2; pw *= 1.2; pd *= 1.2; }
  } else if (type === 'cannon') {
    // Çark Yayı: a giant bow on a wheeled stock, drawn by a winch at the back (P.arm turns it when it shoots)
    rig = 'catapult'; h = .9; pw = .9; pd = 1.3;
    makeWheels(inner, P, .17, .36, .38, -.38, A);
    bx(inner, MT.wood, .5, .08, 1.0, 0, .2, 0);
    bx(inner, MT.dwood, .14, .12, 1.25, 0, .42, .05);   // the stock
    for (const z of [.3, -.25]) bx(inner, MT.wood, .06, .2, .06, 0, .24, z);
    // the bow lies flat across the front, its tips at the string, bulging forward (G.bow: tips along z, bulge along -y)
    const bow = mk(G.bow, inner, MT.dwood, 3, 1.4, 3.4, 0, .55, .36); bow.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(1, 0, 0)));
    bx(inner, MT.leather, 1.5, .015, .015, 0, .54, .3);   // the string
    const bolt = cy(inner, MT.wood, .022, .9, 0, .58, -.2); bolt.rotation.x = PI / 2;
    const tip = cn(inner, MT.iron, .045, .14, 0, .58, .7); tip.rotation.x = PI / 2;
    bx(inner, cloth, .18, .12, .02, 0, .3, .66);
    P.arm = piv(inner, 0, .48, -.58);   // the winch
    const wh = mk(G.wheel, P.arm, MT.dwood, .05, .34, .34, 0, 0, 0);
    bx(P.arm, MT.wood, .05, .46, .05, 0, -.23, 0); const sk = bx(P.arm, MT.wood, .05, .05, .46, 0, -.025, 0);
    P.arm.rotation.x = -.4;
  } else if (SEA_UNITS[type]) {
    const r = makeSeaUnit(type, color, A, root, inner, P); rig = r.rig; h = r.h; pw = r.pw; pd = r.pd;
  } else if (type === 'deer') {
    rig = 'deer'; h = .6; pw = .85; pd = 1.0;
    makeHorse(inner, 0xa5713f, P, .5);
  } else if (type === 'bozkurt') {   // (a unit: the deer rig walks it, Game sets e.anim; see the deer case in _animUnit)
    rig = 'deer'; h = .75; pw = .85; pd = 1.1;
    (DRESS ? dressBozkurt : makeBozkurt)(inner, color, P, A, .72);
  } else if (type === 'wolf') {   // (the wild predators reuse the deer rig: same quadruped, other size and coat)
    rig = 'deer'; h = .5; pw = .8; pd = .95;
    makeHorse(inner, 0x6e6964, P, .4);
  } else if (type === 'bear') {
    rig = 'deer'; h = .8; pw = .95; pd = 1.15;
    makeBear(inner, P, .75);
  } else { makeHuman(inner, color, KIT.villager, P, A); inner.scale.setScalar(.72); }
  inner.scale.multiplyScalar(USCALE); h *= USCALE; pw *= USCALE; pd *= USCALE;
  P.spear = !!(k && k.weapon === 'spear');
  return { root, inner, P, rig, h, pw, pd };
}

// ---------- unit baking: one mesh per rigid segment ----------
// A unit model is dozens of small meshes under pivots the animation turns (P.legL, P.torso, P.hl[i], wheels...).
// bakeUnit() merges the static meshes of every segment (a kept node and the static nodes under it) into ONE mesh in
// the segment's local space. Colour, roughness, metalness and emissive move into vertex attributes and UMAT reads them
// per vertex, so parts of different materials still merge and look exactly the same. Kept apart: everything referenced
// from P (or from a node's userData arrays: wagon wheels), anything hidden at build time (tools, crew figures),
// and non-standard / transparent materials. Merged geometries are shared per (type, age, colour) and refcounted.
const UMAT = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, vertexColors: true });
// (perf 2026-12-11, GPU_POSE) instanced human / cav segments: the instance matrix is the segment's ANCHOR (inner, or
// a cav's hbody / rider leg) and the vertex shader rebuilds the few pivot transforms between anchor and segment from
// angles the CPU computed (same Euler formulas as three's XYZ makeRotationFromEuler, x or y only). iSeg.w = role + 1, so
// a geometry drawn without the attribute (default (0,0,0,1)) and every CPU-path instance (role 0) stay untouched.
const POSE_GLSL = `
attribute vec4 iSeg; attribute vec4 iPA; attribute vec4 iPB;
mat4 uPrX(float a) { float c = cos(a), s = sin(a); return mat4(1., 0., 0., 0., 0., c, s, 0., 0., -s, c, 0., 0., 0., 0., 1.); }
mat4 uPrY(float a) { float c = cos(a), s = sin(a); return mat4(c, 0., -s, 0., 0., 1., 0., 0., s, 0., c, 0., 0., 0., 0., 1.); }
mat4 uPT(vec3 p) { return mat4(1., 0., 0., 0., 0., 1., 0., 0., 0., 0., 1., 0., p.x, p.y, p.z, 1.); }
mat4 uPose() {
  int role = int(iSeg.w + .5) - 1; vec3 pv = iSeg.xyz;
  if (role <= 0) return mat4(1.);
  if (role == 1) return uPT(pv) * uPrX(iPB.z);
  if (role == 2) return uPT(pv) * uPrX(iPB.w);
  mat4 T = uPT(vec3(0., iPA.w, 0.)) * uPrX(iPA.z);
  if (role == 3) return T;
  if (role == 4) return T * uPT(pv) * uPrY(iPB.x);
  if (role == 5) return T * uPT(pv) * uPrX(iPA.x);
  mat4 A = T * uPT(vec3(pv.x, pv.y, iPB.y)) * uPrX(iPA.y);
  return role == 6 ? A : A * uPT(vec3(0., -.34, 0.));
}
`;
UMAT.onBeforeCompile = (sh) => {
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec2 rm;\nattribute vec3 emi;\nvarying vec2 vRM;\nvarying vec3 vEmi;' + POSE_GLSL)
    .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nmat4 uL = uPose(); objectNormal = mat3(uL) * objectNormal;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRM = rm; vEmi = emi; transformed = (uL * vec4(transformed, 1.)).xyz;');
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec2 vRM;\nvarying vec3 vEmi;')
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vRM.x;')
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vRM.y;')
    .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = vEmi;');
};
UMAT.customProgramCacheKey = () => 'unitRM2';
// (2026-12-14, owner: "karakterlere bile doku") a fine woven cloth over the people, in their own space so it rides with
// them (a world-space pattern would slide over a walking unit); no-op with ?doku=0
// (scale 5 with a bump: the weave was far finer than a unit's pixels and speckled them like camouflage; now soft folds)
texturize(UMAT, 'cloth', { scale: 1.6, str: .22, mot: .2, bump: 0, space: 'object' });
// shadows of posed segments: the sun's depth pass gets the same pose
const UMAT_DEPTH = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
UMAT_DEPTH.onBeforeCompile = (sh) => {
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>' + POSE_GLSL)
    .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = (uPose() * vec4(transformed, 1.)).xyz;');
};
UMAT_DEPTH.customProgramCacheKey = () => 'unitPoseDepth';
const GPU_POSE = true;           // human / cav segments posed in the vertex shader (false: the CPU path below, as before)
const INSTANCED = true;          // draw merged unit segments through per-geometry InstancedMeshes
const UGEO = new Map();           // key -> { geos, sigs, refs }
const HIDE_M = new THREE.MeshBasicMaterial({ visible: false });
let _ubakeWarned = false;
function canUMat(m) {
  return !!m && m.isMeshStandardMaterial && !m.isMeshPhysicalMaterial && !m.transparent && m.opacity === 1 && !m.map && !m.normalMap
    && !m.roughnessMap && !m.metalnessMap && !m.emissiveMap && !m.alphaMap && !m.envMap && m.side === THREE.FrontSide && m.visible && !m.vertexColors;
}
function unitKeep(u) {
  const keep = new Set([u.root, u.inner]);
  const add = (x) => { if (x && x.isObject3D) keep.add(x); };
  const P = u.P;
  for (const k in P) {
    const v = P[k]; if (!v || typeof v !== 'object') continue;
    if (v.isObject3D) add(v); else if (Array.isArray(v)) v.forEach(add); else for (const q in v) add(v[q]);
  }
  u.root.traverse((o) => {
    if (o.visible === false || !(o.isMesh || o.isGroup || o.type === 'Object3D') || o.isInstancedMesh || o.isSkinnedMesh || Array.isArray(o.material)) keep.add(o);
    const ud = o.userData; for (const q in ud) if (Array.isArray(ud[q])) ud[q].forEach(add);
  });
  return keep;
}
const _bp = new THREE.Vector3(), _bn = new THREE.Vector3(), _bnm = new THREE.Matrix3(), _bc = new THREE.Color(), _bv = new THREE.Vector3();
// (owner 2026-12-16: "birimleri ve atları da elle yapılmış gibi yap") the people and horses get the buildings' hand-made
// look (see ORG): every part lit as if its edges were rounded (its normals blended with those of the ellipsoid filling
// its own box: a box limb reads as a carved, rounded one) and painted lighter at its top, darker at its foot. Worked out
// once per baked part; no new triangles, no size change (the sim never reads a model). ?organik=0: the old flat boxes.
const UORG = { soft: .8, grad: .26, lift: 1.05, cham: .2 };
// the boxes of a unit are drawn with their edges and corners cut off (a chamfered box, 44 triangles instead of 12): with
// the soft light above the silhouette reads carved and rounded instead of ruler-cut. Same bounds as the box it stands for.
function chamferBox(c, y0) {
  const k = .5 - c, t = [], v = (x, y, z) => [x, y, z];
  const tri = (a, b, d) => {   // wound outward (the box is convex round its centre)
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = d[0] - a[0], wy = d[1] - a[1], wz = d[2] - a[2];
    const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
    if (nx * (a[0] + b[0] + d[0]) + ny * (a[1] + b[1] + d[1]) + nz * (a[2] + b[2] + d[2]) < 0) t.push(...a, ...d, ...b); else t.push(...a, ...b, ...d);
  };
  const quad = (a, b, c2, d) => { tri(a, b, c2); tri(a, c2, d); };
  const P = (ax, s0, p, q) => { const o = [0, 0, 0]; o[ax] = s0 * .5; o[(ax + 1) % 3] = p * k; o[(ax + 2) % 3] = q * k; return o; };
  for (let ax = 0; ax < 3; ax++) for (const s0 of [-1, 1]) quad(P(ax, s0, -1, -1), P(ax, s0, 1, -1), P(ax, s0, 1, 1), P(ax, s0, -1, 1));   // faces
  for (let a = 0; a < 3; a++) for (let b = a + 1; b < 3; b++) for (const sa of [-1, 1]) for (const sb of [-1, 1]) {   // edge bevels
    const third = 3 - a - b, pt = (onA, w) => { const o = [0, 0, 0]; o[a] = onA ? sa * .5 : sa * k; o[b] = onA ? sb * k : sb * .5; o[third] = w * k; return o; };
    quad(pt(1, -1), pt(1, 1), pt(0, 1), pt(0, -1));
  }
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) tri(v(sx * .5, sy * k, sz * k), v(sx * k, sy * .5, sz * k), v(sx * k, sy * k, sz * .5));   // corners
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(t, 3));
  g.computeVertexNormals();
  if (y0) g.translate(0, y0, 0);
  g.computeBoundingBox();
  return g;
}
const CHAM = chamferBox(UORG.cham, .5), CHAMC = chamferBox(UORG.cham, 0);
// (only where it shows: a part at least this thick both ways; a belt, a trim band or a strap stays a plain box)
function partGeo(p) {
  const g = p.geo;
  if (!ORG_ON || (g !== G.box && g !== G.cbox)) return g;
  const e = p.rel.elements, a = Math.hypot(e[0], e[1], e[2]), b = Math.hypot(e[4], e[5], e[6]), c = Math.hypot(e[8], e[9], e[10]);
  const mid = a + b + c - Math.max(a, b, c) - Math.min(a, b, c);
  return Math.min(a, b, c) < .045 || mid < .06 ? g : g === G.box ? CHAM : CHAMC;
}
// parts [{ geo, mat, rel }] -> one non-indexed geometry (position, normal, color, rm, emi) in the segment's space
function segGeo(parts) {
  let n = 0;
  for (const p of parts) { const g = partGeo(p); n += g.index ? g.index.count : g.attributes.position.count; }
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), rm = new Float32Array(n * 2), emi = new Float32Array(n * 3);
  let o = 0;
  for (const p of parts) {
    const g = partGeo(p), P = g.attributes.position, N = g.attributes.normal, I = g.index, m = p.rel, mt = p.mat;
    const cnt = I ? I.count : P.count, flip = m.determinant() < 0;
    _bnm.getNormalMatrix(m);
    const cr = mt.color ? mt.color.r : 1, cg = mt.color ? mt.color.g : 1, cb = mt.color ? mt.color.b : 1;
    const r = mt.roughness != null ? mt.roughness : 1, me = mt.metalness || 0;
    // the part's own box (local): soft light only on simple parts (a sculpted head is round already)
    if (!g.boundingBox) g.computeBoundingBox();
    // (a garment cut in several cloths is lit as one body, and its pieces keep their own tone: unit-dress.js)
    const bb = g.userData.light || g.boundingBox, tone = g.attributes.tone, hx = (bb.max.x - bb.min.x) / 2, hy = (bb.max.y - bb.min.y) / 2, hz = (bb.max.z - bb.min.z) / 2;
    const ccx = (bb.max.x + bb.min.x) / 2, ccy = (bb.max.y + bb.min.y) / 2, ccz = (bb.max.z + bb.min.z) / 2;
    const soft = ORG_ON && P.count < 400 && hx > 1e-4 && hy > 1e-4 && hz > 1e-4 ? g.userData.soft ?? UORG.soft : 0, grad = ORG_ON && hy > 1e-4;
    if (mt.emissive) _bc.copy(mt.emissive).multiplyScalar(mt.emissiveIntensity != null ? mt.emissiveIntensity : 1); else _bc.setRGB(0, 0, 0);
    for (let i = 0; i < cnt; i++) {
      // a mirrored part flips its winding when baked (three flips the front face per object instead)
      const j = flip ? i - (i % 3) + (i % 3 === 1 ? 2 : i % 3 === 2 ? 1 : 0) : i;
      const vi = I ? I.getX(j) : j;
      _bp.fromBufferAttribute(P, vi);
      if (N) _bn.fromBufferAttribute(N, vi); else _bn.set(0, 1, 0);
      if (soft) { _bv.set((_bp.x - ccx) / (hx * hx), (_bp.y - ccy) / (hy * hy), (_bp.z - ccz) / (hz * hz)).normalize(); _bn.multiplyScalar(1 - soft).addScaledVector(_bv, soft); }
      const sh = (grad ? UORG.lift - UORG.grad * Math.pow(1 - (_bp.y - bb.min.y) / (2 * hy), 1.4) : 1) * (tone ? tone.getX(vi) : 1);
      _bp.applyMatrix4(m); _bn.applyMatrix3(_bnm).normalize();
      pos[o * 3] = _bp.x; pos[o * 3 + 1] = _bp.y; pos[o * 3 + 2] = _bp.z;
      nor[o * 3] = _bn.x; nor[o * 3 + 1] = _bn.y; nor[o * 3 + 2] = _bn.z;
      col[o * 3] = cr * sh; col[o * 3 + 1] = cg * sh; col[o * 3 + 2] = cb * sh;
      rm[o * 2] = r; rm[o * 2 + 1] = me;
      emi[o * 3] = _bc.r; emi[o * 3 + 1] = _bc.g; emi[o * 3 + 2] = _bc.b;
      o++;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('rm', new THREE.BufferAttribute(rm, 2));
  geo.setAttribute('emi', new THREE.BufferAttribute(emi, 3));
  geo.computeBoundingSphere();
  return geo;
}
const SEG_CACHE = new Map(); // canonical part signature -> { geo, refs }
function segKey(gr) {
  let k = (gr.um ? 'U' : 'm' + gr.mat.id) + (gr.cast ? 'c' : '') + (gr.recv ? 'r' : '');
  const ps = gr.parts;
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i], mt = p.mat, e = p.rel.elements;
    const c = mt.color ? mt.color.getHex() : 0xffffff;
    const r = mt.roughness != null ? mt.roughness : 1, me = mt.metalness || 0;
    const em = mt.emissive ? mt.emissive.getHex() : 0, ei = mt.emissiveIntensity != null ? mt.emissiveIntensity : 1;
    k += '|' + p.geo.id + ':' + c + ':' + r + ':' + me + ':' + em + ':' + ei + ':' + e.join(',');
  }
  return k;
}
function releaseSegs(c) {
  if (c.body) c.body.dispose();
  const sks = c.skeys;
  if (!sks) { for (const g of c.geos) g.dispose(); return; }
  for (let i = 0; i < sks.length; i++) {
    const sk = sks[i], se = SEG_CACHE.get(sk);
    if (!se) { c.geos[i].dispose(); continue; }
    if (--se.refs <= 0) { se.geo.dispose(); SEG_CACHE.delete(sk); }
  }
}
function bakeUnit(u, key) {
  const keep = unitKeep(u);
  const anc = new Set();   // nodes that hold a kept node somewhere below them
  for (const k of keep) for (let p = k.parent; p; p = p.parent) anc.add(p);
  let c = UGEO.get(key);
  const fresh = !c;
  if (fresh) c = { geos: [], skeys: [], sigs: [], refs: 0 };
  let gi = 0;
  const seg = (C) => {
    const parts = [];
    if (C.isMesh && C !== u.root && !C.userData.dyn && canUMat(C.material)) {
      parts.push({ geo: C.geometry, mat: C.material, rel: new THREE.Matrix4(), cast: C.castShadow, recv: C.receiveShadow });
      C.material = HIDE_M;   // keeps its transform / visibility for the animation, draws through the merged child
    }
    const walk = (node, M) => {
      const ch = node.children.slice();
      for (let i = 0; i < ch.length; i++) {
        const o = ch[i];
        if (keep.has(o)) { seg(o); continue; }
        if (!o.isMesh && !o.isGroup && o.type !== 'Object3D') continue;
        o.updateMatrix();
        const rel = M ? new THREE.Matrix4().multiplyMatrices(M, o.matrix) : o.matrix.clone();
        if (o.isMesh) parts.push({ geo: o.geometry, mat: o.material, rel, cast: o.castShadow, recv: o.receiveShadow });
        if (anc.has(o)) {
          // static node carrying an animated part: a bare transform node stays in its place
          let t = o;
          if (o.isMesh) { t = new THREE.Group(); t.position.copy(o.position); t.quaternion.copy(o.quaternion); t.scale.copy(o.scale); node.add(t); for (const q of o.children.slice()) t.add(q); node.remove(o); }
          walk(t, rel);
        } else { walk(o, rel); node.remove(o); }
      }
    };
    walk(C, null);
    const groups = new Map();
    for (const p of parts) {
      const um = canUMat(p.mat);
      const gk = (um ? 'U' : 'm' + p.mat.id) + (p.cast ? 'c' : '') + (p.recv ? 'r' : '');
      let gr = groups.get(gk); if (!gr) groups.set(gk, gr = { um, mat: p.mat, cast: p.cast, recv: p.recv, parts: [] });
      gr.parts.push(p);
    }
    for (const [gk, gr] of groups) {
      const sig = gk + ':' + gr.parts.length;
      let geo;
      if (fresh) {
        const sk = segKey(gr);
        let se = SEG_CACHE.get(sk);
        if (se) { se.refs++; geo = se.geo; }
        else { geo = segGeo(gr.parts); geo.userData.cast = gr.cast; geo.userData.recv = gr.recv; SEG_CACHE.set(sk, { geo, refs: 1 }); }
        c.geos.push(geo); c.skeys.push(sk); c.sigs.push(sig);
      }
      else { if (c.sigs[gi] !== sig) throw new Error('unit bake cache mismatch ' + key); geo = c.geos[gi]; }
      gi++;
      const mesh = new THREE.Mesh(geo, gr.um ? UMAT : gr.mat);
      mesh.castShadow = gr.cast; mesh.receiveShadow = gr.recv;
      C.add(mesh);
    }
  };
  try {
    seg(u.root);
    if (!fresh && gi !== c.geos.length) throw new Error('unit bake cache mismatch ' + key);
  } catch (err) { if (fresh) releaseSegs(c); throw err; }
  if (fresh) {
    if (UGEO.size > 96) for (const [k2, c2] of UGEO) if (c2.refs <= 0) { releaseSegs(c2); UGEO.delete(k2); }
    UGEO.set(key, c);
  }
  c.refs++;
  u.ukey = key;
}
function releaseUnit(key) {
  const c = key && UGEO.get(key);
  if (c) c.refs--;   // unreferenced entries are disposed lazily (a new unit of the same kind often follows soon)
}

const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _upY = new THREE.Vector3(0, 1, 0), _s = new THREE.Vector3(), _tmpB = new THREE.Box3();
function groupMaxY(grp) {
  let my = -Infinity;
  if (!grp) return my;
  grp.traverse(o => {
    if (!o.isMesh || !o.geometry || (o.material && o.material.userData && o.material.userData.fin)) return;   // (a finial: see wolfHead)
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    _tmpB.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
    if (_tmpB.max.y > my) my = _tmpB.max.y;
  });
  return my;
}
const _hits = [];
const _fm = new THREE.Matrix4(), _fs = new THREE.Sphere(new THREE.Vector3(), 2.5), _ss = new THREE.Sphere(new THREE.Vector3(), 6.5), _ps = new THREE.Sphere(new THREE.Vector3(), 6);
const _bcBox = new THREE.Box3(), _bcPt = new THREE.Vector3();
const B_MACRO = 64;   // spatial chunk size (tiles) for direct-rendered (unbatched) buildings
// (perf 2026-12-11, weak PCs) the parts of an instanced unit compose their local matrix straight from position /
// Euler rotation / scale (three's own XYZ rotation formula), and only when one of them changed since the last frame.
// Their rotation setters no longer refresh a quaternion nobody reads (see _fastParts): saves the Euler->quaternion->
// matrix round trip for every arm, leg and head of every unit, every frame.
function fastLocal(o) {
  const r = o.rotation, p = o.position, sc = o.scale, x = r._x, y = r._y, z = r._z;
  let c = o._lc;
  if (c && c[0] === x && c[1] === y && c[2] === z && c[3] === p.x && c[4] === p.y && c[5] === p.z && c[6] === sc.x && c[7] === sc.y && c[8] === sc.z) return;
  if (!c) c = o._lc = new Float64Array(9);
  c[0] = x; c[1] = y; c[2] = z; c[3] = p.x; c[4] = p.y; c[5] = p.z; c[6] = sc.x; c[7] = sc.y; c[8] = sc.z;
  const te = o.matrix.elements;
  const a = Math.cos(x), b = Math.sin(x), cc = Math.cos(y), d = Math.sin(y), e = Math.cos(z), f = Math.sin(z);
  const ae = a * e, af = a * f, be = b * e, bf = b * f, sx = sc.x, sy = sc.y, sz = sc.z;
  te[0] = cc * e * sx; te[4] = -cc * f * sy; te[8] = d * sz;
  te[1] = (af + be * d) * sx; te[5] = (ae - bf * d) * sy; te[9] = -b * cc * sz;
  te[2] = (bf - ae * d) * sx; te[6] = (be + af * d) * sy; te[10] = a * cc * sz;
  te[3] = 0; te[7] = 0; te[11] = 0;
  te[12] = p.x; te[13] = p.y; te[14] = p.z; te[15] = 1;
}
const _noop = () => {};
// (GPU_POSE) tag the slots of a human / cav unit with what the vertex shader needs: anchor node (its world matrix goes
// into the instance matrix), pivot + role, and the node whose rotation.x is the slot's own angle. Returns null (the CPU
// path) unless the rig is exactly what uPose() assumes: no rest rotation or scale on the animated pivots, the usual tree.
function gpuPoseSetup(u, slots) {
  if (u.rig !== 'human' && u.rig !== 'cav') return null;
  const P = u.P, root = u.root, inner = u.inner, T = P.torso;
  if (!P.legL || !P.legR || !T || !P.head || !P.armL || !P.armR || inner.parent !== root) return null;
  const z3 = (o) => o.rotation.x === 0 && o.rotation.y === 0 && o.rotation.z === 0 && o.rotation.order === 'XYZ' && o.scale.x === 1 && o.scale.y === 1 && o.scale.z === 1;
  const cav = u.rig === 'cav';
  let rider = null;
  if (cav) {
    const hb = P.hbody;
    if (!hb || !P.hhead || !P.hl || P.hl.length !== 4 || hb.parent !== inner || !z3(hb) || hb.position.x !== 0 || hb.position.z !== 0) return null;
    if (!z3(P.hhead) || P.hhead.parent !== hb) return null;
    for (const l of P.hl) if (!z3(l) || l.parent !== hb) return null;
    rider = T.parent;
    if (!rider || rider.parent !== hb || P.legL.parent !== rider || P.legR.parent !== rider) return null;
  } else if (T.parent !== inner || P.legL.parent !== inner || P.legR.parent !== inner || !z3(P.legL) || !z3(P.legR)) return null;
  if (!z3(T) || T.position.x !== 0 || T.position.z !== 0 || !z3(P.head) || !z3(P.armL) || !z3(P.armR)) return null;
  if (P.head.parent !== T || P.armL.parent !== T || P.armR.parent !== T) return null;
  const tools = new Set();
  if (P.tools) for (const k in P.tools) {
    const o = P.tools[k];
    if (o.parent !== P.armR || !z3(o) || o.position.x !== 0 || o.position.y !== -.34 || o.position.z !== 0) return null;
    tools.add(o);
  }
  const ta = T.parent;
  const sg = (o, role) => new Float32Array([o.position.x, o.position.y, o.position.z, role + 1]);
  const S0 = new Float32Array([0, 0, 0, 1]);
  for (const s of slots) {
    const p = s.p; s.ang = null;
    if (p === root || p === inner || (cav && p === P.hbody)) { s.a = p; s.sg = S0; }
    else if (cav && (p === P.hhead || P.hl.indexOf(p) >= 0)) { s.a = P.hbody; s.sg = sg(p, 1); s.ang = p; }
    else if (p === P.legL || p === P.legR) { if (cav) { s.a = p; s.sg = S0; } else { s.a = inner; s.sg = sg(p, 1); s.ang = p; } }
    else if (p === T) { s.a = ta; s.sg = sg(p, 3); }
    else if (p === P.head) { s.a = ta; s.sg = sg(p, 4); }
    else if (p === P.armL) { s.a = ta; s.sg = sg(p, 5); }
    else if (p === P.armR) { s.a = ta; s.sg = sg(p, 6); }
    else if (tools.has(p)) { s.a = ta; s.sg = sg(P.armR, 7); }
    else return null;
  }
  const gp = { nodes: cav ? [inner, P.hbody, rider, P.legL, P.legR] : [inner], pa: new Float32Array(4) };
  if (!cav) {
    const body = slots.filter(s => !tools.has(s.p));
    const cache = UGEO.get(u.ukey);
    if (cache && body.length && body.every(s => s.a === inner && s.p.visible && s.g.userData.cast && s.g.userData.recv)) {
      if (!cache.body) cache.body = humanGeometry(body, P);
      gp.body = cache.body;
      gp.tools = slots.filter(s => tools.has(s.p));
    }
  }
  return gp;
}

// All these segments share the inner transform. Store the fixed pivot and
// role per vertex once, leaving only one matrix and pose per person per frame.
// Independently toggled tools and bundles stay in their original batches.
function humanGeometry(slots, P) {
  const g = new THREE.BufferGeometry();
  const n = slots.reduce((sum, s) => sum + s.g.attributes.position.count, 0);
  for (const name of Object.keys(slots[0].g.attributes)) {
    const size = slots[0].g.attributes[name].itemSize;
    const dst = new Float32Array(n * size);
    let offset = 0;
    for (const s of slots) {
      const src = s.g.attributes[name].array;
      dst.set(src, offset);
      offset += src.length;
    }
    g.setAttribute(name, new THREE.BufferAttribute(dst, size));
  }
  const seg = new Float32Array(n * 4);
  let offset = 0;
  for (const s of slots) {
    const pivot = s.sg.slice();
    if (s.p === P.legR) pivot[3] = 3; // role 2 reads the right leg angle
    for (let i = 0; i < s.g.attributes.position.count; i++, offset += 4) seg.set(pivot, offset);
  }
  g.setAttribute('iSeg', new THREE.BufferAttribute(seg, 4));
  g.computeBoundingSphere();
  return g;
}
function updVisMat(o, pmw) {
  if (!o.visible) return;
  if (o._fe) fastLocal(o);
  else if (o.matrixAutoUpdate) o.updateMatrix();
  o.matrixWorld.multiplyMatrices(pmw, o.matrix);
  const ch = o.children;
  for (let i = 0, l = ch.length; i < l; i++) updVisMat(ch[i], o.matrixWorld);
}
const PROJ = {
  arrow: [G.cbox, mat(0xc9a878, .8, 0), .03, .03, .58],     // a pale shaft so a volley reads from the RTS camera
  bolt: [G.cbox, mat(0x9a7a52, .7, .1), .045, .045, .46],   // crossbow bolt: short and stubby, pale enough to read at its speed (sim: projectile.bolt)
  bullet: [G.cbox, mat(0xffe08a, .4, 0, 0xffc040), .025, .025, .55],
  stone: [G.sph, MT.stone, .2, .2, .2],
  cannonball: [G.sph, MT.black, .16, .16, .16],
  neft: [G.sph, mat(0xff9a3a, .5, 0, 0xff5a10), .13, .13, .3],   // burning naphtha (sim: projectile.neft)
  soul: [G.sph, mat(0xa8f4d8, .5, 0, 0x3fd0a0), .2, .2, .55],    // the cold fire Erlik Han throws
};

function grpStatic(g) { return !g || (g.visible && g.scale.x === 1 && g.scale.y === 1 && g.scale.z === 1 && g.position.y === 0); }

// (2026-12-13, the invisible-units hunt) a drawing error is shown once on screen, so the player can tell us what broke
const _faults = new Set();
function renderFault(where, err) {
  const msg = String((err && err.message) || err).slice(0, 140), key = where + '|' + msg;
  if (_faults.has(key)) return; _faults.add(key);
  if (!(err && err.message)) console.error('[EntityView] ' + where, err);
  try { const w = typeof window !== 'undefined' ? window : null; (w.__renderFaults || (w.__renderFaults = [])).push({ where, msg, stack: String((err && err.stack) || '').slice(0, 600) }); if (w.app && w.app.ui && w.app.ui.toast) w.app.ui.toast('Çizim hatası (' + where + '): ' + msg + ' — ekran görüntüsü alıp gönder', 'warn'); } catch (e) { /* no UI */ }
}
// growable InstancedMesh refilled every frame: begin() / push(matrix elements[, color]) / flush()
class IBatch {
  constructor(scene, geo, mat, order, cast, recv, colors) {
    this.scene = scene; this.geo = geo; this.mat = mat; this.order = order; this.cast = cast; this.recv = recv; this.colors = !!colors;
    this.cap = 0; this.n = 0; this.idle = 0; this.disposed = false; this.mesh = null; this.arr = null; this.carr = null;
    this.pose = mat === UMAT; this.ex = null; this.exB = null;
    if (this.pose) { const g = new THREE.BufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.index = geo.index; g.boundingSphere = geo.boundingSphere; g.boundingBox = geo.boundingBox; this.geo = g; this.srcGeo = geo; }
    this._grow();
  }
  _grow() {
    const cap = Math.max(16, this.cap * 2), m = new THREE.InstancedMesh(this.geo, this.mat, cap);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    let exB = null;
    if (this.pose) {
      exB = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * 12), 12, 1); exB.setUsage(THREE.DynamicDrawUsage);
      if (!this.srcGeo.attributes.iSeg) this.geo.setAttribute('iSeg', new THREE.InterleavedBufferAttribute(exB, 4, 0));
      this.geo.setAttribute('iPA', new THREE.InterleavedBufferAttribute(exB, 4, 4));
      this.geo.setAttribute('iPB', new THREE.InterleavedBufferAttribute(exB, 4, 8));
      m.customDepthMaterial = UMAT_DEPTH;
    }
    if (this.colors) { m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); m.instanceColor.setUsage(THREE.DynamicDrawUsage); }
    m.frustumCulled = false;   // only on-screen things are pushed
    m.castShadow = this.cast; m.receiveShadow = this.recv; m.renderOrder = this.order;
    m.matrixAutoUpdate = false; m.matrixWorldAutoUpdate = false;
    m.updateMatrix(); m.matrixWorld.copy(m.matrix); m.matrixWorldNeedsUpdate = false;
    if (this.mesh) {
      m.instanceMatrix.array.set(this.arr.subarray(0, this.n * 16));
      if (this.colors) m.instanceColor.array.set(this.carr.subarray(0, this.n * 3));
      if (exB) exB.array.set(this.ex.subarray(0, this.n * 12));
      this.scene.remove(this.mesh); this.mesh.dispose();
    }
    if (exB) { this.exB = exB; this.ex = exB.array; }
    this.mesh = m; this.arr = m.instanceMatrix.array; this.carr = this.colors ? m.instanceColor.array : null; this.cap = cap; m.count = 0;
    this.scene.add(m);
  }
  // Matrix4.elements is a plain JS array. Copy its fixed size directly
  // into the float buffer to avoid the generic array-like set path.
  _copyMatrix(el) {
    const a = this.arr, base = this.n * 16;
    for (let i = 0; i < 16; i++) a[base + i] = el[i];
  }
  push(el, col) {
    if (this.n >= this.cap) this._grow();
    this._copyMatrix(el);
    if (col) { const o = this.n * 3; this.carr[o] = col.r; this.carr[o + 1] = col.g; this.carr[o + 2] = col.b; }
    if (this.pose) this.ex[this.n * 12 + 3] = 1;   // role 0: the matrix is the segment's own world matrix
    this.n++;
  }
  // a GPU-posed segment: anchor world matrix + slot data (pivot, role + 1) + the unit's pose A / B, and the slot's angle
  pushP(el, sg, pa, pb0, pb1, ang, right = 0) {
    if (this.n >= this.cap) this._grow();
    this._copyMatrix(el);
    const x = this.ex, o = this.n * 12;
    if (sg) { x[o] = sg[0]; x[o + 1] = sg[1]; x[o + 2] = sg[2]; x[o + 3] = sg[3]; }
    x[o + 4] = pa[0]; x[o + 5] = pa[1]; x[o + 6] = pa[2]; x[o + 7] = pa[3];
    x[o + 8] = pb0; x[o + 9] = pb1; x[o + 10] = ang; x[o + 11] = right;
    this.n++;
  }
  // returns true once it has been empty long enough to be dropped
  flush() {
    const m = this.mesh; m.count = this.n;
    if (this.n) {
      this.idle = 0; m.visible = true;
      if (m.instanceMatrix.clearUpdateRanges) { m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, this.n * 16); }
      m.instanceMatrix.needsUpdate = true;
      if (this.exB) { if (this.exB.clearUpdateRanges) { this.exB.clearUpdateRanges(); this.exB.addUpdateRange(0, this.n * 12); } this.exB.needsUpdate = true; }
      if (this.colors) {
        if (m.instanceColor.clearUpdateRanges) { m.instanceColor.clearUpdateRanges(); m.instanceColor.addUpdateRange(0, this.n * 3); }
        m.instanceColor.needsUpdate = true;
      }
      this.n = 0; return false;
    }
    m.visible = false;
    if (++this.idle > 600 && !this.keep) { this.dispose(); return true; }
    return false;
  }
  dispose() { this.disposed = true; this.scene.remove(this.mesh); this.mesh.dispose(); if (this.srcGeo) this.geo.dispose(); }
}
// health bars: camera-facing quads anchored at their left edge (what the sprites with center (0, .5) were)
const HPQ = new THREE.PlaneGeometry(1, 1).translate(.5, 0, 0);
const HPQM = new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true });
const HPC = { bg: HPM.bg.color, g: HPM.g.color, y: HPM.y.color, r: HPM.r.color };
const _hq = new THREE.Quaternion(), _hpos = new THREE.Vector3(), _hsc = new THREE.Vector3(), _hm = new THREE.Matrix4();
const EMPTY_FARM = { stage: 0, growth: 0 };

// (perf 2026-12-22, hitches while playing) a shader program is compiled the first time something with it is drawn, which
// stops the frame for 50-300 ms: the first forge, the first fire, the first pasture of a match each did. This is one
// speck (a triangle of no size) per kind of program that buildings, units, sites, ships and mines can ask for, patched
// with the fog of war exactly as _create does it. now: drawn once by the renderer inside the match start's own freeze;
// later: the rarer kinds, handed to the driver one by one in the first seconds (it compiles them beside the game). The
// caller keeps both: a program lives as long as a material uses it, and the sites' ones used to be deleted with every
// finished building and compiled again for the next.
export function warmSpecks(patch) {
  const group = new THREE.Group(), later = [], geo = new THREE.BufferGeometry(), seen = new Set();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(6), 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(9).fill(1), 3));
  const speck = (m, kinds, late) => {   // kinds: 'm' a mesh, 'i' instanced, 'c' instanced with colours
    if (!m || m.visible === false) return;
    if (!m.userData.fow && m.isMeshStandardMaterial && !m.transparent) { m.userData.fow = 1; patch(m); m.needsUpdate = true; }
    for (const k of kinds) {
      const key = [k, m.type, m.customProgramCacheKey(), m.flatShading, m.vertexColors, m.side, m.transparent, !!m.map, m.fog, m.clippingPlanes ? 1 : 0].join('|');
      if (seen.has(key)) continue; seen.add(key);
      const o = k === 'm' ? new THREE.Mesh(geo, m) : new THREE.InstancedMesh(geo, m, 1);
      if (k === 'c') o.setColorAt(0, new THREE.Color(1, 1, 1));
      if (m === UMAT) o.customDepthMaterial = UMAT_DEPTH;
      if (m === HORSE_MAT) o.customDepthMaterial = HORSE_DEPTH;
      o.castShadow = o.receiveShadow = !m.transparent; o.frustumCulled = false; if (late) later.push(o); else group.add(o);
    }
  };
  const blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); blank.colorSpace = THREE.SRGBColorSpace; blank.needsUpdate = true;
  speck(UMAT, 'i');
  if (HORSE_ON) speck(HORSE_MAT, 'i');
  speck(new THREE.MeshStandardMaterial({ map: blank, roughness: .9, metalness: 0 }), 'mi');   // (the generated models)
  speck(new THREE.MeshStandardMaterial({ map: blank, roughness: .9, metalness: 0, side: THREE.DoubleSide }), 'mi');   // (their thin cloth parts)
  speck(new THREE.MeshStandardMaterial({ map: blank, transparent: true, depthWrite: false }), 'm');   // (the site plot)
  if (DEPTH_ON) { const m = new THREE.MeshStandardMaterial({ map: blank, roughness: .9, metalness: 0 }); shadeMat(m); speck(m, 'm'); }   // (a textured part with the painted-in light)
  speck(new THREE.MeshStandardMaterial({ vertexColors: true }), 'mi');
  speck(new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false }), 'm');   // (the placement ghost)
  for (const m of [new THREE.MeshStandardMaterial(), CROP_MAT, CROP_MAT_VC]) speck(m, 'mic');
  for (const m of [MINE_ROCK, MINE_GOLD, MINE_BOR]) { speck(m, 'm'); speck(m, 'i', true); }
  speck(flagMat(0xffffff), 'm');
  // (the painted-in light is part of the program: a building's bake adds it to each material it uses, so it is added first)
  for (const l of [MC, DARK]) for (const m of l.values()) { if (DEPTH_ON) shadeMat(m); speck(m, 'm'); }
  const site = new THREE.MeshStandardMaterial(); site.userData.fow = 1; speck(site, 'm');   // (building sites: no fog shade of their own)
  const siteT = new THREE.MeshStandardMaterial({ map: blank, roughness: .9, metalness: 0 }); siteT.userData.fow = 1; speck(siteT, 'm');
  speck(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }), 'mic');
  speck(HPQM, 'c');
  // rising walls (construction.js) and the instanced parts of big models (static-batch.js INST_MIN)
  const plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e4);
  for (const o of group.children.slice()) if (!o.isInstancedMesh && o.material.isMeshStandardMaterial && !o.material.transparent) {
    const c = cutMaterial(o.material, plane); c.userData.fow = 1; speck(c, 'm', true); speck(o.material, 'i', true);
  }
  return { now: group, later };
}

export class EntityView {
  constructor(scene, game, ctx) {
    this.scene = scene; this.game = game; this.ctx = ctx || {};
    this.fx = this.ctx.fx || (this.ctx.renderer && this.ctx.renderer.fx) || null;
    // (owner 2026-12-11: mines stayed bright in the dark) the shared mine materials take the fog-of-war shade too, once
    if (this.ctx.renderer && !MINE_ROCK.userData.fow) { MINE_ROCK.userData.fow = MINE_GOLD.userData.fow = 1; this.ctx.renderer.patchMaterial(MINE_ROCK); this.ctx.renderer.patchMaterial(MINE_GOLD);
      const R = this.ctx.renderer, fow = (m) => { if (m && !m.userData.fow && !m.transparent) { m.userData.fow = 1; R.patchMaterial(m); } };
      for (const k in MT) fow(MT[k]); fow(UMAT); fow(HORSE_MAT); fow(CROP_MAT); fow(CROP_MAT_VC);
      setFowPatch((m) => R.patchMaterial(m));
    }
    this.views = new Map(); this.proxies = []; this.selected = new Set();
    this.frame = 0; this.t = 0;
    this.projs = new Map();
    this.ghost = null; this.ghostType = null; this.ghostValid = null;
    this.flag = new THREE.Group();
    cy(this.flag, MT.dwood, .03, 1.3, 0, 0, 0);
    this.flagCloth = FX_ON ? mk(FLAG_GEO, this.flag, flagMat(0xffffff), .4, .26, 1, .02, 1.13, 0) : bx(this.flag, mat(0xffffff, .8), .4, .26, .03, .22, 1.0, 0);   // (a waving cloth: see flag())
    this.flag.visible = false; scene.add(this.flag);
    this._dead = [];
    this._waves = new Map();
    this._frustum = new THREE.Frustum();
    this._ib = new Map();   // shared unit segment geometry -> instanced batch
    this._rb = new Map();   // selection ring material -> instanced batch
    this._cb = new Map();   // carried load material -> instanced batch (villagers' bundles)
    this._pb = new Map();   // projectile type -> instanced batch
    this._fb = new Map();   // fish shoal parts: one instanced batch per (geometry, material, shadow)
    this._consCtx = { fx: null, color: 0, time: 0 };
    this._hpB = new IBatch(scene, HPQ, HPQM, 20, false, false, true);
    this._hpF = new IBatch(scene, HPQ, HPQM, 21, false, false, true);
    this._hpB.keep = this._hpF.keep = true;   // fixed batches: never idle-dispose (nothing would recreate them)
    this._hb = new Map();   // the steppe horses' one batch (_horses)
    loadHorse();
    this._shb = new Map();  // pasture sheep parts: one instanced batch per (geometry, material) for every pasture
    this._glbB = new Map(); // instanced GLB ship meshes & ship wake rings, keyed by (geometry, material)
    // (after _shb: built before it, the sheep entry was undefined and every frame's flush threw)
    this._batchMaps = [this._ib, this._rb, this._shb, this._glbB, this._cb, this._pb, this._fb, this._hb];
    this._bChunks = new Map();   // spatial macro-chunks (64x64) for direct-rendered (unbatched) building roots
    this._sb = new StaticBatches(scene, (v) => { v.sleep = false; this._syncRoot(v); });   // finished, static-looking buildings merged/instanced per chunk (static-batch.js)
    this.batching = true;   // debug A/B switch (false: every building and sheep drawn on its own, as before)
    this._linksVer = 1; this._linksBuilt = 0; this._bLen = -1; this._bFogV = -1; this._hasEv = false; this._terrainVer = 1;
    this._statRes = [];
    if (game && game.entities) {
      for (const e of game.entities.values()) {
        if (e.kind === 'resource' && e.type !== 'tree' && e.type !== 'deer' && e.type !== 'wolf' && e.type !== 'bear') this._statRes.push(e);
      }
    }
    this._subs = [];
    try {
      // (the main menu's background village: only its own age's models at first, glb-models.js loadGlbModels)
      const demo = !!(game && game.cfg && game.cfg.demo && game.players && game.players.length);
      loadGlbModels(demo ? Math.min(...game.players.map(p => p.age | 0)) : null);
      loadCrop(); if (game && game.players) glbWarmColors(game.players.map(p => this._color(p.id)), game.players);
    } catch (err) { /* procedural models only */ }
    try {
      const ev = game && game.events;
      if (ev && typeof ev.on === 'function') {
        this._hasEv = true;
        const on = (n, f) => { ev.on(n, f); this._subs.push([n, f]); };
        const isLinkB = (e) => !!(e && e.kind === 'building' && LINKS[e.type]);
        on('ageUp', (d) => { try { this._onAgeUp(d); } catch (err) { /* visual only */ } });
        on('spawn', (d) => {
          const e = d && d.e; if (!e) return;
          if (isLinkB(e)) this._linksVer++;
          else if (e.kind === 'resource' && e.type !== 'tree' && e.type !== 'deer' && e.type !== 'wolf' && e.type !== 'bear') this._statRes.push(e);
        });
        on('remove', (d) => { if (isLinkB(d && d.e)) this._linksVer++; });
        on('death', (d) => { if (isLinkB(d && d.e)) this._linksVer++; });
        on('buildingMoved', (d) => {
          const e = d && d.e;
          if (isLinkB(e)) this._linksVer++;
          if (e) this._onBuildingMoved(e);
        });
        on('terrain', () => { this._terrainVer++; });
      }
    } catch (err) { /* no event bus: upgrades are instant */ }
  }

  // short visual-only construction animation after a building is moved to its new spot
  _onBuildingMoved(e) {
    const v = e && this.views.get(e.id);
    if (!v || !e.done || e.dead) return;
    if (this.game && !this.game.isEntityVisible(e)) return;
    v.sleep = false;
    if (v.cons) { try { disposeConstruction(v); } catch (err) { v.cons = null; } }
    v.moveBuildT = 0;
    v.moveBuildDur = 1.35;
    v.prog = -1;
  }

  // age-up ripple: entities upgrade their look in a wave spreading from the town center
  _onAgeUp(d) {
    if (!d || d.owner == null) return;
    const g = this.game, p = g.players[d.owner];
    let x = null, z = null;
    for (const e of g.entities.values()) { if (e.owner === d.owner && e.kind === 'building' && e.type === 'towncenter') { x = e.x; z = e.z; break; } }
    if (x === null) { if (p && p.startX != null) { x = p.startX; z = p.startZ; } else return; }
    this._waves.set(d.owner, { t0: this.t, x, z });
  }
  // the age an entity should LOOK like right now (held back while the wave has not reached it)
  _vage(v, e) {
    const real = this._age(e.owner);
    if (real === v.age) return real;
    const w = this._waves.get(e.owner);
    if (w) {
      const el = this.t - w.t0;
      if (el > 1.7) { this._waves.delete(e.owner); return real; }
      const dx = e.x - w.x, dz = e.z - w.z;
      if (el < Math.min(1.5, Math.sqrt(dx * dx + dz * dz) * .055)) return v.age;
    }
    return real;
  }
  _pop(v, dt) {
    v.pop -= dt;
    const k = v.k || 1;
    if (v.pop <= 0) { v.pop = 0; v.root.scale.setScalar(k); return; }
    v.root.scale.setScalar(k * (1 + .12 * Math.sin((1 - v.pop / .5) * PI)));
  }
  _detachRoot(v) {
    if (!v || !v.root) return;
    if (v._bChunk) {
      const bc = v._bChunk; v._bChunk = null;
      bc.group.remove(v.root); bc.views.delete(v); bc.dirty = true;
      if (!bc.views.size) { this.scene.remove(bc.group); this._bChunks.delete(bc.key); }
      v.inScene = false;
      return;
    }
    if (v.inScene) { this.scene.remove(v.root); v.inScene = false; }
  }
  _attachBChunk(v) {
    const key = Math.floor(v.x / B_MACRO) + ',' + Math.floor(v.z / B_MACRO);
    if (v._bChunk && v._bChunk.key === key) return;
    this._detachRoot(v);
    let bc = this._bChunks.get(key);
    if (!bc) {
      const group = new THREE.Group();
      group.matrixAutoUpdate = false;
      group.updateMatrix(); group.matrixWorld.copy(group.matrix); group.matrixWorldNeedsUpdate = false;
      this.scene.add(group);
      this._bChunks.set(key, bc = { key, group, views: new Set(), sphere: new THREE.Sphere(), dirty: true });
    }
    bc.group.add(v.root); bc.views.add(v); bc.dirty = true;
    v._bChunk = bc; v.inScene = true;
  }
  _syncRoot(v) {
    if (!v || !v.root) return;
    if (v.noScene) { this._detachRoot(v); return; }
    if (v.kind === 'building') {
      const U = v.root.userData;
      const need = v.vis !== false && (
        !this._sb.isBuilt(v) ||
        !!(v.ring && v.ring.visible) ||
        !!(U.spin && U.spin.visible) ||
        !!(v.repRig && v.repRig.visible) ||
        !!v.cons ||
        (v.e && v.e.type === 'farm') ||
        (!!U.live && !this.batching)
      );
      if (need) this._attachBChunk(v);
      else this._detachRoot(v);
      return;
    }
    if (!v.rig) {
      const U = v.root.userData;
      const need = v.vis !== false && !U.fishInst && (!this._sb.isBuilt(v) || !!(v.ring && v.ring.visible));
      if (need) { if (!v.inScene) { this.scene.add(v.root); v.inScene = true; } }
      else this._detachRoot(v);
    }
  }
  _cullBChunks(camFr, shFr) {
    for (const bc of this._bChunks.values()) {
      if (bc.dirty) {
        bc.dirty = false;
        _bcBox.makeEmpty();
        for (const v of bc.views) {
          const r = Math.max(8, ((v.e && v.e.size) || 2) * 1.5), y = v._y || 0, h = (v.h || 5) + 4;
          _bcBox.expandByPoint(_bcPt.set(v.x - r, y - 2, v.z - r));
          _bcBox.expandByPoint(_bcPt.set(v.x + r, y + h, v.z + r));
        }
        if (_bcBox.isEmpty()) bc.sphere.set(_bcPt.set(0, 0, 0), 0);
        else _bcBox.getBoundingSphere(bc.sphere);
      }
      if (!camFr) { bc.group.visible = true; continue; }
      bc.group.visible = bc.sphere.radius > 0 && (camFr.intersectsSphere(bc.sphere) || (shFr ? shFr.intersectsSphere(bc.sphere) : false));
    }
  }

  _buildUnitMesh(v, e, age) {
    if (v.root) { this._detachRoot(v); releaseUnit(v.ukey); v.ukey = null; const i = this.proxies.indexOf(v.proxy); if (i >= 0) this.proxies.splice(i, 1); v.ring = null; v.ringB = null; v.carryB = null; }
    v.age = age; v.utype = e.type;
    const u = makeUnit(e.type, this._color(e.owner), age, INSTANCED);
    v.root = u.root; v.inner = u.inner; v.P = u.P; v.rig = u.rig; v.h = u.h; v.ukey = u.ukey || null;
    v.root.userData.id = e.id;
    v.tool = ''; v.carry = ''; v.carryM = null; v.az0 = undefined;
    // instanced drawing: a merged segment mesh sits at its segment's origin, so it is replaced by a slot
    // { p: segment node, g: geometry } and _emit() copies the segment's world matrix into the geometry's batch
    v.slots = null; v.noScene = false; v.gp = null;
    if (INSTANCED && u.ukey) {
      const ms = [];
      u.root.traverse(o => { if (o.isMesh && o.material === UMAT) ms.push(o); });
      v.slots = ms.map(o => { const p = o.parent; p.remove(o); return { p, g: o.geometry }; });
      u.root.matrixWorldAutoUpdate = false;
      if (u.P.bundle) u.P.bundle.material = HIDE_M;
      // (perf) its parts are only ever composed by updVisMat -> fastLocal, from their Euler angles
      if (u.rig === 'human' || u.rig === 'cav' || u.rig === 'deer' || u.rig === 'cart' || u.rig === 'ram' || u.rig === 'catapult' || u.rig === 'cannon') {
        u.root.traverse(o => { if (o !== u.root && o.matrixAutoUpdate && o.rotation.order === 'XYZ') { o.rotation._onChange(_noop); o._fe = true; } });
      }
      let hasDirect = false;
      u.root.traverse(o => { if (o.isMesh && o.material !== HIDE_M) hasDirect = true; });
      v.noScene = !hasDirect;
      v.gp = GPU_POSE && v.noScene ? gpuPoseSetup(u, v.slots) : null;
    } else if (INSTANCED && u.P && u.P.glb) {
      // GLB ships & their wake rings share one (geometry, material) per ship type and player colour: instance them
      const ms = [];
      u.root.traverse(o => { if (o.isMesh && o.userData && o.userData.glb) ms.push(o); });
      const wakeSet = new Set(u.P.wakeR || []);
      for (const w of wakeSet) if (w && w.isMesh) ms.push(w);
      if (ms.length) {
        v.slots = [];
        for (const o of ms) {
          const par = o.parent;
          if (!par) continue;
          const p = new THREE.Object3D();
          p.position.copy(o.position); p.rotation.copy(o.rotation); p.scale.copy(o.scale); p.visible = o.visible;
          par.remove(o); par.add(p);
          if (wakeSet.has(o)) {
            const wi = u.P.wakeR.indexOf(o);
            if (wi >= 0) u.P.wakeR[wi] = p;
          }
          v.slots.push({ p, g: o.geometry, m: o.material, k: o.geometry.uuid + '|' + o.material.uuid, cast: !!o.castShadow, recv: !!o.receiveShadow, order: o.renderOrder || 0 });
        }
        u.root.matrixWorldAutoUpdate = false;
        let hasDirect = false;
        u.root.traverse(o => { if (o.isMesh && o.material !== HIDE_M) hasDirect = true; });
        v.noScene = !hasDirect;
      }
    }
    this._proxy(v, u.pw, Math.max(u.h, .75), u.pd);
    v.root.visible = v.vis !== false;
    if (!v.noScene) { this.scene.add(v.root); v.inScene = true; }
  }

  _color(owner) {
    const p = this.game.players[owner];
    if (!p) return 0x888888;
    if (p.color != null) return p.color;
    // no color for this slot (e.g. a palette shorter than the player count): derive a stable hue from the id
    return _cc.setHSL(((owner | 0) * 0.137 + 0.58) % 1, 0.7, 0.5).getHex();
  }
  _age(owner) { const p = this.game.players[owner]; return p ? (p.age | 0) : 0; }
  // local player id (multiplayer: game.me, single-player: 0), read fresh every call
  _me() { const g = this.game; return g && g.me != null ? g.me : 0; }
  // a rival's entity standing in the fog (known, not in sight right now): what happens there is not shown
  _fogged(e) {
    const g = this.game, me = this._me();
    if (!g || g.reveal || !(e.owner >= 0) || e.owner === me || (g.isAlly && g.isAlly(e.owner, me))) return false;
    const N = g.map.size, tx = Math.min(N - 1, Math.max(0, e.x | 0)), tz = Math.min(N - 1, Math.max(0, e.z | 0));
    return g.fog[tz * N + tx] !== 2;
  }
  // another player on the local player's team (not the local player itself)
  _isAlly(owner) {
    const g = this.game, me = this._me();
    if (owner == null || owner < 0 || owner === me) return false;
    try { if (g && typeof g.isAlly === 'function') return !!g.isAlly(me, owner); } catch (err) { /* */ }
    return false;
  }

  _proxy(v, w, h, d) {
    const p = new THREE.Mesh(G.box, PROXY_M);
    p.scale.set(w, h, d); p.userData.id = v.id; p.userData.view = v;
    p.visible = false;   // Raycaster ignores visible; WebGLRenderer skips invisible objects in projectObject
    p.matrixAutoUpdate = false; p.updateMatrix();
    v.root.add(p); v.proxy = p; this.proxies.push(p);
  }

  _buildBuildingMesh(v, e, age) {
    const had = !!v.root;
    if (v.root) { this._sb.leave(v); this._detachRoot(v); disposeBaked(v.root); const i = this.proxies.indexOf(v.proxy); if (i >= 0) this.proxies.splice(i, 1); v.ring = null; }
    v.sleep = false;
    v.age = age == null ? this._age(e.owner) : age;
    v.glbv = glbVersion();
    // (era files load lazily since the perf work: a wall can be drawn with its segments in and its posts still
    // coming) drawn before its era finished loading: drawn again when more of that era arrives
    v._glbPart = (e.type !== 'dock' || (glbPlanned('dock', v.age) && !hasGlb('dock', v.age))) && !eraSettled(v.age);
    if (glbPlanned(e.type, v.age)) loadEra(v.age);   // (no-op once that era's files are on their way)
    // the model is built at its design size and scaled to the footprint (data.js BUILDING_SIZES)
    const bs = (BUILDINGS[e.type] && BUILDINGS[e.type].baseSize) || e.size || 1;
    v.bs = bs; v.k = (e.size || bs) / bs;
    v.root = makeBuilding(e.type, bs, v.age, this._color(e.owner), v.mask | 0, (e.tx | 0) * 92821 + (e.tz | 0) * 68917);   // (seed: wall logs vary per tile)
    if (v.k !== 1) {
      v.root.scale.setScalar(v.k);
      if (v.root.userData.dockM) { v.root.userData.dockM.scale.divideScalar(v.k); v.root.userData.dockM.position.y /= v.k; }
    }
    if (v.root.userData.dockM) dockPush(this.game.map, e, v.root.userData, bs, v.k || 1);
    if (v.ry == null) v.ry = bYaw(e.type, e.rot);   // (a remade model keeps the turn it is drawn at; _updBuilding eases it)
    v.root.rotation.y = v.ry;
    const quiet = v.quiet; v.quiet = false;
    if (had && e.done && !quiet) {
      v.pop = .5;
      try { if (v.vis !== false && this.fx && this.fx.burst) this.fx.burst('build', e.x, this.game.map.heightAt(e.x, e.z) + .6, e.z); } catch (err) { /* fx optional */ }
    }
    v.root.userData.id = e.id;
    const U = v.root.userData;
    // pasture sheep: the meshes stay in their (animated) groups but are drawn through shared instanced batches (_sheep)
    if (U.live && (U.live.userData.sheep || U.live.userData.herd)) {
      const sl = U.sheepSlots = [];
      // (the 9x9 pasture of 2026-11-20 draws its design 3x: the sheep keep the size they had in the 6x6 one, 2x)
      const shk = pastureSheepK(v.k);
      for (const sh of U.live.userData.sheep || []) { sh.scale.setScalar(shk); sh.traverse(o => { if (o.isMesh) sl.push({ o, sh, k: o.geometry.uuid + o.material.uuid }); }); }
      for (const sh of U.live.userData.herd || []) sh.traverse(o => { if (o.isMesh) sl.push({ o, sh, herd: true, k: o.geometry.uuid + o.material.uuid }); });   // (the stable's horses)
    }
    if (e.type === 'farm') v.h = .5;
    else { v.root.updateMatrixWorld(true); const b1 = groupMaxY(U.body), b2 = groupMaxY(U.roof); v.h = Math.max(.6, isFinite(b1) ? b1 : 0, isFinite(b2) ? b2 : 0); }
    { const k = v.k || 1; this._proxy(v, (e.size || 1) * .85 / k, Math.max(.4, v.h * .6) / k, (e.size || 1) * .85 / k); }
    // (owner 2026-11-25: the dock was hard to select) the dock model is drawn ~3x its plot and pushed out over the water:
    // its click box is the model's own box, riding on the model
    if (U.dockM && U.dockM.geometry) { try { const gm = U.dockM.geometry; if (!gm.boundingBox) gm.computeBoundingBox(); const bb = gm.boundingBox, p = v.proxy; v.root.remove(p); U.dockM.add(p); p.scale.set(bb.max.x - bb.min.x, Math.max(.3, bb.max.y - bb.min.y), bb.max.z - bb.min.z); p.position.set((bb.max.x + bb.min.x) / 2, bb.min.y, (bb.max.z + bb.min.z) / 2); p.updateMatrix(); } catch (err) { /* keep the plot box */ } }   // (G.box stands on y = 0)   // (child of the k-scaled root; owner 2026-11-25: lower and narrower than the model, so a building standing behind another one can be clicked)
    v.damaged = false; v.farmKey = -1; v._farmK = null; v._granP = undefined; v.prog = -1;
    v.root.visible = v.vis !== false;
    this._attachBChunk(v);
  }

  _create(e) {
    const v = { e, id: e.id, kind: e.kind, root: null, inner: null, P: null, rig: null, h: 1, x: e.x, z: e.z, rot: e.rot || 0,
      ring: null, proxy: null, age: 0, damaged: false, smokeT: Math.random() * 3, farmKey: -1, prog: -1,
      pop: 0, phase: (e.id * 1.618) % 6.283, seen: 0, vis: true, tool: '', carry: '', lastAmt: -1 };
    if (e.kind === 'building') {
      // (a rival's known town center first drawn while in the fog - a loaded save, a late join - shows the age the
      // match started in, not the one it has reached unseen)
      v.mask = this._maskOf(e); v._maskVer = this._linksVer; this._buildBuildingMesh(v, e, e.known && this._fogged(e) ? (this.game.cfg.startAge | 0) : undefined);
      // the ground under it as the sim has it (levelled by the foundation): redrawn here too, so a missed or
      // early 'terrain' event, a loaded save or a late join can never leave a building sunk into a slope
      const R = this.ctx.renderer, s = e.size || 1;
      if (R && R._patchTerrain && e.tx != null) R._patchTerrain({ x0: e.tx - 7, z0: e.tz - 7, x1: e.tx + s + 7, z1: e.tz + s + 7 });   // (with the bank around the pad)
    }
    else if (e.kind === 'unit' || e.type === 'deer' || e.type === 'wolf' || e.type === 'bear') {
      this._buildUnitMesh(v, e, e.kind === 'unit' ? this._age(e.owner) : 0);
    } else {
      v.root = makeResource(e); v.root.userData.id = e.id; v.h = .7;
      if (e.type === 'fish') {
        const sl = v.root.userData.fishSlots = [];
        v.root.userData.g.traverse(o => {
          if (o.isMesh) sl.push({ o, p: o.parent, k: o.geometry.uuid + '|' + o.material.uuid + '|' + (o.castShadow ? 1 : 0) + (o.receiveShadow ? 1 : 0), b: null });
        });
      } else v.root.userData.body = v.root.userData.g;   // (static batching merges this group, see update)
      v.root.rotation.y = (e.variant || 0) * 1.3 + e.id;
      this._proxy(v, .95, .7, .95);
      this.scene.add(v.root); v.inScene = true;
    }
    // (owner 2026-12-11: berry bushes, animals, mines stayed bright in the dark) every lit material of a world object
    // takes the fog-of-war shade, like the ground; shared materials are patched once
    const R = this.ctx.renderer;
    if (R && v.root) v.root.traverse((o) => {
      if (!o.isMesh) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (m && !m.userData.fow && (m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial) && !m.transparent) { m.userData.fow = 1; R.patchMaterial(m); m.needsUpdate = true; }
      }
    });
    this.views.set(e.id, v);
    return v;
  }

  _remove(v) {
    this._sb.leave(v);
    if (v.cons) { try { disposeConstruction(v); } catch (err) { v.cons = null; } }
    this._detachRoot(v);
    if (v.kind !== 'unit' && v.rig == null) disposeBaked(v.root);
    if (v.ukey) { releaseUnit(v.ukey); v.ukey = null; }
    const i = this.proxies.indexOf(v.proxy); if (i >= 0) this.proxies.splice(i, 1);
    this.views.delete(v.id);
  }

  _ring(v, e) {
    if (!v.ring) {
      const b = e.kind === 'building';
      const me = this._me();
      const ML = b ? SELB : (v.P && v.P.ringE) ? SELH : SELM, m = e.owner === me ? ML[0] : (e.owner == null || e.owner < 0) ? ML[2] : this._isAlly(e.owner) ? ML[3] : ML[1];
      v.ring = new THREE.Mesh((b || (v.P && v.P.ringE)) ? GLOW_G : G.ring, m);
      if (b) { const sz = (e.size || 1) * 1.35; v.ring.scale.set(sz, 1, sz); v.ringGlow = sz; }
      // (a building's ring is a child of the model root, which is scaled by v.k: undo that so the outline sits on the footprint)
      const s = b ? 1 / (v.k || 1) : v.rig === 'human' ? .75 * USCALE * ((v.P && v.P.big) || 1) : v.rig ? 1.25 * USCALE : 1.2;
      v.ringS = s; v.ring.position.y = b ? .14 : .1; v.ring.renderOrder = 5;
      if (v.slots) v.ring.layers.set(1);   // instanced unit: drawn by the ring batch (_emit), no camera renders layer 1
      v.root.add(v.ring);
    }
    v.ring.visible = true;
    if (v.P && v.P.ringE) { const q = 1 + Math.sin(this.t * 5.5 + v.phase) * .03; v.ring.scale.set(v.P.ringE[0] * q * .72, 1, v.P.ringE[1] * q * .8); v.ring.rotation.y = 0; return; }
    const pu = e.kind === 'building' ? (v.ringGlow || 1) / (v.k || 1) : v.ringS * (1 + Math.sin(this.t * 5.5 + v.phase) * .05);
    v.ring.scale.set(pu, 1, pu);
    if (e.kind !== 'building') v.ring.rotation.y = -v.root.rotation.y;
  }

  _hp(v, e, show, y) {
    if (!show) return;
    const w = e.kind === 'building' ? Math.min(3.2, Math.max(.8, (e.size || 1) * .6)) : .6;   // (capped: a 12-tile farm drew a 7-tile bar)
    const f = Math.max(0, Math.min(1, e.hp / (e.maxHp || 1)));
    const rx = this._rx * w * .5, ry = this._ry * w * .5, rz = this._rz * w * .5;
    _hpos.set(v.x - rx, y + v.h + .3 + (v.fly || 0) - ry, v.z - rz);
    _hm.compose(_hpos, this._camQ, _hsc.set(w, .09, 1)); this._hpB.push(_hm.elements, HPC.bg);
    _hm.compose(_hpos, this._camQ, _hsc.set(Math.max(.001, w * f), .06, 1)); this._hpF.push(_hm.elements, f > .6 ? HPC.g : f > .3 ? HPC.y : HPC.r);
  }

  // the big farm: every plot shows its own stage (furrows, seed, green shoots, yellowing, golden, harvested stubble)
  _farmPlots(v, e) {
    const plots = e.farm.plots, U = v.root.userData, cr = U.crops, P = U.plotSize || 4;
    const cg = cropGeo();   // the generated wheat clump once loaded (glb-models.js)
    if (cg && cr.geometry !== cg) { cr.geometry = cg; cr.material = CROP_MAT_VC; v.farmKey = -1; }
    const pn = plots.length;
    // what the plots show, kept as numbers per plot (was a joined string built every frame); 'p' = fk is what is drawn
    let fk = v._fk, same = v.farmKey === 'p';
    if (!fk || fk.length !== plots.length) { fk = v._fk = new Float64Array(plots.length); same = false; }
    for (let i = 0; i < plots.length; i++) {
      const q = plots[i], val = q.s * 10 + Math.floor((q.g || 0) * 10);
      if (fk[i] !== val && (val === val || fk[i] === fk[i])) { fk[i] = val; same = false; }
    }
    if (same) return;
    v.farmKey = 'p';
    // the ridges of every tilled plot drawn as one merged mesh (was a mesh per plot: 8 draws, twice with shadows),
    // remade only when a plot is tilled or left fallow
    let fm = 0;
    for (let i = 0; i < pn; i++) if ((plots[i].s | 0) >= 1) fm |= 1 << i;
    if (U.furMask !== fm) {
      U.furMask = fm;
      if (U.furM) { U.fur.remove(U.furM); U.furM.geometry.dispose(); U.furM = null; }
      const geos = []; let mt = null;
      const furs = U.furs;
      for (let i = 0; i < furs.length; i++) {
        const g = furs[i]; g.visible = false;
        if (fm & (1 << i)) for (let j = 0; j < g.children.length; j++) { const o = g.children[j]; if (o.isMesh) { geos.push(o.geometry); mt = o.material; } }
      }
      const mg = geos.length ? mergeGeometries(geos, false) : null;
      if (mg) { const m = new THREE.Mesh(mg, mt); m.castShadow = m.receiveShadow = true; m.userData.own = true; U.fur.add(m); U.furM = m; }
      else for (let i = 0; i < furs.length; i++) furs[i].visible = !!(fm & (1 << i));   // (merge failed: the plots on their own)
      if (!v.root.matrixWorldAutoUpdate) U.fur.updateWorldMatrix(true, true);   // (frozen farm: place new furrow mesh in world space)
    }
    let n = 0;
    for (let i = 0; i < pn; i++) {
      const q = plots[i], st = q.s | 0, gr = q.g || 0;
      if (st < 2) continue;
      const cell = FARM_CELLS_R[i], ox = (cell[0] - 1) * P, oz = (cell[1] - 1) * P;
      // rows of single plants on the ridges: every plant has its own height, lean, turn and shade (no block grid);
      // a ripe plot is cut row by row from one end, leaving short stubble
      const w = P * PLOT_W, cut = st === 5 ? Math.max(0, (gr - .7) / .3) : 0;
      let ht = .06, wd = .1, c0 = CROP_COL.seed, lean = 0;
      if (st === 3) { const k = Math.max(0, Math.min(1, (gr - .3) / .3)); ht = .1 + k * .24; wd = .2 + k * .14; c0 = CROP_COL.shoot; lean = .06; }
      else if (st === 4) { ht = .4; wd = .4; c0 = CROP_COL.ripen; lean = .1; }
      else if (st === 5) { ht = .44; wd = .44; c0 = CROP_COL.gold; lean = .12; }
      for (let r = 0; r < FROWS; r++) for (let k = 0; k < FPER; k++) {
        const idx = r * FPER + k, hsh = ((idx * 2654435761 + i * 40503) >>> 0) / 4294967296, h2s = ((idx * 1597334677 + i * 9301) >>> 0) / 4294967296;
        const harvested = st === 5 && (k + .5) / FPER < cut;
        const hh = harvested ? .07 : ht * (.78 + hsh * .44), ww = harvested ? .2 : wd * (.8 + h2s * .4);
        _v.set(ox - w / 2 + (r + .5) * w / FROWS + (h2s - .5) * .07, .03, oz - w * .45 + (k + .5) * w * .9 / FPER + (hsh - .5) * .1);
        _e.set((hsh - .5) * lean * 2, h2s * 6.283, (h2s - .5) * lean * 2); _q.setFromEuler(_e);
        _s.set(ww, hh, ww); _m4.compose(_v, _q, _s);
        _cc.copy(harvested ? CROP_COL.stubble : c0).offsetHSL((hsh - .5) * .03, (h2s - .5) * .12, (hsh - .5) * .1);
        cr.setMatrixAt(n, _m4); cr.setColorAt(n, _cc); n++;
      }
    }
    cr.count = n; cr.instanceMatrix.needsUpdate = true; if (cr.instanceColor) cr.instanceColor.needsUpdate = true;
  }

  // a finished farm shows exactly what _farm would draw again (same plot stages, same crop model): it can stay asleep
  _farmSame(v, e) {
    const f = e.farm, U = v.root.userData;
    if (f && Array.isArray(f.plots) && U.plotted) {
      const plots = f.plots, fk = v._fk, cg = cropGeo();
      if (v.farmKey !== 'p' || !fk || fk.length !== plots.length || (cg && U.crops.geometry !== cg)) return false;
      for (let i = 0; i < plots.length; i++) {
        const q = plots[i], val = q.s * 10 + Math.floor((q.g || 0) * 10);
        if (fk[i] !== val && (val === val || fk[i] === fk[i])) return false;
      }
      return true;
    }
    const g = f || { stage: 0, growth: 0 };
    return g.stage * 100 + Math.floor((g.growth || 0) * 20) === v.farmKey;
  }

  _farm(v, e) {
    if (e.farm && Array.isArray(e.farm.plots) && v.root.userData.plotted) return this._farmPlots(v, e);
    const f = e.farm || EMPTY_FARM;
    const key = f.stage * 100 + Math.floor((f.growth || 0) * 20);
    if (key === v.farmKey) return;
    v.farmKey = key;
    const U = v.root.userData, cr = U.crops, s = v.bs || e.size || 3, st = f.stage | 0, gr = f.growth || 0;   // (crops live in the model's own space)
    U.fur.visible = st >= 1;
    if (st < 2) { cr.count = 0; return; }
    let n = 0, w = .05, hh = .04, m = MT.seed;
    if (st === 3) { m = MT.sprout; w = .07; hh = .08 + gr * .3; }
    else if (st === 4) { m = MT.wheat; w = .1; hh = .46; }
    else if (st === 5) { m = MT.wheat; w = .1; hh = .46; }
    cr.material = m;
    const span = s * .86 - .44;
    for (let i = 0; i < 6; i++) for (let j = 0; j < 12; j++) {
      const idx = i * 12 + j;
      let h2 = hh, w2 = w;
      if (st === 5 && (idx / 72) < gr) { h2 = .06; w2 = .08; }
      const jx = ((idx * 37) % 11) / 11 - .5;
      _v.set(-s * .43 + .22 + i * span / 5 + jx * .05, .13, -s * .4 + j * (s * .8) / 11);
      _s.set(w2, h2 * (.85 + (((idx * 53) % 7) / 7) * .3), w2);
      _q.identity();
      _m4.compose(_v, _q, _s);
      cr.setMatrixAt(n++, _m4);
    }
    cr.count = n; cr.instanceMatrix.needsUpdate = true;
  }

  _tint(v, on) {
    v.damaged = on;
    const U = v.root.userData;
    for (let k = 0; k < 2; k++) {
      const grp = k ? U.roof : U.body; if (!grp) continue;
      const ch = grp.children;
      for (let i = 0; i < ch.length; i++) { const m0 = ch[i].userData.m0; if (m0) ch[i].material = on ? darkOf(m0) : m0; }
    }
  }

  _emitChimSmoke(v, e) {
    const U = v.root.userData;
    v.smokeT = e.type === 'factory' ? .45 + Math.random() * .4 : 1.2 + Math.random() * 2.2;
    const i = ((Math.random() * (U.chim.length / 3)) | 0) * 3;
    const k = v.k || 1, cr = Math.cos(v.ry || 0), sr = Math.sin(v.ry || 0), cx = U.chim[i], cz = U.chim[i + 2];   // (the chimney turns with the model)
    this.fx.smoke(e.x + (cx * cr + cz * sr) * k, (v._y || 0) + U.chim[i + 1] * k, e.z + (cz * cr - cx * sr) * k);
  }

  _updBuilding(v, e, dt, y, vis, fogd) {
    // (owner 2026-11-20: the rival's town center is known from the start, its growth is not - an age-up is seen
    // only once someone goes there)
    const moved = v.x !== e.x || v.z !== e.z;
    const age = v.age != null && fogd ? v.age : this._vage(v, e);
    if (MASKED[e.type] && (e.type !== 'dock' ? v._maskVer !== this._linksVer : moved)) { v._maskVer = this._linksVer; const mk = this._maskOf(e); if (mk !== v.mask) { v.mask = mk; if (age === v.age) v.quiet = true; this._buildBuildingMesh(v, e, age); } }
    // an age-up waits for the new era's generated model (owner 2026-11-17: the old look flashed in between):
    // the building keeps its old model until that era's files are in (or failed)
    if (age !== v.age) { if (glbPlanned(e.type, age) && !hasGlb(glbKey(e.type), age) && !eraSettled(age)) loadEra(age); else this._buildBuildingMesh(v, e, age); }
    // a generated model finished loading after this building was drawn: swap it in (quietly, no finish bounce)
    else if (v.glbv !== glbVersion()) {
      if (((!v.root.userData.glb || v._glbPart) && (hasGlb(glbKey(e.type), age) || (e.type === 'dock' && hasSea(dockFile(age)))))) {
        v.quiet = true; this._buildBuildingMesh(v, e, age);
      } else if ((!glbPlanned(e.type, age) && e.type !== 'dock') || ((e.type !== 'dock' || glbPlanned('dock', age)) && eraSettled(age))) {
        v.glbv = glbVersion(); v._glbPart = false;
      }
    }
    const root = v.root, U = root.userData;
    if (v.pop > 0) this._pop(v, dt);
    if (root.position.x !== e.x || root.position.y !== y || root.position.z !== e.z) {
      root.position.set(e.x, y, e.z);
      if (v._bChunk) v._bChunk.dirty = true;
    }
    v.x = e.x; v.z = e.z;
    if (moved && v._bChunk) this._attachBChunk(v);
    // a player's quarter turn: eased over ~0.3 s the short way round (in the fog: the turn last seen; snapped on a move)
    if (!fogd) {
      if (moved) { v.ry = bYaw(e.type, e.rot); root.rotation.y = v.ry; }
      else {
        let d = bYaw(e.type, e.rot) - v.ry;
        if (d !== 0) {
          d = Math.atan2(Math.sin(d), Math.cos(d));
          v.ry = Math.abs(d) < .002 ? bYaw(e.type, e.rot) : v.ry + d * Math.min(1, dt * 12);
          root.rotation.y = v.ry;
        }
      }
    }
    let moveP = null, moveActive = false;
    if (v.moveBuildT != null) {
      v.moveBuildT += dt;
      const dur = v.moveBuildDur || 1.35;
      if (v.moveBuildT >= dur) { v.moveBuildT = null; moveP = 1; }
      else { moveP = 0.15 + 0.85 * (v.moveBuildT / dur); moveActive = true; }
    }
    if (e.type === 'farm') {
      U.fur.visible = U.fur.visible && true;
      // until it is built the farm is only its marked-out ground: the granary rises with the work (no ready-made
      // building before a farmer ever came), the plots get furrows and crops once it is done
      const done = !!e.done, pr = moveP != null ? moveP : (done ? 1 : Math.max(0, Math.min(1, e.progress || 0)));
      if (U.plotted && v._granP !== pr) {
        v._granP = pr;
        const sy = Math.max(0.02, pr), show = pr > 0.02;
        if (U.body) { U.body.visible = show; U.body.scale.set(1, sy, 1); }
        if (U.roof) { U.roof.visible = show; U.roof.scale.set(1, sy, 1); }
      }
      if (done) this._farm(v, e); else { U.fur.visible = false; U.crops.count = 0; v.farmKey = -1; if (v._farmK && v._farmK.length) v._farmK[0] = -1; }
      return;
    }
    const p = moveP != null ? moveP : (e.done ? 1 : Math.max(0, Math.min(1, e.progress || 0)));
    let consOn = false;
    if (!e.done || v.cons || moveActive) {
      const cc = this._consCtx; cc.fx = this.fx; cc.color = this._color(e.owner); cc.time = this.t;
      try { consOn = updateConstruction(v, e, p, dt, y, vis, cc, moveActive); }
      catch (err) { if (!v.consErr) { v.consErr = 1; console.warn('[entities] construction rig failed:', e.type, err); } try { disposeConstruction(v); } catch (e2) { v.cons = null; } v.prog = -1; }
    }
    if (!consOn && e.done && !fogd && (e.hp !== v.lastHp || v.repT > 0 || v.repRig)) { try { updateRepair(v, e, dt); } catch (err) { /* visual only */ } }
    if (!consOn && p !== v.prog) {
      v.prog = p;
      const bs = Math.min(1, p / .85);
      U.body.visible = bs > .02; U.body.scale.y = Math.max(.02, bs);
      const rs = (p - .85) / .15;
      U.roof.visible = rs > 0; U.roof.scale.y = Math.max(.02, Math.min(1, rs));
      U.roof.position.y = 0;
      U.scaf.visible = p < 1;
      if (U.wallScaf) U.scaf.scale.y = .3 + .7 * Math.min(1, p * 1.6); // scaffold poles rise with the work
      if (U.spin) U.spin.visible = p >= 1;
    }
    if (U.spin && vis && e.done) U.spin.rotation[U.spinAxis] += dt * U.spinSpeed;
    if (U.live) { try { seaAnimBuilding(this, v, e, dt, this.t, U); } catch (err) { /* visual only */ } }
    const dmg = fogd ? v.damaged : e.done && e.hp < e.maxHp * .5;   // (in the fog: the damage last seen)
    if (dmg !== v.damaged) this._tint(v, dmg);
    if (!vis || fogd || !this.fx || !this.fx.smoke || !e.done) return;
    v.smokeT -= dt;
    if (v.smokeT <= 0) {
      const s = e.size || 1;
      if (dmg) {
        v.smokeT = .5 + Math.random() * .6;
        this.fx.smoke(e.x + (Math.random() - .5) * s * .6, y + v.h * (.5 + Math.random() * .4), e.z + (Math.random() - .5) * s * .6);
      } else if (U.chim.length && (e.type === 'house' || e.type === 'blacksmith' || e.type === 'factory' || e.type === 'temple' || v.age >= 4)) {
        this._emitChimSmoke(v, e);
      } else v.smokeT = 5;
    }
  }

  // a finished building that looks exactly like its static model this frame (may be merged into its chunk)
  _static(v, e, vis, fogd) {
    if (!vis || !e.done || e.dead || v.cons || v.moveBuildT != null || v.pop > 0 || v.damaged) return false;
    const r = v.root, U = r.userData, k = v.k || 1;
    if (r.rotation.y !== bYaw(e.type, e.rot) && !fogd) return false;   // (still turning)
    if (!r.visible || r.scale.x !== k || r.scale.y !== k || r.scale.z !== k || (U.scaf && U.scaf.visible && U.scaf.children.length)) return false;   // (an empty scaffold group, e.g. a farm's, is no scaffold)
    return grpStatic(U.slab) && grpStatic(U.body) && grpStatic(U.roof);
  }
  // pasture sheep -> shared instanced batches (same matrices the sheep meshes had), culled outside camera + shadow
  _sheep(v, vis, y, camFr, shFr) {
    const U = v.root.userData, live = U.live, sl = U.sheepSlots, on = !!this.batching;
    if (U.sheepInst !== on) { U.sheepInst = on; for (let i = 0; i < sl.length; i++) sl[i].o.visible = !on; }
    if (!on || !vis || !live.visible) return;
    if (camFr) {
      _ps.center.set(v.x, (y || 0) + .5, v.z);
      _ps.radius = ((v.e && v.e.size) || 6) * .75 + 2;
      if (!camFr.intersectsSphere(_ps) && (!shFr || !shFr.intersectsSphere(_ps))) return;
    }
    live.updateWorldMatrix(true, true);
    const own = live.userData.herd && horseReady();
    if (own) for (const h of live.userData.herd) {
      const u = h.userData, w = u.steppe || (u.steppe = horseLook(u.coat, 0)), dt = Math.min(.1, Math.max(0, this.t - (u.at == null ? this.t : u.at))); u.at = this.t;
      // (its walk is timed by the ground it covers, its feet on it; turning on the spot it steps slowly)
      const go = u.ph - (u.ph0 == null ? u.ph : u.ph0); u.ph0 = u.ph;
      horseStep(w, u.mode || 'idle', u.mode === 'walk' ? go / 26 / .46 : dt / 6, dt);
      this._horses().push(h.matrixWorld.elements, w, u.k || .58);
    }
    for (let i = 0; i < sl.length; i++) {
      const s = sl[i];
      if (!s.sh.visible || (own && s.herd)) continue;
      let b = s.b;
      if (!b || b.disposed) {
        b = this._shb.get(s.k);
        if (!b) { b = new IBatch(this.scene, s.o.geometry, s.o.material, 0, s.o.castShadow, s.o.receiveShadow); b._k = s.k; this._shb.set(s.k, b); }
        s.b = b;
      }
      b.push(s.o.matrixWorld.elements);
    }
  }
  // fish shoals -> shared instanced batches, frustum-culled (same matrices and visibility as the individual meshes)
  _fish(v, vis, fr) {
    const U = v.root.userData, sl = U.fishSlots, on = !!this.batching;
    if (U.fishInst !== on) {
      U.fishInst = on;
      for (let i = 0; i < sl.length; i++) sl[i].o.visible = !on;
      v.root.matrixWorldAutoUpdate = !on;
      if (on) v.root.updateMatrixWorld(true);
      this._syncRoot(v);
    }
    if (!on) { if (vis) try { seaAnimFish(v, this.t); } catch (err) { /* visual only */ } return; }
    if (!vis) return;
    if (fr) {
      _fs.center.set(v.x, .05, v.z);
      if (!fr.intersectsSphere(_fs)) return;
    }
    try { seaAnimFish(v, this.t); } catch (err) { /* visual only */ }
    v.root.updateMatrixWorld(true);
    for (let i = 0; i < sl.length; i++) {
      const s = sl[i];
      if (s.p && !s.p.visible) continue;
      let b = s.b;
      if (!b || b.disposed) {
        b = this._fb.get(s.k);
        if (!b) { b = new IBatch(this.scene, s.o.geometry, s.o.material, s.o.renderOrder || 0, s.o.castShadow, s.o.receiveShadow); b._k = s.k; this._fb.set(s.k, b); }
        s.b = b;
      }
      b.push(s.o.matrixWorld.elements);
    }
  }

  _animHuman(v, e, t, gt, riding) {
    const P = v.P, a = e.anim;
    let ll = 0, rl = 0, la = 0, ra = 0, lean = 0, bob = 0, hy = 0, tool = '', thrust = 0;
    if (a === 'walk') {
      const s = Math.sin(t * 10);
      ll = s * .7; rl = -s * .7; la = -s * .5; ra = s * .5; bob = Math.abs(s) * .035;
      if (P.gun) ra = -.7; if (P.bow) la = -.5;
      if (P.staff) { ra = -.3 + s * .12; ll *= .5; rl *= .5; }   /* healer: short steps under the robe, staff held upright */
    } else if (a === 'chop' || a === 'mine' || a === 'build' || a === 'farm' || a === 'forage') {
      const s = Math.sin(t * 7.5);
      if (a === 'forage') { ra = -.9 + s * .4; la = -.9 - s * .4; lean = .75; }
      else if (a === 'farm') { ra = -1.0 + s * .6; la = -.7 + s * .4; lean = .45 + s * .12; tool = 'hoe'; }
      else { ra = -1.6 + s * 1.05; la = -.5 + s * .2; lean = .18 + s * .14; tool = a === 'chop' ? 'axe' : a === 'mine' ? 'pick' : 'hammer'; }
    } else if (a === 'attack') {
      const k = gt - (e.attackT == null ? -9 : e.attackT);
      if (P.bow) { la = -1.5; ra = k >= 0 && k < .25 ? -1.5 : -1.1 - Math.min(.4, Math.max(0, k - .25) * .6); }
      else if (P.gun) { la = -1.25; ra = -1.5; if (k >= 0 && k < .25) { ra -= (.25 - k) * 2; lean = -(.25 - k) * .5; } }
      else if (P.spear) { ra = -1.35; la = -.6; if (k >= 0 && k < .34) { const p = k / .34; thrust = Math.sin(p * PI); ra = -1.5; lean = thrust * .32; la = -.9; } }
      else if (k >= 0 && k < .38) { const p = k / .38; ra = -2.5 + p * 2.3; lean = Math.sin(p * PI) * .3; la = -.5; }
      else { ra = -1.0 + Math.sin(t * 3) * .08; la = -.5; }
    } else {
      bob = Math.sin(t * 2) * .008; hy = Math.sin(t * .55) * .5;
      la = Math.sin(t * 1.3) * .05; ra = P.gun ? -.75 : P.staff ? -.3 + la : -la;
    }
    if (!riding) { P.legL.rotation.x = ll; P.legR.rotation.x = rl; P.torso.position.y = .38 + bob; }
    P.armL.rotation.x = la; P.armR.rotation.x = ra; P.torso.rotation.x = lean; P.head.rotation.y = hy;
    if (P.spear) { if (v.az0 === undefined) v.az0 = P.armR.position.z; P.armR.position.z = v.az0 + thrust * .3; }
    if (P.tools) {
      if (tool !== v.tool) { if (v.tool) P.tools[v.tool].visible = false; if (tool) P.tools[tool].visible = true; v.tool = tool; }
      const c = e.carry && e.carry.amount > 0 ? e.carry.type : '';
      if (c !== v.carry) {
        v.carry = c; P.bundle.visible = !!c;
        // (instanced units: the load is drawn through a shared batch per material in _emit, its own mesh only moves)
        v.carryM = c ? CARRY_M[c] || MT.wood : null;
        if (c) P.bundle.material = v.slots ? HIDE_M : v.carryM;
      }
    }
  }

  // Erlik Han on his bull (owner 2026-12-23: "boğanın üstünde gibi hareket etmiyor"): he never steps or swings his arms. The
  // bull walks, heavy, the diagonal legs together; he sits it, swaying from the hips, the reins in his left hand, the staff
  // upright in his right. He strikes by lowering the staff at the foe; when he calls the dead the bull rears and he lifts both hands
  _animLord(v, e, t, gt, walking) {
    const P = v.P, w = v.bw = (v.bw || 0) + ((walking ? 1 : 0) - (v.bw || 0)) * .12, s = t * 5.2, sm = (x) => x * x * (3 - 2 * x), cl = (x) => Math.max(0, Math.min(1, x));
    const k = e.attackT == null ? 9 : gt - e.attackT, c = e.castT == null ? 9 : gt - e.castT;
    const call = c >= 0 && c < 2 ? sm(cl(c / .35)) * sm(cl((2 - c) / .7)) : 0, hit = (k >= 0 && k < 1 ? sm(cl(k / .12)) * sm(cl((1 - k) / .75)) : 0) * (1 - call);
    for (let i = 0; i < 4; i++) P.ml[i].rotation.x = Math.sin(s + (i === 0 || i === 3 ? 0 : PI)) * .42 * w * (1 - call) + (i < 2 ? -.75 * call + Math.sin(t * 9 + i * 2) * .12 * call : .34 * call);
    const r = .34 * call, sway = Math.sin(s) * .045 * w + Math.sin(t * .8) * .008, bob = Math.abs(Math.sin(s)) * .03 * w + Math.sin(t * 1.6) * .006 * (1 - w);
    P.mount.rotation.x = -r; P.mount.position.y = bob + .48 * Math.sin(r); P.mount.position.z = -.48 * (1 - Math.cos(r)); P.mount.rotation.z = Math.sin(s) * .018 * w;
    P.mhead.rotation.x = .1 + Math.sin(s * 2) * .05 * w + Math.sin(t * .9) * .05 * (1 - w) + r * .5 - hit * .12; P.mhead.rotation.y = Math.sin(t * .47) * .12 * (1 - w) * (1 - call);
    const lean = r * .8 + Math.sin(s * 2 + .6) * .025 * w + hit * .1;
    P.torso.rotation.x = lean; P.torso.rotation.z = -sway; P.head.rotation.x = -call * .25; P.head.rotation.y = Math.sin(t * .4) * .35 * (1 - w * .6) * (1 - Math.max(hit, call));
    const la = -1.02 + Math.sin(s * 2) * .03 * w, ra = -.62 + Math.sin(s * 2 + 1) * .02 * w;
    P.armL.rotation.x = la + (-2.5 - la) * call; P.armL.rotation.z = -.32 * (1 - call) + .35 * call;
    P.armR.rotation.x = ra + (-1.45 - ra) * hit + (-2.55 - ra) * call; P.armR.rotation.z = -.12 - .2 * call;
    P.staffP.rotation.x = -P.armR.rotation.x - lean + r + hit * .95; P.staffP.rotation.z = -P.armR.rotation.z + sway;
    P.mtail.rotation.z = Math.sin(t * 1.9) * .3; P.orbs.rotation.y = t * (.7 + call * .5) + (v.osp = (v.osp || 0) + call * .06); P.orbs.position.y = 1.3 + Math.sin(t * 1.3) * .06 + call * .5;
  }

  // gp / amp (deer): a gait phase and leg swing that follow the drawn speed; others step at a fixed pace
  _animHorse(v, e, t, walking, gp, amp) {
    const hl = v.P.hl;
    if (walking) {
      const ph = gp === undefined ? t * 11 : gp, A = amp === undefined ? .7 : amp;
      const s = Math.sin(ph), c = Math.cos(ph);
      hl[0].rotation.x = s * A; hl[3].rotation.x = s * A; hl[1].rotation.x = -s * A; hl[2].rotation.x = -s * A;
      v.P.hbody.position.y = Math.abs(c) * .04 * A / .7; v.P.hhead.rotation.x = s * .08;
    } else {
      hl[0].rotation.x = hl[1].rotation.x = hl[2].rotation.x = hl[3].rotation.x = 0;
      v.P.hbody.position.y = 0; v.P.hhead.rotation.x = Math.sin(t * .7) * .12 + (v.rig === 'deer' && !v.P.wolfU && Math.sin(t * .23) > .3 ? .8 : 0);
    }
  }

  _updUnit(v, e, dt, time, gt) {
    if (e.kind === 'unit' && !e.dead) {
      const age = this._vage(v, e);
      if (age !== v.age || v.utype !== e.type) { this._buildUnitMesh(v, e, age); v.pop = .5; }
      else if (v.rig === 'cav' && !v.P.steppe && DRESS && INSTANCED && horseReady()) this._buildUnitMesh(v, e, age);   // (the steppe horse arrived)
      else if (v.rig === 'ship' && !v.P.glb && SEA_UNITS[e.type] && shipModelReady(e.type)) this._buildUnitMesh(v, e, age);   // (its generated model arrived)   // (type: a final-form upgrade)
    }
    if (v.pop > 0) this._pop(v, dt);
    const map = this.game.map, k = 1 - Math.exp(-32 * dt);
    const dx = e.x - v.x, dz = e.z - v.z, ox = v.x, oz = v.z, snap = dx * dx + dz * dz > 9;
    if (snap) { v.x = e.x; v.z = e.z; v.vx = 0; v.vz = 0; }
    else if (v.P && v.P.ship) {
      // (owner 2026-12-11: "gemiler bir anda duramaz", "geri gitmesi mantıksız") view only: the hull trails its sim spot a
      // little and eases onto it, so a stop is a glide that only slows down, never passes the spot or backs up
      const ks = 1 - Math.exp(-3 * dt); v.x += dx * ks; v.z += dz * ks;
    } else { v.x += dx * k; v.z += dz * k; }
    let dr = (e.rot || 0) - v.rot;
    while (dr > PI) dr -= PI * 2; while (dr < -PI) dr += PI * 2;
    v.rot += dr * (1 - Math.exp(-(v.P && v.P.ship ? 3.2 : 24) * dt));   // (ships swing round slowly, like a heavy hull: view only)
    const y = map.heightAt(v.x, v.z);
    const root = v.root, inner = v.inner, P = v.P, t = time + v.phase;
    root.position.set(v.x, y, v.z); root.rotation.y = v.rot;
    if (v.rig === 'ship') { try { return seaAnimUnit(this, v, e, dt, t, gt, y); } catch (err) { return y; } }
    if (e.kind === 'resource' && e.alive === false && !e.dead) { inner.rotation.z = PI / 2; inner.position.y = .12; return y; }   // a hunted animal's carcass lies on its side
    if (e.dead || e.anim === 'die') {
      const d = Math.max(0, gt - (e.deathTime == null ? gt : e.deathTime)), p = Math.min(1, d / .5);
      if (v.rig === 'human' && !P.mount) { inner.rotation.x = -PI / 2 * p; inner.position.y = .08 * p - (d > 2 ? (d - 2) * .22 : 0); }
      else { inner.rotation.z = PI / 2 * p * (v.rig === 'cav' || v.rig === 'deer' || v.rig === 'cart' || P.mount ? 1 : .35); inner.position.y = .12 * p - (d > 2 && e.kind !== 'resource' ? (d - 2) * .3 : 0); }   // (a predator carcass stays lying until hunted out)
      return y;
    }
    const walking = e.anim === 'walk';
    switch (v.rig) {
      case 'human': if (P.mount) this._animLord(v, e, t, gt, walking); else this._animHuman(v, e, t, gt, false); break;
      case 'cav':
        if (P.steppe) {
          const sp = snap || !(dt > 0) ? 0 : Math.hypot(v.x - ox, v.z - oz) / dt;
          v.spd = (v.spd || 0) + (sp - (v.spd || 0)) * Math.min(1, dt * 8);
          if (!P.steppe.on) { P.steppe.on = true; P.steppe.ph = (v.phase * .37) % 1; }   // (a troop does not step as one)
          horseRide(P.steppe, walking, v.spd / (inner.scale.x * HORSE_SCALE), dt); horseSeat(P.steppe, P.hbody);
        } else this._animHorse(v, e, t, walking);
        this._animHuman(v, e, t, gt, true); break;
      case 'deer': {
        // the sim moves deer without an anim state (they are resources, e.anim stays unset): walk while the drawn
        // position moves, with stride rate and swing following the speed (slow wander vs a flight from a hunter)
        const sp = snap || !(dt > 0) ? 0 : Math.hypot(v.x - ox, v.z - oz) / dt;
        v.spd = (v.spd || 0) + (sp - (v.spd || 0)) * Math.min(1, dt * 8);
        const mv = v.spd > .12;
        if (mv) v.gph = (v.gph || 0) + dt * Math.min(16, 5 + v.spd * 5);
        this._animHorse(v, e, t, mv, v.gph, .4 + .3 * Math.min(1, v.spd / 2));
        // a Bozkurt biting: lunge forward with the head down, then pull back
        if (P.wolfU) {
          const q = gt - (e.attackT == null ? -9 : e.attackT);
          const k = e.anim === 'attack' && q >= 0 && q < .4 ? Math.sin(q / .4 * PI) : 0;
          P.hbody.position.z = k * .12; if (k) P.hhead.rotation.x = .35 * k;
        }
        break;
      }
      case 'cart': this._animHorse(v, e, t, walking); break;
      case 'ram': {
        const q = gt - (e.attackT == null ? -9 : e.attackT);
        P.log.position.z = e.anim === 'attack' && q >= 0 && q < .5 ? Math.sin(q / .5 * PI) * .35 - .1 : 0; break;
      }
      case 'catapult': {
        const q = gt - (e.attackT == null ? -9 : e.attackT);
        P.arm.rotation.x = q >= 0 && q < .2 ? -.4 + q / .2 * 1.9 : q >= .2 && q < 1.2 ? 1.5 - (q - .2) * 1.9 : -.4; break;
      }
      case 'cannon': {
        const q = gt - (e.attackT == null ? -9 : e.attackT);
        P.barrel.position.z = q >= 0 && q < .5 ? -.22 * (1 - q / .5) : 0; break;
      }
    }
    const fx = this.fx;
    if (fx) {
      if (walking && v.rig !== 'human' && v.rig !== 'deer' && fx.puff) {
        v.dustT = (v.dustT || 0) - dt;
        if (v.dustT <= 0) { v.dustT = .22 + Math.random() * .12; fx.puff(v.x - Math.sin(v.rot) * .35, y, v.z - Math.cos(v.rot) * .35); }
      }
      if (e.attackT != null && e.attackT !== v.lastAtk) {
        const first = v.lastAtk === undefined; v.lastAtk = e.attackT;
        const big = v.rig === 'cannon';
        if (!first && fx.muzzle && (big || P.gun) && gt - e.attackT < .35) {
          const fxd = Math.sin(v.rot), fzd = Math.cos(v.rot), r = big ? 1.0 : .62;
          fx.muzzle(v.x + fxd * r, y + (big ? .5 : .78) * (big ? 1 : USCALE * .9), v.z + fzd * r, fxd, fzd, big);
        }
      }
    }
    if (P.wheels && walking) { const w = P.wheels; for (let i = 0; i < w.length; i++) w[i].rotation.x += dt * 6; }
    // (2026-12-13, owner: "Evren biraz uçsun") the Evren dragon flies: it rises after it is trained, glides above
    // the ground with a slow heave (stronger while it moves) and swoops down a little as it breathes fire. View only:
    // the sim still has it on the ground (hits, paths, selection), and the shadow stays below it
    if (e.type === 'evren') {
      v.flyK = Math.min(1, (v.flyK || 0) + dt * .6);
      const q = gt - (e.attackT == null ? -9 : e.attackT), dive = e.anim === 'attack' && q >= 0 && q < .8 ? Math.sin(q / .8 * PI) * .7 : 0;
      const lift = v.flyK * (2.4 + Math.sin(t * 1.7) * (walking ? .35 : .2) - dive);
      // (the rig may or may not have written its own y / tilt this frame: what we set last time is not added to again)
      const ip = inner.position, ir = inner.rotation;
      if (v._flySetY === undefined || ip.y !== v._flySetY) v._flyBaseY = ip.y;
      if (v._flySetR === undefined || ir.x !== v._flySetR) v._flyBaseR = ir.x;
      ip.y = v._flyBaseY + lift; ir.x = v._flyBaseR + (walking ? -.12 : 0) * v.flyK + Math.sin(t * 1.7 + 1) * .04;
      v._flySetY = ip.y; v._flySetR = ir.x; v.fly = lift;
    }
    return y;
  }

  // instanced unit segments: one InstancedMesh per shared merged geometry, refilled every frame with the
  // world matrices of the on-screen units (their roots skip the scene's own matrix pass: updated here instead);
  // selection rings go the same way, one batch per ring material
  _emit(v) {
    const root = v.root, sl = v.slots;
    if (v.gp && EntityView.gpuPose) return this._emitP(v);   // (EntityView.gpuPose = false: the CPU path, for A/B checks)
    // update only visible children (skips hidden villager tools, hidden bundle/ring, and invisible pick proxy)
    root.updateMatrix();
    root.matrixWorld.copy(root.matrix);
    const rch = root.children;
    for (let i = 0, l = rch.length; i < l; i++) updVisMat(rch[i], root.matrixWorld);
    if (v.P && v.P.steppe && v.inner.visible) this._horses().push(v.inner.matrixWorld.elements, v.P.steppe);
    outer: for (let i = 0; i < sl.length; i++) {
      const s = sl[i];
      for (let o = s.p; o && o !== root; o = o.parent) if (!o.visible) continue outer;
      let b = s.b;
      if (!b || b.disposed) {
        if (s.m) {
          b = this._glbB.get(s.k);
          if (!b) { b = new IBatch(this.scene, s.g, s.m, s.order || 0, s.cast, s.recv); b._k = s.k; this._glbB.set(s.k, b); }
        } else {
          b = this._ib.get(s.g);
          if (!b) { b = new IBatch(this.scene, s.g, UMAT, 0, s.g.userData.cast !== false, s.g.userData.recv !== false); b._k = s.g; this._ib.set(s.g, b); }
        }
        s.b = b;
      }
      b.push(s.p.matrixWorld.elements);
    }
    this._emitExtra(v);
  }
  // (GPU_POSE) a human / cav: only the anchors get world matrices here (inner; a cav's hbody, rider pivot and the
  // rider's fixed legs), the pivots below them are posed by the shader from the angles _animHuman / _animHorse set
  _emitP(v) {
    const root = v.root, gp = v.gp, P = v.P;
    root.updateMatrix();
    root.matrixWorld.copy(root.matrix);
    const rch = root.children, inner = v.inner;
    for (let i = 0, l = rch.length; i < l; i++) if (rch[i] !== inner) updVisMat(rch[i], root.matrixWorld);
    if (!inner.visible) return this._emitExtra(v);
    const ns = gp.nodes;
    for (let i = 0; i < ns.length; i++) {
      const o = ns[i];
      if (o._fe) fastLocal(o); else if (o.matrixAutoUpdate) o.updateMatrix();
      o.matrixWorld.multiplyMatrices(o.parent.matrixWorld, o.matrix);
    }
    if (P.steppe) this._horses().push(inner.matrixWorld.elements, P.steppe);
    const pa = gp.pa, T = P.torso;
    pa[0] = P.armL.rotation._x; pa[1] = P.armR.rotation._x; pa[2] = T.rotation._x; pa[3] = T.position.y;
    const hy = P.head.rotation._y, az = P.armR.position.z;
    const body = gp.body && P.legL.visible && P.legR.visible && T.visible && P.head.visible && P.armL.visible && P.armR.visible;
    const sl = body ? gp.tools : v.slots;
    if (body) {
      let b = gp.batch;
      if (!b || b.disposed) {
        b = this._ib.get(gp.body);
        if (!b) { b = new IBatch(this.scene, gp.body, UMAT, 0, true, true); b._k = gp.body; this._ib.set(gp.body, b); }
        gp.batch = b;
      }
      b.pushP(inner.matrixWorld.elements, null, pa, hy, az, P.legL.rotation._x, P.legR.rotation._x);
    }
    outer: for (let i = 0; i < sl.length; i++) {
      const s = sl[i];
      for (let o = s.p; o && o !== root; o = o.parent) if (!o.visible) continue outer;
      let b = s.b;
      if (!b || b.disposed) {
        b = this._ib.get(s.g);
        if (!b) { b = new IBatch(this.scene, s.g, UMAT, 0, s.g.userData.cast !== false, s.g.userData.recv !== false); b._k = s.g; this._ib.set(s.g, b); }
        s.b = b;
      }
      b.pushP(s.a.matrixWorld.elements, s.sg, pa, hy, az, s.ang ? s.ang.rotation._x : 0);
    }
    const bu = v.carryM && P.bundle;
    if (bu && bu.visible) {   // the carried load: its world matrix through the torso, on the CPU (carriers only)
      if (T._fe) fastLocal(T); else T.updateMatrix();
      T.matrixWorld.multiplyMatrices(T.parent.matrixWorld, T.matrix);
      if (bu._fe) fastLocal(bu); else bu.updateMatrix();
      bu.matrixWorld.multiplyMatrices(T.matrixWorld, bu.matrix);
    }
    this._emitExtra(v);
  }
  _horses() {   // the one batch of every steppe horse on screen (horse-batch.js)
    let b = this._hb.get('at');
    if (!b || b.disposed) this._hb.set('at', b = new HorseBatch(this.scene));
    return b;
  }
  _emitExtra(v) {
    const root = v.root;
    const bu = v.carryM && v.P && v.P.bundle;
    if (bu && bu.material === HIDE_M && bu.visible) {
      let on = true; for (let o = bu.parent; o && o !== root; o = o.parent) if (!o.visible) { on = false; break; }
      if (on) {
        let b = v.carryB;
        if (!b || b.disposed || b.mat !== v.carryM) {
          b = this._cb.get(v.carryM);
          if (!b) { b = new IBatch(this.scene, bu.geometry, v.carryM, 0, bu.castShadow, bu.receiveShadow); b._k = v.carryM; this._cb.set(v.carryM, b); }
          v.carryB = b;
        }
        b.push(bu.matrixWorld.elements);
      }
    }
    const r = v.ring;
    if (r && r.visible) {
      let b = v.ringB;
      if (!b || b.disposed || b.mat !== r.material) {
        const rk = r.geometry === G.shipRing ? 's:' + r.material.uuid : r.material;
        b = this._rb.get(rk);
        if (!b) { b = new IBatch(this.scene, r.geometry, r.material, 5, false, false); b._k = rk; this._rb.set(rk, b); }
        v.ringB = b;
      }
      b.push(r.matrixWorld.elements);
    }
  }
  _flushBatches() {
    const maps = this._batchMaps;
    for (let i = 0; i < maps.length; i++) {
      const M = maps[i];
      // (2026-12-14, units going invisible) a disposed batch leaves its map by the key it is stored under, not by its
      // _k: the GPU-posed body batch had no _k, stayed in _ib dead (mesh out of the scene) and every unit body pushed
      // into it after 600 empty frames was drawn nowhere, while its tools and head (other batches) still showed
      for (const [k, b] of M) if (b.flush()) M.delete(k);
    }
    this._hpB.flush(); this._hpF.flush();
  }

  // Arrows and bolts fly a ballistic arc (2026-11-15): drawn from the sim's own flight (sx/sy/sz -> tx/ty/tz, t / dur,
  // arc height), so they land on the tick the damage does, but on a clock that runs on between sim ticks (smooth at any
  // frame rate) and nose along the velocity: up, level at the apex, then diving onto the target. Per arrow (from its
  // id, view only) the lob is up to 20 % higher (never lower: it must clear the wall) and bends a little sideways, so a volley fans out instead of one
  // line. Bullets, stones and cannonballs follow the sim's position as before.
  _updProjectiles(dt = 0) {
    const arr = this.game.projectiles, map = this.game.map, fog = this.game.fog, N = map.size, f = this.frame;
    if (arr) for (let i = 0; i < arr.length; i++) {
      const p = arr[i];
      let r = this.projs.get(p.id);
      if (!r) {
        const by = p.magic && this.game.getEntity ? this.game.getEntity(p.srcId) : null, type = p.neft ? 'neft' : by && by.type === 'erlik' ? 'soul' : p.type === 'arrow' && p.bolt ? 'bolt' : PROJ[p.type] ? p.type : 'arrow';
        const hs = Math.imul(p.id ^ 0x9e3779b9, 0x85ebca6b) >>> 0, h1 = (hs & 1023) / 1023, h2 = ((hs >>> 10) & 1023) / 1023;
        r = { id: p.id, type, px: p.x, py: p.y, pz: p.z, qx: 0, qy: 0, qz: 0, qw: 1, seen: f, pt: p.t, off: 0, k: 1 + 0.2 * h1, w: (h2 - 0.5) * (type === 'bolt' ? 0.12 : 0.36) };
        this.projs.set(p.id, r);
      }
      r.seen = f;
      let x = p.x, y = p.y, z = p.z, vx = p.x - r.px, vy = p.y - r.py, vz = p.z - r.pz;
      if (p.type === 'arrow' && p.dur > 0) {
        if (p.t !== r.pt) { r.pt = p.t; r.off = 0; } else r.off = Math.min(r.off + dt, 1 / 30);
        const fr = Math.min(1, (p.t + r.off) / p.dur), dx = p.tx - p.sx, dz = p.tz - p.sz, dy = p.ty - p.sy, L = Math.hypot(dx, dz) || 1;
        const h = p.arc * r.k, nx = -dz / L, nz = dx / L, sw = r.w * Math.sin(fr * Math.PI), sv = r.w * Math.PI * Math.cos(fr * Math.PI);
        x = p.sx + dx * fr + nx * sw; z = p.sz + dz * fr + nz * sw; y = p.sy + dy * fr + 4 * h * fr * (1 - fr);
        vx = dx + nx * sv; vz = dz + nz * sv; vy = dy + 4 * h * (1 - 2 * fr);
      } else if (p.vx !== undefined && p.vz !== undefined) { vx = p.vx; vy = p.vy || 0; vz = p.vz; }
      if (vx * vx + vy * vy + vz * vz > 1e-8) {
        _m4.lookAt(_v2.set(x + vx, y + vy, z + vz), _v.set(x, y, z), _upY);
        _q.setFromRotationMatrix(_m4);
        r.qx = _q.x; r.qy = _q.y; r.qz = _q.z; r.qw = _q.w;
      } else {
        _q.set(r.qx, r.qy, r.qz, r.qw);
      }
      r.px = p.x; r.py = p.y; r.pz = p.z;
      const tx = x | 0, tz = z | 0;
      if (!fog || tx < 0 || tz < 0 || tx >= N || tz >= N || fog[tz * N + tx] === 2) {
        r.vis = f;
        if (p.neft && this.fx && this.fx.smoke && (r.sm = (r.sm || 0) + 1) % 5 === 0) this.fx.smoke(x, y, z);
        if (r.type === 'soul' && this.fx && (r.sm = (r.sm || 0) + 1) % 2 === 0) this.fx.burst('wisp', x, y, z);
        const d = PROJ[r.type];
        let b = this._pb.get(r.type);
        if (!b) { b = new IBatch(this.scene, d[0], d[1], 0, true, false); b._k = r.type; this._pb.set(r.type, b); }
        _m4.compose(_v.set(x, y, z), _q, _s.set(d[2], d[3], d[4]));
        b.push(_m4.elements);
      }
    }
    for (const r of this.projs.values()) {
      if (r.seen !== f) { if ((r.type === 'neft' || r.type === 'soul') && r.vis === r.seen && this.fx) this.fx.burst(r.type === 'neft' ? 'fire' : 'soul', r.px, r.py, r.pz); this.projs.delete(r.id); }
    }
  }

  // (2026-12-13, units spawned late went invisible: one entity that threw here stopped the whole pass, so every unit
  // after it in the list got no model) each entity on its own: a failing one is reported once per type and skipped
  _stepEnt(e, dt, f, tm, gt, map, fr, shFr, meId, tVer, fogVer, rev, spec, batchOn) {
    try { this._stepEnt0(e, dt, f, tm, gt, map, fr, shFr, meId, tVer, fogVer, rev, spec, batchOn); }
    catch (err) {
      const k = (e && e.kind) + ':' + (e && e.type), seen = this._stepErr || (this._stepErr = new Set());
      if (!seen.has(k)) { seen.add(k); console.error('[EntityView] ' + k + ' #' + (e && e.id), err); renderFault(k, err); }
      // a view left half built is thrown away and built again next frame (at most 3 times per entity)
      const v = e && this.views.get(e.id);
      const rb = this._rebuiltN || (this._rebuiltN = new Map()), n = rb.get(e && e.id) | 0;
      if (v && n < 3) { try { this._remove(v); } catch (er) { /* gone anyway */ } this.views.delete(e.id); if (rb.size > 5000) rb.clear(); rb.set(e.id, n + 1); }
    }
  }
  _stepEnt0(e, dt, f, tm, gt, map, fr, shFr, meId, tVer, fogVer, rev, spec, batchOn) {
    if (e.kind === 'resource' && e.type === 'tree') return;
    let v = this.views.get(e.id);
    if (!v) v = this._create(e);
    v.e = e; v.seen = f;
    const vis = !!this.game.isEntityVisible(e) && !e.aboard && !e.garrisoned;
    if (vis !== v.vis) { v.vis = vis; v.root.visible = vis; }
    const sel = this.selected.size > 0 && this.selected.has(e.id);
    let y, fogd = false;
    if (e.kind === 'building') {
      fogd = this._fogged(e);
      if (v._tVer !== tVer || v.x !== e.x || v.z !== e.z) {
        v._tVer = tVer;
        v._y = e.type === 'dock' ? dockY(map, e.x, e.z, e.tx, e.tz, e.size) : map.heightAt(e.x, e.z);   // (the dock's deck above the water, see dockY)
      }
      y = v._y;
      this._updBuilding(v, e, dt, y, vis, fogd);
      this._sb.sync(v, batchOn && this._static(v, e, vis, fogd), tm);
      if (v.root.userData.sheepSlots) this._sheep(v, vis, y, fr, shFr);
      if (sel && e.owner === meId && e.rally) this._flagB = e;
    } else if (v.rig) {
      if (!vis && !e.dead) { v.x = e.x; v.z = e.z; v.rot = e.rot || 0; return; }
      // off-screen (with a margin for shadows): no animation and no matrix updates; every pose is a function of
      // time, so it snaps to the right one on the first frame back in view
      if (fr) {
        const sp = v.rig === 'ship' ? _ss : _fs;
        sp.center.set(e.x, v.rig === 'ship' ? .5 : map.heightAt(e.x, e.z) + .5, e.z);
        if (!fr.intersectsSphere(sp)) {
          v.x = e.x; v.z = e.z; v.rot = e.rot || 0;
          if (v.P && v.rig === 'ship') { v.P.lx = e.x; v.P.lz = e.z; }
          if (!v.culled) { v.culled = true; v.root.matrixWorldAutoUpdate = false; }   // (instanced units: always off)
          v.root.visible = false;
          return;
        }
        if (v.culled) { v.culled = false; v.root.visible = vis; v.root.matrixWorldAutoUpdate = !v.slots; }
      }
      y = this._updUnit(v, e, dt, tm, gt);
    } else {
      if (v._tVer !== tVer) {
        v._tVer = tVer;
        const R = this.ctx.renderer;
        const rad = e.type === 'berries' ? .34 : (e.type === 'stone' || e.type === 'gold' || e.type === 'bor') ? .42 : 0;
        v._y = rad && R && R.slopeGroundY ? R.slopeGroundY(e.x, e.z, rad) - .04 : (R && R.heightAt ? R.heightAt(e.x, e.z) : map.heightAt(e.x, e.z));
      }
      y = v._y;
      if (e.amount !== v.lastAmt) {
        if (v.lastAmt !== -1) v.amtT = tm;   // (being gathered: drawn on its own for a while, see below)
        v.lastAmt = e.amount;
        const s = (e.scale || 1) * (.55 + .45 * Math.max(0, Math.min(1, e.amount / (e.maxAmount || e.amount || 1))));
        v.root.scale.setScalar(s);
      }
      v.root.position.set(e.x, y, e.z); v.x = e.x; v.z = e.z;
      if (e.type === 'fish') { this._fish(v, vis, fr); y = .02; }
      // stone, gold and berry bushes never move: merged per chunk like the finished buildings (static-batch.js),
      // except while being gathered (each trip shrinks them a little; 6 s after the last change they rejoin)
      else this._sb.sync(v, batchOn && vis && tm - (v.amtT == null ? -99 : v.amtT) > 6, tm);
    }
    if (sel && vis && !e.dead) this._ring(v, e); else if (v.ring && v.ring.visible) v.ring.visible = false;
    if (!v.rig) {
      const U = v.root.userData;
      const built = this._sb.isBuilt(v);
      this._syncRoot(v);
      const freeze = !!((built || U.fishInst || (e.kind === 'building' && e.done && !v.cons && v.moveBuildT == null && v.pop <= 0 && !batchOn)) && !(v.ring && v.ring.visible) && !(U.spin && U.spin.visible) && !U.live && !(v.repRig && v.repRig.visible));
      if (v.root.matrixWorldAutoUpdate === freeze) {
        if (freeze) v.root.updateMatrixWorld(true);
        v.root.matrixWorldAutoUpdate = !freeze;
      }
      if (e.kind === 'building') {
        const N = map.size, fog = this.game.fog;
        v._tile = Math.min(N - 1, Math.max(0, e.z | 0)) * N + Math.min(N - 1, Math.max(0, e.x | 0));
        v._fogTile = fog ? fog[v._tile] : 2;
        v._fogOwn = e.owner === meId || !!(this.game.isAlly && this.game.isAlly(e.owner, meId));
        v._chimOn = !!(U.chim && U.chim.length && (e.type === 'house' || e.type === 'blacksmith' || e.type === 'factory' || e.type === 'temple' || v.age >= 4));
        v._liveOn = !!(U.live && U.sheepSlots && batchOn);
        v._fogd = fogd; v._fogVer = fogVer; v._rev = rev; v._spec = spec; v._meId = meId;
        v._sv = e.sv; v._revT = e.revT; v._eRot = e.rot | 0; v._hp = e.hp; v._maxHp = e.maxHp; v._batching = batchOn;
        v._masked = !!(MASKED[e.type] && e.type !== 'dock'); v._hasGlb = !!U.glb; v._isFarm = e.type === 'farm';
        v.sleep = !!(
          e.done && !e.dead &&
          (built || !vis || !batchOn) &&
          !sel && !(v.ring && v.ring.visible) &&
          !v.cons && v.moveBuildT == null && !(v.repRig && v.repRig.visible) && !(v.repT > 0) && !(v.pop > 0) &&
          !v.damaged && e.hp === e.maxHp &&
          (e.type !== 'farm' || this._farmSame(v, e)) && !U.spin && (!U.live || v._liveOn) &&
          (fogd || v.ry === bYaw(e.type, e.rot)) &&
          !this._waves.has(e.owner) &&
          (fogd || v.age === this._age(e.owner))
        );
      } else if (e.type !== 'fish') {
        const N = map.size, fog = this.game.fog;
        v._tile = Math.min(N - 1, Math.max(0, e.z | 0)) * N + Math.min(N - 1, Math.max(0, e.x | 0));
        v._fogTile = fog ? fog[v._tile] : 2;
        v._fogVer = fogVer; v._rev = rev; v._spec = spec; v._meId = meId; v._batching = batchOn;
        v.sleep = !!(
          !e.dead && (built || !vis) &&
          !sel && !(v.ring && v.ring.visible) &&
          !(e.maxHp > 0 && e.hp < e.maxHp) &&
          (v.amtT == null || tm - v.amtT > 6.5)
        );
      }
    }
    const showHp = vis && !e.dead && e.maxHp > 0 && !(e.kind === 'building' && fogd) && (sel ? e.kind !== 'resource' || !!e.alive || !!e.live : ((e.kind !== 'resource' || e.live) && e.hp < e.maxHp));
    if (showHp) this._hp(v, e, true, y);
    if (v.slots && v.root.visible) this._emit(v);
  }

  update(dt, time, camFr, shFr) {
    const game = this.game, map = game.map;
    if (!map) return;
    this.frame++; this.t += dt; FX_T.value = this.t % 3600;
    const f = this.frame, gt = game.time || 0, tm = this.t;
    MINE_T.value = tm;
    const R = this.ctx.renderer, cam = R && R.camera;
    if (cam) { const me = cam.matrixWorld.elements; this._rx = me[0]; this._ry = me[1]; this._rz = me[2]; } else { this._rx = 1; this._ry = 0; this._rz = 0; }
    this._camQ = cam ? cam.quaternion : _hq;
    const fr = camFr || (cam ? this._frustum.setFromProjectionMatrix(_fm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)) : null);
    if (shFr === undefined && R && R.sun && R.sun.castShadow && R.renderer && R.renderer.shadowMap.enabled) {
      R.sun.updateMatrixWorld(); R.sun.shadow.updateMatrices(R.sun); shFr = R.sun.shadow.getFrustum();
    }
    this._flagB = null;
    const meId = this._me();
    const fogVer = game.fogVersion | 0, rev = !!game.reveal, players = game.players;
    const spec = !!(players && players[meId] && players[meId].spectator);
    const hasSel = this.selected.size > 0, batchOn = !!this.batching, curGlbV = glbVersion();
    const bs = game.buildings, fog = game.fog;
    if (!this._hasEv) {
      const bl = bs ? bs.length : 0, bfv = game._bFogVer || 0;
      if (bl !== this._bLen || bfv !== this._bFogV) { this._bLen = bl; this._bFogV = bfv; this._linksVer++; }
    }
    if (this._linksBuilt !== this._linksVer) { this._buildLinks(); this._linksBuilt = this._linksVer; }
    const tVer = this._terrainVer, linksVer = this._linksVer;
    if (game.buildings || game.units) {
      if (bs) {
        const views = this.views, fx = this.fx;
        for (let i = 0; i < bs.length; i++) {
          const e = bs[i], v = views.get(e.id);
          if (v && v.sleep) {
            const p = players[e.owner], age = p ? (p.age | 0) : 0;
            if (
              e.done && !e.dead &&
              e.hp === v._hp && e.maxHp === v._maxHp &&
              e.x === v.x && e.z === v.z && (e.rot | 0) === v._eRot &&
              v._tVer === tVer &&
              (!v._masked || v._maskVer === linksVer) &&
              (v._fogOwn || v._fogVer === fogVer || !fog || fog[v._tile] === v._fogTile) &&
              v._rev === rev && v._spec === spec && v._meId === meId &&
              e.sv === v._sv && e.revT === v._revT && !(e.revT !== undefined && gt - e.revT < 4.5) &&
              (v._fogd || age === v.age) &&
              ((v._hasGlb && !v._glbPart) || v.glbv === curGlbV) &&
              (!v._isFarm || this._farmSame(v, e)) &&   // (a plot grew, was sown or cut, or the crop model arrived: redraw)
              (!hasSel || !this.selected.has(e.id)) &&
              v._batching === batchOn
            ) {
              v._fogVer = fogVer;
              v.seen = f;
              if (v._liveOn) {
                try { seaAnimBuilding(this, v, e, dt, tm, v.root.userData); } catch (err) { /* visual only */ }
                this._sheep(v, v.vis, v._y, fr, shFr);
              }
              if (v._chimOn && v.vis && !v._fogd && fx && fx.smoke) {
                v.smokeT -= dt;
                if (v.smokeT <= 0) this._emitChimSmoke(v, e);
              }
              continue;
            }
            v.sleep = false;
          }
          this._stepEnt(e, dt, f, tm, gt, map, fr, shFr, meId, tVer, fogVer, rev, spec, batchOn);
        }
      }
      if (game.units) for (let i = 0; i < game.units.length; i++) this._stepEnt(game.units[i], dt, f, tm, gt, map, fr, shFr, meId, tVer, fogVer, rev, spec, batchOn);
      if (game.deer) for (let i = 0; i < game.deer.length; i++) this._stepEnt(game.deer[i], dt, f, tm, gt, map, fr, shFr, meId, tVer, fogVer, rev, spec, batchOn);
      const sr = this._statRes, views = this.views;
      for (let i = sr.length - 1; i >= 0; i--) {
        const e = sr[i];
        if (!e || e.dead || !game.entities.has(e.id)) { sr[i] = sr[sr.length - 1]; sr.pop(); continue; }
        const v = views.get(e.id);
        if (v && v.sleep) {
          if (
            e.amount === v.lastAmt && v._tVer === tVer &&
            (v._fogVer === fogVer || !fog || fog[v._tile] === v._fogTile) &&
            v._rev === rev && v._spec === spec && v._meId === meId &&
            (!hasSel || !this.selected.has(e.id)) && v._batching === batchOn
          ) { v._fogVer = fogVer; v.seen = f; continue; }
          v.sleep = false;
        }
        this._stepEnt(e, dt, f, tm, gt, map, fr, shFr, meId, tVer, fogVer, rev, spec, batchOn);
      }
    } else {
      for (const e of game.entities.values()) this._stepEnt(e, dt, f, tm, gt, map, fr, shFr, meId, tVer, fogVer, rev, spec, batchOn);
    }
    const flagB = this._flagB;
    // (2026-12-13) a failing projectile / culling pass must never keep the unit batches from being flushed
    try { this._updProjectiles(dt); } catch (err) { renderFault('projectiles', err); }
    this._flushBatches();
    const dead = this._dead; dead.length = 0;
    for (const v of this.views.values()) {
      if (v.seen === f) continue;
      // a rival's known town center that fell in the fog stays drawn (not pickable) until someone sees the spot
      if (v.kind === 'building' && v.e && v.e.known && this._fogged(v.e)) {
        if (!v.ghost) { v.ghost = 1; v.vis = true; v.root.visible = true; this._syncRoot(v); const i = this.proxies.indexOf(v.proxy); if (i >= 0) this.proxies.splice(i, 1); }
        continue;
      }
      dead.push(v);
    }
    for (let i = 0; i < dead.length; i++) this._remove(dead[i]);
    try { this._sb.flush(tm); this._sb.cull(fr, shFr, camFr && R ? R._frM : null); this._cullBChunks(fr, shFr); } catch (err) { renderFault('static', err); }
    if (flagB) {
      const r = flagB.rally;
      this.flag.visible = true; this.flag.position.set(r.x, map.heightAt(r.x, r.z), r.z);
      if (FX_ON) this.flagCloth.material = flagMat(this._color(meId));
      else { this.flagCloth.material = mat(this._color(meId), .8, 0); this.flagCloth.scale.y = .26 * (1 + Math.sin(tm * 5) * .06); }
    } else if (this.flag.visible) this.flag.visible = false;
  }

  pick(raycaster, opts = null) {
    // instanced units skip updating their invisible pick proxy during _emit: refresh them on demand here
    for (let i = 0; i < this.proxies.length; i++) {
      const p = this.proxies[i], v = p.userData.view;
      if (v && v.slots && v.vis && !v.culled && v.root) p.matrixWorld.multiplyMatrices(v.root.matrixWorld, p.matrix);
    }
    _hits.length = 0;
    raycaster.intersectObjects(this.proxies, false, _hits);
    // Walkable flat/pen plots (farm, pasture) hold working villagers inside their proxy footprint: never let
    // the plot's proxy box steal clicks from a unit hit along the same ray (unless a solid obstacle sits in front).
    // Enemy units behind an own/allied building (and own units behind thin fortifications) stay selectable only when
    // preferBehind is enabled and the unit's screen position is right under the cursor.
    const g = this.game, me = g ? (g.me ?? 0) : -1;
    let unitId = null, unitD = 1e18, unitView = null, enemyUnitId = null, enemyUnitD = 1e18, enemyUnitView = null;
    let solidId = null, solidD = 1e18, solidView = null, flatId = null, flatD = 1e18;
    for (let i = 0; i < _hits.length; i++) {
      const h = _hits[i], v = h.object.userData.view;
      if (!v || !v.vis || v.culled || !v.e || v.e.dead) continue;
      if (h.distance >= solidD && h.distance >= unitD && (!g || h.distance >= enemyUnitD)) break;
      // For a finished dock GLB, test the ray against the actual 3D dock mesh so empty corners/air inside its
      // bounding box never steal clicks from soldiers standing next to the dock.
      const dm = v.e.type === 'dock' && v.e.done && v.root && v.root.userData && v.root.userData.dockM;
      if (dm && dm.geometry) {
        dm.updateWorldMatrix(true, false);
        const dh = raycaster.intersectObject(dm, false);
        if (!dh.length) continue;
        if (dh[0].distance < solidD) { solidD = dh[0].distance; solidId = v.id; solidView = v; }
        continue;
      }
      if (v.kind === 'unit') {
        if (h.distance < unitD) { unitD = h.distance; unitId = v.id; unitView = v; }
        if (g && g.isEnemy && g.isEnemy(me, v.e.owner) && h.distance < enemyUnitD) { enemyUnitD = h.distance; enemyUnitId = v.id; enemyUnitView = v; }
      } else if (v.kind === 'building' && (v.e.type === 'farm' || v.e.type === 'pasture')) {
        if (h.distance < flatD) { flatD = h.distance; flatId = v.id; }
      } else if (h.distance < solidD) {
        solidD = h.distance; solidId = v.id; solidView = v;
      }
    }
    _hits.length = 0;
    if (unitId != null && unitD <= solidD) return unitId;
    const preferBehind = !opts || opts.preferBehind !== false;
    const near = (v) => !opts || !opts.nearScreen || !v || !v.e || opts.nearScreen(v.e);
    if (preferBehind && solidView && solidView.kind === 'building' && g && solidView.e && (solidView.e.owner === me || (g.isAlly && g.isAlly(solidView.e.owner, me)))) {
      if (enemyUnitId != null && near(enemyUnitView)) return enemyUnitId;
      if (unitId != null && (solidView.e.type === 'wall' || solidView.e.type === 'gate' || solidView.e.type === 'tower') && near(unitView)) return unitId;
    }
    return solidD <= flatD ? solidId : flatId;
  }

  setSelection(ids) {
    this.selected.clear();
    if (ids) for (let i = 0; i < ids.length; i++) this.selected.add(ids[i]);
  }

  // tile -> owner of every wall/gate/tower/castle (finished or foundation), rebuilt each frame
  _buildLinks() {
    const m = this._links || (this._links = new Map()); m.clear();
    const N = this.game.map.size, bs = this.game.buildings;
    if (!bs) return;
    for (const b of bs) {
      if (b.dead || !LINKS[b.type]) continue;
      const s = b.size || 1;
      for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) m.set((b.tz + j) * N + b.tx + i, b.owner);
    }
  }
  // which orthogonal neighbours of a 1-tile wall/gate/tower link to it (same owner); extra = tile set of the same owner (preview line)
  _maskOf(e, extra) {
    if (!MASKED[e.type]) return 0;
    if (e.type === 'dock') return seaMask(this, e);
    const es = e.size || (BUILDINGS[e.type] && BUILDINGS[e.type].size) || 1;
    if (es > 1) {   // a 3x3 tower: walls that meet the middle of a side (bit 16 = drawn at 3x, see tower())
      const N = this.game.map.size, L = this._links, h = es >> 1; let m = 16;
      const k0 = (e.tz - 1) * N + e.tx + h, k1 = (e.tz + h) * N + e.tx + es, k2 = (e.tz + es) * N + e.tx + h, k3 = (e.tz + h) * N + e.tx - 1;
      if ((L && L.get(k0) === e.owner) || (extra && extra.has(k0))) m |= 1;
      if ((L && L.get(k1) === e.owner) || (extra && extra.has(k1))) m |= 2;
      if ((L && L.get(k2) === e.owner) || (extra && extra.has(k2))) m |= 4;
      if ((L && L.get(k3) === e.owner) || (extra && extra.has(k3))) m |= 8;
      return m;
    }
    const N = this.game.map.size, L = this._links; let m = 0;
    const gateAt = (gx, gz, owner, rot) => {
      const nb = this.game.buildingAt ? this.game.buildingAt(gx, gz) : null;
      if (!nb || nb.type !== 'gate' || nb.owner !== owner || nb.dead) return null;
      if (rot && nb.rot && nb.rot !== rot) return null;
      return nb;
    };
    const isGateZ = (g) => {
      if (g.rot === 2) return true;
      if (g.rot === 1) return false;
      const gn = !!gateAt(g.tx, g.tz - 1, g.owner, 0), gs = !!gateAt(g.tx, g.tz + 1, g.owner, 0);
      const ge = !!gateAt(g.tx + 1, g.tz, g.owner, 0), gw = !!gateAt(g.tx - 1, g.tz, g.owner, 0);
      if ((gn || gs) && !(ge || gw)) return true;
      if ((ge || gw) && !(gn || gs)) return false;
      return gn && gs && !(ge && gw);
    };
    if (e.type === 'gate') {
      if (e.rot === 2) m |= 1024;
      else if (e.rot === 1) m |= 2048;
    }
    for (let i = 0; i < 4; i++) {
      const x = e.tx + WDIR[i][0], z = e.tz + WDIR[i][1], k = z * N + x;
      let link = (L && L.get(k) === e.owner) || (extra && extra.has(k));
      if (link && e.type === 'wall') {
        // do not link a wall perpendicularly into the opening face of an adjacent gate (double walls)
        const nb = this.game.buildingAt ? this.game.buildingAt(x, z) : null;
        if (nb && nb.type === 'gate' && nb.owner === e.owner && !nb.dead) {
          const nbZ = isGateZ(nb);
          if (nbZ ? (i === 1 || i === 3) : (i === 0 || i === 2)) link = false;
        }
      }
      if (link) m |= 1 << i;
      if (e.type === 'gate') {
        const sameAxis = !e.rot || (e.rot === 2 ? (i === 0 || i === 2) : (i === 1 || i === 3));
        if (sameAxis && gateAt(x, z, e.owner, e.rot | 0)) m |= 32 << i;
      }
    }
    if (e.type === 'gate') {
      const az = gateAlongZ(m);
      const gL = !!(m & (az ? 128 : 256)), gR = !!(m & (az ? 32 : 64));
      // only suppress an end piece when its adjacent gate piece is actually the middle of a 3-wide gate
      if (gL !== gR) {
        const dx = az ? 0 : (gR ? 1 : -1), dz = az ? (gR ? -1 : 1) : 0;
        if (gateAt(e.tx + dx, e.tz + dz, e.owner, e.rot | 0) && gateAt(e.tx + dx * 2, e.tz + dz * 2, e.owner, e.rot | 0)) m |= 512;
      }
    }
    return m;
  }
  // the placement ghost's quarter turn (0..3, key R while placing): kept for every later ghost until changed
  setGhostRot(rot) {
    this._ghostRot = (rot | 0) & 3;
    if (this.ghosts) for (const g of this.ghosts) if (g && g.root.visible) g.root.rotation.y = bYaw(g.type, this._ghostRot);
  }
  // spec {type,tx,tz,valid[,size][,rot]} or an ARRAY of specs (wall line preview); null hides all
  // (speed, 2026-12-01) A wall line is one ghost model per tile, and a tile's model depends on which
  // neighbours it links to (mask). The ghosts were kept by their place in the line, so moving the cursor one tile
  // shifted the staircase and most of them were thrown away and built again (makeBuilding) in that one event. Now a
  // ghost is looked up by what it shows (type, age, mask): the ones already built are moved to where they are needed,
  // and only a shape the line did not have yet is built. Two ghosts of the same type, age and mask are the same model.
  setGhost(spec) {
    const old = this.ghosts || (this.ghosts = []);
    const specs = !spec ? [] : Array.isArray(spec) ? spec : [spec];
    const free = new Map();   // 'type|age|mask|glb' -> the ghosts of the last call
    for (const g of old) { if (!g) continue; const k = g.type + '|' + g.age + '|' + g.mask + '|' + (g.glb ? 1 : 0), l = free.get(k); if (l) l.push(g); else free.set(k, [g]); }
    const pool = this.ghosts = [];
    let extra = null;
    if (specs.length > 1 || (specs[0] && MASKED[specs[0].type])) {
      if (!this._links || this._linksBuilt !== this._linksVer) { this._buildLinks(); this._linksBuilt = this._linksVer; }
      const N = this.game.map.size; extra = new Set();
      for (const s of specs) if (s && MASKED[s.type]) extra.add(s.tz * N + s.tx);
    }
    const cur = this._sizes || (this._sizes = { towncenter: 4, house: 2, farm: 3, barracks: 3, archery: 3, stable: 3, blacksmith: 3, market: 3, storage: 2, tower: 1, wall: 1, gate: 1, university: 3, castle: 4, siege: 3, factory: 4, lumbercamp: 2, minecamp: 2, temple: 3, academy: 3, bank: 3, dock: 7, pasture: 3 });
    const meId = this._me(), age = this._age(meId);
    try { for (let i = 0; i < specs.length; i++) {
      const sp = specs[i]; if (!sp) continue;
      const def = BUILDINGS && BUILDINGS[sp.type];
      const size = sp.size || (def && def.size) || cur[sp.type] || 2, bs = (def && def.baseSize) || size;
      const mask = extra ? this._maskOf({ type: sp.type, tx: sp.tx, tz: sp.tz, size, owner: meId }, extra) : 0;
      const glb = sp.type === 'dock' ? (hasSea(dockFile(age)) ? 1 : 0) : (hasGlb(glbKey(sp.type), age) ? 1 : 0);
      const fl = free.get(sp.type + '|' + age + '|' + mask + '|' + glb);
      let g = pool[i] = fl && fl.length ? fl.pop() : null;
      if (!g) {
        const root = makeBuilding(sp.type, bs, age, this._color(meId), mask);
        if (size !== bs) {
          root.scale.setScalar(size / bs);   // (the model at its design size, scaled to the footprint)
          if (root.userData.dockM) { root.userData.dockM.scale.divideScalar(size / bs); root.userData.dockM.position.y /= size / bs; }
        }
        if (root.userData.dockM) {
          const dm = root.userData.dockM;
          root.userData.dockBaseScale = dm.scale.clone();
          root.userData.dockBaseY = dm.position.y;
          root.userData.dockBaseRy = root.userData.dockRy;
        }
        // (a pasture's sheep as big as in the placed pen: see pastureSheepK)
        if (root.userData.live && root.userData.live.userData.sheep) { const shk = pastureSheepK(size / bs); for (const sh of root.userData.live.userData.sheep) sh.scale.setScalar(shk); }
        root.userData.size = size; root.userData.bs = bs; root.userData.scaf.visible = false;
        // the plot it takes: the same square a selected building shows (green / red with the ghost)
        // (the shared cached square: disposeBaked leaves it alone; drawn at the design size, the root scales it to the plot)
        const ol = new THREE.Mesh(sqGeo(size), GHM[0]); ol.scale.setScalar(bs / size); ol.position.y = .14; root.add(ol);
        root.traverse(o => { if (o.isMesh || o.isInstancedMesh) { o.castShadow = false; o.receiveShadow = false; o.renderOrder = 8; } });
        this.scene.add(root);
        g = pool[i] = { root, type: sp.type, age, mask, glb, valid: null };
      }
      const valid = !!sp.valid;
      if (valid !== g.valid) { g.valid = valid; const m = GHM[valid ? 0 : 1]; g.root.traverse(o => { if (o.isMesh) o.material = m; }); }
      const s = g.root.userData.size, x = sp.tx + s / 2, z = sp.tz + s / 2;
      if (g.root.userData.dockM) {
        const U = g.root.userData, dm = U.dockM, bsz = U.bs || bs;
        dm.scale.copy(U.dockBaseScale);
        dm.position.set(0, U.dockBaseY, 0);
        dm.rotation.y = U.dockBaseRy;
        U.dockRy = U.dockBaseRy;
        dockPush(this.game.map, { x, z, tx: sp.tx, tz: sp.tz, size: s }, U, bsz, s / bsz);
      }
      g.root.visible = true;
      g.root.position.set(x, sp.type === 'dock' ? dockY(this.game.map, x, z, sp.tx, sp.tz, s) + .03 : this.game.map.heightAt(x, z) + .03, z);
      g.root.rotation.y = bYaw(sp.type, sp.rot != null ? sp.rot : this._ghostRot);
    } } finally { this._ghostRest(pool, specs.length, free, age); }
    // keep the old single-ghost fields meaningful
    this.ghost = pool[0] ? pool[0].root : null; this.ghostType = pool[0] ? pool[0].type : null; this.ghostValid = pool[0] ? pool[0].valid : null; this.ghostAge = age;
  }
  _ghostRest(pool, used, free, age) {
    // the ghosts this call did not need. Line pieces (and everything when the ghost is only hidden) stay, hidden, for
    // the next call, up to GHOST_SPARE; the ghost of another building or of an earlier age is let go, as before.
    pool.length = used;
    let spare = 0;
    for (const l of free.values()) for (const g of l) {
      const stale = !g.glb && (g.type === 'dock' ? hasSea(dockFile(age)) : hasGlb(glbKey(g.type), age));
      if (!stale && (!used || (MASKED[g.type] && g.age === age)) && spare < GHOST_SPARE) { spare++; g.root.visible = false; pool.push(g); }
      else { this.scene.remove(g.root); disposeBaked(g.root); }
    }
  }

  // debug / bench: instanced batches and the shared unit geometry cache
  stats() {
    let inst = 0, refs = 0, live = 0;
    for (const b of this._ib.values()) inst += b.mesh.count;
    for (const c of UGEO.values()) { refs += c.refs; if (c.refs > 0) live++; }
    let held = 0; for (const v of this.views.values()) if (v.ukey) held++;
    return { batches: this._ib.size, ringBatches: this._rb.size, instances: inst, hpBars: this._hpB.mesh.count, geoKeys: UGEO.size, liveKeys: live, refs, held, sheepBatches: this._shb.size, projBatches: this._pb.size, fishBatches: this._fb.size, staticBatch: this._sb.stats() };
  }

  dispose() {
    const ev = this.game && this.game.events;
    if (ev && ev.off && this._subs) { for (const [n, f] of this._subs) { try { ev.off(n, f); } catch (err) { /* ignore */ } } this._subs.length = 0; }
    this._sb.dispose();
    for (const v of this.views.values()) {
      this._detachRoot(v);
      if (!v.rig) disposeBaked(v.root);
      if (v.ukey) { releaseUnit(v.ukey); v.ukey = null; }
    }
    for (const bc of this._bChunks.values()) this.scene.remove(bc.group);
    this._bChunks.clear();
    this.views.clear(); this.proxies.length = 0;
    for (const M of [this._ib, this._rb, this._shb, this._cb, this._pb, this._fb, this._hb]) { for (const b of M.values()) b.dispose(); M.clear(); }
    this._hpB.dispose(); this._hpF.dispose();
    this.projs.clear();
    if (this.ghosts) { for (const g of this.ghosts) if (g) { this.scene.remove(g.root); disposeBaked(g.root); } this.ghosts.length = 0; }
    this.ghost = null;
    this.scene.remove(this.flag);
  }
}

// the raw (unbaked) unit model, for screens outside the game world (the menu lobby draft: drafts/lobby.html)
export { makeUnitRaw as makeUnitModel };
// (the same model merged as the game draws it, with its painted light: dev tables)
export { makeUnit as makeUnitBaked };
// the procedural building model (dev tools: tools/zfight-check.js sweeps every type x era x mask for coplanar faces)
export { makeBuilding as makeBuildingModel };
EntityView.gpuPose = GPU_POSE;   // runtime A/B switch for the GPU-posed unit segments
