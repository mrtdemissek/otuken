// Ötüken - the low-poly trees (view only). Each tree is ONE vertex-coloured geometry (trunk and crown together), so
// every variant costs one instanced draw per pass (WorldBatches draws per geometry). aLeaf marks the crown: only that
// part takes the instance colour (the climate's leaf colour), the trunk keeps its own.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
const BARK = [0x6e4a2c, 0x8a6038], BIRCH = [0xc9c4b6, 0xe6e1d2], MARK = 0x4a4238;

// a mesh part from a list of [x, y, z] corners (3 per triangle), with a colour per corner
function part(P, C, leaf) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setAttribute('aLeaf', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3).fill(leaf), 1));
  g.computeVertexNormals();
  return g;
}

const tmp = new THREE.Color();
// a tapered tube through rings [x, y, z, radius]; flare: how far every other corner of the foot reaches out (roots)
function tube(rings, sides, cols, flare = 0, turn = 0) {
  const P = [], C = [], top = rings[rings.length - 1][1] || 1;
  const at = (i, j) => {
    const [x, y, z, r] = rings[i], a = (j / sides) * Math.PI * 2 + turn + i * 0.25, k = i === 0 && flare ? (j % sides) % 2 ? 1 : 1 + flare : 1;
    return [x + Math.cos(a) * r * k, y, z - Math.sin(a) * r * k];
  };
  const put = (v, j) => { P.push(...v); tmp.setHex(cols[j % 2]).multiplyScalar(0.78 + 0.34 * (v[1] / top)); C.push(tmp.r, tmp.g, tmp.b); };
  for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j < sides; j++) {
    const a = at(i, j), b = at(i, j + 1), c = at(i + 1, j + 1), d = at(i + 1, j);
    put(a, j); put(b, j); put(c, j); put(a, j); put(c, j); put(d, j);
  }
  return part(P, C, 0);
}

// one triangle of bare colour (the dark marks of a birch)
function mark(x, y, z, a, r, w, h) {
  const nx = Math.cos(a), nz = -Math.sin(a), tx = -nz, tz = nx, c = tmp.setHex(MARK);
  const P = [x + nx * r - tx * w, y, z + nz * r - tz * w, x + nx * r + tx * w, y + h * 0.3, z + nz * r + tz * w, x + nx * r, y + h, z + nz * r];
  return part(P, [c.r, c.g, c.b, c.r, c.g, c.b, c.r, c.g, c.b], 0);
}

// the corners of a clump: a jittered ball of 80 (kind 2), 32 (kind 1) or 20 (kind 0) faces
const BALL = [new THREE.IcosahedronGeometry(1, 0), new THREE.OctahedronGeometry(1, 1), new THREE.IcosahedronGeometry(1, 1)];

// crown: clumps [x, y, z, radius, ball kind, flatness]. Faces buried inside another clump are dropped (never seen).
function crown(clumps, seed) {
  const y0 = Math.min(...clumps.map((c) => c[1] - c[3] * c[5])), y1 = Math.max(...clumps.map((c) => c[1] + c[3] * c[5]));
  const inside = (v, o) => ((v[0] - o[0]) / o[3]) ** 2 + ((v[1] - o[1]) / (o[3] * o[5])) ** 2 + ((v[2] - o[2]) / o[3]) ** 2 < 0.8;
  const P = [], C = [];
  clumps.forEach((c, n) => {
    const [cx, cy, cz, r, kind, sq] = c, src = BALL[kind].attributes.position, turn = hash(seed, n, 3) * 6.3, co = Math.cos(turn), si = Math.sin(turn);
    for (let t = 0; t < src.count; t += 3) {
      const tri = [];
      for (let k = 0; k < 3; k++) {
        const x = src.getX(t + k), y = src.getY(t + k), z = src.getZ(t + k);
        // (the same corner gets the same push on every face that shares it: no cracks)
        const j = r * (0.88 + 0.24 * hash(Math.round(x * 50) + n * 7, Math.round(y * 50) + seed, Math.round(z * 50)));
        tri.push([cx + (x * co + z * si) * j, cy + y * j * sq, cz + (z * co - x * si) * j, y]);
      }
      if (clumps.some((o) => o !== c && tri.every((v) => inside(v, o)))) continue;
      for (const v of tri) {
        P.push(v[0], v[1], v[2]);
        // lit from above: bright top, darker underside; the whole crown also lightens upward, a touch warmer on top
        const k = 0.66 + 0.36 * ((v[1] - y0) / (y1 - y0)) + 0.12 * v[3];
        C.push(k * (1 + 0.02 * v[3]), k, k * (1 - 0.03 * v[3]));
      }
    }
  });
  return part(P, C, 1);
}

// pine skirts [y of the rim, radius, height, x, z]: open cones with a ragged, drooping rim, lighter toward the tip
function skirts(list, sides, seed) {
  const P = [], C = [], top = list[list.length - 1][0] + list[list.length - 1][2], y0 = list[0][0];
  list.forEach(([y, r, h, x = 0, z = 0], n) => {
    const turn = hash(seed, n, 1) * 6.3;
    const rim = (j) => {
      const i = j % sides, a = (i / sides) * Math.PI * 2 + turn, long = i % 2 === 0;
      const rr = r * (long ? 1 : 0.74) * (0.86 + 0.28 * hash(seed, n, i + 5));
      return [x + Math.cos(a) * rr, y - (long ? 0.1 : -0.02) * r * 1.4 + 0.07 * (hash(seed + 3, n, i) - 0.5), z - Math.sin(a) * rr];
    };
    for (let j = 0; j < sides; j++) {
      for (const [v, edge] of [[rim(j), 1], [rim(j + 1), 1], [[x, y + h, z], 0]]) {
        P.push(v[0], v[1], v[2]);
        // (the apex of a skirt sits under the next one: darker there, so the layers read; the top one ends light)
        const k = 0.6 + 0.42 * ((v[1] - y0) / (top - y0)) + (edge ? 0.14 : n === list.length - 1 ? 0.3 : -0.1);
        C.push(k, k, k * (edge ? 0.94 : 1));
      }
    }
  });
  return part(P, C, 1);
}

function join(parts) {
  const g = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  g.computeBoundingSphere();
  return g;
}

// [kind][variant]; broad: 0 round, 1 spreading, 2 birch (the sacred kayın); pine: 0 full, 1 slim, 2 squat.
// low: the low graphics setting's lighter set.
export function makeTreeGeos(low = false) {
  const A = low ? 1 : 2, B = low ? 0 : 1, S = low ? 4 : 5, side = low ? 7 : 10;
  const round = join([
    tube([[0, 0, 0, 0.14], [0, 0.16, 0, 0.1], [0.05, 0.65, 0.01, 0.085], [0.04, 1.15, 0, 0.055]], 4, BARK, 0.9, 0.3),
    tube([[0.04, 0.6, 0.01, 0.045], [-0.34, 1.05, 0.1, 0.025]], 3, BARK),
    crown([[0.05, 1.5, -0.02, 0.56, A, 0.86], [-0.39, 1.17, 0.14, 0.34, B, 0.85], [0.41, 1.25, -0.18, 0.33, 0, 0.86],
      [0.08, 1.96, 0.05, 0.36, 0, 0.9]], 11),
  ]);
  const spread = join([
    tube([[0, 0, 0, 0.15], [0.01, 0.16, 0, 0.11], [-0.07, 0.6, 0, 0.09], [0.02, 1.05, 0, 0.06]], 4, BARK, 0.9, 1.1),
    tube([[-0.06, 0.55, 0, 0.055], [0.42, 1.12, 0.06, 0.03]], 3, BARK),
    crown([[0.04, 1.62, 0, 0.5, B, 0.86], [0.45, 1.3, 0.1, 0.4, B, 0.82], [-0.45, 1.42, -0.1, 0.39, B, 0.84],
      [-0.08, 1.2, -0.36, 0.34, 0, 0.85], [-0.14, 2.0, 0.1, 0.3, 0, 0.9]], 23),
  ]);
  const birch = join([
    tube([[0, 0, 0, 0.12], [0, 0.18, 0, 0.082], [0.06, 0.8, 0, 0.068], [0.02, 1.6, 0, 0.038]], S, BIRCH, 0.7, 0.7),
    tube([[0.05, 0.82, 0, 0.032], [0.3, 1.2, 0.06, 0.016]], 3, BIRCH),
    mark(0.015, 0.3, 0, -1.6, 0.085, 0.05, 0.09), mark(0.04, 0.6, 0, -0.9, 0.082, 0.04, 0.08), mark(0.055, 0.86, 0, -2.0, 0.074, 0.038, 0.08),
    crown([[0.02, 1.62, 0, 0.42, B, 1.05], [0.26, 1.32, 0.1, 0.27, B, 0.95], [-0.24, 1.44, -0.08, 0.28, B, 1],
      [0.04, 2.08, 0.02, 0.3, B, 1.1], [-0.12, 1.14, 0.16, 0.2, 0, 0.9]], 37),
  ]);
  const foot = (turn) => tube([[0, 0, 0, 0.12], [0, 0.85, 0, 0.07]], S, BARK, 0.7, turn);
  const full = join([foot(0.2), skirts([[0.5, 0.62, 0.66], [0.86, 0.53, 0.62, 0.03, 0], [1.22, 0.43, 0.56, -0.02, 0.02], [1.57, 0.32, 0.5, 0.02, 0], [1.9, 0.21, 0.5]].slice(0, low ? 4 : 5).concat(low ? [[1.75, 0.25, 0.65]] : []), side, 5)]);
  const slim = join([foot(1.4), skirts([[0.55, 0.47, 0.64], [0.92, 0.41, 0.62, -0.03, 0], [1.28, 0.35, 0.58, 0.02, -0.02], [1.65, 0.28, 0.54, -0.02, 0], [2.0, 0.19, 0.54, 0.02, 0.01]], side, 17)]);
  const squat = join([foot(2.6), skirts([[0.44, 0.68, 0.64], [0.8, 0.55, 0.6, -0.05, 0.03], [1.16, 0.4, 0.55, 0.04, -0.02], [1.5, 0.26, 0.58]], side, 29)]);
  return [[round, spread, birch], [full, slim, squat]];
}

// only the crown (aLeaf) takes the instance colour. Set before patchMaterial, which chains this patch and its key.
export function treeMaterial() {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute float aLeaf;\n' + sh.vertexShader.replace('#include <color_vertex>',
      'vColor = vec3(color);\n#ifdef USE_INSTANCING_COLOR\nvColor *= mix(vec3(1.0), instanceColor, aLeaf);\n#endif');
  };
  m.customProgramCacheKey = () => 'tree';
  m.shadowSide = THREE.DoubleSide;   // (the pine skirts are open: their front faces must cast too)
  return m;
}

// which shape the tree at (x, z) takes; birches gather in small stands (noise: the caller's slow 2D noise 0..1)
export function treeVariant(kind, x, z, noise) {
  const h = hash(Math.round(x * 4), 7, Math.round(z * 4));
  if (kind) return Math.min(2, (h * 3) | 0);
  if (noise > 0.66 ? h > 0.3 : h < 0.04) return 2;
  return hash(Math.round(z * 4), 19, Math.round(x * 4)) < 0.55 ? 0 : 1;
}
