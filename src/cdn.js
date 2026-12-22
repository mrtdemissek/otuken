// Ötüken - where the browser gets the files under assets/ (models, sounds, the icon sprite).
// (2026-11-20: the host's free monthly bandwidth ran out; 2026-11-22, owner: "render.com'u mümkün olduğunca hafifletelim")
// On the live site they come from jsDelivr, which serves this public repository's files for free, from the edge, and
// lets browsers keep them for a year. They are pinned to one commit, the ASSET PIN, and not to the deployed commit, so a
// release that does not touch assets/ does not make every player download the models again (a URL with a commit SHA
// never changes). test/cdn-pin-test.mjs checks that every file under assets/ is byte-identical at the pin; when one
// changes: push it, move ASSET_PIN to that pushed commit, run the test (README: How the live site is served).
// The code itself (style.css, src/**) comes from jsDelivr at the deployed commit: index.html decides that.
// Local servers and ?cdn=0 load everything from the host; ?cdn=1 tries the CDN on a local server. A file the CDN
// cannot give is loaded from the host instead, and after a few CDN failures the rest of the page's assets come from
// the host directly (jsDelivr down: no waiting on it for every file).
export const ASSET_PIN = '7197c68ebcd2606b78ca6459ce7cc00cd2195c32';
const CDN_ASSETS = 'https://cdn.jsdelivr.net/gh/mrtdemissek/otuken@' + ASSET_PIN + '/assets/';
const HOST_ASSETS = './assets/';
const MAX_FAILS = 3;

export const USE_CDN = (() => {
  try {
    if (/[?&]cdn=0/.test(location.search)) return false;
    // (2026-12-13, this Turkish-myth copy) every asset always comes from the host: the copy is played from its owner's
    // own server / tunnel and changed many pictures and the icon sprite after ASSET_PIN, which jsDelivr would serve
    // in their old form. ?cdn=1 still tries the CDN.
    return /[?&]cdn=1/.test(location.search);
  } catch { return false; }
})();
let fails = 0;

// the URLs to try for assets/<rel>, in order: [CDN, host] or [host]
// files this copy added after ASSET_PIN (Turkish myth units, 2026-12-13): jsDelivr has none of them at the pin, and an
// <img> (src/icons.js) takes only the first URL, so they always come from the host
const HOST_ONLY = new Set(['icons/img/u-bozkurt.webp', 'icons/img/u-atliokcu.webp', 'icons/img/u-tepegoz.webp', 'icons/img/u-sahmaran.webp',
  'icons/img/u-yeniceri.webp', 'icons/img/u-atliyeniceri.webp', 'icons/img/u-karakam.webp', 'icons/img/u-baksi.webp',
  'icons/img/u-oduncu.webp', 'icons/img/u-madenci.webp',
  'textures/stylized/lava.jpg', 'textures/stylized/lava-emissive.jpg',
  // asked for by index.html / brand.css from the host already: the same address, or they would be downloaded twice
  'bozkir/aksam.webp', 'bozkir/gece.webp', 'bozkir/safak.webp', 'brand/bozkurt.webp']);   // (2026-12-16 specialist villagers)
export function assetUrls(rel) {
  return USE_CDN && fails < MAX_FAILS && !HOST_ONLY.has(rel) ? [CDN_ASSETS + rel, HOST_ASSETS + rel] : [HOST_ASSETS + rel];
}
// a CDN load failed (the caller then tries the host)
export function cdnFailed() { fails++; }
// an <img> takes one address only (ico(), the banner): when the CDN cannot give it, point it at this host's copy
if (USE_CDN && typeof document !== 'undefined') document.addEventListener('error', (e) => {
  const t = e.target;
  if (!t || t.tagName !== 'IMG' || !String(t.src).startsWith(CDN_ASSETS)) return;
  cdnFailed(); t.src = HOST_ASSETS + t.src.slice(CDN_ASSETS.length);
}, true);

// fetch() of assets/<rel>: the CDN first, then the host. `hostInit` (default: `init`) is used for the host request.
export async function fetchAsset(rel, init, hostInit = init) {
  const urls = assetUrls(rel);
  if (urls.length > 1) {
    try { const r = await fetch(urls[0], init); if (r.ok) return r; } catch { /* the host below */ }
    cdnFailed();
  }
  return fetch(urls[urls.length - 1], hostInit);
}
