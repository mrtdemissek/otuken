// gök bayrak (dalgalanan kumaş) ve öndeki balbalın yüz boyası: ikisinin de resmi burada, kodla çizilir
import * as THREE from 'three';

const tuval = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const zar = (t) => () => { t = (t + 0x6d2b79f5) | 0; let x = Math.imul(t ^ (t >>> 15), 1 | t); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
const yildiz = (g, x, y, r, aci) => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = aci + i * Math.PI / 5, q = i % 2 ? r * .382 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); g.fill(); };
const resim = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

// gök mavisi her vakitte gök mavisi kalsın: ay ışığında çiğ parlamaz, akşam ışığında griye dönmez
const GOK = `uniform vec3 uAna;float ilik(){return smoothstep(.7,1.9,uAna.r/max(uAna.b,.001));} vec3 gokRenk(vec3 c){float l=dot(c,vec3(.3,.5,.2));return mix(mix(c,vec3(l)*vec3(.62,1.,1.2),.24)*vec3(.5,.72,.70),c,ilik());} vec3 gokIsik(vec3 c){return c*vec3(.05,.10,.17)*ilik();}`;
const gokBoya = (m, ad, guc) => { const once = m.onBeforeCompile; m.onBeforeCompile = (p) => { once(p); p.fragmentShader = p.fragmentShader.replace('#include <common>', '#include <common>\n' + GOK).replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb=gokRenk(diffuseColor.rgb);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=gokIsik(diffuseColor.rgb)*' + guc + ';'); }; m.customProgramCacheKey = () => ad; return m; };

// ---- bayrağın yüzü: eni boyunun 1,5 katı; ay ile yıldızın yeri ve boyu Türk bayrağındaki oranlarda ----
function bayrakResmi() {
  const H = 800, W = 1200, [c, g] = tuval(W, H); g.fillStyle = '#4e97da'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#e9e4d8'; g.beginPath(); g.arc(.5 * H, .5 * H, .25 * H, 0, 7); g.fill();
  g.fillStyle = '#4e97da'; g.beginPath(); g.arc(.5625 * H, .5 * H, .2 * H, 0, 7); g.fill();
  g.fillStyle = '#e9e4d8'; yildiz(g, .8208 * H, .5 * H, .125 * H, Math.PI);
  g.strokeStyle = 'rgba(20,50,90,.20)'; g.lineWidth = 3; g.setLineDash([9, 6]); g.strokeRect(15, 15, W - 30, H - 30);   // kenar dikişi
  // yılların izi: güneşte solmuş, tozlanmış, ucu tiftiklenmiş
  const R = zar(3); for (let i = 0; i < 240; i++) { const x = R() * W, y = R() * H, a = 40 + R() * 190, q = g.createRadialGradient(x, y, 0, x, y, a), k = R() < .5 ? '196,186,164' : '22,40,66'; q.addColorStop(0, `rgba(${k},${.015 + R() * .035})`); q.addColorStop(1, `rgba(${k},0)`); g.fillStyle = q; g.fillRect(x - a, y - a, 2 * a, 2 * a); }
  const toz = g.createLinearGradient(0, H * .55, W * .1, H); toz.addColorStop(0, 'rgba(120,96,66,0)'); toz.addColorStop(1, 'rgba(120,96,66,.15)'); g.fillStyle = toz; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; for (let y = 0; y < H; y += 5) { const d = 2 + 4 * R(); g.fillRect(W - d, y, d + 1, 5); }
  return resim(c);
}

/**
 * Kumaş boyunca uzunluğunu korur: her nokta, direkten o noktaya kadar kumaşın dönüş açılarının toplamıdır (levha gibi
 * esnemez). Dalgalar direkten uca doğru büyüyerek akar, alt kenar geriden gelir, uç kendi ağırlığıyla sarkar.
 */
export function bayrakKur({ sisli, gurultu, en, boy, hafif }) {
  const g = new THREE.PlaneGeometry(1, 1, hafif ? 36 : 64, hafif ? 14 : 26); g.translate(.5, .5, 0);
  const m = sisli(new THREE.MeshStandardMaterial({ map: bayrakResmi(), roughness: .95, side: THREE.DoubleSide, envMapIntensity: .45, alphaTest: .5 })), once = m.onBeforeCompile;
  m.onBeforeCompile = (p) => {
    once(p); p.uniforms.uBoy = { value: new THREE.Vector2(en, boy) };
    p.vertexShader = p.vertexShader.replace('#include <common>', `#include <common>
uniform float uT,uRuz;uniform vec2 uBoy;varying vec3 vKum;
vec2 donus(float s,float v){float es=.78+.22*sin(uT*.53)+.14*sin(uT*1.27+1.7);es*=uRuz;float geri=1.-v,b=smoothstep(0.,.95,s),k=mix(.22,.94,b);
 float a=k*(.88*sin(s*7.6-uT*4.3-geri*1.5)+.30*sin(s*12.7-uT*6.7+v*2.6+.9)+.15*b*sin(s*21.-uT*10.3-geri*4.2))*mix(.8,1.12,es);
 a+=.16*sin(uT*.61)+.10*b*sin(uT*1.9+v*1.3);
 float e=-(.04+.30*s*s)*(1.5-es*.75)+(.05+.16*b)*sin(s*7.6-uT*4.3-1.3-geri*.9);return vec2(a,e);}
vec3 kumas(vec2 u){vec3 p=vec3(0.,(u.y-.5)*uBoy.y,0.);float d=u.x/14.;for(int i=0;i<14;i++){vec2 q=donus((float(i)+.5)*d,u.y);p+=d*uBoy.x*vec3(cos(q.x)*cos(q.y),sin(q.y),sin(q.x)*cos(q.y));}
 float r1=length(vec2(u.x*1.5,1.-u.y)),r2=length(vec2(u.x*1.5,u.y));p.z+=.022*(exp(-r1*3.6)*sin(atan(1.-u.y,u.x*1.5)*9.)+exp(-r2*3.6)*sin(atan(u.y,u.x*1.5)*9.))*smoothstep(0.,.08,u.x);
 p.x+=.035*uBoy.x*sin(3.1416*u.y)*(1.-smoothstep(0.,.35,u.x));return p;}`)
      .replace('#include <beginnormal_vertex>', `vec3 kp=kumas(uv),ku=(kumas(uv+vec2(.012,0.))-kp)/.012,kv=(kumas(uv+vec2(0.,.03))-kp)/.03;vec3 objectNormal=normalize(cross(ku,kv));vKum=vec3(uv,objectNormal.z);`)
      .replace('#include <begin_vertex>', 'vec3 transformed=kp;');
    // iplik dokusu ve arkadan süzülen gök ışığı
    p.fragmentShader = p.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vKum;' + gurultu)
      .replace('#include <map_fragment>', `#include <map_fragment>
vec2 ip=vKum.xy*vec2(420.,280.);float yak=1.-smoothstep(.25,.9,max(fwidth(ip.x),fwidth(ip.y)));diffuseColor.rgb*=1.+.07*yak*(sin(ip.x*6.2832)*sin(ip.y*6.2832));diffuseColor.rgb*=mix(.80,1.,smoothstep(0.,.06,vKum.x))*(.94+.12*fbm(vKum.xy*vec2(9.,26.)));`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{vec2 k1=vKum.xy*vec2(11.,5.)+vec2(vKum.y*4.,0.);float k0=fbm(k1);vec2 kd=vec2(fbm(k1+vec2(.35,0.))-k0,fbm(k1+vec2(0.,.35))-k0);normal=normalize(normal+vec3(-kd*.62,0.));}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*uSisG*.10;');
  };
  gokBoya(m, 'gok-bayrak', '.45');
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.receiveShadow = false; return o;
}

// ---- yüz boyası: taşa sürülmüş, yer yer aşınmış boya. Resim, heykelin yüzüne önden düşer (1 birim = 800 nokta) ----
const YUZ = { x: -.62, y: 1.46, en: 1.24, boy: .96 };
function yuzResmi() {
  const W = 992, H = 768, [c, g] = tuval(W, H), R = zar(7); g.lineCap = 'round';
  // zemin: alın bağından çeneye gök mavisi, kenarları fırça iziyle biter
  const z = g.createLinearGradient(0, 0, 0, H); z.addColorStop(0, '#74b4ea'); z.addColorStop(.35, '#4c98dc'); z.addColorStop(1, '#4a94d6'); g.fillStyle = z;
  const bagAlti = (x) => 48 + 94 * Math.pow(Math.abs(x - 496) / 400, 2.4), yan = (y) => y < 330 ? 352 + 46 * Math.sin((y - 60) / 270 * 1.571) : 398 * Math.pow(Math.max(0, 1 - Math.pow((y - 330) / 424, 2.3)), .55);
  g.beginPath(); for (let x = 150; x <= 842; x += 12) g.lineTo(x, bagAlti(x)); for (let y = 130; y <= 752; y += 8) g.lineTo(496 + yan(y), y); for (let y = 752; y >= 130; y -= 8) g.lineTo(496 - yan(y), y); g.closePath(); g.fill();
  g.strokeStyle = '#4c97da'; for (let i = 0; i < 520; i++) { const y = 150 + R() * 590, k = R() < .5 ? -1 : 1, x = 496 + k * (yan(y) + (R() * R() * 24 - 10)); g.globalAlpha = .2 + R() * .4; g.lineWidth = 9 + R() * 16; g.beginPath(); g.moveTo(x - k * 50, y - 16 + R() * 32); g.lineTo(x, y); g.stroke(); } g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-atop'; for (let i = 0; i < 420; i++) { const x = R() * W, y = R() * H, a = R() * .5 - .25 + (x - 496) * .0012, l = 40 + R() * 110; g.strokeStyle = R() < .55 ? `rgba(196,228,250,${.03 + R() * .09})` : `rgba(22,66,124,${.03 + R() * .09})`; g.lineWidth = 3 + R() * 10; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l / 2, y + a * l - 5, x + l, y + a * l * 2); g.stroke(); }
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = '#eef0ec'; g.beginPath(); g.arc(322, 384, 164, -.98, .62, true); g.arc(357, 368, 133, .62, -.98, false); g.closePath(); g.fill();   // sol gözü saran ay
  yildiz(g, 510, 170, 82, .06);
  g.save(); g.translate(512, 622); g.scale(.95, .77); g.translate(-448, -890);   // ağzı kapatan el
  const el = g.createLinearGradient(150, 780, 640, 1050); el.addColorStop(0, '#cf3f30'); el.addColorStop(.55, '#c2352c'); el.addColorStop(1, '#a42626'); g.fillStyle = el;
  g.beginPath(); g.moveTo(252, 784); g.bezierCurveTo(300, 752, 350, 716, 402, 717); g.lineTo(470, 718); g.bezierCurveTo(508, 716, 506, 744, 478, 758); g.bezierCurveTo(446, 776, 410, 776, 384, 782); g.lineTo(478, 791); g.lineTo(640, 792); g.lineTo(638, 850); g.lineTo(522, 864); g.lineTo(696, 846); g.lineTo(694, 912); g.lineTo(524, 934); g.lineTo(618, 940); g.lineTo(616, 996); g.lineTo(488, 1000); g.lineTo(560, 994); g.lineTo(558, 1050); g.bezierCurveTo(470, 1064, 330, 1048, 246, 1026); g.bezierCurveTo(170, 990, 150, 900, 151, 836); g.bezierCurveTo(154, 796, 200, 782, 252, 784); g.fill();
  g.strokeStyle = '#5fa6e0'; g.lineWidth = 11; for (const y of [[548, 861, 676, 848], [548, 931, 676, 916], [530, 999, 626, 996]]) { g.beginPath(); g.moveTo(y[0], y[1]); g.lineTo(y[2], y[3]); g.stroke(); }
  g.fillStyle = '#e8d8ce'; for (const [x, y, w, h] of [[636, 792, 48, 56], [692, 846, 46, 66], [614, 940, 50, 56], [557, 992, 46, 56]]) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + w * .4, y); g.bezierCurveTo(x + w * 1.2, y + h * .08, x + w * 1.2, y + h * .92, x + w * .4, y + h); g.lineTo(x, y + h); g.closePath(); g.fill(); }
  g.beginPath(); g.moveTo(410, 718); g.lineTo(478, 717); g.bezierCurveTo(504, 720, 500, 738, 476, 741); g.bezierCurveTo(448, 744, 422, 738, 410, 718); g.fill();
  g.fillStyle = '#edbf3e'; yildiz(g, 434, 910, 58, -Math.PI / 2); for (const [x, y, q, a] of [[530, 829, 19, -1.3], [577, 883, 19, -1.75], [568, 964, 18, -1.5], [525, 1017, 18, -1.3]]) yildiz(g, x, y, q, a); g.restore();
  return resim(c);
}

/** Heykelin malzemesinin boyalı bir eşi: taşın kabartısı, çatlağı ve gölgesi boyanın altından görünür, altın boyanmaz. */
export function yuzBoya(asil, { sisli, gurultu }) {
  const m = sisli(asil.clone()), once = m.onBeforeCompile, res = { value: yuzResmi() };
  m.onBeforeCompile = (p) => {
    once(p); p.uniforms.uBoya = res;
    p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vYer;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvYer=position;');
    p.fragmentShader = p.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vYer;uniform sampler2D uBoya;\n' + GOK + gurultu)
      .replace('#include <map_fragment>', `#include <map_fragment>
vec2 yu=(vYer.xy-vec2(${YUZ.x},${YUZ.y}))/vec2(${YUZ.en},${YUZ.boy});vec4 by=texture2D(uBoya,clamp(yu,0.,1.));vec3 orm=texture2D(aoMap,vMapUv).rgb;
float tl=dot(diffuseColor.rgb,vec3(.3,.55,.15)),kir=fbm(vYer.xy*34.+3.)*.6+fbm(vYer.xy*110.)*.4;
float tut=by.a*step(0.,yu.x)*step(yu.x,1.)*step(0.,yu.y)*step(yu.y,1.)*smoothstep(.02,.16,vYer.z)*(1.-smoothstep(.25,.6,orm.b));
tut=smoothstep(.28,.62,tut+(kir-.5)*1.1*step(.001,tut)*(1.-tut*.55));tut*=mix(1.,smoothstep(.34,.48,kir+tl*.35),.8)*(.66+.34*smoothstep(.34,.56,fbm(vYer.xy*6.+9.)));
vec3 bo=gokRenk(by.rgb)*clamp(.36+tl*3.1,.40,1.15)*mix(.38,1.,smoothstep(.25,.95,orm.r));diffuseColor.rgb=mix(diffuseColor.rgb,bo,tut*.94);`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=gokIsik(diffuseColor.rgb)*tut*.5;');
  };
  m.customProgramCacheKey = () => 'yuz-boyasi'; return m;
}
