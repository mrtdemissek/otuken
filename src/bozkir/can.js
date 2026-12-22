// Yılkı (kullanıcının atı, at_menu.py) ve kartallar (kartal.py): kare kare yazdığı köşeler dokudan okunur, hepsi tek çizimde
import * as THREE from 'three';
import { fark16 } from './yukle.js';
const V3 = THREE.Vector3;
async function vat(Y, ad) {
  const { j, v } = await Y.paket(`model/${ad}.bin`), n = j.kose, ni = j.ucgen * 3, ix = Uint32Array.from(fark16(v, 0, 1, ni)); let o = ni * 2;
  const rk = new Uint8Array(n * 4); for (let k = 0; k < 4; k++) for (let i = 0; i < n; i++) rk[i * 4 + k] = v[o++];
  let uv = null; if (j.uv) { const q = fark16(v, o, 2, n); o += n * 4; uv = new Uint16Array(n * 2); for (let i = 0; i < n; i++) { uv[i * 2] = q[i]; uv[i * 2 + 1] = q[n + i]; } }
  const G = 2048, top = n * j.kare, H = Math.ceil(top / G), P = new Float32Array(G * H * 4), N = new Float32Array(G * H * 4);
  for (let k = 0, i = o; k < 3; k++) for (let t = 0; t < j.kare; t++) for (let q = 0, onceki = 0; q < n; q++, i++) {
    const z = v[i] | v[i + 3 * top] << 8, f = (z >>> 1) ^ -(z & 1), u = (t * n + q) * 4;
    P[u + k] = t ? P[u - n * 4 + k] + f / 4096 : (onceki += f / 4096);
  }
  for (let k = 0, i = o + 6 * top; k < 3; k++) for (let t = 0; t < j.kare; t++) for (let q = 0, onceki = 0; q < n; q++, i++) {
    const u = (t * n + q) * 4, m = t ? Math.round(N[u - n * 4 + k] * 127) : onceki, d = (((m + v[i]) & 255) << 24) >> 24;
    if (!t) onceki = d; N[u + k] = d / 127;
  }
  const tx = a => { const t = new THREE.DataTexture(a, G, H, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; Y.dokular.add(t); return t; }, geo = new THREE.BufferGeometry(); geo.setIndex(new THREE.BufferAttribute(ix, 1)); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); geo.setAttribute('rk', new THREE.BufferAttribute(rk, 4, true)); if (uv) geo.setAttribute('ku', new THREE.BufferAttribute(uv, 2, true));
  return { geo, P: tx(P), N: tx(N), n, kare: j.kare };
}
// ic: köşe programına eklenen iki örnek niteliği; kr = (kare a, kare b, geçiş, durgun payı)
function kur(m, mat, say, ad, ek) {
  const mesh = new THREE.InstancedMesh(m.geo, mat, say), kr = new THREE.InstancedBufferAttribute(new Float32Array(say * 4), 4), dn = new THREE.InstancedBufferAttribute(new Float32Array(say * 4), 4); kr.setUsage(THREE.DynamicDrawUsage); m.geo.setAttribute('kr', kr); m.geo.setAttribute('dn', dn); mesh.frustumCulled = false; const e = mat.onBeforeCompile;
  mat.onBeforeCompile = p => { e(p); p.fragmentShader = p.fragmentShader.replace('gl_FragColor.rgb=sisle(gl_FragColor.rgb,vW);', 'gl_FragColor.rgb=mix(gl_FragColor.rgb,sisle(gl_FragColor.rgb,vW),.62);'); p.uniforms.tP = { value: m.P }; p.uniforms.tN = { value: m.N }; if (m.R) { p.uniforms.tR = { value: m.R }; p.uniforms.tL = { value: m.L }; }
    p.vertexShader = p.vertexShader.replace('#include <common>', `#include <common>
uniform sampler2D tP,tN;${m.R ? 'attribute vec2 ku;varying vec2 vKu;' : ''}attribute vec4 rk,kr,dn;varying vec4 vRk,vDn;varying vec3 vY;vec3 al(sampler2D t,float f){int i=int(f+.5)*${m.n}+gl_VertexID;return texelFetch(t,ivec2(i%2048,i/2048),0).xyz;}`)
      .replace('#include <beginnormal_vertex>', (m.R ? 'vKu=ku;' : '') + 'vRk=rk;vDn=dn;vec3 objectNormal=mix(mix(al(tN,kr.x),al(tN,kr.y),kr.z),al(tN,0.),kr.w);')
      .replace('#include <begin_vertex>', 'vec3 transformed=mix(mix(al(tP,kr.x),al(tP,kr.y),kr.z),al(tP,0.),kr.w);vY=transformed;'); };
  mat.customProgramCacheKey = () => ad; return { mesh, kr, dn };
}
const taban = (M, x, y, k, p) => { const z = new V3().crossVectors(x, y).normalize(), y2 = new V3().crossVectors(z, x); M.makeBasis(x.clone().multiplyScalar(k), y2.multiplyScalar(k), z.multiplyScalar(k)); M.setPosition(p); return M; };
export const yolZ = x => -104 - 6 * Math.sin((x + 30) * .032) + 2.5 * Math.sin(x * .071);
export async function atlariKur({ Y, s, sisli, yuk, irmak, GURULTU }) {
  const [m, R, L] = await Promise.all([vat(Y, 'bozkir'), Y.dokuAl('model/bozkir.webp'), Y.dokuAl('model/bozkir-kil.webp')]); R.anisotropy = 8; m.R = R; m.L = L;
  const mat = new THREE.MeshStandardMaterial({ roughness: .74, metalness: 0, side: 2, envMapIntensity: .6 });
  mat.userData.ust = 'uniform sampler2D tR,tL;varying vec4 vRk,vDn;varying vec2 vKu;';
  // ince teller alçak güneşte parlayıp sararmasın
  mat.userData.son = 'if(vRk.r>.5&&vRk.b>.8)gl_FragColor.rgb=gl_FragColor.rgb*.09+diffuseColor.rgb*.35;';
  // doku: atın kendi tüy deseni (parlaklık); koyu yerleri bacak, burun ve sırt çizgisi.  rk: kıl, dinlenme boyu, kıl teli, göz
  // dn: r = don (0 doru, 1 al, 2 kır, 3 yağız, 4 kula), g = tohum, b = seki, a = koyuluk
  mat.userData.renk = `{float d=vDn.r,kil=step(.5,vRk.r),l=texture2D(tR,vKu).r,tel=step(.8,vRk.b)*kil,uc=smoothstep(.36,.20,l),ty=clamp(pow(l/.50,2.4),.35,1.75);
if(tel>.5&&texture2D(tL,vKu).r<.24)discard;
vec3 g=vec3(.200,.080,.034),u=vec3(.022,.017,.015),y=vec3(.026,.020,.018);
if(d>.5){g=vec3(.290,.108,.040);u=vec3(.130,.050,.022);y=vec3(.300,.140,.058);}if(d>1.5){g=vec3(.47,.45,.42);u=vec3(.075,.070,.068);y=vec3(.20,.19,.18);}if(d>2.5){g=vec3(.042,.032,.027);u=vec3(.016,.013,.012);y=vec3(.016,.013,.012);}if(d>3.5){g=vec3(.43,.285,.135);u=vec3(.045,.032,.024);y=vec3(.040,.029,.023);}
vec3 c=mix(g*ty,u*(.6+l*2.),uc);c=mix(c,vec3(.58,.54,.49),vDn.b*smoothstep(.27,.21,vRk.g)*smoothstep(.02,.045,vRk.g)*.9);
c=mix(c,y*(.6+.7*step(.3,vRk.b)+.5*tel),kil);c=mix(c,vec3(.012,.009,.008),step(.5,vRk.a));diffuseColor.rgb=c*vDn.a;}`;
  sisli(mat); const D = [ // x geri, z yan, boy, don, seki, koyuluk
    [0, 0, 1.04, 0, 0, 1], [-2.9, 2.0, 1.0, 4, 0, 1], [-3.6, -1.7, 1.02, 1, 1, 1], [-6.3, .5, .98, 2, 0, 1.05], [-7.2, 3.3, .74, 1, 0, 1.1], [-8.6, -2.5, 1.0, 3, 0, 1], [-10.6, 1.8, 1.01, 0, 1, .85], [-12.4, -.9, .96, 4, 0, .85], [-13.8, 3.6, .99, 1, 0, .8], [-16.2, .7, 1.03, 2, 0, .82], [-17.6, -2.8, .72, 0, 0, 1.15], [-19.8, 2.4, 1.0, 0, 0, 1.1], [-23.4, -.4, .97, 4, 0, 1.08]];
  const { mesh, kr, dn } = kur(m, mat, D.length, 'at', 0); D.forEach((a, i) => dn.setXYZW(i, a[3], (i * .377) % 1, a[4], a[5])); s.add(mesh);
  // yerdeki yumuşak gölge
  const gm = new THREE.MeshBasicMaterial({ color: 0x0c0806, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }), c = document.createElement('canvas'); c.width = c.height = 64; const q = c.getContext('2d'), gr = q.createRadialGradient(32, 32, 2, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,.62)'); gr.addColorStop(.5, 'rgba(255,255,255,.3)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); q.fillStyle = gr; q.fillRect(0, 0, 64, 64); gm.map = new THREE.CanvasTexture(c); Y.dokular.add(gm.map); const gg = new THREE.PlaneGeometry(2.7, 1.25); gg.rotateX(-Math.PI / 2); const golge = new THREE.InstancedMesh(gg, gm, D.length); golge.frustumCulled = false; golge.renderOrder = 1; s.add(golge);
  // her atın ardında toz, ırmakta su serpintisi
  const tg = new THREE.PlaneGeometry(3.6, 1.8); tg.translate(-1.1, .5, 0); const su = new THREE.InstancedBufferAttribute(new Float32Array(D.length), 1); su.setUsage(THREE.DynamicDrawUsage); tg.setAttribute('su', su); const tm = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: 2 }); tm.userData.ust = 'uniform float uT;uniform vec3 uAna;varying vec2 vU;varying float vSu;' + GURULTU;
  tm.userData.renk = `{vec2 q=vU-vec2(.62,.10);q.x*=q.x>0.?2.6:1.55;float r=length(q*vec2(1.,1.15)),n=fbm(vec2(vW.x*.55+uT*1.4,vW.y*.8-uT*.5+vW.z)),k=fbm(vec2(vW.x*5.+uT*4.,vW.y*5.-uT*7.+vW.z*3.));float toz=smoothstep(.62,.05,r)*smoothstep(.34,.72,n)*.50;float s=smoothstep(.50,.04,length((vU-vec2(.60,.08))*vec2(1.7,1.25)))*smoothstep(.44,.66,k+.12*(1.-vU.y))*.95;diffuseColor=vec4(mix(mix(vec3(.46,.34,.21)*min(vec3(1.1),.05+uAna*.30),uSis,.40),mix(vec3(.88)*min(vec3(1.),.08+uAna*.32),uSis,.25),vSu),mix(toz,s,vSu)*smoothstep(0.,.30,vU.y));}`;
  sisli(tm); { const e = tm.onBeforeCompile; tm.onBeforeCompile = p => { e(p); p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nattribute float su;varying vec2 vU;varying float vSu;').replace('#include <begin_vertex>', 'vU=uv;vSu=su;\n#include <begin_vertex>'); }; tm.customProgramCacheKey = () => 'attoz'; }
  const tozM = new THREE.InstancedMesh(tg, tm, D.length); tozM.frustumCulled = false; tozM.renderOrder = 3; s.add(tozM);
  const M = new THREE.Matrix4(), ADIM = 4.27, HIZ = 12.6, X0 = -62, X1 = 66, DEV = 24, K = 1.35, x = new V3(), y = new V3(), p = new V3();
  let isin = 3; const kurtaran = new V3(), kos = T => {
    const t = (T + 11) % DEV, bas = X0 + t * HIZ; const ac = bas < X1 + 30 || isin-- > 0; mesh.visible = golge.visible = tozM.visible = ac; if (!ac) return;
    D.forEach((a, i) => { const f0 = i * 1.93, ek = Math.sin(T * .33 + f0) * .9, px = bas + a[0] * 1.35 + ek, e = .6, z = yolZ(px) + a[1] * 1.15 + Math.sin(T * .27 + f0 * 2) * .5, h = yuk(px, z), k = K * a[2]; x.set(e * 2, yuk(px + e, yolZ(px + e) + a[1] * 1.15) - yuk(px - e, yolZ(px - e) + a[1] * 1.15), yolZ(px + e) - yolZ(px - e)).normalize(); x.y *= .8; x.normalize(); y.set(0, 1, 0); p.set(px, h + .02, z); mesh.setMatrixAt(i, taban(M, x, y, k, p));
      const fr = (((bas + ek) / (ADIM * k) + f0 * .37) % 1 + 1) % 1 * m.kare, fa = Math.floor(fr); kr.setXYZW(i, fa % m.kare, (fa + 1) % m.kare, fr - fa, 0); const w = Math.max(0, Math.min(1, (5.6 - Math.abs(px - irmak(z))) / 1.6)); p.y = w > .5 ? -11.08 : h + .05; golge.setMatrixAt(i, taban(M, x, y, k * (1 - .5 * w), p)); su.setX(i, w); if (w > .01) p.y = -11.12; M.makeScale(1.15, w > .5 ? .95 : 1.1, 1); M.setPosition(p.x, p.y, p.z + .5); tozM.setMatrixAt(i, M); if (!i) kurtaran.copy(p); });
    mesh.instanceMatrix.needsUpdate = golge.instanceMatrix.needsUpdate = tozM.instanceMatrix.needsUpdate = su.needsUpdate = kr.needsUpdate = true;
  };
  kos.on = kurtaran; return kos;
}
export async function kartallariKur({ Y, s, sisli, GURULTU }) {
  const m = await vat(Y, 'kartal'), mat = new THREE.MeshStandardMaterial({ roughness: .78, metalness: 0, side: 2, envMapIntensity: .8 });
  mat.userData.ust = 'varying vec4 vRk,vDn;varying vec3 vY;' + GURULTU;
  mat.userData.renk = `{float t=vRk.r,v=vRk.b,uc=vRk.a;vec3 c=mix(vec3(.030,.021,.015),vec3(.36,.215,.105),t*t*1.1);float n=fbm(vY.xz*34.)-.5;
c=mix(c,vec3(.30,.255,.20),smoothstep(.65,.95,uc)*smoothstep(.62,.12,v)*.42);c*=1.-smoothstep(.65,.95,uc)*(.5+.5*sin(v*44.))*.30;c*=1.-smoothstep(.82,1.,v)*.25;c*=1.+n*.55;
c=mix(c,vec3(.44,.27,.12),smoothstep(.25,.36,vY.x)*(1.-uc)*step(v,.01)*smoothstep(-.03,.05,vY.y)*.8);c=mix(c,vec3(.55,.36,.06),step(.95,vRk.g)*step(.95,t));diffuseColor.rgb=c;}`;
  sisli(mat); // [merkez x, y, z, yarıçap, hız (m/s, eksi: ters yön), ölçek, faz, yalpa]
  const D = [[-6, 9, -34, 12, 8.5, 1.2, 1.1, 1], [-16, 15.5, -66, 19, -10, 1.35, 3.3, 2.2], [22, 19.5, -84, 23, 10.5, 1.35, .2, 2.4], [2, 25, -112, 30, -11, 1.4, 5.1, 3]];
  const { mesh, kr, dn } = kur(m, mat, D.length, 'kartal', 0); s.add(mesh); const M = new THREE.Matrix4(), x = new V3(), y = new V3(), p = new V3();
  return T => {
    D.forEach((d, i) => { const w = d[4] / d[3], a = T * w + d[6], ra = d[3] * (1 + .16 * Math.sin(T * .11 + i * 2)), yv = Math.cos(T * .21 + i * 1.7); p.set(d[0] + Math.cos(a) * ra, d[1] + Math.sin(T * .21 + i * 1.7) * d[7], d[2] + Math.sin(a) * ra); const y0 = Math.sign(w); x.set(-Math.sin(a) * y0, yv * .06, Math.cos(a) * y0).normalize(); const yat = .36 + .10 * Math.sin(T * .7 + i); y.set(-Math.cos(a) * Math.sin(yat), Math.cos(yat), -Math.sin(a) * Math.sin(yat));
      // çoğu zaman süzülür; on küsur saniyede bir birkaç kanat vurur
      const dv = 13 + i * 2.3, c = (T + i * 4.7) % dv, SR = 2.3, g = c < SR ? Math.min(1, c / .3) * Math.min(1, (SR - c) / .5) : 0, f = 1 + (c * 2.5 % 1) * (m.kare - 1), fa = Math.min(m.kare - 1, Math.floor(f)); mesh.setMatrixAt(i, taban(M, x, y, d[5], p)); kr.setXYZW(i, fa, fa + 1 > m.kare - 1 ? 1 : fa + 1, f - Math.floor(f), 1 - g * g * (3 - 2 * g)); });
    mesh.instanceMatrix.needsUpdate = kr.needsUpdate = true;
  };
}
