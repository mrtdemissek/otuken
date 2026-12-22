// The steppe horse's file (assets/models/horse/horse.bin, drawn by src/render/horse-batch.js): whole, inside its limits,
// its feet on the ground, and never known to the simulation.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let bad = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) bad++; };
const f = fs.readFileSync(path.join(ROOT, 'assets/models/horse/horse.bin')), buf = f.buffer.slice(f.byteOffset, f.byteOffset + f.length);
const jl = new DataView(buf).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, jl)));
const at = (k, T) => new T(buf, 4 + jl + H.at[k][0], H.at[k][1]);
const pos = at('pos', Int16Array), idx = at('idx', Uint16Array), ww = at('ww', Uint8Array), wi = at('wi', Uint8Array), kind = at('kind', Uint8Array), bone = at('bone', Int16Array);
ok(f.length < 200 * 1024, `file ${(f.length / 1024) | 0} KB (200 at most)`);
ok(fs.statSync(path.join(ROOT, 'assets/models/horse/horse.webp')).size < 40 * 1024, 'texture 40 KB at most');
ok(H.n <= 2048 && H.frames <= 2048, `movement texture ${H.n} x ${H.frames} (2048 at most: every WebGL2 card)`);
ok(H.tris <= 2200 && idx.length === H.tris * 3, `${H.tris} triangles (2200 at most)`);
ok(pos.length === H.n * 3 && bone.length === H.frames * H.bones * 12, 'every point and every bone of every frame is there');
ok(idx.every((i) => i < H.n) && wi.every((b) => b < H.bones), 'no index out of range');
let w = 0; for (let v = 0; v < H.n; v++) if (ww[v * 4] + ww[v * 4 + 1] + ww[v * 4 + 2] + ww[v * 4 + 3] !== 255) w++;
ok(w === 0, 'the bone weights of every point add up');
ok(kind.every((k) => (k & 7) <= 4 && (k >> 3) <= 2), 'every part has a known kind and gear');
ok(kind.some((k) => k === 10), 'the saddle cloth (what the rider sits on, the player\'s colour) is there');
ok(['idle', 'walk', 'trot', 'gallop', 'graze'].every((n) => H.clips.some((c) => c.name === n && c.n > 7 && c.at + c.n <= H.frames && c.dur > 0)), 'idle, walk, trot, gallop, graze');
for (const c of H.clips) {
  let lo = 9, hi = -9;
  for (let fr = c.at; fr < c.at + c.n; fr++) {
    let low = 9; for (let v = 0; v < H.n; v++) { let y = 0; for (let k = 0; k < 4; k++) { const q = ww[v * 4 + k] / 255 * H.boneScale, b = (fr * H.bones + wi[v * 4 + k]) * 12; y += q * (bone[b + 4] * pos[v * 3] * H.scale + bone[b + 5] * pos[v * 3 + 1] * H.scale + bone[b + 6] * pos[v * 3 + 2] * H.scale + bone[b + 7]); } if (y < low) low = y; }
    lo = Math.min(lo, low); hi = Math.max(hi, low);
  }
  ok(lo > -.09 && hi < (c.name === 'gallop' ? .45 : .09), `${c.name}: the lowest hoof stays between ${lo.toFixed(3)} and ${hi.toFixed(3)} m of the ground`);
}
const sim = fs.readdirSync(path.join(ROOT, 'src/sim')).map((n) => fs.readFileSync(path.join(ROOT, 'src/sim', n), 'utf8')).join('');
ok(!/horse-batch|horseReady|steppe/.test(sim), 'the simulation does not know it');
console.log(bad ? bad + ' FAILED' : 'ALL OK'); process.exit(bad ? 1 : 0);
