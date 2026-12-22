// Ötüken - what stands behind the main menu: the evening steppe with the balbal (src/bozkir/, its files in assets/bozkir/).
// (owner 2026-12-22) It has its own small WebGL picture, over the game's canvas and under the interface. While it is up
// the game draws nothing (main.js), and it is thrown away whole - context, buffers, listeners - before a match is built,
// so a match pays nothing for it. A still picture of the same view stands there until the scene is ready, and stays
// if the scene cannot start. ?menu=3 keeps the menu before it (the titans' battle).
import { assetUrls, cdnFailed, fetchAsset } from '../cdn.js';

export const STEPPE = (() => {
  try { return window.OTUKEN_MENU === 'menu3' && !/[?&]menu=(3|eski)\b/.test(location.search); } catch { return false; }
})();
export const TIMES = ['aksam', 'gece', 'safak'];
const TIME_KEY = 'otuken.menuTime';
const FADE_MS = 700;

let time = 'aksam';
try { const t = localStorage.getItem(TIME_KEY); if (TIMES.includes(t)) time = t; } catch { /* no storage */ }
let moving = true, light = false;
let box = null, scene = null, stop = null, view = 'ana', readyFns = [];
const calm = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
const gameCanvas = () => document.getElementById('game');

export const backdropOn = () => !!box;
export const menuTime = () => time;
// the still picture (or the scene) is there: the loading screen may go
export function backdropReady() { return !box || box.dataset.ready ? Promise.resolve() : new Promise((r) => readyFns.push(r)); }
const isReady = () => { if (box) box.dataset.ready = '1'; const l = readyFns; readyFns = []; for (const f of l) f(); };

function still() {
  const el = box && box.querySelector('.bz-still'); if (!el) return;
  const urls = assetUrls('bozkir/' + time + '.webp'), img = new Image(), mine = box;
  img.onload = () => { if (box === mine) { el.style.backgroundImage = `url("${img.src}")`; isReady(); } };
  img.onerror = () => { if (urls.length > 1 && img.src !== new URL(urls[1], location.href).href) { cdnFailed(); img.src = urls[1]; } else isReady(); };
  img.src = urls[0];
}

// opts: the player's settings (menuSpin false = the still picture alone; quality 'low' = the light scene)
export function showBackdrop(opts = {}) {
  if (!STEPPE || box) return;
  moving = opts.menuSpin !== false && !calm(); light = opts.quality === 'low';
  box = document.createElement('div'); box.id = 'bozkir'; box.setAttribute('aria-hidden', 'true');
  box.innerHTML = '<div class="bz-still"></div><div class="bz-scene"></div><div class="bz-shade"></div>';
  const cv = gameCanvas();
  if (cv) { cv.after(box); cv.style.visibility = 'hidden'; } else document.body.prepend(box);
  still();
  if (moving) startScene();
}

function startScene() {
  const mine = box, ac = new AbortController(); stop = ac;
  // (after the menu itself is on screen: its buttons must not wait for the scene)
  setTimeout(() => {
    if (box !== mine) return;
    import('../bozkir/sahne.js').then((m) => m.sahneKur(mine.querySelector('.bz-scene'), {
      al: (p) => fetchAsset('bozkir/' + p, { signal: ac.signal }).then((r) => { if (!r.ok) throw new Error(p + ' ' + r.status); return r; }), vakit: time, hafif: light || undefined, sinyal: ac.signal,
    })).then((s) => {
      if (!s) return;
      if (box !== mine) { s.kapat(); return; }   // (a match began meanwhile)
      scene = s;
      if (view !== 'ana') s.bak(view, .1);
      mine.classList.add('live');
      setTimeout(() => { if (box === mine) mine.classList.add('done'); }, FADE_MS);
    }).catch((e) => { if (!ac.signal.aborted) console.warn('[menu scene] the still picture stays:', e); });
  }, 60);
}

export function hideBackdrop() {
  if (!box) return;
  const s = scene, b = box; scene = null; box = null; view = 'ana';
  try { stop?.abort(); } catch { /* ignore */ } stop = null;
  try { s?.kapat(); } catch (e) { console.warn('[menu scene]', e); }
  b.remove(); isReady();
  const cv = gameCanvas(); if (cv) cv.style.visibility = '';
}

// the setting changed while the menu is up
export function backdropMotion(on) {
  if (!box || on === moving) return;
  moving = on;
  if (on) { if (!calm()) startScene(); return; }
  try { stop?.abort(); } catch { /* ignore */ }
  const s = scene; scene = null; box.classList.remove('live', 'done'); still();
  setTimeout(() => { try { s?.kapat(); } catch { /* ignore */ } }, FADE_MS);
}

// the camera's place for a menu screen: ana, yeni, coklu, kayit, nasil, ayar, dost, yukle
export function lookAt(name, seconds = 1.8) { if (view === name) return; view = name; try { scene?.bak(name, seconds); } catch { /* ignore */ } }
export function glow(g = .5) { try { scene?.parlat(g); } catch { /* ignore */ } }
export function setMenuTime(t) {
  if (!TIMES.includes(t)) return;
  time = t; try { localStorage.setItem(TIME_KEY, t); } catch { /* no storage */ }
  if (scene) scene.vakit(t); else still();
}
