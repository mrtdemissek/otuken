// Uzak arazi: aşındırma benzetimiyle üretilmiş dağlar (dag.mjs, dag_doku.py). Işık ve gölge üç vakit için dokuya işli, geçişte karışır.
import * as THREE from 'three';
import { fark16 } from './yukle.js';
export async function dagAl(Y) {
  const dok = async ad => { const t = await Y.dokuAl('dag/' + ad + '.webp'); t.anisotropy = 8; return t; };
  const [yb, ab, at, ay] = await Promise.all([Y.paket('dag/yuk.bin'), Y.paket('dag/agac.bin'), dok('agac'), dok('agac_yon')]);
  const { nw, nh, TM, R0, R1 } = yb.j, H = new Int16Array(nw * nh), z = yb.v;
  for (let j = 0, i = 0; j < nh; j++) for (let k = 0, sol = 0; k < nw; k++, i++) { const q = z[i] | z[nw * nh + i] << 8; sol += (q >>> 1) ^ -(q & 1); H[i] = sol + (j ? H[i - nw] : 0); }
  const n = ab.j.n, A = new Uint8Array(n * 4); for (let k = 0; k < 4; k++) for (let i = 0; i < n; i++) A[i * 4 + k] = ab.v[k * n + i];
  return {
    TM, agac: new Float32Array(A.buffer), agacDoku: at, agacYon: ay, un: { uDA: { value: null }, uDG: { value: null }, uDS: { value: null } },
    // vaktin dağ dokusu istendikçe alınır
    async vakitDoku(ad) { const t = await dok(ad); this.un[{ aksam: 'uDA', gece: 'uDG', safak: 'uDS' }[ad]].value = t; return t; },
    yuk(x, z) { const c = Math.hypot(x, z - 4), u = Math.max(0, Math.min(nw - 1.001, (Math.atan2(x, -(z - 4)) + TM) / (2 * TM) * (nw - 1))), v = Math.max(0, Math.min(nh - 1.001, (c - R0) / (R1 - R0) * (nh - 1))), i = u | 0, j = v | 0, p = u - i, q = v - j, k = j * nw + i; return ((H[k] * (1 - p) + H[k + 1] * p) * (1 - q) + (H[k + nw] * (1 - p) + H[k + nw + 1] * p) * q) / 64; },
    glsl: `uniform sampler2D uDA,uDG,uDS;uniform vec3 uVk;vec3 dagRenk(vec3 w){vec2 d=w.xz-vec2(0.,4.);vec2 q=vec2((atan(d.x,-d.y)+${TM.toFixed(6)})/${(2 * TM).toFixed(6)},(length(d)-${R0.toFixed(1)})/${(R1 - R0).toFixed(1)});vec3 a=uVk.x>.001?texture2D(uDA,q).rgb:vec3(0.),b=uVk.y>.001?texture2D(uDG,q).rgb:vec3(0.),c=uVk.z>.001?texture2D(uDS,q).rgb:vec3(0.);return (a*a*uVk.x+b*b*uVk.y+c*c*uVk.z)*1.6;}`,
  };
}
