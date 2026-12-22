// The building models of the ages after the first (assets/models/1..4): glb-models.js draws OWN types brought to their
// plot (file units / base) and OWNT types as large as the file (x 2.25 tiles), so each file must be made at that scale:
// 1 tile = .4444 units, ground at y = 0, one textured primitive, quantized and small (otuken-denemeler/kucult.py).
// Run: node test/age-models-test.mjs
import { readFileSync, existsSync, statSync } from 'node:fs';
import { BUILDINGS } from '../src/data.js';

const src = readFileSync(new URL('../src/render/glb-models.js', import.meta.url), 'utf8');
let fails = 0, checks = 0;
const ok = (c, msg) => { checks++; if (!c) { fails++; console.log('FAIL ' + msg); } };

// the tables and the file lists, as the game builds them
const block = src.slice(src.indexOf('const OWN0 ='), src.indexOf('// (kept for entities.js) walls are stone'));
const { OWN, OWNT, LEGACY, FILES } = Function(block.replace(/^export /gm, '') + '; return { OWN, OWNT, LEGACY, FILES };')();

const BASE1 = ['towncenter', 'house', 'barracks', 'storage', 'lumbercamp', 'minecamp', 'temple', 'archery', 'stable', 'blacksmith', 'market'];
const BASE2 = [...BASE1, 'university', 'castle', 'siege', 'kazik', 'otuken', 'pasture'], BASE3 = [...BASE2, 'academy', 'bank'];
const PLOTS = { 1: BASE1, 2: BASE2, 3: BASE3, 4: [...BASE3, 'factory'] };
const WALLS = ['tower', 'wallseg', 'wallhalf', 'wallpost', 'gatehouse'], YARDS = ['dock', 'farmmill'];
const same = (a, b) => [...a].sort().join() === [...b].sort().join();

// OWNT sizes in file units, [x min, x max, z min, z max] of the longest sides (as measured)
const SPAN = {
  wallseg: { x: [.43, .48], z: [.55, .68] },   // a one-tile piece along x
  wallhalf: { x: [.20, .25], z: [.55, .68] },  // half a tile, from x = 0 outwards
  wallpost: { x: [.78, .92], z: [.78, .92] },
  gatehouse: { x: [1.35, 1.7], z: [.85, 1.15] },   // the 3-tile gate
  tower: { x: [1.3, 1.85], z: [1.3, 1.85] },
  dock: { x: [3.6, 4], z: [4.4, 4.75] },
  farmmill: { x: [1.9, 2.2], z: [1.9, 2.2] },
};
const MAX_FILE = 650e3, MAX_TOTAL = 23e6;

function read(era, type) {
  const url = new URL(`../assets/models/${era}/${type}.glb`, import.meta.url);
  if (!existsSync(url)) return null;
  const b = readFileSync(url), jl = b.readUInt32LE(12);
  return { j: JSON.parse(b.subarray(20, 20 + jl).toString()), bin: b.subarray(28 + jl), bytes: statSync(url).size };
}
function textureWidth({ j, bin }) {
  const v = j.bufferViews[j.images[0].bufferView], img = bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength);
  const kind = img.toString('ascii', 12, 16);
  if (kind === 'VP8 ') return img.readUInt16LE(26) & 0x3fff;
  if (kind === 'VP8L') return (img.readUInt32LE(21) & 0x3fff) + 1;
  if (kind === 'VP8X') return 1 + img.readUIntLE(24, 3);
  return 0;
}

let total = 0;
for (const era of [1, 2, 3, 4]) {
  const plots = PLOTS[era], pieces = era === 1 ? WALLS : [...WALLS, ...YARDS], legacy = era === 1 ? ['pasture', 'farmmill'] : [];
  ok(same(Object.keys(OWN[era]), plots), `era ${era}: OWN lists its plot buildings`);
  ok(same(OWNT[era], pieces), `era ${era}: OWNT lists its pieces`);
  ok(same(LEGACY[era] || [], legacy) && same(FILES[era], [...plots, ...pieces, ...legacy]), `era ${era}: FILES is exactly those`);
  for (const type of FILES[era]) {
    const f = read(era, type), at = `${era}/${type}`;
    ok(!!f, `${at}: file exists`);
    if (!f) continue;
    total += f.bytes;
    const prims = f.j.meshes.flatMap(m => m.primitives), p = prims[0];
    ok(prims.length === 1 && p.attributes.TEXCOORD_0 != null && f.j.images.length === 1, `${at}: one textured primitive`);
    ok(f.bytes <= MAX_FILE, `${at}: ${(f.bytes / 1e3).toFixed(0)} KB`);
    if (legacy.includes(type)) continue;   // (the earlier files: meshopt, JPEG texture, refitted on load)
    const tw = textureWidth(f);
    ok(tw > 0 && tw <= 512, `${at}: texture ${tw}px`);

    const tris = f.j.accessors[p.indices].count / 3;
    ok(tris >= 100 && tris <= 45000, `${at}: ${tris} triangles`);
    const pa = f.j.accessors[p.attributes.POSITION], node = f.j.nodes.find(n => 'mesh' in n);
    ok(pa.componentType === 5122 && pa.normalized && p.attributes.NORMAL == null &&
      f.j.extensionsRequired.includes('KHR_mesh_quantization'), `${at}: quantized, no normals`);
    ok(new Set(node.scale).size === 1 && !node.rotation && !node.matrix, `${at}: uniform scale, not turned`);
    // (a normalized accessor's min / max are the stored integers)
    const [lo, hi] = [pa.min, pa.max].map(m => m.map((v, i) => v / 32767 * node.scale[i] + node.translation[i]));
    const sx = hi[0] - lo[0], sz = hi[2] - lo[2];
    ok(lo[1] > -.4 && lo[1] < .05 && hi[1] > .5, `${at}: ground at y 0 (${lo[1].toFixed(2)}..${hi[1].toFixed(2)})`);
    if (type in OWN[era]) {
      const base = OWN[era][type], w = Math.max(sx, sz);
      // (the mound's base is its model's width, not its baseSize 4: the model is drawn as wide as its plot)
      ok(type === 'otuken' ? base === 2.85 : BUILDINGS[type].baseSize === base, `${at}: base ${base}`);
      ok(w > base * .8 && w <= base * 1.15, `${at}: footprint ${w.toFixed(2)} fits ${base}`);
      ok(Math.abs((lo[0] + hi[0]) / 2) < .2 && Math.abs((lo[2] + hi[2]) / 2) < .2, `${at}: centred on its plot`);
    } else {
      const S = SPAN[type];
      ok(sx >= S.x[0] && sx <= S.x[1] && sz >= S.z[0] && sz <= S.z[1], `${at}: size ${sx.toFixed(2)} x ${sz.toFixed(2)}`);
      // (the file's origin is where the game puts it)
      if (type === 'wallhalf') ok(Math.abs(lo[0]) < .02, `${at}: starts at x 0 (${lo[0].toFixed(3)})`);
      else ok(Math.abs((lo[0] + hi[0]) / 2) < .1 && Math.abs((lo[2] + hi[2]) / 2) < .1, `${at}: on its origin`);
    }
  }
}
ok(total <= MAX_TOTAL, `ages 1-4 together ${(total / 1e6).toFixed(2)} MB`);
console.log(`ages 1-4: ${(total / 1e6).toFixed(2)} MB, ${checks} checks`);
console.log(fails ? `${fails} FAIL` : 'ALL OK');
process.exit(fails ? 1 : 0);
