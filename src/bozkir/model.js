// balbal.py'nin modelleri, paketle.py ile sıkıştırılmış: geometri + sıralı resimler (nesne uzayı normal, renk, gölge/pürüz/altın, ışık)
import * as THREE from 'three';
import { fark16 } from './yukle.js';
export async function modelAl(Y, ad) {
  const { j, v, ek } = await Y.paket('model/' + ad + '.bin'), n = j.v;
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), UV = new Float32Array(n * 2);
  const qp = fark16(v, 0, 3, n); let o = n * 6;
  for (let k = 0; k < 3; k++) for (let i = 0; i < n; i++) P[i * 3 + k] = j.pa[k] + qp[k * n + i] * j.ps[k];
  for (let k = 0; k < 3; k++) for (let i = 0, t = 0; i < n; i++) { t = (t + v[o++]) & 255; N[i * 3 + k] = (t << 24 >> 24) / 127; }
  const qu = fark16(v, o, 2, n); o += n * 4;
  for (let k = 0; k < 2; k++) for (let i = 0; i < n; i++) UV[i * 2 + k] = j.ua[k] + qu[k * n + i] * j.us[k];
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(UV, 2)); g.setIndex(new THREE.BufferAttribute(fark16(v, o, 1, j.i), 1));
  const R = {}; let b = 0; await Promise.all(j.r.map(async ([isim, boy]) => {
    const bayt = ek.subarray(b, b += boy), t = await Y.doku(bayt, false); t.anisotropy = 8; t.wrapS = THREE.RepeatWrapping; if (isim === 'renk') t.colorSpace = THREE.SRGBColorSpace; R[isim] = t;
  }));
  const mat = new THREE.MeshStandardMaterial({ map: R.renk, normalMap: R.normal, normalMapType: THREE.ObjectSpaceNormalMap, roughnessMap: R.orm, metalnessMap: R.orm, aoMap: R.orm, roughness: 1, metalness: 1, aoMapIntensity: 1 });
  if (R.isik) { mat.emissiveMap = R.isik; mat.emissive.set(0xffa040); mat.emissiveIntensity = 0; }
  return { geo: g, mat };
}
