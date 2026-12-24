// Ötüken - the in-game interface in the main menu's look (owner 2026-12-23, after the mock-up they picked): the crest with the
// resources and the age on top, the goal on the left, round buttons on the right, the shaded map bottom left,
// the medallion / the hanging banners in the middle and the octagon commands on the right.
// This file draws the frames, sizes the interface and paints the map's ground; ui.js owns every element and its click,
// the looks are hud4.css. Lengths are in --r (10 px on a 1080 line screen). It only reads the game.
import { assetUrls } from '../cdn.js';
import { LANG } from '../i18n.js';
import { PLAYER_COLORS } from '../data.js';
import { addFrames, arrow, frame, horns, poly, stepped } from './steppe.js';
import { loadBanner } from './banner.js';

export { frame };
export { GAME_RUNES } from './theme3.js';

addFrames({
  crest: (w, h, u) => `<path d="${arrow(w, h)}" fill="url(#h4gok)"/><rect x="${7 * u}" y="${h - 1.5 * u}" width="${Math.max(0, w - 14 * u)}" height="10" fill="url(#m4kilim)" opacity=".5"/><path d="${arrow(w, h, 1)}" fill="none" stroke="url(#m4gold)" stroke-width="${.32 * u}"/><path d="${arrow(w, h, .7 * u)}" fill="none" stroke="#c2934c" stroke-opacity=".45"/>`,
  map: (w, h, u) => `<path d="${stepped(w, h, 1.1 * u)}" fill="#0d1526"/><path d="${stepped(w, h, 1.1 * u, 1)}" fill="none" stroke="url(#m4gold)" stroke-width="${.34 * u}"/><rect x="${1.4 * u}" y="${1.4 * u}" width="${Math.max(0, w - 2.8 * u)}" height="${Math.max(0, h - 2.8 * u)}" fill="none" stroke="#c2934c" stroke-width="${.2 * u}"/>${horns(w / 2, 0, u / 11)}`,
});

// ---- the pictures the style sheet uses: each one is whole in itself, so a rebuilt button never loses its frame
const oct = (s, i, c) => poly([[c, i], [s - c, i], [s - i, c], [s - i, s - c], [s - c, s - i], [c, s - i], [i, s - c], [i, c]]);
const GOLD = '<linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3dca6"/><stop offset=".45" stop-color="#c2934c"/><stop offset="1" stop-color="#7d5a2a"/></linearGradient>';
const EMBER = '<linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd9a0"/><stop offset=".5" stop-color="#ff9a45"/><stop offset="1" stop-color="#d9601a"/></linearGradient>';
const BTN = '<linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#26324c"/><stop offset=".5" stop-color="#17203a"/><stop offset="1" stop-color="#0f1729"/></linearGradient>';
const LIT = '<radialGradient id="l" cx=".5" cy="1" r=".9"><stop offset="0" stop-color="#b4551a" stop-opacity=".9"/><stop offset=".6" stop-color="#5a2a18" stop-opacity=".55"/><stop offset="1" stop-color="#2a1a20" stop-opacity=".2"/></radialGradient>';
const PANE = '<linearGradient id="p" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#111a2d" stop-opacity=".95"/><stop offset="1" stop-color="#0a101d" stop-opacity=".94"/></linearGradient>';
const svg = (s, defs, body) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}"><defs>${defs}</defs>${body}</svg>`)}")`;
const PICS = {
  '--h4-oct': () => svg(120, GOLD, `<path d="${oct(120, 3, 36)}" fill="#0b1220" fill-opacity=".84" stroke="url(#g)" stroke-width="5"/>`),
  '--h4-oct-hot': () => svg(120, EMBER + LIT, `<path d="${oct(120, 3, 36)}" fill="#0b1220" fill-opacity=".9"/><path d="${oct(120, 3, 36)}" fill="url(#l)" stroke="url(#g)" stroke-width="6"/>`),
  '--h4-cmd': () => svg(188, GOLD + BTN, `<path d="${oct(188, 4, 45)}" fill="url(#b)" stroke="url(#g)" stroke-width="7"/>`),
  '--h4-cmd-hot': () => svg(188, EMBER + BTN + LIT, `<path d="${oct(188, 4, 45)}" fill="url(#b)"/><path d="${oct(188, 4, 45)}" fill="url(#l)" stroke="url(#g)" stroke-width="8"/>`),
  '--h4-chip': () => svg(180, GOLD, `<path d="${oct(180, 3, 40)}" fill="#0b1220" fill-opacity=".88" stroke="url(#g)" stroke-width="6"/>`),
  '--h4-chip-hot': () => svg(180, EMBER, `<path d="${oct(180, 3, 40)}" fill="#1c1a24" fill-opacity=".92" stroke="url(#g)" stroke-width="7"/>`),
  '--h4-pane': () => svg(300, GOLD + PANE, `<path d="${stepped(300, 300, 60)}" fill="url(#p)"/><path d="${stepped(300, 300, 60, 4)}" fill="none" stroke="url(#g)" stroke-width="8"/><path d="${stepped(300, 300, 60, 25)}" fill="none" stroke="#c2934c" stroke-opacity=".4" stroke-width="3"/>`),
  '--h4-medal': () => svg(200, GOLD + '<linearGradient id="k" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#24527e"/><stop offset=".55" stop-color="#163454"/><stop offset="1" stop-color="#0f2238"/></linearGradient>', `<circle cx="100" cy="100" r="96" fill="#0d1526" stroke="url(#g)" stroke-width="6"/><circle cx="100" cy="100" r="82" fill="url(#k)" stroke="#c2934c" stroke-width="2"/>${Array.from({ length: 24 }, (_, k) => `<path d="M100 7l3.500 8h-7z" fill="#d9b066" transform="rotate(${k * 15} 100 100)"/>`).join('')}`),
};
let inited = false;
export function initHud4() {
  if (inited) return; inited = true;
  const s = document.documentElement.style;
  for (const k in PICS) s.setProperty(k, PICS[k]());
  document.body.insertAdjacentHTML('beforeend', '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><linearGradient id="h4gok" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#24527e"/><stop offset=".55" stop-color="#163454"/><stop offset="1" stop-color="#0f2238"/></linearGradient></defs></svg>');
}

// ---- texts in Cormorant SC: its Turkish small "i" has no dot, a smaller capital İ stands in for it (steppe.js too)
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const caps = (t) => (LANG === 'tr' ? String(t ?? '').split('i').map(esc).join('<span class="h4-i">İ</span>') : esc(t));
export function putCaps(e, t) { if (e._caps === t) return false; e._caps = t; e.innerHTML = caps(t); return true; }

// ---- the painted resource icons of the crest (gold and boron have no painted picture: drawn here)
export const GOLD_ICO = '<svg class="gi" viewBox="0 0 100 100" aria-hidden="true"><path d="M8 78 20 54h32l12 24z" fill="#d9962b"/><path d="M20 54h32l-7-8H28z" fill="#ffe08a"/><path d="M42 84 54 58h30l12 26z" fill="#c27f1e"/><path d="M54 58h30l-7-9H61z" fill="#ffd566"/><path d="M27 52 38 28h30l12 24z" fill="#efb23c"/><path d="M38 28h30l-7-9H45z" fill="#fff0b8"/></svg>';
export const BOR_ICO = '<svg class="gi" viewBox="0 0 100 100" aria-hidden="true"><path d="M50 8 66 28v58H36V28z" fill="#8fd9ec"/><path d="M50 8 36 28v58h12z" fill="#d6f6ff"/><path d="M24 42 36 54v34H12V54z" fill="#5fb3cf"/><path d="M24 42 12 54v34h9z" fill="#aee8f6"/><path d="M78 36 91 50v38H66V50z" fill="#4c9dbd"/><path d="M78 36 66 50v38h9z" fill="#9be0f2"/></svg>';

// ---- the thin line under the age's name: it fills up on the way to the next age
export function setProg(btn, f) {
  const d = Math.max(0, Math.min(1, f)).toFixed(3);
  if (btn._arc && btn._dash !== d) { btn._dash = d; btn._arc.style.transform = `scaleX(${d})`; }
}
export const wolfUrl = () => assetUrls('brand/bozkurt.webp')[0];

// ---- the size of the interface. z: the zoom of the .hud (UI._applyUiZoom), p0: the automatic size, k: Arayüz Boyutu.
// It never grows past what fits: the map, the middle panel and the commands stand side by side on every window.
export function layoutHud(ui, p0, k, z, touch) {
  const W = innerWidth || 1920, H = innerHeight || 1080;
  const px = touch ? Math.max(4.6, Math.min(Math.max(10 * p0, Math.min(W / 140, H / 62)) * k, W / 124, H / 56)) : Math.max(5, Math.min(Math.max(10 * p0, 7.4) * k, W / 150, H / 80));
  const r = px / z, de = document.documentElement, s = ui.hudEl.style;
  de.style.setProperty('--h4px', px.toFixed(2) + 'px');   // (for the touch buttons outside the HUD)
  s.setProperty('--r', r.toFixed(3) + 'px'); s.setProperty('--r-px', r.toFixed(3));
  de.classList.toggle('h4-nar', W / px < 165);          // a narrow window: a smaller crest and map
  de.classList.toggle('h4-low', H / px < 78);           // a low one (phones)
  de.classList.toggle('h4-port', W / px < 118);         // a phone held upright: the goal and the buttons go under the crest, the selection above the map
  const q = Math.max(4.4, Math.min(W / 150, H / 104, 20)) / z;   // the pause menu follows the window, like the main menu
  for (const e of [ui.pauseEl, ui.tipEl]) { if (!e) continue; const v = e === ui.pauseEl ? q : r; e.style.setProperty('--r', v.toFixed(3) + 'px'); e.style.setProperty('--r-px', v.toFixed(3)); }
}

// ---- the army's banners: the painted banner with its cloth in the player's colour (one picture per colour)
const flags = new Map();
export function setFlag(ui, pid) {
  const col = PLAYER_COLORS[pid] ?? 0x3b7cff, put = (u) => ui.hudEl.style.setProperty('--h4-flag', `url("${new URL(u, document.baseURI).href}")`);
  if (ui._flagCol === col) return; ui._flagCol = col;
  put(assetUrls('icons/ui/banner.webp')[0]);
  if (!flags.has(col)) flags.set(col, loadBanner().then((img) => {
    const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height), p = d.data, R = col >> 16 & 255, G = col >> 8 & 255, B = col & 255;
    for (let i = 0; i < p.length; i += 4) {
      const r = p[i], gg = p[i + 1], b = p[i + 2];
      if (!(r > gg * 2.1 && r > b * 1.4)) continue;   // (the red cloth only: the gold rod and trim stay)
      const l = r / 255 * .82; p[i] = Math.min(255, R * l + gg * .5); p[i + 1] = Math.min(255, G * l + gg * .5); p[i + 2] = Math.min(255, B * l + gg * .5);
    }
    g.putImageData(d, 0, 0); return c.toDataURL();
  }));
  flags.get(col).then((u) => { if (ui._flagCol === col) put(u); }).catch(() => flags.delete(col));
}

// ---- the ground of the minimap: the match's own tiles and heights, lit from the north-west, with woods and shores.
// Painted once per match into an S x S canvas (its own small noise: the game's random numbers are never touched).
const hash = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
const noise = (x, y) => { const a = Math.floor(x), b = Math.floor(y); let u = x - a, v = y - b; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return (hash(a, b) * (1 - u) + hash(a + 1, b) * u) * (1 - v) + (hash(a, b + 1) * (1 - u) + hash(a + 1, b + 1) * u) * v; };
const fbm = (x, y) => noise(x, y) * .55 + noise(x * 2.1 + 7, y * 2.1 + 3) * .29 + noise(x * 4.3 + 1, y * 4.3 + 11) * .16;
const step = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
export function paintGround(map, cols, S) {
  const N = map.size, NN = N * N, T = map.tiles;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), im = g.createImageData(S, S), d = im.data;
  // how much of each ground there is around a tile (a small blur): shores and woods get round edges, not tile steps
  const soft = (test, passes = 1) => {
    let f = new Float32Array(NN); for (let i = 0; i < NN; i++) f[i] = test(T[i]) ? 1 : 0;
    for (let q = 0; q < passes; q++) {
      const o = new Float32Array(NN);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        let s = 0, w = 0;
        for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const X = x + a, Y = y + b; if (X < 0 || Y < 0 || X >= N || Y >= N) continue; const k = a && b ? 1 : a || b ? 2 : 4; s += f[Y * N + X] * k; w += k; }
        o[y * N + x] = s / w;
      }
      f = o;
    }
    return f;
  };
  const wat = soft((t) => t === 3 || t === 4), deep = soft((t) => t === 4, 5), rock = soft((t) => t === 5), sand = soft((t) => t === 2), dirt = soft((t) => t === 1), wood = soft((t) => t === 6);
  const at = (f, x, y) => {
    x = Math.min(N - 1.001, Math.max(0, x - .5)); y = Math.min(N - 1.001, Math.max(0, y - .5));
    const a = x | 0, b = y | 0, u = x - a, v = y - b, i = b * N + a;
    return (f[i] * (1 - u) + f[i + 1] * u) * (1 - v) + (f[i + N] * (1 - u) + f[i + N + 1] * u) * v;
  };
  // (owner 2026-12-24: "the map we talked about") the climate's grass is drawn towards dry steppe; snow and pale sand keep their colour
  const dry = (c, to, m) => { const s = (Math.max(...c) - Math.min(...c)) / Math.max(1, Math.max(...c)), t = m * step(.12, .4, s); return c.map((v, i) => v + (to[i] - v) * t); };
  cols = cols.slice(); cols[0] = dry(cols[0], [128, 118, 60], .72); cols[1] = [150, 92, 56]; cols[6] = dry(cols[6], [58, 74, 34], .7);
  const warm = step(.12, .4, (Math.max(...cols[0]) - Math.min(...cols[0])) / Math.max(...cols[0]));
  const hill = new Float32Array((S + 2) * (S + 2)); for (let j = 0; j < S + 2; j++) for (let i = 0; i < S + 2; i++) hill[j * (S + 2) + i] = noise(i * .022 + 60, j * .022 + 20) * 1.5 + noise(i * .055 + 9, j * .055 + 31) * .62 + noise(i * .13, j * .13 + 50) * .16;
  const grass = cols[0], sandC = cols[2], shal = cols[3], deepC = cols[4], woodC = cols[6];
  const k = N / S, E = Math.max(.7, k * 1.4);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const n0 = fbm(i * .055, j * .055), n1 = noise(i * .31 + 40, j * .31);
    const x = (i + .5) * k + (n1 - .5) * .7, y = (j + .5) * k + (noise(i * .31, j * .31 + 90) - .5) * .7;
    const W = at(wat, x, y), w = step(.44, .56, W);
    const sl = (map.heightAt(x + E, y) - map.heightAt(x - E, y) + map.heightAt(x, y + E) - map.heightAt(x, y - E)) / (2 * E);
    const R = at(rock, x, y), rg = step(.3, .75, R + (n1 - .5) * .25);
    // the ground: the climate's grass in patches, earth, sand, rock with light crests, darker soil under the woods
    const m = .86 + n0 * .3; let r = grass[0] * m, gg = grass[1] * m, b = grass[2] * m;
    const mix = (q, t) => { r += (q[0] - r) * t; gg += (q[1] - gg) * t; b += (q[2] - b) * t; };
    const q0 = (j + 1) * (S + 2) + i + 1, bump = (hill[q0 + 1] - hill[q0 - 1] + hill[q0 + S + 2] - hill[q0 - S - 2]) * 3.1;
    const n2 = fbm(i * .017 + 30, j * .017 + 70); mix([178, 112, 62], step(.47, .64, n2 + (n1 - .5) * .05) * .72 * warm); mix([196, 148, 86], step(.56, .74, n0) * .4 * warm);
    mix(cols[1], at(dirt, x, y) * .75);
    mix(sandC, Math.max(at(sand, x, y), step(.12, .44, W) * .55) * .85);
    mix(woodC, at(wood, x, y) * .75);
    mix([132, 122, 108], rg * .9); mix([226, 222, 214], rg * step(.58, .8, n0 + Math.max(0, -sl) * .12) * .7);
    let l = 1 + Math.max(-.5, Math.min(.42, sl * (rg > .4 ? .5 : .7) + bump * (rg > .4 ? 1.7 : .5 + .5 * warm))) + (hash(i, j) - .5) * .03 + (rg > .3 ? (n1 - .5) * .22 : 0);
    if (w > 0) {
      const t = step(.12, .95, at(deep, x, y) + (n1 - .5) * .08); l += (1 - l) * w;
      mix([shal[0] * .8 + (deepC[0] - shal[0] * .8) * t, shal[1] * .86 + (deepC[1] - shal[1] * .86) * t, shal[2] * .88 + (deepC[2] - shal[2] * .88) * t], w);
      if (W < .66) mix([214, 236, 232], (1 - Math.abs(W - .58) / .08) * .32 * (W > .5 ? 1 : 0));   // (a thin line of foam)
    }
    const ed = Math.min(i, j, S - 1 - i, S - 1 - j) / S, v = .3 + .7 * step(-.006, .062, ed + (n0 - .5) * .05);
    const o = (j * S + i) * 4; d[o] = 9 + (r * l - 9) * v; d[o + 1] = 14 + (gg * l - 14) * v; d[o + 2] = 26 + (b * l - 26) * v; d[o + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  // the woods: small round tree tops with a shadow
  const q = 1 / k, tops = [], dk = woodC.map((v) => Math.round(v * .62)), lt = woodC.map((v) => Math.round(Math.min(255, v * 1.45 + 12)));
  const per = q > 2.2 ? 2 : 1;
  for (let t = 0; t < NN; t++) if (T[t] === 6) for (let a = 0; a < per; a++) { const h1 = hash(t, a * 7 + 1); if (per === 1 && h1 < .3) continue; tops.push([((t % N) + hash(t, a * 7 + 2)) * q, ((t / N | 0) + hash(t, a * 7 + 3)) * q, 1.25 + h1 * 1.15]); }
  tops.sort((a, b) => a[1] - b[1]);
  const dots = (col, dx, dy, m) => { g.fillStyle = col; g.beginPath(); for (const [X, Y, z] of tops) { const R2 = z * m; g.moveTo(X + dx * z + R2, Y + dy * z); g.arc(X + dx * z, Y + dy * z, R2, 0, 6.3); } g.fill(); };
  dots('rgba(12,16,8,.42)', .5, .55, 1.05); dots(`rgb(${dk})`, 0, 0, 1); dots(`rgba(${lt},.6)`, -.28, -.32, .45);
  return c;
}
