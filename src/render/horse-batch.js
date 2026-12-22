// The steppe horse (the owner's own model, 2026-12-22): every cavalry horse and every horse in a stable's corral, drawn
// with ONE instanced mesh. three has no skinned instances, so its movements (idle, walk, trot, gallop, graze) are worked
// out once at load into a texture (a row per frame, a texel per point: position + packed normal) that the vertex shader
// reads: a horse costs one instance, no bones, nothing on the processor but its clock.
// The saddle, the cloth in the player's colour, the bridle and the heavy riders' plates are laid on the horse's own skin
// (tools: otuken-denemeler/at-is/pisir.py), so they move with it; `gear` says how much of it an instance wears.
// A look only: nothing in the simulation, the picking boxes or the footprints knows it. Until its file is here, or if it
// cannot come, or with ?at=yontu (?at=eski: the boxed ones), the horses of before are drawn.
import * as THREE from 'three';
import { fetchAsset, assetUrls } from '../cdn.js';

export const HORSE_SCALE = .54;
const SCALE = HORSE_SCALE, SHIFT = .08, LIFT = .05;   // the file's metres -> the unit models' space (ears at 1.25, the saddle under the rider; LIFT: the rider sits that much higher than on the old horse)
export const HORSE_ON = (() => { try { return typeof document !== 'undefined' && !/[?&](at=(eski|yontu)|glb=0)\b/.test(location.search); } catch (e) { return false; } })();

const blank = (w) => { const t = new THREE.DataTexture(w ? new Float32Array(4) : new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat, w ? THREE.FloatType : THREE.UnsignedByteType); if (!w) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
const VAT = { value: blank(1) }, COAT = { value: 1 };   // (COAT: 1 / how light the drawn coat is)
const POSE = `
attribute vec4 iAn; attribute float hKind; uniform highp sampler2D uVat;
vec3 hN(float w) { float a = floor(w / 4096.); vec2 e = vec2(w - a * 4096., a) / 2047.5 - 1.; vec3 n = vec3(e, 1. - abs(e.x) - abs(e.y)); if (n.z < 0.) n.xy = (1. - abs(n.yx)) * vec2(n.x < 0. ? -1. : 1., n.y < 0. ? -1. : 1.); return normalize(n); }
vec4 hF(float f) { return texelFetch(uVat, ivec2(gl_VertexID, int(f + .5)), 0); }
bool hWorn() { return floor(hKind / 8. + .01) <= iAn.w + .1; }
`;
// kind: 0 the coat (its texture, in the instance's colour), 1 a fixed colour, 2 the player's colour, 3 the age's trim, 4 the age's plates; + 8 x gear
export const HORSE_MAT = new THREE.MeshStandardMaterial({ roughness: .9, metalness: 0, map: blank(0) });
HORSE_MAT.onBeforeCompile = (sh) => {
  sh.uniforms.uVat = VAT; sh.uniforms.uCoat = COAT;
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nuniform float uCoat; attribute vec3 hCol; attribute vec3 iCoat; attribute vec3 iTeam; attribute vec3 iTrim; attribute vec3 iPlate;\nvarying vec4 vHc;' + POSE)
    .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvec4 h0 = hF(iAn.x), h1 = hF(iAn.y); objectNormal = normalize(mix(hN(h0.w), hN(h1.w), iAn.z));')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
  transformed = hWorn() ? mix(h0.xyz, h1.xyz, iAn.z) : vec3(0., .5, 0.);
  int hk = int(mod(hKind + .1, 8.));
  vHc = hk == 0 ? vec4(iCoat, uCoat) : vec4(hCol * (hk == 1 ? vec3(1.) : hk == 2 ? iTeam : hk == 3 ? iTrim : iPlate), 0.);`);
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec4 vHc;')
    // (the coat takes the instance's colour, the dark points stay dark)
    .replace('#include <map_fragment>', `vec3 hT = vHc.rgb;
  if (vHc.w > .5) { hT = texture2D(map, vMapUv).rgb; float hL = dot(hT, vec3(.3, .59, .11)) * vHc.w; hT = mix(hT * min(1., .25 + dot(vHc.rgb, vec3(3.))), vHc.rgb * hL, smoothstep(.12, .5, hL)); }
  diffuseColor.rgb *= hT;`);
};
HORSE_MAT.customProgramCacheKey = () => 'steppeHorse';
export const HORSE_DEPTH = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
HORSE_DEPTH.onBeforeCompile = (sh) => {
  sh.uniforms.uVat = VAT;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>' + POSE)
    .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = hWorn() ? mix(hF(iAn.x).xyz, hF(iAn.y).xyz, iAn.z) : vec3(0., .5, 0.);');
};
HORSE_DEPTH.customProgramCacheKey = () => 'steppeHorseDepth';

let M = null, started = false;   // M: { geo, clips: { name: { at, n, dur, speed } }, seat }
export const horseReady = () => M !== null;
export const horseData = () => M;

export function loadHorse() {
  if (started || !HORSE_ON) return; started = true;
  (async () => {
    const r = await fetchAsset('models/horse/horse.bin');
    const buf = await r.arrayBuffer(), jl = new DataView(buf).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, jl)));
    const at = (k, T) => new T(buf, 4 + jl + H.at[k][0], H.at[k][1]);
    const tex = await loadTex('models/horse/horse.webp');
    M = await build(H, at, tex);
  })().catch((err) => console.warn('[horse] the old horses stay:', err && err.message));
}
function loadTex(rel) {
  const urls = assetUrls(rel), L = new THREE.TextureLoader();
  return L.loadAsync(urls[0]).catch((e) => { if (urls.length < 2) throw e; return L.loadAsync(urls[1]); });
}
async function build(H, at, tex) {
  const n = H.n, nb = H.bones, pos = at('pos', Int16Array), nor = at('nor', Int8Array), wi = at('wi', Uint8Array), ww = at('ww', Uint8Array), bone = at('bone', Int16Array), kind = at('kind', Uint8Array);
  const out = new Float32Array(n * H.frames * 4), m = new Float32Array(12), rest = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i++) rest[i] = pos[i] * H.scale;
  // the saddle cloth's middle and its slope: what the rider sits on
  const cloth = []; for (let v = 0; v < n; v++) if (kind[v] === 10) cloth.push(v);
  const seatOf = (get) => { let y = 0, z = 0, a = 0, b = 0; for (const v of cloth) { y += get(v, 1); z += get(v, 2); } y /= cloth.length; z /= cloth.length; for (const v of cloth) { const dz = get(v, 2) - z; a += dz * (get(v, 1) - y); b += dz * dz; } return [y, z, -Math.atan2(a, b)]; };
  const s0 = seatOf((v, k) => rest[v * 3 + k] * SCALE + (k === 2 ? SHIFT : 0)), seat = new Float32Array(H.frames * 3);
  for (let f = 0; f < H.frames; f++) {
    if (f && f % 20 === 0) await new Promise((ok) => setTimeout(ok));   // (in short pieces: a match may be running)
    for (let v = 0; v < n; v++) {
      m.fill(0);
      for (let k = 0; k < 4; k++) { const w = ww[v * 4 + k]; if (!w) continue; const b = (f * nb + wi[v * 4 + k]) * 12, q = w / 255 * H.boneScale; for (let i = 0; i < 12; i++) m[i] += bone[b + i] * q; }
      const x = rest[v * 3], y = rest[v * 3 + 1], z = rest[v * 3 + 2], o = (f * n + v) * 4;
      out[o] = (m[0] * x + m[1] * y + m[2] * z + m[3]) * SCALE; out[o + 1] = (m[4] * x + m[5] * y + m[6] * z + m[7]) * SCALE; out[o + 2] = (m[8] * x + m[9] * y + m[10] * z + m[11]) * SCALE + SHIFT;
      const a = nor[v * 3], b = nor[v * 3 + 1], c = nor[v * 3 + 2]; let nx = m[0] * a + m[1] * b + m[2] * c, ny = m[4] * a + m[5] * b + m[6] * c, nz = m[8] * a + m[9] * b + m[10] * c;
      const l = Math.abs(nx) + Math.abs(ny) + Math.abs(nz) || 1; nx /= l; ny /= l;
      if (nz < 0) { const t = (1 - Math.abs(ny)) * (nx < 0 ? -1 : 1); ny = (1 - Math.abs(nx)) * (ny < 0 ? -1 : 1); nx = t; }
      out[o + 3] = Math.round((nx + 1) * 2047.5) + Math.round((ny + 1) * 2047.5) * 4096;
    }
    const s = seatOf((v, k) => out[(f * n + v) * 4 + k]), p = s[2] - s0[2], c = Math.cos(p), q = Math.sin(p);
    // rider group = T + R(p) * rest: the seat's rest point lands on its place in this frame
    seat[f * 3] = s[0] - (c * s0[0] - q * s0[1]); seat[f * 3 + 1] = s[1] - (q * s0[0] + c * s0[1]); seat[f * 3 + 2] = p;
  }
  const t = new THREE.DataTexture(out, n, H.frames, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; VAT.value = t; COAT.value = 1 / (H.coat[0] * .3 + H.coat[1] * .59 + H.coat[2] * .11);
  tex.colorSpace = THREE.SRGBColorSpace; tex.flipY = false; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 4; HORSE_MAT.map = tex;
  const geo = new THREE.BufferGeometry(), col = at('col', Uint8Array), lin = new Float32Array(n * 3), c = new THREE.Color();
  for (let v = 0; v < n; v++) { const w = (kind[v] & 7) === 1; c.setRGB(col[v * 3] / 255, col[v * 3 + 1] / 255, col[v * 3 + 2] / 255, w ? THREE.SRGBColorSpace : THREE.LinearSRGBColorSpace).toArray(lin, v * 3); }
  geo.setAttribute('position', new THREE.BufferAttribute(rest, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(nor), 3, true));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(at('uv', Uint16Array)), 2, true));
  geo.setAttribute('hCol', new THREE.BufferAttribute(lin, 3)); geo.setAttribute('hKind', new THREE.BufferAttribute(new Float32Array(kind), 1));
  geo.setIndex(new THREE.BufferAttribute(new Uint16Array(at('idx', Uint16Array)), 1));
  const clips = {}; for (const q of H.clips) clips[q.name] = q;
  return { geo, clips, seat };
}

// an instance's own colours: its coat, the player's cloth, the age's trim and plates
export function horseLook(coatHex, gear, team, trim, plate) {
  const a = new Float32Array(12), c = new THREE.Color(coatHex), W = { r: 1, g: 1, b: 1 };
  a[0] = c.r; a[1] = c.g; a[2] = c.b;
  [team, trim, plate].forEach((k, i) => { k = k || W; a[3 + i * 3] = k.r; a[4 + i * 3] = k.g; a[5 + i * 3] = k.b; });
  return { col: a, gear, clip: 'idle', ph: 0, f0: 0, f1: 0, mix: 0, old: 0, fade: 0 };
}
const FADE = .18;
// step a horse's clock: the wanted clip and how far it goes on (in turns of the clip); a change of gait is blended over
export function horseStep(s, clip, turn, dt) {
  const C = M.clips;
  if (clip !== s.clip) { s.old = s.mix > .5 ? s.f1 : s.f0; s.fade = FADE; const a = C[s.clip].speed > 0, b = C[clip].speed > 0; s.clip = clip; if (!(a && b)) s.ph = 0; }
  s.ph += turn; s.ph -= Math.floor(s.ph);
  const c = C[clip], x = s.ph * c.n, i = Math.floor(x) % c.n;
  if (s.fade > 0) { s.fade -= dt; s.f0 = s.old; s.f1 = c.at + i; s.mix = Math.min(1, 1 - Math.max(0, s.fade) / FADE); }
  else { s.f0 = c.at + i; s.f1 = c.at + (i + 1) % c.n; s.mix = x - Math.floor(x); }
}
// a rider's horse: the gait that suits the drawn speed (metres a second of the model), its feet keeping to the ground
export function horseRide(s, moving, mps, dt) {
  const C = M.clips;
  const was = s.clip, k = was === 'gallop' ? .85 : 1, clip = !moving ? 'idle' : mps > 5 * k ? 'gallop' : mps > 1.9 * (was === 'trot' || was === 'gallop' ? .85 : 1) ? 'trot' : 'walk';
  const c = C[clip];
  horseStep(s, clip, dt / c.dur * (c.speed ? Math.max(.6, Math.min(1.5, mps / c.speed)) : 1), dt);
}
// where the rider's group goes on this frame: height, forward, pitch
export function horseSeat(s, group) {
  const S = M.seat, a = s.f0 * 3, b = s.f1 * 3, k = s.mix;
  group.position.y = LIFT + S[a] + (S[b] - S[a]) * k; group.position.z = S[a + 1] + (S[b + 1] - S[a + 1]) * k; group.rotation.x = S[a + 2] + (S[b + 2] - S[a + 2]) * k;
}

// refilled every frame like the units' own batches (entities.js IBatch): push() / flush()
export class HorseBatch {
  constructor(scene) {
    this.scene = scene; this.cap = 0; this.n = 0; this.idle = 0; this.disposed = false; this.mesh = null;
    const g = this.geo = new THREE.BufferGeometry(); for (const k in M.geo.attributes) g.setAttribute(k, M.geo.attributes[k]); g.index = M.geo.index;
    this._grow();
  }
  _grow() {
    const cap = Math.max(16, this.cap * 2), m = new THREE.InstancedMesh(this.geo, HORSE_MAT, cap), ib = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * 16), 16, 1);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); ib.setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute('iAn', new THREE.InterleavedBufferAttribute(ib, 4, 0));
    ['iCoat', 'iTeam', 'iTrim', 'iPlate'].forEach((k, i) => this.geo.setAttribute(k, new THREE.InterleavedBufferAttribute(ib, 3, 4 + i * 3)));
    m.customDepthMaterial = HORSE_DEPTH; m.frustumCulled = false; m.castShadow = m.receiveShadow = true;
    m.matrixAutoUpdate = false; m.matrixWorldAutoUpdate = false;
    if (this.mesh) { m.instanceMatrix.array.set(this.arr.subarray(0, this.n * 16)); ib.array.set(this.ex.subarray(0, this.n * 16)); this.scene.remove(this.mesh); this.mesh.dispose(); }
    this.mesh = m; this.ib = ib; this.arr = m.instanceMatrix.array; this.ex = ib.array; this.cap = cap; m.count = 0; this.scene.add(m);
  }
  push(el, s, k = 1) {
    if (this.n >= this.cap) this._grow();
    const o = this.n++ * 16, a = this.arr, x = this.ex, c = s.col;
    for (let i = 0; i < 12; i++) a[o + i] = el[i] * k; for (let i = 12; i < 16; i++) a[o + i] = el[i];
    x[o] = s.f0; x[o + 1] = s.f1; x[o + 2] = s.mix; x[o + 3] = s.gear; for (let i = 0; i < 12; i++) x[o + 4 + i] = c[i];
  }
  flush() {
    const m = this.mesh, n = m.count = this.n; m.visible = n > 0;
    if (n) {
      this.idle = 0; this.n = 0;
      for (const b of [m.instanceMatrix, this.ib]) { if (b.clearUpdateRanges) { b.clearUpdateRanges(); b.addUpdateRange(0, n * 16); } b.needsUpdate = true; }
      return false;
    }
    if (++this.idle > 600) { this.dispose(); return true; }
    return false;
  }
  dispose() { this.disposed = true; this.scene.remove(this.mesh); this.mesh.dispose(); this.geo.dispose(); }
}
