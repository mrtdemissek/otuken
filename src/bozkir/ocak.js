// Ocak: odun.py'nin ürettiği kütükler, yarma odun, köz yatağı ve isli taşlar
import * as THREE from 'three';
import { modelAl } from './model.js';
const V3 = THREE.Vector3;
export async function ocakKur({ Y: yk, s, sisli, U, yer, yuk, GURULTU }) {
  const [o1, o2, o3, koz, tas, o4] = await Promise.all(['odun1', 'odun2', 'odun3', 'koz', 'tas', 'odun4'].map(a => modelAl(yk, a))), g = new THREE.Group(); g.position.copy(yer); g.position.y = yuk(yer.x, yer.z); s.add(g);
  U.uKoz = { value: 1 };
  for (const m of [o1, o2, o3, koz, tas, o4]) { m.mat.metalness = 0; m.mat.envMapIntensity = .5; m.mat.userData.ust = 'uniform float uT,uKoz;' + GURULTU; sisli(m.mat); const e = m.mat.onBeforeCompile; m.mat.onBeforeCompile = p => { e(p); p.fragmentShader = p.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse/=1.+max(reflectedLight.directDiffuse.r,reflectedLight.directDiffuse.b)*1.5;'); if (m === tas || m === o4) return; p.fragmentShader = p.fragmentShader.replace('#include <emissivemap_fragment>', `float kz=texture2D(emissiveMap,vEmissiveMapUv).r;float ny=fbm(vW.xz*9.+vec2(vW.y*7.-uT*.35,uT*.22));kz*=smoothstep(.25,.80,ny+.10);totalEmissiveRadiance=(vec3(1.,.085,.010)*kz*2.1+vec3(1.,.34,.05)*kz*kz*kz*4.4)*uKoz;`); }; }
  const koy = (m, x, y, z, k = 1) => { const q = new THREE.Mesh(m.geo, m.mat); q.position.set(x, y, z); q.scale.setScalar(k); q.castShadow = q.receiveShadow = true; g.add(q); return q; };
  koy(koz, 0, -.005, 0, .92);
  // [model, dip açısı, dip uzaklığı, dip yüksekliği, uç x, y, z, kendi çevresinde dönüş, ölçek]
  const Y = new V3(0, 1, 0), D = [
    [o1, .35, .36, .055, .015, .30, -.03, .4, 1], [o2, 1.55, .34, .05, -.03, .315, .02, 2.2, 1.02], [o2, 2.75, .37, .045, .04, .27, .045, 4.1, .98], [o1, 3.95, .35, .05, -.01, .33, .03, 1.3, .92], [o3, 5.05, .40, .035, .03, .35, -.02, .2, 1], [o2, 5.75, .33, .05, .0, .25, -.05, 5.4, .95],
    [o1, 2.15, .47, .075, .05, .085, -.03, 3.1, 1.12], [o3, .95, .50, .05, -.06, .10, .02, 2, 1.05], [o2, 4.55, .46, .065, .02, .075, .05, .9, 1.1]];
  for (const [m, a, u, y, tx, ty, tz, d, k] of D) { const b = new V3(Math.sin(a) * u, y, Math.cos(a) * u), t = new V3(tx, ty, tz), n = t.clone().sub(b).normalize(), L = (m === o2 ? .56 : m === o3 ? .62 : .60) * k; const q = koy(m, 0, 0, 0, k); q.position.copy(b).addScaledVector(n, L * .47); q.quaternion.setFromUnitVectors(Y, n).multiply(new THREE.Quaternion().setFromAxisAngle(Y, d)); }
  let h = 11; const r = (a, b) => { h = (h * 16807) % 2147483647; return a + (b - a) * h / 2147483647; };
  for (let i = 0; i < 13; i++) { const a = i / 13 * 6.283 + r(-.09, .09), u = r(.50, .56), k = r(.085, .135), q = koy(tas, Math.sin(a) * u, k * .42, Math.cos(a) * u); q.scale.set(k * r(.9, 1.25), k * r(.72, 1), k * r(.8, 1.05)); q.rotation.set(r(-.25, .25), a + Math.PI + r(-.4, .4), r(-.3, .3), 'YXZ'); }
  for (let i = 0; i < 5; i++) { const a = r(0, 6.283), u = r(.66, .85), k = r(.03, .06), q = koy(tas, Math.sin(a) * u, k * .4, Math.cos(a) * u, k); q.rotation.set(r(0, 3), r(0, 6), 0); }
  // kenarda bekleyen odunlar
  for (const [m, x, z, d, e] of [[o4, -.95, -.30, .5, 0], [o4, -.83, -.38, .66, 1.9], [o4, -.88, -.33, .56, 3.9]]) { const q = koy(m, x, e > 2 ? .135 : .045, z, 1); q.quaternion.setFromUnitVectors(Y, new V3(Math.sin(d), .03, Math.cos(d)).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(Y, e)); }
  return g;
}
