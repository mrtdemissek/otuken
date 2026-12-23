// Ötüken - the water (view only): one flat plane, one pass. (owner 2026-12-23: "su görüntüsü elden geçirilmeli")
// turquoise shallows into blue-green depths, soft low-poly wave facets, a foam edge that breathes, small sun glints.
import * as THREE from 'three';

// per height vertex: r = depth (0..1.4 below the water), g = tiles to the waterline (-1 on land .. 4 out at sea), so
// the foam keeps one width on steep and flat coasts alike
export function waterData(H, W) {
  const n = W * W, d = new Float32Array(n), wet = (i) => H[i] < 0;
  for (let i = 0; i < n; i++) d[i] = wet(i) ? 4 : -1;
  // the vertices on both sides of the waterline: how far along the edge the height crosses 0
  for (let z = 0; z < W; z++) for (let x = 0; x < W; x++) {
    const i = z * W + x, a = H[i];
    for (const j of [x + 1 < W ? i + 1 : -1, z + 1 < W ? i + W : -1]) {
      if (j < 0 || wet(i) === wet(j)) continue;
      const f = a / (a - H[j]);   // 0..1 from i to j
      if (wet(i)) { d[i] = Math.min(d[i], f); d[j] = Math.max(d[j], f - 1); }
      else { d[j] = Math.min(d[j], 1 - f); d[i] = Math.max(d[i], -f); }
    }
  }
  const step = (i, j, c) => { if (d[j] > -1 && wet(j) && d[j] + c < d[i]) d[i] = d[j] + c; };
  for (let z = 0; z < W; z++) for (let x = 0; x < W; x++) {
    const i = z * W + x; if (!wet(i)) continue;
    if (x) step(i, i - 1, 1);
    if (z) { step(i, i - W, 1); if (x) step(i, i - W - 1, 1.414); if (x + 1 < W) step(i, i - W + 1, 1.414); }
  }
  for (let z = W - 1; z >= 0; z--) for (let x = W - 1; x >= 0; x--) {
    const i = z * W + x; if (!wet(i)) continue;
    if (x + 1 < W) step(i, i + 1, 1);
    if (z + 1 < W) { step(i, i + W, 1); if (x) step(i, i + W - 1, 1.414); if (x + 1 < W) step(i, i + W + 1, 1.414); }
  }
  const out = new Uint8Array(n * 2);
  for (let z = 0; z < W; z++) for (let x = 0; x < W; x++) {
    const i = z * W + x;
    // (a light blur rounds off the steps of the grid)
    let s = d[i] * 4, k = 4;
    if (x) { s += d[i - 1]; k++; } if (x + 1 < W) { s += d[i + 1]; k++; }
    if (z) { s += d[i - W]; k++; } if (z + 1 < W) { s += d[i + W]; k++; }
    out[i * 2] = Math.min(1, Math.max(0, -H[i] / 1.4)) * 255;
    out[i * 2 + 1] = Math.min(1, Math.max(0, (s / k + 1) / 5)) * 255;
  }
  return out;
}

export function waterColors(climate) {
  const shallow = new THREE.Color(climate.shallow), deep = new THREE.Color(climate.deep).lerp(new THREE.Color(0x0e4650), 0.35);
  return { shallow, deep, mid: shallow.clone().lerp(deep, 0.55).lerp(new THREE.Color(0x1c7f86), 0.35) };
}

export const WATER_VERT = `
varying vec3 vWorld;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

// fowEdge: the renderer's light-past-the-map-edge chunk; LOWQ (low graphics): no facets, no glints
export const waterFrag = (fowEdge) => `
uniform float uTime; uniform float uMapSize; uniform float uFogDensity;
uniform sampler2D uFowSoft; uniform sampler2D uDepth; uniform float uEdge;
uniform vec3 uSunDir; uniform vec3 uFogColor; uniform vec3 uDeep; uniform vec3 uMid; uniform vec3 uShallow; uniform vec3 uSky;
varying vec3 vWorld;
void main(){
  vec2 p = vWorld.xz;
  float t = uTime;
  vec2 uv = p / uMapSize;
  float inside = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
  vec2 tx = texture2D(uDepth, (p + 0.5) / (uMapSize + 1.0)).rg;
  float depth = mix(1.0, tx.r, inside);
  float sd = mix(4.0, tx.g * 5.0 - 1.0, inside);
  float far = smoothstep(30.0, 85.0, distance(cameraPosition, vWorld));
  float wob = 0.5 * sin(p.x * 2.1 + p.y * 1.3 + t * 0.6) + 0.5 * sin(p.y * 2.7 - p.x * 1.1 - t * 0.45);

  float k = clamp(depth * 0.55 + max(sd, 0.0) * 0.16 + 0.025 * wob, 0.0, 1.0);
  vec3 col = mix(uShallow, uMid, smoothstep(0.05, 0.5, k));
  col = mix(col, uDeep, smoothstep(0.45, 1.0, k));
  // slow broad patches of lighter and darker water
  col *= 1.0 + 0.055 * sin(p.x * 0.23 + sin(p.y * 0.17 + t * 0.12) * 2.0) * sin(p.y * 0.21 - p.x * 0.07 - t * 0.09);

  // a soft swell for the light
  vec2 g = vec2(1.0, 0.6) * cos(dot(p, vec2(1.0, 0.6)) * 0.9 + t * 1.1 + sin(p.y * 0.4)) * 0.06
         + vec2(-0.7, 1.0) * cos(dot(p, vec2(-0.7, 1.0)) * 1.3 + t * 1.4 + sin(p.x * 0.5)) * 0.045;
  vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
  vec3 v = normalize(cameraPosition - vWorld);
  float fres = pow(1.0 - max(dot(n, v), 0.0), 3.0);
  col = mix(col, uSky, clamp(fres * 0.4, 0.0, 1.0));
  vec3 sun = vec3(1.0, 0.93, 0.76);
  col += sun * pow(max(dot(n, normalize(uSunDir + v)), 0.0), 60.0) * 0.07;
#ifndef LOWQ
  // low-poly wave facets: a drifting, bent triangle net, every face one shade by the swell under it
  vec2 q = p + 0.55 * vec2(sin(p.y * 0.61 + t * 0.33) + 0.4 * sin(p.y * 1.7 - t * 0.5), sin(p.x * 0.53 - t * 0.29) + 0.4 * sin(p.x * 1.9 + t * 0.44));
  vec2 r = vec2(q.x - q.y * 0.5774, q.y * 1.1547) / 0.78;
  vec2 cell = floor(r), f = r - cell;
  float up = step(1.0, f.x + f.y);
  vec2 c = cell + mix(0.3333, 0.6667, up);
  vec2 cw = vec2(c.x + c.y * 0.5, c.y * 0.866) * 0.78;
  float wave = sin(dot(cw, vec2(0.83, 0.41)) + t * 1.25) * 0.6 + sin(dot(cw, vec2(-0.47, 1.12)) + t * 0.95) * 0.4;
  float shore = smoothstep(0.1, 0.9, sd);
  col = col * (1.0 + wave * 0.1 * (1.0 - far) * (0.45 + 0.55 * shore)) + vec3(0.004, 0.012, 0.014) * wave * (1.0 - far);
  // sun glints: here and there a small spark that swells and fades
  float h = fract(sin(dot(cell + up * 17.0, vec2(41.31, 289.17))) * 4375.853);
  if (h > 0.95) {
    vec2 o = f - mix(0.3333, 0.6667, up);
    float spark = max(0.0, 1.0 - (abs(o.x + o.y * 0.5) * 9.0 + abs(o.y) * 16.0));
    col += sun * spark * pow(max(0.0, sin(t * 1.4 + h * 610.0)), 6.0) * 0.9 * shore * (1.0 - far);
  }
#endif
  // foam: an uneven edge that breathes in and out, and a thinner broken line further out
  float beat = sin(t * 0.95 + p.x * 0.31 + p.y * 0.23);
  float w = 0.17 + 0.09 * beat + 0.1 * wob;
  float foam = 1.0 - smoothstep(w - 0.09, w + 0.07, sd);
  float line = 1.0 - smoothstep(0.0, 0.17, abs(sd - (0.74 + 0.24 * sin(t * 0.95 + p.x * 0.31 + p.y * 0.23 - 1.3) + 0.1 * wob)));
  line *= smoothstep(-0.25, 0.65, sin(p.x * 0.9 - p.y * 1.15 + wob * 1.6 + t * 0.2));
  foam = clamp(foam * 0.74 + line * 0.24, 0.0, 1.0) * inside;
  col = mix(col, vec3(0.86, 0.93, 0.9), foam);

  float alpha = mix(0.55, 0.94, smoothstep(0.0, 0.55, depth));
  alpha = clamp(max(alpha, foam) + fres * 0.15, 0.0, 1.0);
  vec2 fo = max(-uv, uv - 1.0);
  float fw = texture2D(uFowSoft, clamp(uv, 0.0, 1.0)).r; fw = fw * fw * (3.0 - 2.0 * fw) + (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.02;
  float fwd = max(fo.x, fo.y) * uMapSize;
  ${fowEdge('uv', 'fwd', 'fw')}fw = a / 9.0 * (1.0 - smoothstep(0.0, 3.0, fwd)); } }   // outside the map: daylight within a few tiles, like the border hills
  fw = mix(fw, 1.0, (1.0 - uEdge) * smoothstep(0.5, 7.0, (length(max(fo * uMapSize + 24.0, 0.0)) - 24.0)));
  col *= mix(0.26, 1.0, fw);
  float d = distance(cameraPosition, vWorld);
  float ff = 1.0 - exp(-uFogDensity * uFogDensity * d * d);
  col = mix(col, uFogColor, ff);
  col *= mix(1.0, 1.0 - 0.96 * smoothstep(-3.0, 10.0, (length(max(fo * uMapSize + 24.0, 0.0)) - 24.0)), uEdge);
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
