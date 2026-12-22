// Ana menü denemesi: balbal, Orhun vadisi, rüzgârlı bozkır. Gerçek zamanlı çizilir, hazır video ya da resim yok.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { yukleyici } from './yukle.js';
import { modelAl } from './model.js';
import { dagAl } from './dag.js';
import { ocakKur } from './ocak.js';
import { atlariKur, kartallariKur, yolZ } from './can.js';

const V3 = THREE.Vector3, C = h => new THREE.Color(h), { lerp, clamp, smoothstep: ss } = THREE.MathUtils;

// ---- vakitler: her değer yumuşakça birinden ötekine geçer ----
const VAKIT = {
  aksam: { ust: C(0x182b4a), orta: C(0x4d5472), ufuk: C(0xc9824e), gunes: C(0xf0a050), gYon: new V3(-.40, .075, -1), bulutA: C(0xe08a50), bulutK: C(0x2a2c42), bulut: .56, yildiz: .0, ay: 0, sis: C(0x5d6080), sisG: C(0xd08850), sisY: .00165,
    ana: C(0xffd8ac), anaG: 4.3, anaYer: new V3(-5.4, 3.0, 2.0), dolgu: C(0x6f86bc), yer: C(0x3a3028), dolguG: .8, arka: C(0xff9a4c), arkaG: 3.2, ates: 9, otA: C(0x24260f), otB: C(0x9c7c40), otI: .82, isin: .20, poz: .87, cevre: .5, sislik: .38, vk: new V3(1, 0, 0), agacI: C(0x9a6a48), dagSis: .55 },
  gece: { ust: C(0x050b1c), orta: C(0x10244a), ufuk: C(0x2c4f78), gunes: C(0x9fc0ff), gYon: new V3(.50, .36, -1), bulutA: C(0x4a6a98), bulutK: C(0x0a1428), bulut: .40, yildiz: 1, ay: 1, sis: C(0x142540), sisG: C(0x4a6c98), sisY: .0021,
    ana: C(0x9dbcf2), anaG: 1.7, anaYer: new V3(4.2, 4.4, 2.6), dolgu: C(0x44679e), yer: C(0x1a2030), dolguG: .8, arka: C(0x86aef0), arkaG: 2.1, ates: 19, otA: C(0x0e1a22), otB: C(0x4d6a7c), otI: .5, isin: .10, poz: 1.08, cevre: .32, sislik: .5, vk: new V3(0, 1, 0), agacI: C(0x2c3c58), dagSis: .5 },
  safak: { ust: C(0x41668f), orta: C(0xa7b4c4), ufuk: C(0xf6d2b4), gunes: C(0xffe2bc), gYon: new V3(.9, .10, -1), bulutA: C(0xffe6d0), bulutK: C(0x8390a8), bulut: .50, yildiz: .0, ay: 0, sis: C(0xa9b6c6), sisG: C(0xffd8b0), sisY: .0034,
    ana: C(0xffd8a8), anaG: 4.6, anaYer: new V3(5.4, 2.9, 1.9), dolgu: C(0x9db6dc), yer: C(0x4c4a38), dolguG: 1.0, arka: C(0xffd0a0), arkaG: 1.8, ates: 5, otA: C(0x35401f), otB: C(0xa9a660), otI: 1.0, isin: .26, poz: .86, cevre: .4, sislik: .95, vk: new V3(0, 0, 1), agacI: C(0xa8a490), dagSis: .42 },
};
// ---- her menünün kendi bakışı. kay: heykelin ekranda sağa kayması (genişliğin payı) ----
const BAKIS = {
  ana: { p: [-.55, 1.98, 7.5], b: [.1, 1.38, 0], kay: .135 },
  yeni: { p: [-3.4, 2.5, 7.2], b: [.25, 1.42, 0], kay: .335 },
  coklu: { p: [2.1, 1.35, 7.4], b: [.3, 1.42, -.2], kay: .365 },
  kayit: { p: [-1.9, 1.2, 6.6], b: [.1, 1.5, 0], kay: .335 },
  nasil: { p: [-1.6, .95, 5.0], b: [-.1, 1.6, 0], kay: .325 },
  ayar: { p: [-1.1, 2.0, 5.3], b: [.0, 1.86, 0], kay: .335 },
  dost: { p: [1.6, 1.5, 6.4], b: [.2, 1.4, 0], kay: .3 },
  dur: { p: [-.2, 1.75, 4.6], b: [0, 1.75, 0], kay: 0 },
  yukle: { p: [-1.5, 3.1, 9.8], b: [.6, 1.0, -2], kay: .0 },
};

const GURULTU_ = `uniform sampler2D uG; float g1(vec2 p){return texture2D(uG,p/64.).r;} float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<KAT;i++){s+=a*g1(p);p=mat2(1.6,1.2,-1.2,1.6)*p+7.3;a*=.5;}return s/(1.-a*2.);}`;
const GURULTU = GURULTU_.replace('KAT', 4);
const SIS = `uniform vec3 uSis,uSisG,uGun;uniform float uSisY; uniform float uDagSis; vec3 sisk(vec3 c,vec3 w,float k){vec3 d=w-cameraPosition;float L=length(d);d/=L;float f=1.-exp(-pow(L*uSisY*k,1.25));float alt=exp(-max(w.y+8.,0.)*.075);f=clamp(f+(1.-exp(-L*uSisY*1.6*k))*alt*.26,0.,1.);float g=pow(max(dot(normalize(vec3(d.x,d.y*.6,d.z)),uGun),0.),9.);return clamp(mix(c,mix(uSis,uSisG,g),f),vec3(0.),vec3(30.));} vec3 sisle(vec3 c,vec3 w){return sisk(c,w,mix(1.,uDagSis,smoothstep(120.,260.,length(w.xz))));}`;

// zayıf aygıt: tümleşik ya da yazılımsal ekran kartı, az çekirdek, az bellek, telefon
export function zayifMi({ kart = '', cekirdek, bellek, mobil }) {
  if (mobil || (cekirdek && cekirdek <= 4) || (bellek && bellek <= 4)) return true;
  return /swiftshader|llvmpipe|software|basic render|mali|adreno|powervr|videocore|intel(?!.*\barc\b.*\ba[3-7]\d\d)|radeon(\(tm\))? graphics|radeon(\(tm\))? vega \d+ graphics/i.test(kart);
}
// yüksek yenilemeli ekranda saniyede en çok ~60 kare: [çizilsin mi, sıradaki karenin zamanı]
export const kareSiniri = (t, sira) => t < sira - 1.5 ? [false, sira] : [true, Math.max(t, Math.min(sira + 1000 / 60, t + 1000 / 60))];
const AYAR = {
  tam: { msaa: 4, parla: true, ot: [52000, 460], otEn: 1, halka: 640, ara: 2.7, obek: true, golge: 2048, piksel: 3.7e6, enOran: 1.5, altOran: .7, isin: true, bulut: 4 },
  hafif: { msaa: 0, parla: false, ot: [17000, 180], otEn: 1.7, halka: 360, ara: 4.6, obek: false, golge: 1024, piksel: 1.2e6, enOran: 1, altOran: .55, isin: false, bulut: 3 },
};
const aygit = r => { const gl = r.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); return { kart: String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER)), cekirdek: navigator.hardwareConcurrency, bellek: navigator.deviceMemory, mobil: navigator.userAgentData?.mobile ?? /Android|iPhone|iPad|Mobi/i.test(navigator.userAgent) }; };

// iptal edilirse null döner, geride hiçbir şey bırakmaz
export async function sahneKur(kap, sec = {}) {
  if (sec.sinyal?.aborted) return null;
  const Y = yukleyici(sec), isler = [];
  const birak = () => { for (const f of isler.splice(0).reverse()) f(); Y.birak(); };
  try { return await kur(kap, sec, Y, isler, birak); } catch (e) { birak(); if (sec.sinyal?.aborted) return null; throw e; }
}

// isler: kapatırken (sondan başa) yapılacaklar
async function kur(kap, sec, Y, isler, birak) {
  const az = sec.az, ilerle = sec.ilerle || (() => { });
  let tohum = 7; const R = (a = 1, b) => { tohum = (tohum * 16807) % 2147483647; const r = tohum / 2147483647; return b === undefined ? r * a : a + r * (b - a); };
  const r = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' }); r.domElement.style.display = 'block'; kap.append(r.domElement);
  const hafif = sec.hafif ?? zayifMi(aygit(r)), AY = AYAR[hafif ? 'hafif' : 'tam'];
  isler.push(() => { r.dispose(); r.forceContextLoss(); r.domElement.remove(); });
  isler.push(() => { for (const t of Y.dokular) t.dispose(); });
  r.toneMapping = THREE.ACESFilmicToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.shadowMap.autoUpdate = false;
  const s = new THREE.Scene(), kam = new THREE.PerspectiveCamera(30, 1, .1, 1500);
  const son = { ...VAKIT[sec.vakit] || VAKIT.aksam }, U = { uT: { value: 0 }, uG: { value: null }, uSis: { value: C(0) }, uSisG: { value: C(0) }, uSisY: { value: 0 }, uGun: { value: new V3() }, uRuz: { value: 1 }, uAtes: { value: 0 }, uAna: { value: C(0) }, uGece: { value: 0 }, uVk: { value: new V3() }, uDagSis: { value: .5 } };
  isler.push(() => {
    const G = new Set(), M = new Set(), T = new Set();
    s.traverse(o => { if (o.geometry) G.add(o.geometry); for (const m of [o.material].flat()) if (m) M.add(m); if (o.isInstancedMesh) o.dispose(); });
    for (const m of M) { for (const v of Object.values(m)) if (v?.isTexture) T.add(v); for (const u of Object.values(m.uniforms || {})) if (u.value?.isTexture) T.add(u.value); m.dispose(); }
    for (const g of G) g.dispose(); for (const t of T) t.dispose(); s.environment = null; s.clear();
  });
  // bütün indirmeler hemen, birlikte başlar
  const istek = new Map(), hazirAl = Y.oku; Y.oku = p => { const v = istek.get(p); istek.delete(p); return v || hazirAl(p); };   // her istek bir kez kullanılır, tampon elde kalmaz
  for (const p of ['dag/yuk.bin', 'dag/agac.bin', 'dag/agac.webp', 'dag/agac_yon.webp', 'dag/' + (sec.vakit in VAKIT ? sec.vakit : 'aksam') + '.webp', ...['er', 'kiz', 'yazit', 'odun1', 'odun2', 'odun3', 'odun4', 'koz', 'tas', 'bozkir', 'kartal', 'ev'].map(a => 'model/' + a + '.bin'), 'model/bozkir.webp', 'model/bozkir-kil.webp']) { const s_ = hazirAl(p); s_.catch(() => { }); istek.set(p, s_); }
  let gelen = 0; const kac_ = istek.size; for (const p of istek.values()) p.then(() => ilerle(.45 * ++gelen / kac_), () => { });
  const dag = await dagAl(Y); Object.assign(U, dag.un);

  { // gürültü dokusu
    const n = 256, ham = new Float32Array(64 * 64).map(() => R(1)), d = new Uint8Array(n * n * 4), f = x => x * x * (3 - 2 * x);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const X = x / 4, Y = y / 4, i = X | 0, j = Y | 0, u = f(X - i), v = f(Y - j), g = (a, b) => ham[(b & 63) * 64 + (a & 63)], q = lerp(lerp(g(i, j), g(i + 1, j), u), lerp(g(i, j + 1), g(i + 1, j + 1), u), v), k = (y * n + x) * 4; d[k] = q * 255; d[k + 1] = R(255); d[k + 2] = R(255); d[k + 3] = 255; }
    const t = U.uG.value = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
    var ng = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = f(x - i), v = f(y - j), g = (a, b) => ham[(b & 63) * 64 + (a & 63)]; return lerp(lerp(g(i, j), g(i + 1, j), u), lerp(g(i, j + 1), g(i + 1, j + 1), u), v); };
  }
  const nfbm = (x, y, o = 4) => { let a = .5, t = 0, m = 0; for (let i = 0; i < o; i++) { t += a * ng(x, y); m += a; [x, y] = [x * 1.6 - y * 1.2 + 7.3, x * 1.2 + y * 1.6 + 3.1]; a *= .5; } return t / m; };
  const sirt = (x, y, o = 5) => { let a = .5, t = 0, m = 0, w = 1; for (let i = 0; i < o; i++) { let n = 1 - Math.abs(ng(x, y) * 2 - 1); n *= n * w; w = clamp(n * 2, 0, 1); t += a * n; m += a; [x, y] = [x * 1.6 - y * 1.2 + 5.7, x * 1.2 + y * 1.6 + 1.9]; a *= .5; } return t / m; };
  const sisli = m => { m.onBeforeCompile = p => { Object.assign(p.uniforms, U); p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <project_vertex>', '#include <project_vertex>\nvec4 wq=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwq=instanceMatrix*wq;\n#endif\nvW=(modelMatrix*wq).xyz;'); p.fragmentShader = p.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;' + SIS + (m.userData.ust || '')).replace('#include <map_fragment>', '#include <map_fragment>\n' + (m.userData.renk || '')).replace('#include <opaque_fragment>', '#include <opaque_fragment>\n' + (m.userData.son || '') + 'gl_FragColor.rgb=sisle(gl_FragColor.rgb,vW);'); }; return m; };

  // ---- gök ----
  const gU = { ...U, uUst: { value: C(0) }, uOrta: { value: C(0) }, uUfuk: { value: C(0) }, uGunR: { value: C(0) }, uBA: { value: C(0) }, uBK: { value: C(0) }, uB: { value: .5 }, uYil: { value: 0 }, uAy: { value: 0 } };
  const gokGurultu = GURULTU_.replace('KAT', AY.bulut);
  const gok = new THREE.Mesh(new THREE.SphereGeometry(1200, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: gU, vertexShader: `varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`, fragmentShader: `varying vec3 d;uniform float uT,uB,uYil,uAy;uniform vec3 uUst,uOrta,uUfuk,uGunR,uBA,uBK,uGun;${gokGurultu}
    void main(){vec3 v=normalize(d);float y=max(v.y,0.);float gs=max(dot(v,uGun),0.);vec3 c=mix(uUfuk,uOrta,smoothstep(0.,.17,y));c=mix(c,uUst,smoothstep(.10,.52,y));
      c+=uGunR*(pow(gs,7.)*.36+pow(gs,48.)*.55)*(1.-uAy*.72);
      vec2 st=vec2(atan(v.x,-v.z),v.y)*vec2(120.,130.);vec2 ci=floor(st),cf=fract(st)-.5;vec4 h=texture2D(uG,(ci+.5)/256.);float yl=step(.93,h.g)*smoothstep(.17,.0,length(cf-(h.ba-.5)*.5))*(.62+.38*sin(uT*(1.+h.b*2.5)+h.b*40.))*(.25+h.b*h.b*2.6);
      float sam0=v.x*.75+v.y*1.05-.38+(fbm(v.xy*7.)-.5)*.22;float sam=exp(-19.4*sam0*sam0);c+=uYil*smoothstep(.05,.25,y)*(yl*vec3(.85,.93,1.1)*(1.+sam)+sam*vec3(.10,.13,.22)*(.35+fbm(v.xy*22.)));
      if(uAy>0.){vec3 a=uGun;float m=acos(clamp(dot(v,a),-1.,1.));float dk=smoothstep(.0305,.029,m);vec2 q=(v.xy-a.xy)*32.;c=mix(c,vec3(1.35,1.42,1.5)*(.72+.4*fbm(q*1.6+3.)),dk*uAy);c+=uAy*vec3(.35,.5,.8)*exp(-m*9.)*.55;}
      vec2 p=v.xz/(y+.16);vec2 w=vec2(uT*.012,uT*.004);float n=fbm(p*1.15+w+fbm(p*.7-w)*1.4),n2=fbm(p*3.1+w*2.4);float k=smoothstep(1.-uB,1.-uB+.30,n*.82+n2*.18+.02);
      float isik=clamp((n-fbm((p+uGun.xz*.16)*1.15+w+fbm(p*.7-w)*1.4))*5.+.45,0.,1.);vec3 bc=mix(uBK,uBA,isik*(.45+.55*pow(gs,1.4))+pow(gs,9.)*.45);
      c=mix(c,bc,k*smoothstep(.015,.13,y)*.9);gl_FragColor=vec4(clamp(c,vec3(0.),vec3(12.)),1.);}` })); gok.renderOrder = 1; gok.frustumCulled = false; s.add(gok);

  // ---- yer: balbal tepede, arkada vadi, ırmak ve dağlar ----
  let agacM; const irmak = z => 4 + Math.sin(z * .024 + 1.2) * 24 + Math.sin(z * .06 + 2) * 8;
  const yuk = (x, z) => {
    const uz = Math.hypot(x, z), d = Math.max(0, -z - 2.5 + Math.max(0, x) * -.12), yan = Math.max(0, uz - 14);
    let h = (nfbm(x * .16 + 9, z * .16 + 4, 3) - .5) * .5 * ss(uz, 1, 5) - 10.5 * ss(Math.max(d, yan * .6), 0, 34);
    h += (nfbm(x * .025 + 30, z * .025 + 11, 3) - .5) * 5 * ss(uz, 26, 90);
    if (uz > 120) h = lerp(h, dag.yuk(x, z), ss(uz, 125, 225));
    const g = Math.abs(x - irmak(z)), v = ss(uz, 40, 66) * (1 - ss(uz, 250, 330)); h = lerp(h, -11.4, v * (1 - ss(g, 5, 30))); return h;
  };
  {
    const na = AY.halka, P = [], Kr = [], a0 = -dag.TM, a1 = dag.TM, k = C(0), cA = C(0x4b5030), cB = C(0x6a6340), RR = [0]; for (let i = 0; i < 118; i++) RR.push(.3 * Math.pow(115 / .3, Math.pow(i / 117, .82))); for (let q = 115; q < 1096;) RR.push(q += AY.ara + q * .0022);
    const nr = RR.length - 1; await Y.nefes(); let halka = 0; for (const rr of RR) { if (++halka % 24 === 0) await Y.nefes(); for (let j = 0; j <= na; j++) { const a = lerp(a0, a1, j / na), x = Math.sin(a) * rr, z = -Math.cos(a) * rr + 4; P.push(x, yuk(x, z), z); if (rr < 200) k.copy(cA).lerp(cB, nfbm(x * .05, z * .05, 3)); Kr.push(k.r, k.g, k.b); } }
    await Y.nefes();
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(Kr, 3)); const dilim = (b, e) => { const I = []; for (let i = 1; i <= nr; i++) for (let j = b + 1; j <= e; j++) { const q = i * (na + 1) + j; I.push(q, q - 1, q - na - 2, q, q - na - 2, q - na - 1); } return I; };
    g.setIndex(dilim(0, na)); await Y.nefes(); g.computeVertexNormals(); await Y.nefes(); if (g.attributes.normal.getY((na + 1) * 60 + 200) < 0) throw new Error('yer ters');
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, envMapIntensity: .6 }); m.userData = { ust: GURULTU + dag.glsl, renk: 'float yk=1.-smoothstep(6.,26.,length(vW.xz));diffuseColor.rgb*=mix(.72+.56*fbm(vW.xz*.22),.40+.62*fbm(vW.xz*2.6)*(.6+.8*g1(vW.xz*19.)),yk);', son: 'float dk=smoothstep(60.,150.,length(vW.xz));if(dk>0.)gl_FragColor.rgb=mix(gl_FragColor.rgb,dagRenk(vW)*(.72+.5*fbm(vW.xz*.0055+uT*vec2(.011,.004))),dk);' }; sisli(m); { const e = m.onBeforeCompile; m.onBeforeCompile = p => { e(p); p.fragmentShader = 'uniform float uT;\n' + p.fragmentShader; }; }
    const D = 6; for (let d = 0; d < D; d++) { const y = new THREE.BufferGeometry(); for (const n in g.attributes) y.setAttribute(n, g.attributes[n]); const b = Math.round(na * d / D), e = Math.round(na * (d + 1) / D); y.setIndex(dilim(b, e)); const kt = new THREE.Box3(), v = new V3(); for (let i = 0; i <= nr; i += 3) for (let j = b; j <= e; j += 5) kt.expandByPoint(v.fromBufferAttribute(g.attributes.position, i * (na + 1) + j)); y.boundingSphere = kt.expandByScalar(4).getBoundingSphere(new THREE.Sphere()); const yer = new THREE.Mesh(y, m); yer.renderOrder = .5; yer.receiveShadow = true; s.add(yer); }
    { // orman: her ağaç kameraya dönen tek levha; yön dokusu sayesinde güneşi soldan, sağdan, arkadan gerçekten alır. Türler öbek öbek.
      const G = new THREE.InstancedBufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0], 3)); G.setIndex([0, 1, 2, 0, 2, 3]); const A = dag.agac, L = [];
      const obek = (x, z) => Math.sin(x * .031 + 1.7) * Math.sin(z * .027 + .6) + .6 * Math.sin(x * .083 + z * .061), ekle = (x, z, o, su) => { if (Math.abs(x) < 72 && z - yolZ(x) > -8 && z - yolZ(x) < 34 || z > -300 && Math.abs(x - irmak(z)) < 9 - z * .011) return; const q = R(1), k = obek(x, z), tur = su && q < (k > .1 ? .5 : .06) ? 6 : k > .78 ? (q < .72 ? 4 + (q * 9 & 1) : q < .8 ? 6 : 1) : k < -.75 && o > .5 ? (q < .6 ? 7 : 3) : q < .07 ? 4 : q < .10 ? 7 : [0, 1, 2, 0, 3, 1][q * 97 % 6 | 0]; L.push([x, yuk(x, z) - .12 * o, z, o * 6.2 * (tur === 6 ? .8 : 1), R(1), tur, R(1) < .5 ? -1 : 1]); };
      for (let i = 0; i < A.length; i += 4) { if (i % 2048 === 0) await Y.nefes(); const x = A[i], z = A[i + 1], o = A[i + 2]; ekle(x, z, o * R(.72, 1.22)); if (AY.obek && Math.hypot(x, z) < 240) for (let n = R(3.2) | 0; n > 0; n--) { const a = R(6.283), m = R(1.2, 6); ekle(x + Math.cos(a) * m, z + Math.sin(a) * m, o * R(.22, .7)); } }
      for (let i = 0; i < 300; i++) { const z = R(-70, -300), x = irmak(z) + (R(1) < .5 ? -1 : 1) * (7 + R(1) * R(1) * 60); if (Math.hypot(x, z + 82) > 26) for (let n = 1 + (R(2.6) | 0); n > 0; n--) ekle(x + R(-4, 4), z + R(-4, 4), R(.3, .85), 1); }
      L.sort((a, b) => Math.hypot(b[0], b[2] - 4) - Math.hypot(a[0], a[2] - 4)); const n = L.length, yr = new Float32Array(n * 3), oz = new Float32Array(n * 4); L.forEach((t, i) => { yr.set(t.slice(0, 3), i * 3); oz.set(t.slice(3), i * 4); });
      G.setAttribute('yr', new THREE.InstancedBufferAttribute(yr, 3)); G.setAttribute('oz', new THREE.InstancedBufferAttribute(oz, 4)); G.instanceCount = n;
      const o = new THREE.Mesh(G, new THREE.ShaderMaterial({ uniforms: { ...U, uD: { value: dag.agacDoku }, uYn: { value: dag.agacYon }, uAI: { value: C(0) } }, vertexShader: `attribute vec3 yr;attribute vec4 oz;uniform float uT,uRuz;varying vec2 vu;varying vec3 vW,vSg;varying vec3 vf;void main(){vf=vec3(oz.y,oz.w,oz.z);vu=vec2((clamp(position.x+.5,.004,.996)+oz.z)/8.,position.y);vec3 sg=normalize(vec3(viewMatrix[0][0],0.,viewMatrix[2][0]));vSg=sg;float h=position.y;float sl=h*h*oz.x*uRuz*(.010*sin(uT*.9+yr.x*.05)+.006*sin(uT*2.3+oz.y*40.));vec3 p=yr+sg*(position.x*oz.x*.5*oz.w*(.9+.25*fract(oz.y*7.))+sl)+vec3(0.,h*oz.x,0.);vW=p;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
        fragmentShader: `varying vec2 vu;varying vec3 vW,vSg,vf;uniform sampler2D uD,uYn;uniform vec3 uAI,uAna;${SIS}void main(){vec4 t=texture2D(uD,vu);if(t.a<.30)discard;vec3 y=texture2D(uYn,vu).rgb;vec2 q=(y.rg-.5)*2.;vec3 on=normalize(cross(vSg,vec3(0.,1.,0.)));vec3 n=normalize(vSg*q.x*vf.y+vec3(0.,1.,0.)*q.y+on*sqrt(max(.04,1.-dot(q,q))));vec3 a=pow(t.rgb,vec3(2.2))*(.78+.5*fract(vf.x*37.));a*=mix(vec3(1.),vec3(1.12,1.,.82),fract(vf.x*13.));if(vf.z>6.5)a=mix(vec3(dot(a,vec3(.3,.59,.11))),a,.62)*.85;if(vf.z>3.5&&vf.z<6.5)a=mix(vec3(dot(a,vec3(.3,.59,.11))),a,.80)*.62;vec3 v=normalize(vW-cameraPosition);float ac=y.b;float d=max(0.,dot(n,uGun)*.72+.28);float ark=pow(max(0.,dot(v,uGun)),3.)*(.25+.75*ac)*(1.6-t.a);vec3 c=a*(uAI*(.35+.65*(n.y*.5+.5))*(.30+.70*ac)*ORT+uAna*(d*(.15+.85*ac)*GUN+ark*ARK));gl_FragColor=vec4(sisle(c,vW),smoothstep(.18,.72,t.a));}`.replace('ORT', '3.4').replace('GUN', '3.2').replace('ARK', '2.4'), side: 2, blending: THREE.CustomBlending })); o.renderOrder = 3; o.frustumCulled = false; agacM = o.material; s.add(o);
      // dip gölgesi: yakındaki ağaçların altında toprağa oturan koyu leke
      const P = [], K = [], J = []; for (const [x, , z, b] of L) { if (Math.hypot(x, z) > 210) continue; const w = b * .30, q = P.length / 3; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(x + i * w, yuk(x + i * w, z + j * w) + .14, z + j * w); K.push(i, j); } J.push(q, q + 2, q + 1, q, q + 3, q + 2); }
      const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g2.setAttribute('k', new THREE.Float32BufferAttribute(K, 2)); g2.setIndex(J);
      const gm = new THREE.Mesh(g2, new THREE.ShaderMaterial({ vertexShader: 'attribute vec2 k;varying vec2 vk;void main(){vk=k;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 vk;void main(){float a=1.-smoothstep(.1,1.,length(vk));gl_FragColor=vec4(0.,0.,0.,a*.42);}', side: 2, depthWrite: false, blending: THREE.CustomBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })); gm.renderOrder = 2; gm.frustumCulled = false; s.add(gm); }
    // ırmak: göğü yansıtan şerit
    const Q = [], J = []; for (let i = 0; i <= 90; i++) { const z = -44 - i * 2.8, w = 4.2 + 2.2 * Math.sin(i * .37) + i * .03; for (const t of [-1, 1]) Q.push(irmak(z) + t * w, -11.1, z); if (i) { const q = i * 2; J.push(q - 2, q - 1, q, q - 1, q + 1, q); } }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(Q, 3)); sg.setIndex(J);
    s.add(new THREE.Mesh(sg, new THREE.ShaderMaterial({ uniforms: gU, side: 2, vertexShader: `varying vec3 vW;void main(){vW=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`, fragmentShader: `varying vec3 vW;uniform float uT;uniform vec3 uUfuk,uOrta,uGunR;${GURULTU}${SIS} void main(){vec3 d=normalize(vW-cameraPosition);float n=fbm(vec2(vW.x*.5,vW.z*.22)+vec2(uT*.12,uT*.3));vec3 r=normalize(reflect(d,normalize(vec3((n-.5)*.16,1.,(n-.5)*.22))));vec3 c=mix(uUfuk,uOrta,smoothstep(.0,.3,r.y))*.92;c+=uGunR*pow(max(dot(r,uGun),0.),40.)*1.6;gl_FragColor=vec4(sisle(c,vW),1.);}` })));
  }
  ilerle(.55); await Y.nefes();

  // ---- ışıklar ----
  const ana = new THREE.DirectionalLight(0xffffff, 1); ana.castShadow = true; ana.shadow.mapSize.set(AY.golge, AY.golge); ana.shadow.bias = -.0004; ana.shadow.normalBias = .012; ana.shadow.radius = 3; Object.assign(ana.shadow.camera, { left: -5, right: 5, top: 4.5, bottom: -2.5, near: .5, far: 22 });
  const dolgu = new THREE.HemisphereLight(), arka = new THREE.DirectionalLight(), ates = new THREE.PointLight(0xff8a3a, 0, 11, 1.7), ocakY = new V3(-1.62, 0, .95); ates.position.set(ocakY.x + .12, .85, ocakY.z + .1); s.add(ana, dolgu, arka, ates);

  // ---- taşlar ----
  isler.push(() => ana.shadow.dispose());
  const [er, kiz, yaz] = await Promise.all(['er', 'kiz', 'yazit'].map(a => modelAl(Y, a))); ilerle(.6); await Y.nefes();
  const tas = (m, x, z, o = 1, d = 0, e = 0, b = 0) => { const t = new THREE.Mesh(m.geo, m.mat); t.position.set(x, yuk(x, z) - .02, z); t.scale.setScalar(o); t.rotation.set(e, d, b, 'YXZ'); t.castShadow = t.receiveShadow = true; s.add(t); return t; };
  for (const m of [er, kiz, yaz]) sisli(m.mat);
  const balbal = tas(er, 0, 0, 1, -.16); balbal.position.y = .0;
  const yazT = tas(yaz, 1.72, -.35, .84, -.34, -.05, -.035);
  tas(kiz, 3.35, -2.3, .66, -.42, .02, .05); tas(kiz, 4.5, -4.2, .64, -.3, -.04, -.07); tas(kiz, 5.5, -6.2, .68, -.5, .03, .03); tas(kiz, -2.7, -4.6, .5, .35, .02, -.12);
  { // dağınık taşlar ve ocak çevresi
    const g = mergeVertices(new THREE.IcosahedronGeometry(1, 4).deleteAttribute('normal').deleteAttribute('uv')), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = new V3().fromBufferAttribute(p, i), k = .72 + .5 * nfbm(v.x * 1.4 + 4, v.y * 1.4 + v.z * 1.7 + 8, 3); p.setXYZ(i, v.x * k, v.y * k * .72, v.z * k); } g.computeVertexNormals();
    const L = [];
    for (let i = 0; i < 46; i++) { const x = R(-7, 8), z = R(-9, 3.6); if (Math.hypot(x, z) > 1.25 && Math.hypot(x - ocakY.x, z - ocakY.z) > .95) L.push([x, yuk(x, z) - .02, z, R(1) < .12 ? R(.2, .36) : R(.04, .15)]); }
    const m = new THREE.InstancedMesh(g, sisli(Object.assign(new THREE.MeshStandardMaterial({ color: 0x5a554e, roughness: .95 }), { userData: { ust: GURULTU, renk: 'diffuseColor.rgb*=.55+.8*fbm(vW.xz*6.+vW.y*7.);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.23,.22,.11),smoothstep(.55,.75,fbm(vW.xz*3.+4.))*.6);' } })), L.length), o = new THREE.Object3D();
    L.forEach((t, i) => { o.position.set(t[0], t[1], t[2]); o.rotation.set(R(3), R(6), R(.5)); o.scale.set(t[3], t[3] * R(.7, 1), t[3] * R(.8, 1.2)); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.castShadow = m.receiveShadow = true; s.add(m);
  }
  await ocakKur({ Y, s, sisli, U, yer: ocakY, yuk, GURULTU }); await Y.nefes();

  // ---- tuğ: at kılı, gök mavisi bez ----
  const tug = new THREE.Group(); {
    const ah = sisli(new THREE.MeshStandardMaterial({ color: 0x4a3322, roughness: .9 })), al = sisli(new THREE.MeshStandardMaterial({ color: 0xc89a48, roughness: .42, metalness: 1 }));
    const k = new THREE.Mesh(new THREE.CylinderGeometry(.026, .038, 4.3, 8), ah); k.position.y = 1.95; tug.add(k); for (const [y, a, b] of [[3.62, .07, .05], [3.76, .1, .04], [4.05, .05, .03]]) { const t = new THREE.Mesh(new THREE.SphereGeometry(a, 14, 10), al); t.scale.y = b / a; t.position.y = y; tug.add(t); }
    const hl = new THREE.Mesh(new THREE.TorusGeometry(.11, .016, 8, 24, Math.PI * 1.35), al); hl.position.y = 4.22; hl.rotation.z = -Math.PI * .675 - Math.PI / 2 + Math.PI; tug.add(hl);
    const n = 260, seg = 7, P = [], A = [], I = [], K = []; for (let i = 0; i < n; i++) { const a = R(6.283), rr = R(.02, .1), L = R(.75, 1.2), f = R(1), q = P.length / 3; for (let j = 0; j <= seg; j++) for (const t of [-1, 1]) { P.push(Math.cos(a) * rr + t * .006 * (1 - j / seg * .7), 0, Math.sin(a) * rr); A.push(j / seg, L, a, f); K.push(f); if (j && t > 0) { const w = q + j * 2; I.push(w - 2, w - 1, w, w - 1, w + 1, w); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('b', new THREE.Float32BufferAttribute(A, 4)); g.setIndex(I);
    const kil = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: 2, uniforms: U, vertexShader: `attribute vec4 b;uniform float uT,uRuz;varying float vt,vf;varying vec3 vW;void main(){vt=b.x;vf=b.w;vec3 p=position;float t=b.x;float r=(.55+.35*sin(uT*.7)+.2*sin(uT*1.9+b.w*3.))*uRuz;p.y-=b.y*t*(1.-.16*r*t);p.xz+=vec2(cos(b.z),sin(b.z))*.10*sin(t*2.6)*(1.-r*.3);p.x+=b.y*(.5*r*t*t+.05*sin(uT*4.2-t*5.+b.w*5.)*t);p.z+=.07*sin(uT*3.3-t*4.+b.w*7.)*t;vec4 w=modelMatrix*vec4(p,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`, fragmentShader: `varying float vt,vf;varying vec3 vW;uniform vec3 uAna;${SIS}void main(){vec3 c=mix(vec3(.05,.032,.022),vec3(.20,.125,.07),vf*.7+vt*.3)*(.25+uAna*.42);gl_FragColor=vec4(sisle(c,vW),1.);}` })); kil.position.y = 3.6; kil.frustumCulled = false; tug.add(kil);
    const bez = (y, L, faz, renk) => { const G = new THREE.PlaneGeometry(1, 1, 22, 3); G.translate(.5, 0, 0); const M = new THREE.Mesh(G, new THREE.ShaderMaterial({ side: 2, uniforms: { ...U, uL: { value: L }, uF: { value: faz }, uC: { value: C(renk) } }, vertexShader: `uniform float uT,uL,uF,uRuz;varying vec3 vW;varying vec2 vu;varying float vg;void main(){vu=uv;float t=uv.x;vec3 p;float d=sin(uT*3.6-t*6.5+uF)*.11*t+sin(uT*6.1-t*11.+uF*2.)*.035*t;p.x=t*uL*(.9-.1*sin(uT*.7+uF));p.y=(uv.y-.5)*(.095-.03*t)-t*t*uL*(.42-.24*sin(uT*.8+uF)*uRuz)+d*.35;p.z=d;vg=cos(uT*3.6-t*6.5+uF)*t;vec4 w=modelMatrix*vec4(p,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`, fragmentShader: `varying vec3 vW;varying vec2 vu;varying float vg;uniform vec3 uC,uAna;${GURULTU}${SIS}void main(){if(vu.x>.95+.05*sin(vu.y*24.))discard;vec3 c=uC*(.28+uAna*.42)*(.85+.4*vg)*(.8+.35*g1(vu*vec2(160.,22.)));gl_FragColor=vec4(sisle(c,vW),1.);}` })); M.position.y = y; M.frustumCulled = false; tug.add(M); };
    bez(2.5, .95, 0, 0x3f7391); bez(2.38, .7, 2, 0xb9ad93); bez(2.28, .85, 4, 0x3f7391);
    tug.traverse(o => { if (o.isMesh && o.material.isMeshStandardMaterial) o.castShadow = true; }); tug.scale.setScalar(.76); tug.position.set(1.5, yuk(1.5, -2.1), -2.1); tug.rotation.z = -.035; s.add(tug);
  }

  // ---- ot: sarı bozkır otu ve gümüş tüylü sorguç otu ----
  const otMat = (tuy) => new THREE.ShaderMaterial({ side: 2, transparent: !!tuy, depthWrite: !tuy, uniforms: { ...U, uA: { value: C(0) }, uBt: { value: C(0) }, uI: { value: 1 }, uAt: { value: ocakY } }, vertexShader: `attribute vec4 yer;attribute vec4 oz;uniform float uT,uRuz;varying vec3 vW;varying vec2 vu;varying float vr,vd;${GURULTU}
    void main(){vu=uv;vr=oz.z;float t=uv.y;vec2 y=yer.xz;float dal=fbm(y*.16+vec2(-uT*.42,uT*.10));float r=(smoothstep(.30,.72,dal)*1.1+.10)*uRuz;float a=yer.w;vec2 yan=vec2(cos(a),sin(a));vec3 p=vec3(y.x,yer.y,y.y);float h=oz.x;
      vec2 eg=vec2(.95,.18)*(r*${tuy ? '.95' : '.62'}+.035*sin(uT*3.+oz.w*20.+y.x))+yan.yx*vec2(-1.,1.)*oz.y;float b=t*t;p.xz+=yan*position.x*${tuy ? '1.' : '(1.-t*.86)'}+eg*b*h;p.y+=h*t*(1.-.32*min(dot(eg,eg),1.4)*t);vd=r;vW=p;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    fragmentShader: `varying vec3 vW;varying vec2 vu;varying float vr,vd;uniform vec3 uA,uBt,uAna,uAt;uniform float uI,uAtes;${GURULTU}${SIS}
    void main(){vec3 v=normalize(vW-cameraPosition);float ark=pow(max(dot(v,uGun),0.),3.);vec3 c=mix(uA*.55,mix(uBt,uBt*vec3(1.12,.82,.62),vr*.6),pow(clamp(vu.y,0.,1.),1.25))*(.62+vr*.35+vd*.38);${tuy ? `float x=abs(vu.x-.5)*2.;float tu=smoothstep(.34,.5,vu.y);float al=mix(step(x,.10),(1.-x*x)*smoothstep(1.02,.84,vu.y)*smoothstep(.25,.8,g1(vec2(vu.x*7.+vr*50.,vu.y*30.-x*16.))+.18*(1.-x)),tu);if(al<.03)discard;c=mix(c,(uBt*.75+.13)*(.55+.45*vd),tu);` : ''}
      c*=uI;c+=uSisG*ark*clamp(vu.y,0.,1.)*${tuy ? '.55' : '.42'}*uI;float ad=length(vW-uAt-vec3(0.,.35,0.));c+=vec3(1.,.42,.12)*uAtes*.021/(ad*ad+.35)*(.25+vu.y)*(uBt+.15);
      float gl=smoothstep(.35,1.35,length((vW.xz-vec2(.25,-.1))*vec2(.85,1.)));c*=mix(.35,1.,gl);gl_FragColor=vec4(sisle(c,vW),${tuy ? 'al*.85' : '1.'});}` });
  const otlar = []; const ot = async (n, tuy) => {
    const G = new THREE.InstancedBufferGeometry(), sg = tuy ? 7 : 4, P = [], T = [], I = []; for (let j = 0; j <= sg; j++) for (const t of [-1, 1]) { P.push(t * (tuy ? .034 : .0085) * AY.otEn, 0, 0); T.push((t + 1) / 2, j / sg); if (j && t > 0) { const q = j * 2; I.push(q - 2, q - 1, q, q - 1, q + 1, q); } }
    G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); G.setIndex(I); const Yr = [], O = [];
    for (let i = 0, d = 0; i < n && d < n * 8; d++) { if (d % 6000 === 5999) await Y.nefes(); const u = R(1), z = (tuy ? 3.6 : 5.4) - Math.pow(u, tuy ? .8 : .72) * (tuy ? 12 : 13), gen = 2.6 + (5.4 - z) * .62, x = R(-gen, gen); if (Math.hypot(x, z / .8) < .86 || Math.hypot(x - ocakY.x, z - ocakY.z) < .52 || Math.hypot((x - 1.72) / 1.1, z + .35) < .42) continue; const k = nfbm(x * .5 + 3, z * .5 + 7, 3); if (k < (tuy ? .46 : .33) + R(-.1, .1)) continue; const on = ss(z, 2.2, 5.4); Yr.push(x, yuk(x, z) - .02, z, R(6.283)); O.push((tuy ? R(.48, .85) : R(.13, .40) * (.55 + k)) * (1 - on * .45) * (1 - .55 * (1 - ss(Math.hypot(x, z), .9, 1.7))), R(-.35, .35), R(1), R(1)); i++; }
    G.setAttribute('yer', new THREE.InstancedBufferAttribute(new Float32Array(Yr), 4)); G.setAttribute('oz', new THREE.InstancedBufferAttribute(new Float32Array(O), 4)); G.instanceCount = Yr.length / 4; const m = new THREE.Mesh(G, otMat(tuy)); m.frustumCulled = false; m.renderOrder = tuy ? 2 : 0; otlar.push(m.material); s.add(m);
  }; await ot(AY.ot[0]); await ot(AY.ot[1], true); ilerle(.72);

  // ---- levha: hep kameraya bakan duman, sis, alev ----
  const levha = (frag, un = {}, kar = THREE.NormalBlending) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: kar, uniforms: { ...U, ...un }, vertexShader: `varying vec2 vu;varying vec3 vW;uniform vec2 uB2;void main(){vu=uv;vec3 o=(modelMatrix*vec4(0.,0.,0.,1.)).xyz;vec3 sg=normalize(vec3(viewMatrix[0][0],0.,viewMatrix[2][0]));vec3 p=o+sg*position.x*uB2.x+vec3(0.,position.y*uB2.y,0.);vW=p;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`, fragmentShader: `varying vec2 vu;varying vec3 vW;uniform float uT,uF;uniform vec3 uC;${GURULTU}${SIS}${frag}` });
  const kare = new THREE.PlaneGeometry(1, 1), koy = (m, x, y, z, w, h, ro = 1) => { m.uniforms.uB2 = { value: new THREE.Vector2(w, h) }; const q = new THREE.Mesh(kare, m); q.position.set(x, y, z); q.frustumCulled = false; q.renderOrder = ro; s.add(q); return q; };
  const alev = levha(`void main(){vec2 p=vec2(vu.x-.5,vu.y);float y=p.y;float n=fbm(vec2(p.x*7.+uF*9.,y*4.6-uT*2.7)),n2=fbm(vec2(p.x*15.,y*9.-uT*4.4+uF*3.));p.x+=(n-.5)*.34*y+(n2-.5)*.10*y;float g=.25*pow(clamp(1.-y,0.,1.),.62)*smoothstep(-.02,.13,y);float d=1.-abs(p.x)/max(g,.001);float a=smoothstep(0.,.55,d+(n-.52)*1.5-y*.42);float k=clamp(d*1.1-y*.85+(n2-.4)*.7,0.,1.);vec3 c=mix(vec3(1.5,.22,.02),vec3(3.2,1.25,.22),k);c=mix(c,vec3(4.2,2.9,1.2),smoothstep(.62,1.,k));gl_FragColor=clamp(vec4(c*a,a*.55),vec4(0.),vec4(12.));}`, { uF: { value: 0 }, uC: { value: C(0) } }, THREE.CustomBlending); alev.blendSrc = THREE.OneFactor; alev.blendDst = THREE.OneMinusSrcAlphaFactor;
  koy(alev, ocakY.x, .47, ocakY.z, .82, .92, 3); { const b = alev.clone(); Object.assign(b.uniforms, U); b.uniforms.uF = { value: 1.7 }; koy(b, ocakY.x + .07, .36, ocakY.z + .06, .62, .68, 4); }
  const duman = (x, y, z, w, h, f, g) => koy(levha(`uniform float uG2;void main(){vec2 p=vec2(vu.x-.5,vu.y);p.x-=p.y*p.y*.26;float gen=.045+.17*p.y;float n=fbm(vec2(p.x*7.,p.y*5.-uT*.34)+uF*7.),n2=fbm(vec2(p.x*17.+n*2.,p.y*11.-uT*.6)+uF);float a=smoothstep(1.,.1,abs(p.x+(n-.5)*.22*p.y)/gen)*smoothstep(.36,.78,n*.65+n2*.45)*smoothstep(0.,.08,p.y)*smoothstep(1.,.45,p.y);gl_FragColor=vec4(sisle(uC,vW),a*uG2);}`, { uF: { value: f }, uC: { value: C(0x8d8984) }, uG2: { value: g } }), x, y, z, w, h, 2);
  const ocakDuman = duman(ocakY.x, 2.15, ocakY.z - .05, 2.1, 3.2, .3, .2);
  const sisler = []; for (let i = 0; i < 6; i++) { const m = koy(levha(`uniform float uG2;void main(){vec2 p=vu-.5;float n=fbm(vec2(vu.x*3.4-uT*.018+uF*9.,vu.y*1.7+uF));float a=smoothstep(.5,.12,abs(p.y))*smoothstep(.5,.2,abs(p.x))*smoothstep(.34,.72,n);vec3 d=normalize(vW-cameraPosition);gl_FragColor=vec4(mix(uSis,uSisG,.25+.6*pow(max(dot(d,uGun),0.),4.))*1.05,a*uG2);}`, { uF: { value: i * .37 }, uC: { value: C(0) }, uG2: { value: .5 } }), [-30, 48, -70, 20, 95, -10][i], [-8, -7.5, -5, -4, -1, 5][i], [-85, -100, -140, -165, -200, -260][i], [90, 110, 170, 190, 210, 330][i], [8, 10, 16, 18, 24, 34][i], 1); sisler.push(m.material); }
  { // kıvılcım ve havadaki tozlar
    const nokta = (n, vs, fs, un) => { const g = new THREE.BufferGeometry(), a = [], b = []; for (let i = 0; i < n; i++) { a.push(R(1), R(1), R(1)); b.push(R(1)); } g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); g.setAttribute('f', new THREE.Float32BufferAttribute(b, 1)); const p = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...U, uPx: { value: 1 }, uAt: { value: ocakY }, ...un }, vertexShader: `attribute float f;uniform float uT,uPx,uRuz;uniform vec3 uAt;varying float va;${GURULTU}void main(){${vs}}`, fragmentShader: `varying float va;uniform vec3 uSisG;void main(){float d=length(gl_PointCoord-.5);float a=smoothstep(.5,.0,d);${fs}}` })); p.frustumCulled = false; p.renderOrder = 5; s.add(p); return p.material; };
    var px1 = nokta(90, `float t=fract(uT*(.16+f*.14)+position.x);float a=position.y*6.283;vec3 p=uAt+vec3(cos(a)*.13,.18,sin(a)*.13)+vec3(t*t*.95*uRuz+sin(uT*2.3+f*30.)*.13*t,t*(1.7+f*1.7),sin(uT*1.8+f*20.)*.2*t);va=smoothstep(0.,.05,t)*(1.-t)*(.55+.45*sin(uT*17.+f*90.));gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);gl_PointSize=uPx*(1.4+f*2.2)*6./gl_Position.w;`, `gl_FragColor=vec4(vec3(4.5,1.35,.22)*a*va,1.);`);
    var px2 = nokta(130, `vec3 p=vec3(position.x*13.-6.,position.y*3.4+.1,position.z*10.-5.5);p.x=mod(p.x+uT*(.13+f*.16)*uRuz+6.,13.)-6.;p.y+=sin(uT*.5+f*30.)*.18;p.z+=cos(uT*.37+f*17.)*.2;va=(.25+.75*pow(.5+.5*sin(uT*.9+f*50.),3.));gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);gl_PointSize=uPx*(.9+f*1.5)*6./gl_Position.w;`, `gl_FragColor=vec4(uSisG*a*va*.7,1.);`);
  }

  // ---- kartallar ----
  await Y.nefes();
  const [atlar, kartallar] = await Promise.all([atlariKur({ Y, s, sisli, yuk, irmak, GURULTU }), kartallariKur({ Y, s, sisli, GURULTU })]); ilerle(.8); await Y.nefes();

  // ---- oba: oyunun kendi çadırları ----
  const oba = new THREE.Group(); s.add(oba);
  try {
    const ham = await Y.ac(await Y.oku('model/ev.bin')); Y.kontrol();
    const g = await new GLTFLoader().parseAsync(ham, '');
    g.scene.traverse(o => { if (o.isMesh) { const e = o.material; for (const v of Object.values(e)) if (v?.isTexture) Y.dokular.add(v); o.material = sisli(new THREE.MeshStandardMaterial({ map: e.map, color: e.color, roughness: 1, vertexColors: !!o.geometry.attributes.color })); e.dispose(); } });
    Y.kontrol();
    const kt = new THREE.Box3().setFromObject(g.scene), bo = 5.4 / Math.max(.01, kt.getSize(new V3()).x);
    for (const [x, z, o, d] of [[-9, -74, 1.25, .5], [-3, -80, 1, 2], [-15, -82, 1.05, 4], [-21, -76, 1, 1], [-3, -69, 1.1, 3], [36, -84, 1.1, 1.2], [43, -90, .95, 2.4]]) { const c = g.scene.clone(); c.scale.setScalar(bo * o); c.rotation.y = d; c.position.set(x, yuk(x, z) - kt.min.y * bo * o - .1, z); oba.add(c); } s.userData.oba = kt.getSize(new V3()).toArray();
  } catch (e) { Y.kontrol(); console.warn('oba', e); }
  duman(-9, yuk(-9, -74) + 9.5, -74, 8, 13, .1, .5); duman(-3, yuk(-3, -69) + 10, -69, 9, 14, .7, .4); duman(36, yuk(36, -84) + 10, -84, 9, 15, .45, .45);

  // ---- güneş ışınları (ekran üstüne ince bir perde) ----
  const isinM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: { ...U, uP: { value: new THREE.Vector2() }, uO: { value: 1.7 }, uS: { value: 0 }, uC: { value: C(0) } }, vertexShader: `varying vec2 v;void main(){v=position.xy;gl_Position=vec4(position.xy,0.,1.);}`, fragmentShader: `varying vec2 v;uniform vec2 uP;uniform float uO,uS,uT;uniform vec3 uC;${GURULTU}void main(){vec2 d=(v-uP)*vec2(uO,1.);float a=atan(d.y,d.x),L=length(d);float n=fbm(vec2(a*9.,uT*.045))*fbm(vec2(a*23.+4.,uT*.07+2.));float s=smoothstep(.16,.52,n)*exp(-L*.85)*smoothstep(.02,.5,L);gl_FragColor=vec4(uC*s*uS,1.);}` });
  const isin = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), isinM); isin.frustumCulled = false; isin.renderOrder = 9; s.add(isin); isin.visible = AY.isin;

  // ---- vakit geçişi ----
  const hdr_ = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }); isler.push(() => hdr_.dispose());
  const pm = new THREE.PMREMGenerator(r), cevre = {}, gokS = new THREE.Scene(); isler.push(() => { for (const k in cevre) cevre[k].dispose(); pm.dispose(); }); let hedef = null, gecis = 1, bas = null, simdi = sec.vakit in VAKIT ? sec.vakit : 'aksam';
  const uygula = v => {
    U.uGun.value.copy(v.gYon).normalize(); U.uSis.value.copy(v.sis); U.uSisG.value.copy(v.sisG); U.uSisY.value = v.sisY; U.uAna.value.copy(v.ana).multiplyScalar(v.anaG / 4.6); U.uAtes.value = v.ates; U.uVk.value.copy(v.vk); U.uDagSis.value = v.dagSis; agacM.uniforms.uAI.value.copy(v.agacI);
    gU.uUst.value.copy(v.ust); gU.uOrta.value.copy(v.orta); gU.uUfuk.value.copy(v.ufuk); gU.uGunR.value.copy(v.gunes); gU.uBA.value.copy(v.bulutA); gU.uBK.value.copy(v.bulutK); gU.uB.value = v.bulut; gU.uYil.value = v.yildiz; gU.uAy.value = v.ay;
    ana.color.copy(v.ana); ana.intensity = v.anaG; ana.position.copy(v.anaYer).multiplyScalar(1.7); dolgu.color.copy(v.dolgu); dolgu.groundColor.copy(v.yer); dolgu.intensity = v.dolguG; arka.color.copy(v.arka); arka.intensity = v.arkaG; arka.position.copy(v.gYon).multiplyScalar(10).setY(4.5);
    for (const m of otlar) { m.uniforms.uA.value.copy(v.otA); m.uniforms.uBt.value.copy(v.otB); m.uniforms.uI.value = v.otI; } for (const m of sisler) m.uniforms.uG2.value = v.sislik; isinM.uniforms.uC.value.copy(v.gunes); r.toneMappingExposure = v.poz; for (const m of [er, kiz, yaz]) m.mat.envMapIntensity = v.cevre; r.shadowMap.needsUpdate = true;
  };
  const cevreAl = ad => { if (!cevre[ad]) { uygula(VAKIT[ad]); const a = r.toneMapping; r.toneMapping = 0; gokS.add(gok); cevre[ad] = pm.fromScene(gokS, .02, .1, 2000); s.add(gok); r.toneMapping = a; uygula(son); } return cevre[ad].texture; };
  // bir vaktin dağ dokusu ile göğü; bir kez hazırlanır
  const vakitler = {}, hazir = {}, hazirla = ad => vakitler[ad] ||= (async () => { const t = await dag.vakitDoku(ad); Y.kontrol(); r.initTexture(t); await Y.nefes(); cevreAl(ad); hazir[ad] = true; })().catch(e => { delete vakitler[ad]; throw e; });
  uygula(son); { const a = r.toneMapping; r.toneMapping = 0; gokS.add(gok); r.setRenderTarget(hdr_); await r.compileAsync(gokS, kam); r.setRenderTarget(null); s.add(gok); r.toneMapping = a; Y.kontrol(); }
  await hazirla(simdi); s.environment = cevreAl(simdi); ilerle(.85); await Y.nefes();

  // ---- çizim zinciri ----
  const hdr = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: AY.msaa }), zin = new EffectComposer(r, hdr), cikis = new OutputPass(); zin.renderTarget1.samples = 0;   // sahne yalnız ikinci hedefe çizilir
  zin.addPass(new RenderPass(s, kam));
  let parla = null;
  if (AY.parla) {
    parla = new UnrealBloomPass(new THREE.Vector2(4, 4), .36, .75, .92); zin.addPass(parla);
    // parıltı çok örnekli hedefe geri eklenmez (ikinci bir çözme olur), son geçişte toplanır
    const q = parla.fsQuad, ciz = q.render.bind(q); q.render = x => { if (q.material !== parla.blendMaterial) ciz(x); };
    const m = cikis.material, a = 'gl_FragColor = texture2D( tDiffuse, vUv );'; if (!m.fragmentShader.includes(a)) throw new Error('çıkış gölgelendiricisi değişmiş');
    m.fragmentShader = m.fragmentShader.replace('uniform sampler2D tDiffuse;', 'uniform sampler2D tDiffuse,tParla;uniform float uParla;').replace(a, a + 'vec4 pr=texture2D(tParla,vUv);gl_FragColor.rgb+=pr.rgb*pr.a*uParla;');
    Object.assign(cikis.uniforms, { tParla: { value: parla.renderTargetsHorizontal[0].texture }, uParla: { value: 1 } });
  }
  cikis.needsSwap = false; zin.addPass(cikis);   // tamponlar yer değiştirmesin: sahne hep çok örnekli hedefe çizilir
  isler.push(() => { for (const p of zin.passes) p.dispose?.(); zin.dispose(); });
  let W = 0, H = 0, P = 1, oran = sec.oran || Math.min(devicePixelRatio || 1, AY.enOran), dar = false;
  const boyut = () => { W = kap.clientWidth || innerWidth; H = kap.clientHeight || innerHeight; const p = P = Math.min(oran, Math.sqrt(AY.piksel / (W * H))); r.setPixelRatio(p); r.setSize(W, H); zin.setPixelRatio(p); zin.setSize(W, H); parla?.setSize(W * p / 2, H * p / 2); kam.aspect = W / H; dar = W / H < 1.15; px1.uniforms.uPx.value = px2.uniforms.uPx.value = H / 1080 * p * 1.5; isinM.uniforms.uO.value = W / H; };
  const dinle = (hedefi, ad, f) => { hedefi.addEventListener(ad, f); isler.push(() => hedefi.removeEventListener(ad, f)); };
  boyut();

  // ---- kamera ----
  let bk = BAKIS.ana, k0 = { p: new V3(...bk.p), b: new V3(...bk.b), kay: bk.kay }, kh = k0, kt = 1, ksure = 2.2, kac = 0; const kn = { p: k0.p.clone(), b: k0.b.clone(), kay: k0.kay }, fare = { x: 0, y: 0, sx: 0, sy: 0 };
  dinle(window, 'pointermove', e => { if (e.pointerType === 'mouse') { fare.x = e.clientX / innerWidth * 2 - 1; fare.y = e.clientY / innerHeight * 2 - 1; } });
  const yum = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const ic = {}; let yazI = 0, yazH = 0, harla = 0, canli = true, T = sec.t0 ?? 20, once = 0, fps = [], raf = 0, gt = new V3();
  const kare1 = dt => {
    T += dt; U.uT.value = T; U.uRuz.value = 1 + .25 * Math.sin(T * .21);
    if (gecis < 1) { gecis = Math.min(1, gecis + dt / 3.2); const t = yum(gecis); for (const k in son) { const a = bas[k], b = hedef[k]; if (a.isColor) son[k] = a.clone().lerp(b, t); else if (a.isVector3) son[k] = a.clone().lerp(b, t); else son[k] = lerp(a, b, t); } if (gecis > .5 && s.environment !== cevre[simdi].texture) s.environment = cevre[simdi].texture; uygula(son); }
    if (kt < 1) { kt = Math.min(1, kt + dt / ksure); const t = yum(kt); kn.p.lerpVectors(k0.p, kh.p, t); kn.p.y += Math.sin(t * Math.PI) * .12; kn.b.lerpVectors(k0.b, kh.b, t); kn.kay = lerp(k0.kay, kh.kay, t); }
    const e = 1 - Math.exp(-dt * 2.6); fare.sx += (fare.x - fare.sx) * e; fare.sy += (fare.y - fare.sy) * e; const sl = sec.durgun || az ? 0 : 1;
    kam.position.copy(kn.p); kam.position.x += (fare.sx * .26 + Math.sin(T * .13) * .16) * sl; kam.position.y += (-fare.sy * .10 + Math.sin(T * .19) * .045) * sl; if (dar) { kam.position.sub(kn.b).multiplyScalar(1.32).add(kn.b); kam.position.y += .1; } kam.lookAt(kn.b); const ky = dar ? 0 : kn.kay; kam.setViewOffset(W, H, -ky * W, dar ? H * .17 : 0, W, H); if (ic.yakin) { const o = ic.izle ? atlar.on : { x: 0, y: 0, z: 0 }, y = ic.yakin.map((v, i) => i > 5 ? v : v + [o.x, o.y, o.z][i % 3]); kam.clearViewOffset(); kam.position.set(y[0], y[1], y[2]); kam.lookAt(y[3], y[4], y[5]); kam.fov = y[6] || 30; kam.updateProjectionMatrix(); } gok.position.copy(kam.position);
    const ti = .78 + .14 * Math.sin(T * 11.3) + .1 * Math.sin(T * 17.9 + 1) + .08 * Math.sin(T * 5.1); harla = Math.max(0, harla - dt * 1.4); ates.intensity = son.ates * ti * (1 + harla * .9); ates.position.x = ocakY.x + .12 + .03 * Math.sin(T * 9); U.uAtes.value = son.ates * ti * (1 + harla); U.uKoz.value = (.62 + .4 * ti) * (1 + harla * .5) * (1 + son.yildiz * .15);
    yazI += (yazH - yazI) * (1 - Math.exp(-dt * 5)); yaz.mat.emissiveIntensity = (.35 + .2 * Math.sin(T * 1.3)) * (1 + son.yildiz * 1.2) + yazI * 5; yazH = Math.max(0, yazH - dt * .9);
    atlar(T); kartallar(T);
    gt.copy(U.uGun.value).multiplyScalar(500).add(kam.position).project(kam); isinM.uniforms.uP.value.set(clamp(gt.x, -1.5, 1.5), Math.max(gt.y, .5) + .5); isinM.uniforms.uS.value = son.isin;
    zin.render(dt);
  };
  let sira = 0, kapali = false, dur = false;
  const dongu = t => {
    raf = requestAnimationFrame(dongu); if (!canli) { once = t; sira = 0; return; }
    const [ciz, yeni] = kareSiniri(t, sira); sira = yeni; if (!ciz) return;
    const dt = once ? (t - once) / 1000 : .016; once = t; kare1(Math.min(dt, .05));
    if (dt < .5) { fps.push(dt); if (fps.length > 90) { fps.shift(); const o = fps.slice().sort((a, b) => a - b).slice(9, 81).reduce((a, b) => a + b) / 72; if (o > .021 && P > AY.altOran && kt === 1 && gecis === 1) { oran = Math.max(AY.altOran, P * .82); if (oran < .95 && parla) { parla.enabled = false; cikis.uniforms.uParla.value = 0; } boyut(); fps = []; } } }   // yavaş bilgisayarda çözünürlüğü kendisi düşürür
  };
  // durgun resimde döngü yok: değişen her şey bir kare çizdirir
  const yenidenBoy = () => { boyut(); if (sec.durgun) kare1(0); };
  dinle(window, 'resize', yenidenBoy);
  // kap pencereden bağımsız da büyüyüp küçülebilir
  const izle = new ResizeObserver(() => { if ((kap.clientWidth && kap.clientWidth !== W) || (kap.clientHeight && kap.clientHeight !== H)) yenidenBoy(); }); izle.observe(kap); isler.push(() => izle.disconnect());
  canli = !document.hidden;
  dinle(document, 'visibilitychange', () => { canli = !document.hidden && !dur; });
  // gölgelendiriciler ve dokular ilk kareden önce, takılmadan
  r.setRenderTarget(hdr); for (const o of [...s.children]) if (!o.isLight) { r.compile(o, kam, s); await Y.nefes(); r.setRenderTarget(hdr); } await r.compileAsync(s, kam); r.setRenderTarget(null); Y.kontrol(); ilerle(.95);
  { const T_ = new Set(); s.traverse(o => { const m = o.material; if (m) { for (const v of Object.values(m)) if (v?.isTexture) T_.add(v); for (const u of Object.values(m.uniforms || {})) if (u.value?.isTexture) T_.add(u.value); } }); for (const t of T_) if (t.image && !t.isRenderTargetTexture) { r.initTexture(t); await Y.nefes(); } }
  kare1(0); ilerle(1);
  if (!sec.durgun) raf = requestAnimationFrame(dongu);
  isler.push(() => { kapali = true; cancelAnimationFrame(raf); });
  // öteki vakitler ilk resimden sonra, arka planda
  (async () => { for (const k in VAKIT) await hazirla(k); })().catch(e => { if (!kapali) console.warn('vakit', e); });
  let istenen = simdi;
  const gec = ad => { simdi = ad; bas = { ...son }; hedef = VAKIT[ad]; gecis = 0; if (sec.durgun) { gecis = .999; kare1(.1); } };
  return {
    bak(ad, sure) { if (kapali) return; const y = BAKIS[ad] || BAKIS.ana; k0 = { p: kn.p.clone(), b: kn.b.clone(), kay: kn.kay }; kh = { p: new V3(...y.p), b: new V3(...y.b), kay: y.kay }; ksure = sure || 2; kt = 0; if (sec.durgun) { kt = .9999; kare1(.1); } },
    vakit(ad) { if (kapali || !VAKIT[ad] || ad === istenen) return; istenen = ad; if (hazir[ad]) gec(ad); else hazirla(ad).then(() => { if (!kapali && istenen === ad && simdi !== ad) gec(ad); }).catch(e => { if (!kapali) console.warn('vakit', e); }); },
    parlat(g = .5) { yazH = Math.max(yazH, g); }, harlat() { harla = 1; yazH = 1.2; },
    dur(x) { dur = x; canli = !x; }, get bilgi() { return { ms: fps.length ? 1000 * fps.reduce((a, b) => a + b) / fps.length : 0, oran, hafif, cagri: r.info.render.calls, ucgen: r.info.render.triangles, oba: s.userData.oba }; }, ic: Object.assign(ic, { r, s, kam, zin, kare1, U, son, uygula }),
    kapat() { if (kapali) return; kapali = true; birak(); },
  };
}
export const VAKITLER = Object.keys(VAKIT);
