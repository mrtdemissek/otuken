// Ötüken - 3D building models. Buildings of every age drawn from GLB files instead of the procedural models: each age
// has its own files (assets/models/<era>/<type>.glb, shrunk offline by otuken-denemeler/kucult.py: welded, quantized,
// no normals). View only: nothing here touches the simulation.
// An era's files load in the background the first time a building of that era is drawn; until a model is ready (or if
// it fails) the procedural model is drawn, and EntityView rebuilds the building once it arrives (glbVersion()).
// Team colour: the models carry a blue banner / roof cloth; texture pixels of that saturated blue are repainted per
// player colour (one texture copy per model and colour). Off switches for A/B in the URL: ?glb=0 (no files at all),
// ?yapi=eski (the ages after the first load none of their own buildings: the procedural ones are drawn).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { assetUrls, cdnFailed } from '../cdn.js';

// (owner 2026-12-21, the first age's own models: "şu denemelik yaptığımız modelleri canlıya alsak"; then the same for
// the later ages) Two kinds of files, both made at one scale, 1 game tile = .4444 file units:
// OWN, the buildings on a plot: type -> the footprint (file units) that stands for the building's plot; brought to
// footprint 1 on load with their own centre and ground, then scaled by the plot's size (addGlbBuilding).
const OWN0 = { towncenter: 4, house: 2, barracks: 3, storage: 2, lumbercamp: 2, minecamp: 2, temple: 3 };
const OWN1 = { ...OWN0, archery: 3, stable: 3, blacksmith: 3, market: 3 };
const OWN2 = { ...OWN1, university: 3, castle: 4, siege: 3, kazik: 2, otuken: 2.85, pasture: 3 };   // (the stake and the mound: their models are as wide as their 2 and 4 tile plots; the pen: the sheep walk in its middle)
const OWN3 = { ...OWN2, academy: 3, bank: 3 };
const OWN4 = { ...OWN3, factory: 4 };
const OWN = { 0: OWN0, 1: OWN1, 2: OWN2, 3: OWN3, 4: OWN4 };
// OWNT, the pieces drawn exactly as the file is, in tiles (addGlbOwn): walls, gates, towers and the yards whose size is
// not a plot's
const WALL_SET = ['tower', 'wallseg', 'wallhalf', 'wallpost', 'gatehouse'];
const YARD_SET = ['dock', 'farmmill'];
const LATE = new Set([...WALL_SET, ...YARD_SET]);
const OWNT = { 1: new Set(WALL_SET), 2: LATE, 3: LATE, 4: LATE };
const TILES = 2.25;   // tiles per file unit
const NEW_MODELS = (() => { try { return !/[?&]yapi=eski\b/.test(location.search); } catch (e) { return true; } })();
const on = (era) => (era | 0) === 0 || NEW_MODELS;
const own = (era, type) => on(era) && Object.prototype.hasOwnProperty.call(OWN[era | 0] || {}, type);
export const hasOwnT = (type, era) => NEW_MODELS && !!OWNT[era | 0] && OWNT[era | 0].has(type);
// the files of each era. The pasture (an empty pen: the game's own sheep walk in it) of the first two ages and the
// Bronze Age farm's middle building keep their earlier files (refitted on load, their grass base sunk)
const LEGACY = { 0: ['pasture'], 1: ['pasture', 'farmmill'] };
const FILES = {};
for (const era of [0, 1, 2, 3, 4]) FILES[era] = [...(on(era) ? [...Object.keys(OWN[era]), ...(OWNT[era] || [])] : []), ...(LEGACY[era] || [])];
// (kept for entities.js) walls are stone in every age; the era whose wall fit a piece of this era takes
export const STONE_WALLS = true;
export const wallEra = (era) => Math.min(era | 0, 1);
// blacksmith smoke, where detectChimneys picks a post or a roof ornament instead of the furnace (footprint-1 space)
const CHIM = { 1: [-.193, .403, -.167], 3: [-.207, .546, -.173] };
// (2026-11-20: the host's free monthly bandwidth ran out, the models were most of it) on the live site the models come
// from jsDelivr, pinned to the asset commit (src/cdn.js ASSET_PIN); a file the CDN cannot give comes from the host.
// VER: browsers keep assets for a day (server.js), and the later ages' files changed under their old names on 2026-12-22:
// a player's kept copy drawn by the new code would be the wrong size. Raise it whenever a file changes under its name.
const VER = '?v=20261222b';
function loadGlb(rel, ok, fail) {
  const urls = assetUrls('models/' + rel + (/^[1-4]\//.test(rel) ? VER : ''));
  if (urls.length < 2) { loader.load(urls[0], ok, undefined, fail); return; }
  loader.load(urls[0], ok, undefined, () => { cdnFailed(); loader.load(urls[1], ok, undefined, fail); });
}
const ERA_STARTED = new Set(), ERA_DONE = new Set(), WANTED = new Set();   // (WANTED: eras a building asked for)
let loader = null;

const GEO = new Map();        // 'era|type' -> { geo, img (texture source) | null, blue (team-colour mask) }
const MATS = new Map();       // 'era|type|color' -> material (texture repainted in that player's colour)
const VC_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .92, metalness: 0 });   // untextured files
// (owner 2026-12-11) the renderer's fog-of-war patch, applied to every model material so they darken in the fog
let FOW = null;
const fowMat = (m) => { if (FOW && m && !m.userData.fow) { m.userData.fow = 1; FOW(m); } return m; };
export function setFowPatch(fn) { FOW = fn; fowMat(VC_MAT); for (const m of MATS.values()) fowMat(m); }
let version = 0;
// >= 0 while the main menu's background village is the game on screen: the age it stands in (see loadGlbModels)
let menuAge = -1, menuT = 0;
const MENU_NEXT_MS = 2500;

function enabled() {
  try { return !(typeof location !== 'undefined' && /[?&]glb=0\b/.test(location.search)); } catch (err) { return true; }
}

// the banner blue: saturated, fairly bright, hue 200-245 (sRGB 0..1); the dull blue-grey slate roofs stay as they are
function isTeamBlue(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), sat = mx > 0 ? (mx - mn) / mx : 0;
  if (sat <= .55 || mx <= .45 || b !== mx) return false;
  const d = mx - mn; let h = (r - g) / d + 4; h *= 60; if (h < 0) h += 360;
  return h > 200 && h < 245;
}

// plain float, non-indexed copy of a (possibly quantized / meshopt) primitive, with the node transform applied
// an attribute read straight from its array through the index (what toNonIndexed() + getX() return, the same
// denormalized values as doubles, without the copy and a call per value); null for an interleaved one
function flat(A, idx, n) {
  if (!A) return null;
  const il = !!A.isInterleavedBufferAttribute, a = il ? A.data.array : A.array, s = A.itemSize, out = new Float64Array(n * s);
  const st = il ? A.data.stride : s, off = il ? A.offset : 0;
  let k = 1, lo = -Infinity;
  if (A.normalized) {
    if (a instanceof Uint32Array) k = 4294967295; else if (a instanceof Uint16Array) k = 65535; else if (a instanceof Uint8Array) k = 255;
    else if (a instanceof Int32Array) { k = 2147483647; lo = -1; } else if (a instanceof Int16Array) { k = 32767; lo = -1; } else if (a instanceof Int8Array) { k = 127; lo = -1; }
  }
  for (let i = 0; i < n; i++) {
    const v = (idx ? idx[i] : i) * st + off, o = i * s;
    for (let c = 0; c < s; c++) out[o + c] = k === 1 ? a[v + c] : Math.max(a[v + c] / k, lo);
  }
  return out;
}
function plainGeo(mesh) {
  mesh.updateWorldMatrix(true, false);
  const G = mesh.geometry, ix = G.index ? G.index.array : null, n0 = ix ? G.index.count : G.attributes.position.count;
  const fp = flat(G.attributes.position, ix, n0), fc = flat(G.attributes.color, ix, n0), fu = flat(G.attributes.uv, ix, n0);
  if (fp !== undefined && fc !== undefined && fu !== undefined) {
    const e = mesh.matrixWorld.elements, cs = G.attributes.color ? G.attributes.color.itemSize : 0;
    const pos = new Float32Array(n0 * 3), col = fc ? new Float32Array(n0 * 3) : null, uv = fu ? new Float32Array(n0 * 2) : null;
    for (let i = 0; i < n0; i++) {
      const x = fp[i * 3], y = fp[i * 3 + 1], z = fp[i * 3 + 2], w = 1 / (e[3] * x + e[7] * y + e[11] * z + e[15]);
      pos[i * 3] = (e[0] * x + e[4] * y + e[8] * z + e[12]) * w;
      pos[i * 3 + 1] = (e[1] * x + e[5] * y + e[9] * z + e[13]) * w;
      pos[i * 3 + 2] = (e[2] * x + e[6] * y + e[10] * z + e[14]) * w;
      if (col) { col[i * 3] = fc[i * cs]; col[i * 3 + 1] = fc[i * cs + 1]; col[i * 3 + 2] = fc[i * cs + 2]; }
      if (uv) { uv[i * 2] = fu[i * 2]; uv[i * 2 + 1] = fu[i * 2 + 1]; }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    if (col) g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (uv) g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return g;
  }
  // (interleaved attributes: the general path)
  const src = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
  const n = src.attributes.position.count, pos = new Float32Array(n * 3);
  const P = src.attributes.position, C = src.attributes.color, UV = src.attributes.uv, e = mesh.matrixWorld.elements;
  const col = C ? new Float32Array(n * 3) : null, uv = UV ? new Float32Array(n * 2) : null;
  for (let i = 0; i < n; i++) {
    // (Vector3.applyMatrix4 inlined: the same arithmetic, without a call per vertex)
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), w = 1 / (e[3] * x + e[7] * y + e[11] * z + e[15]);
    pos[i * 3] = (e[0] * x + e[4] * y + e[8] * z + e[12]) * w;
    pos[i * 3 + 1] = (e[1] * x + e[5] * y + e[9] * z + e[13]) * w;
    pos[i * 3 + 2] = (e[2] * x + e[6] * y + e[10] * z + e[14]) * w;
    if (col) { col[i * 3] = C.getX(i); col[i * 3 + 1] = C.getY(i); col[i * 3 + 2] = C.getZ(i); }
    if (uv) { uv[i * 2] = UV.getX(i); uv[i * 2 + 1] = UV.getY(i); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  if (col) g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (uv) g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

// one geometry per file, shaped by its kind (see OWN / OWNT); the others: footprint centred on the origin, base on
// y = 0, longest side 1 (scaled at use)
// (in three steps, each its own task through prepLater: copy, shape, team mask; done(result or null))
function prepare(scene, key, done) {
  let mesh = null; scene.traverse(o => { if (o.isMesh && !mesh) mesh = o; });   // (the shrunk files hold one primitive)
  if (!mesh) return done(null);
  const geo = plainGeo(mesh), map = mesh.material && mesh.material.map;
  prepLater(() => {
    try { prepShape(geo, key); } catch (err) { console.warn('[glb] prepare failed', key, err); return done(null); }
    prepLater(() => {
      try { done(prepMask(geo, map)); } catch (err) { console.warn('[glb] prepare failed', key, err); done(null); }
    }, true);
  }, true);
}
function prepShape(geo, key) {
  const [era, type] = key.split('|');   // (sea files: 's|name', neither kind)
  if (hasOwnT(type, era)) geo.scale(TILES, TILES, TILES);   // (no centring or turning: the file's origin is its place)
  else if (own(era, type)) { const k = 1 / OWN[era][type]; geo.scale(k, k, k); }
  else {
    geo.computeBoundingBox();
    const b = geo.boundingBox, side = Math.max(b.max.x - b.min.x, b.max.z - b.min.z) || 1;
    geo.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
    geo.scale(1 / side, 1 / side, 1 / side);
  }
  geo.computeVertexNormals();   // non-indexed: flat normals per face
  geo.computeBoundingBox();
}
function detectChimneys(geo) {
  const p = geo && geo.attributes && geo.attributes.position && geo.attributes.position.array;
  const H = geo && geo.boundingBox ? geo.boundingBox.max.y : 0;
  if (!p || !(H > .15)) return null;
  const cut = H * .86, cl = [];
  for (let i = 0; i < p.length; i += 3) {
    const y = p[i + 1]; if (y < cut) continue;
    const x = p[i], z = p[i + 2];
    let hit = null;
    for (let j = 0; j < cl.length; j++) {
      const c = cl[j], dx = x - c.sx / c.n, dz = z - c.sz / c.n;
      if (dx * dx + dz * dz < .14 * .14) { hit = c; break; }
    }
    if (hit) { hit.sx += x; hit.sz += z; hit.n++; if (y > hit.my) hit.my = y; }
    else if (cl.length < 16) cl.push({ sx: x, sz: z, n: 1, my: y });
  }
  cl.sort((a, b) => b.my - a.my || b.n - a.n);
  const out = [];
  for (const c of cl) {
    if (c.n < 4) continue;
    const cx = c.sx / c.n, cz = c.sz / c.n;
    let dup = false;
    for (let i = 0; i < out.length; i += 3) if ((cx - out[i]) ** 2 + (cz - out[i + 2]) ** 2 < .12 * .12) { dup = true; break; }
    if (dup) continue;
    out.push(cx, c.my + .03, cz);
    if (out.length >= 6) break;
  }
  if (!out.length && cl.length) out.push(cl[0].sx / cl[0].n, H + .03, cl[0].sz / cl[0].n);
  return out.length ? out : null;
}
function prepMask(geo, map) {
  const r = { geo, img: null, blue: null, map: null };
  if (map && map.image) {
    // texture: keep its pixels on a canvas so each player can get a repainted copy
    const im = map.image, w = im.width, h = im.height;
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(im, 0, 0);
    const data = cx.getImageData(0, 0, w, h), px = data.data, idx = [];
    // (the exact test runs only where blue is the brightest channel and bright enough: most pixels skip it)
    for (let i = 0, j = 0; i < w * h; i++, j += 4) {
      const R = px[j], G = px[j + 1], B = px[j + 2];
      if (B < R || B < G || B <= 114) continue;
      if (isTeamBlue(R / 255, G / 255, B / 255)) idx.push(i);
    }
    r.img = data; r.blue = idx.length ? Int32Array.from(idx) : null; r.map = map; r.flipY = map.flipY;
  } else if (geo.attributes.color) {
    // untextured (vertex-coloured) file: mark the team-colour vertices
    const c = geo.attributes.color.array, n = c.length / 3, idx = [], s = new THREE.Color();
    for (let i = 0; i < n; i++) {
      s.setRGB(c[i * 3], c[i * 3 + 1], c[i * 3 + 2], THREE.LinearSRGBColorSpace);
      const f = (x) => x <= .0031308 ? x * 12.92 : 1.055 * Math.pow(x, 1 / 2.4) - .055;
      if (isTeamBlue(f(s.r), f(s.g), f(s.b))) idx.push(i);
    }
    r.blue = idx.length ? Int32Array.from(idx) : null;
  }
  return r;
}

// Files that arrive together are prepared one per task (2026-11-18: an era loading in the background made
// 50-230 ms main-thread stalls mid-match when several models were prepared back to back in one task)
const PREP_Q = [];
let prepBusy = false;
function prepLater(job, next) {   // (next: right after the running job, so a started model finishes first)
  if (next) PREP_Q.unshift(job); else PREP_Q.push(job);
  if (!prepBusy) { prepBusy = true; setTimeout(prepPump, 0); }
}
function prepPump() {
  const job = PREP_Q.shift();
  if (job) job();
  if (PREP_Q.length) setTimeout(prepPump, 0); else prepBusy = false;
}

// A prepared model is drawn once into a 1x1 target on a later frame (one model a frame), so its geometry, texture
// and shader are on the GPU before a building first uses it (2026-11-18: an age-up's first frame was 75 ms, half of
// it these first uploads). Nothing on screen changes.
// (drawn to the canvas through a 1x1 viewport right before the frame's own render, which clears it: the same light
// set-up as the game scene, so the same shader program is compiled; one shared material, never disposed, keeps it)
const WARM_Q = [];
const WARMED = new Set();
let warmCols = [];
let warmScene = null, warmCam = null, warmStd = null;
const _vp = new THREE.Vector4();
function queueWarm(key, r) {
  if (!r) return;
  if (warmCols.length) {
    if (r.blue) {
      for (let i = 0; i < warmCols.length; i++) {
        const col = warmCols[i], wk = key + '|' + col;
        if (!WARMED.has(wk)) { WARMED.add(wk); WARM_Q.push({ key, r, col }); }
      }
    } else {
      const col = warmCols[0], wk = key + '|n';
      if (!WARMED.has(wk)) { WARMED.add(wk); WARM_Q.push({ key, r, col }); }
    }
  } else {
    const wk = key + '|raw';
    if (!WARMED.has(wk)) { WARMED.add(wk); WARM_Q.push({ key, r, col: null }); }
  }
}
export function glbWarmColors(cols, players = null) {
  warmCols = [...new Set((cols || []).map(c => c & 0xffffff))];
  warmWho = players && cols ? players.map((p, i) => ({ p, col: cols[i] & 0xffffff })) : null;
  warmSig = -1;
  for (const [key, r] of GEO) queueWarm(key, r);
}
// (perf 2026-12-23: a repainted copy per model, era and player colour was made and uploaded for every loaded era,
// 540 MB of textures in a four-player match) A copy is warmed only for an era its colour's owner is in or reaches
// next, and the copies of ages everyone of that colour has left are freed on the GPU (still drawn: uploaded again).
let warmWho = null, warmSig = -1, warmLen = 0, sweepIn = 0;
const SWEEP_AFTER = 600;   // frames after an age-up, so the wave of rebuilt buildings is over
// the ages in play for one colour (col null: for any colour) as lo * 8 + hi; -1: nobody
function warmAges(col) {
  let lo = 9, hi = -1;
  for (let i = 0; i < warmWho.length; i++) {
    const w = warmWho[i]; if (col != null && w.col !== col) continue;
    const a = w.p.age | 0; if (a < lo) lo = a; if (a > hi) hi = a;
  }
  return hi < 0 ? -1 : lo * 8 + hi;
}
function warmWanted(it) {
  if (!warmWho) return true;
  const era = parseInt(it.key, 10), a = warmAges(it.r.blue && it.col != null ? it.col : null);
  if (a < 0) return false;
  return Number.isNaN(era) || (era >= (a >> 3) && era <= (a & 7) + 1);   // (ships, 's|name': no era)
}
function sweepPastEras(scene) {
  // (a past age can still be on screen: stone towers and wall pieces, a building last seen in the fog; its texture stays)
  const used = new Set();
  if (scene) scene.traverse(o => { if (o.material && o.material.map) used.add(o.material.map); });
  for (const [k, m] of MATS) {
    const [e, type, c] = k.split('|'), key = e + '|' + type, base = GEO.get(key), col = +c;
    if (!base || Number.isNaN(+e) || !m.map) continue;
    const own = m.map !== base.map, a = warmAges(own ? col : null);
    if (a < 0 || +e >= (a >> 3) || used.has(m.map)) continue;
    m.map.dispose();
    const wk = base.blue ? key + '|' + col : key + '|n';
    if (WARMED.has(wk) && !WARM_Q.some(j => j.key === key && (!base.blue || j.col === col))) WARM_Q.push({ key, r: base, col });
  }
}
function nextWarm(scene) {
  if (!warmWho) return WARM_Q.shift();
  let sig = 0; for (let i = 0; i < warmWho.length; i++) sig = sig * 5 + (warmWho[i].p.age | 0);
  if (sig !== warmSig) { if (warmSig >= 0) sweepIn = SWEEP_AFTER; warmSig = sig; warmLen = -1; }
  if (sweepIn > 0 && --sweepIn === 0) sweepPastEras(scene);
  if (WARM_Q.length === warmLen) return null;   // (nothing new, no age moved: the rest still has to wait)
  for (let i = 0; i < WARM_Q.length; i++) if (warmWanted(WARM_Q[i])) return WARM_Q.splice(i, 1)[0];
  warmLen = WARM_Q.length;
  return null;
}
export function glbWarm(renderer, fog = null, scene = null) {
  const it = nextWarm(scene);
  if (!it || !renderer) return;
  const r = it.r;
  if (!warmScene) {
    warmScene = new THREE.Scene(); warmCam = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10);
    const sun = new THREE.DirectionalLight(0xffffff, 1); sun.castShadow = true;
    warmScene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 1), sun, sun.target);
    warmStd = new THREE.MeshStandardMaterial({ roughness: .9, metalness: 0 });
  }
  warmScene.fog = fog;   // (perf 2026-12-22: without the game's fog this compiled a program the game never uses)
  let geo = r.geo, mat = VC_MAT;
  if (it.col != null && GEO.has(it.key)) {
    const L = look(it.key, it.col);
    geo = L.geo; mat = L.mat;
  } else if (r.img) {
    mat = warmStd; if (mat.map !== r.map) { mat.map = r.map; mat.needsUpdate = !mat.userData.mapped; mat.userData.mapped = true; }
  }
  const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.receiveShadow = true;
  warmScene.add(m);
  const sh = renderer.shadowMap.autoUpdate;
  renderer.getViewport(_vp); renderer.shadowMap.autoUpdate = false;
  renderer.setViewport(0, 0, 1, 1);
  try { renderer.render(warmScene, warmCam); }
  finally { renderer.setViewport(_vp); renderer.shadowMap.autoUpdate = sh; warmScene.remove(m); }
}

// start loading one era's models (once): a building of that era is being drawn (pre: a head start, nothing asked yet)
export function loadEra(era, pre) {
  era = era | 0;
  if (!FILES[era] || !enabled()) return;
  // (the menu's village is not a match: what it draws starts no age-up head start, see loadGlbModels)
  if (!pre && menuAge < 0 && !WANTED.has(era)) { WANTED.add(era); if (ERA_DONE.has(era)) loadEra(era + 1, true); }
  if (ERA_STARTED.has(era)) return;
  ERA_STARTED.add(era);
  if (!loader) { loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder); }
  let left = FILES[era].length;
  // once an era a building asked for is in (or failed), the next one (only that one) starts loading in the background, so an age-up finds its models ready
  const settle = () => {
    if (--left > 0) return;
    ERA_DONE.add(era); version++;
    if (menuAge >= 0) menuLater();
    else if (WANTED.has(era)) setTimeout(() => { if (menuAge < 0) loadEra(era + 1, true); else menuLater(); }, 1500);
  };
  if (!left) return settle();   // (?yapi=eski: an age with no files is settled at once, or it would be waited for)
  for (const type of FILES[era]) {
    const key = era + '|' + type;
    loadGlb(era + '/' + type + '.glb', (gltf) => prepLater(() => {
      const fin = (r) => {
        if (r) {
          if (type === 'blacksmith') r.chim = CHIM[era] || detectChimneys(r.geo);
          GEO.set(key, r); version++; queueWarm(key, r);
        }
        settle();
      };
      try { prepare(gltf.scene, key, fin); }
      catch (err) { console.warn('[glb] prepare failed', era, type, err); settle(); }
    }), (err) => { console.warn('[glb] load failed', era, type, err && err.message); settle(); });
  }
}
// an era's files have all arrived (or failed): a building can be drawn in it without waiting any longer
export function eraSettled(era) { return ERA_DONE.has(era | 0) || !enabled(); }
// A game was put on screen (EntityView.setGame). Its buildings ask for their own era when they are drawn (loadEra),
// so nothing is loaded blindly here (it used to be the Stone Age's 8 files, also for a match or a menu that never
// shows them).
// age == null: a match. Every era one of its buildings asks for starts the next one as a head start for the age-up,
//   as before (the eras a previous match asked for are forgotten, so this match's own buildings start that chain).
// age: the main menu's background village, standing in that age. First only what it shows; when that is in and the
//   menu has been idle for a moment, the eras a match will most likely want, one after the other: the Stone Age (the
//   usual start), then the age after the village's. (The menu used to fetch and prepare these 45 models, 14.6 MB,
//   all at once while the player was waiting for it.)
export function loadGlbModels(age) {
  if (age == null) { menuAge = -1; WANTED.clear(); return; }
  menuAge = Math.max(0, age | 0);
  menuLater();
}
function menuLater() {
  if (menuAge < 0 || menuT) return;
  menuT = setTimeout(() => {
    const go = () => { menuT = 0; menuNext(); };
    if (typeof requestIdleCallback === 'function') requestIdleCallback(go, { timeout: 4000 }); else go();
  }, MENU_NEXT_MS);
}
function menuNext() {
  if (menuAge < 0) return;
  for (const era of [menuAge, 0, menuAge + 1]) {
    if (!FILES[era] || ERA_DONE.has(era)) continue;
    if (!ERA_STARTED.has(era)) loadEra(era, true);
    return;   // (one era at a time: its last file calls menuLater again)
  }
}
export function glbVersion() { return version; }
export function hasGlb(type, era) { return GEO.has((era | 0) + '|' + type); }
// this type has (or will have) a model in this era
export function glbPlanned(type, era) {
  const f = FILES[era | 0];
  if (type === 'wall' || type === 'gate') type = 'wallseg';
  else if (type === 'farm') type = 'farmmill';
  return !!f && f.includes(type) && enabled();
}

// geometry + material for one model in one player's colour (cached per model and colour)
const VC_GEO = new Map();
// v (ships): {id, sail, wood} another sail colour than the player's (null: the player's) and a tint [r, g, b] on the rest
function look(key, color, v = null) {
  const base = GEO.get(key), k = key + '|' + color + (v ? '|' + v.id : '');
  if (base.img) {
    let m = MATS.get(k);
    if (!m) {
      let tex = base.map;
      if (base.blue) {
        const { width: w, height: h } = base.img, out = new ImageData(new Uint8ClampedArray(base.img.data), w, h), px = out.data;
        const tc = new THREE.Color(v && v.sail != null ? v.sail : color).convertLinearToSRGB(), bi = base.blue;
        if (v && v.wood) for (let o = 0; o < px.length; o += 4) { px[o] = px[o] * v.wood[0]; px[o + 1] = px[o + 1] * v.wood[1]; px[o + 2] = px[o + 2] * v.wood[2]; }
        if (v && v.wood) for (let idx = 0; idx < bi.length; idx++) { const o = bi[idx] << 2; px[o] = base.img.data[o]; px[o + 1] = base.img.data[o + 1]; px[o + 2] = base.img.data[o + 2]; }
        for (let idx = 0; idx < bi.length; idx++) {
          const o = bi[idx] << 2;
          const l = Math.max(.55, Math.min(1.3, (px[o] + px[o + 1] + px[o + 2]) / 3 / 140));   // keep the cloth's shading
          px[o] = Math.min(255, tc.r * 255 * l); px[o + 1] = Math.min(255, tc.g * 255 * l); px[o + 2] = Math.min(255, tc.b * 255 * l);
        }
        const cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').putImageData(out, 0, 0);
        tex = new THREE.CanvasTexture(cv);
        tex.flipY = base.flipY; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      }
      m = fowMat(new THREE.MeshStandardMaterial({ map: tex, roughness: .9, metalness: 0 }));
      MATS.set(k, m);
    }
    return { geo: base.geo, mat: m };
  }
  let g = VC_GEO.get(k);
  if (!g) {
    g = base.geo.clone();
    if (base.blue && g.attributes.color) {
      const col = g.attributes.color.array, tc = new THREE.Color(color), bi = base.blue;
      for (let idx = 0; idx < bi.length; idx++) {
        const o = bi[idx] * 3;
        const s = Math.max(.55, Math.min(1.3, (col[o] + col[o + 1] + col[o + 2]) / 3 / .25));
        col[o] = tc.r * s; col[o + 1] = tc.g * s; col[o + 2] = tc.b * s;
      }
    }
    VC_GEO.set(k, g);
  }
  return { geo: g, mat: VC_MAT };
}

// add the model to a building's body group: fills `fit` (0..1) of the footprint `size`; returns its height (0: no model)
// (height > 0: stretched upward to that height, footprint unchanged)
export function addGlbBuilding(body, type, era, size, color, fit = .96, height = 0, even = false) {
  const key = (era | 0) + '|' + type;
  if (!GEO.has(key)) return 0;
  const L = look(key, color), m = new THREE.Mesh(L.geo, L.mat);
  let k = size * fit, mh = GEO.get(key).geo.boundingBox.max.y * k, m0y = 0;
  if (even === 'exact' && height) { m0y = height / mh; mh = height; }   // (exact: stretched or squashed to the height, width kept)
  else if (even && height && mh > height) { k *= height / mh; mh = height; }   // (even: a taller model shrinks whole to the height)
  m.scale.set(k, m0y ? k * m0y : height > mh ? k * height / mh : k, k);
  // (own models stand on y = 0. Owner 2026-12-11: the earlier files' grass base ringed them in green on the soil; it
  // sinks under the ground)
  m.position.y = own(era, type) ? 0 : -.14;
  m.castShadow = true; m.receiveShadow = true; m.userData.glb = true;   // (shared geometry: bake() keeps it as is)
  body.add(m);
  return Math.max(mh, height);
}
export function glbChimneys(type, era, size, fit = .96) {
  const r = GEO.get((era | 0) + '|' + type);
  if (!r || !r.chim || !r.chim.length) return null;
  const k = size * fit, out = [];
  for (let i = 0; i < r.chim.length; i += 3) out.push(r.chim[i] * k, r.chim[i + 1] * k - .02, r.chim[i + 2] * k);
  return out;
}

// an OWNT model, as large as its file (in tiles), its own origin at (x, y, z) turned by rot; returns its height in
// tiles (0: not loaded)
export function addGlbOwn(body, type, era, color, x = 0, z = 0, rot = 0, y = 0) {
  const key = (era | 0) + '|' + type;
  if (!hasOwnT(type, era) || !GEO.has(key)) return 0;
  const L = look(key, color), m = new THREE.Mesh(L.geo, L.mat);
  m.position.set(x, y, z); m.rotation.y = rot;
  m.castShadow = true; m.receiveShadow = true; m.userData.glb = true;
  body.add(m);
  return GEO.get(key).geo.boundingBox.max.y;
}

// (kept for entities.js's earlier wall layout: a unit box stretched to w (along the line) x h x d, centred at (x, z),
// turned by rot. The wall files of every age are OWNT models now, drawn with addGlbOwn)
export function addGlbPiece(body, type, era, color, w, h, d, x, z, rot) {
  const key = (era | 0) + '|' + type;
  if (!GEO.has(key)) return false;
  const L = look(key, color), m = new THREE.Mesh(L.geo, L.mat);
  m.scale.set(w, h, d); m.position.set(x, 0, z); m.rotation.y = rot || 0;
  m.castShadow = true; m.receiveShadow = true; m.userData.glb = true;
  body.add(m);
  return true;
}

// ---------- trees ----------
// Two generated trees (assets/models/trees/broad.glb, pine.glb) replace the renderer's procedural broadleaf / pine.
// Textured files (the painted building style, ~800 triangles and one small texture each) are drawn whole by the
// renderer's crown mesh with their texture (trunk mesh emptied); untextured ones are split by colour into a trunk and
// a grey-shaded crown the climate tints. Height as the procedural trees, crown squeezed to their width so forests
// read as separate trees. The renderer swaps its tree chunks' geometry once a file has loaded (treeGeo / treeVersion).
// [height, max crown width]; empty (owner 2026-12-12: "modellemeli ağaçlar çok kastırıyor ... normal halindeki ağaç"):
// the generated pine model is off, both kinds are the renderer's light low-poly trees. Was { pine: [2.6, 1.0] }.
const TREES = {};
const TREE_GEO = {};
let treeVer = 0, treesStarted = false;
function prepTree(scene, height, width) {
  let mesh = null; scene.traverse(o => { if (o.isMesh && !mesh) mesh = o; });
  if (!mesh) return null;
  const g = plainGeo(mesh), map = mesh.material && mesh.material.map;
  g.computeBoundingBox();
  const b = g.boundingBox, k = height / ((b.max.y - b.min.y) || 1);
  g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
  g.scale(k, k, k);
  g.computeBoundingBox();
  const q = g.boundingBox, sq = Math.min(1, width / (Math.max(q.max.x - q.min.x, q.max.z - q.min.z) || 1));
  g.scale(sq, 1, sq);
  if (map) { g.computeVertexNormals(); g.computeBoundingSphere(); return { whole: g, map }; }
  const P = g.attributes.position.array, C = g.attributes.color ? g.attributes.color.array : null;
  if (!C) return null;
  const tr = [], lf = [], lc = [];
  for (let t = 0; t < P.length / 9; t++) {
    let r = 0, gg = 0, bb = 0;
    for (let v = 0; v < 3; v++) { r += C[t * 9 + v * 3]; gg += C[t * 9 + v * 3 + 1]; bb += C[t * 9 + v * 3 + 2]; }
    const leafy = gg > r * 1.05 && gg > bb;
    const dst = leafy ? lf : tr;
    for (let i = 0; i < 9; i++) dst.push(P[t * 9 + i]);
    if (leafy) { const l = (r + gg + bb) / 9; for (let v = 0; v < 3; v++) lc.push(l, l, l); }
  }
  if (!lf.length) return null;
  let avg = 0; for (let i = 0; i < lc.length; i += 3) avg += lc[i]; avg = avg / (lc.length / 3) || 1;
  for (let i = 0; i < lc.length; i++) lc[i] = Math.min(1.25, Math.max(.45, lc[i] / avg * .85));
  const mk = (arr, col) => {
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
    if (col) geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.computeVertexNormals(); geo.computeBoundingSphere(); return geo;
  };
  return { trunk: tr.length ? mk(tr) : null, leaf: mk(lf, lc) };
}
export function loadTrees() {
  if (treesStarted || !enabled()) return;
  treesStarted = true;
  if (!loader) { loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder); }
  for (const kind of Object.keys(TREES)) {
    loadGlb('trees/' + kind + '.glb', (gltf) => {
      try { const r = prepTree(gltf.scene, TREES[kind][0], TREES[kind][1]); if (r) { TREE_GEO[kind] = r; treeVer++; } }
      catch (err) { console.warn('[glb] tree failed', kind, err); }
    }, (err) => console.warn('[glb] tree load failed', kind, err && err.message));
  }
}
export function treeVersion() { return treeVer; }
// kind 0 = broadleaf, 1 = pine (the renderer's tree kinds): { whole, map } (textured) or { trunk, leaf }, null while
// not loaded
export function treeGeo(kind) { return TREE_GEO[kind ? 'pine' : 'broad'] || null; }

// ---------- farm crops ----------
// One generated wheat clump (assets/models/trees/crop.glb, ~100 flat-coloured triangles) replaces the farm's tuft
// shape for every age. Normalised to a 1 x 1 x 1 box standing on y = 0 like the tuft; its colours become a grey
// shading so the crop stage colours (instance colours: seed, shoot, ripe, gold, stubble) still tint it.
let CROP = null;
function prepCrop(scene) {
  let mesh = null; scene.traverse(o => { if (o.isMesh && !mesh) mesh = o; });
  if (!mesh) return null;
  const g = plainGeo(mesh);
  g.computeBoundingBox();
  const b = g.boundingBox;
  g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
  g.scale(1 / ((b.max.x - b.min.x) || 1), 1 / ((b.max.y - b.min.y) || 1), 1 / ((b.max.z - b.min.z) || 1));
  const C = g.attributes.color && g.attributes.color.array;
  if (C) {
    let avg = 0; const n = C.length / 3;
    for (let i = 0; i < n; i++) avg += (C[i * 3] + C[i * 3 + 1] + C[i * 3 + 2]) / 3;
    avg = avg / n || 1;
    for (let i = 0; i < n; i++) { const l = Math.min(1.3, Math.max(.4, (C[i * 3] + C[i * 3 + 1] + C[i * 3 + 2]) / 3 / avg * .9)); C[i * 3] = C[i * 3 + 1] = C[i * 3 + 2] = l; }
  }
  g.computeVertexNormals(); g.computeBoundingSphere();
  return g;
}
export function loadCrop() {
  if (CROP !== null || !enabled()) return;
  CROP = false;   // (loading)
  if (!loader) { loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder); }
  loadGlb('trees/crop.glb', (gltf) => { try { CROP = prepCrop(gltf.scene) || false; } catch (err) { CROP = false; } },
    (err) => console.warn('[glb] crop load failed', err && err.message));
}
// the wheat clump geometry, or null while it is not loaded
export function cropGeo() { return CROP || null; }

// ---------- ships and docks ----------
// (2026-11-25, owner: the procedural dock and ships were "düz ve sade, 3d değil") generated models in
// assets/models/sea/: one per ship type (every age draws the same ship) and two docks (wooden: Stone / Bronze Age,
// stone quay: later ages). Loaded the first time a ship or dock is drawn; until then the procedural model is drawn and
// the view rebuilds it once the file is in (glbVersion()). Each file's longest side is turned onto z and, per file,
// flipped so the bow / the pier points to +z (SEA_FLIP), the way the procedural models face.
const SEA_FILES = ['fishboat', 'transport', 'galley', 'dock0', 'dock2'];   // (the Baştarda and the Ejder Gemisi are drawn on the galley's hull)
const SEA_FLIP = { dock0: Math.PI };          // name -> extra turn (radians) after the long side is on z
let seaStarted = false;
export function loadSea() {
  if (seaStarted || !enabled()) return;
  seaStarted = true;
  if (!loader) { loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder); }
  for (const name of SEA_FILES) {
    loadGlb('sea/' + name + '.glb', (gltf) => prepLater(() => {
      try {
        prepare(gltf.scene, 's|' + name, (r) => {
          if (!r) return;
          const g = r.geo; g.computeBoundingBox();
          const b = g.boundingBox;
          if (b.max.x - b.min.x > b.max.z - b.min.z) g.rotateY(Math.PI / 2);
          if (SEA_FLIP[name]) g.rotateY(SEA_FLIP[name]);
          g.computeVertexNormals(); g.computeBoundingBox();
          const skey = 's|' + name; GEO.set(skey, r); version++; queueWarm(skey, r);
        });
      } catch (err) { console.warn('[glb] sea prepare failed', name, err); }
    }), (err) => console.warn('[glb] sea load failed', name, err && err.message));
  }
}
export const dockFile = (era) => (era | 0) >= 2 ? 'dock2' : 'dock0';
export function hasSea(name) { return GEO.has('s|' + name); }
// the model with its long side (z) `len` long, base at y, turned by rotY; returns the mesh (null: not loaded)
export function addSeaModel(parent, name, color, len, y = 0, rotY = 0, v = null) {
  const key = 's|' + name;
  if (!GEO.has(key)) return null;
  const L = look(key, color, v), m = new THREE.Mesh(L.geo, L.mat), b = L.geo.boundingBox;
  const k = len / ((b.max.z - b.min.z) || 1);
  m.scale.set(k * ((v && v.wide) || 1), k * ((v && v.tall) || 1), k); m.position.y = y; m.rotation.y = rotY;
  m.castShadow = true; m.receiveShadow = true; m.userData.glb = true;
  parent.add(m);
  return m;
}
export function seaHeight(name) { const r = GEO.get('s|' + name); if (!r) return 0; const b = r.geo.boundingBox; return (b.max.y) / ((b.max.z - b.min.z) || 1); }
