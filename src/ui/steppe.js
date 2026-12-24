// Ötüken - the main menu on the evening steppe (owner 2026-12-22, after the stand-alone trial he liked): the wolf plate
// with the name and the play list on the left, the player and the round buttons top right, the hour of the day bottom
// right. Every button and panel is menu3.js's own element with its own click: this file only places and frames them.
// The scene behind is src/ui/backdrop.js; the looks are steppe.css. Lengths are in --r (10 px on a 1080 line screen).
import { assetUrls } from '../cdn.js';
import { LANG, tr } from '../i18n.js';
import { h, safe } from './menu-shared.js';
import { GAME_NAME, GAME_RUNES } from './theme3.js';
import { TIMES, glow, lookAt, menuTime, setMenuTime } from './backdrop.js';

const NS = 'http://www.w3.org/2000/svg';
const DEFS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true" id="m4-defs"><defs>
<linearGradient id="m4gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3dca6"/><stop offset=".45" stop-color="#c2934c"/><stop offset="1" stop-color="#7d5a2a"/></linearGradient>
<linearGradient id="m4ember" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd9a0"/><stop offset=".5" stop-color="#ff9a45"/><stop offset="1" stop-color="#d9601a"/></linearGradient>
<linearGradient id="m4btn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#26324c"/><stop offset=".5" stop-color="#17203a"/><stop offset="1" stop-color="#0f1729"/></linearGradient>
<radialGradient id="m4lit" cx=".5" cy="1" r=".75" gradientTransform="matrix(1 0 0 1.2 0 -.2)"><stop offset="0" stop-color="#b4551a" stop-opacity=".85"/><stop offset=".6" stop-color="#5a2a18" stop-opacity=".55"/><stop offset="1" stop-color="#2a1a20" stop-opacity=".2"/></radialGradient>
<linearGradient id="m4pane" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#111a2d" stop-opacity=".95"/><stop offset="1" stop-color="#0a101d" stop-opacity=".93"/></linearGradient>
<filter id="m4heat" x="-20%" y="-80%" width="140%" height="260%"><feGaussianBlur stdDeviation="7"/></filter>
<pattern id="m4kilim" width="24" height="10" patternUnits="userSpaceOnUse"><path d="M0 10 L6 4 L12 10 M12 10 L18 4 L24 10 M6 4 V1 M18 4 V1" fill="none" stroke="#c2934c" stroke-width="1.1"/></pattern></defs></svg>`;

// ---- the frames: an arrowhead button, a plate with stepped kilim corners, ram horns ----
export const poly = (a) => 'M' + a.map((p) => p.map((v) => v.toFixed(1)).join(' ')).join('L') + 'Z';
export const arrow = (w, hh, i = 0) => {
  const c = hh * .62, s = hh * .19, half = [[c * .98 + i * .3, i], [c * .70 + i * .3, s + i * .6], [c * .44 + i * .5, s + i * .6], [i * 1.5, hh / 2], [c * .44 + i * .5, hh - s - i * .6], [c * .70 + i * .3, hh - s - i * .6], [c * .98 + i * .3, hh - i]];
  return poly([...half, ...half.map(([x, y]) => [w - x, y]).reverse()]);
};
export const stepped = (w, hh, k, i = 0) => {
  const b = k / 2, q = i * .4, half = [[k + q, i], [k + q, b * .9 + q], [b + q, b * .9 + q], [b + q, k + q], [i, k + q]], left = [...half, ...half.map(([x, y]) => [x, hh - y]).reverse()];
  return poly([...left, ...left.map(([x, y]) => [w - x, y]).reverse()]);
};
export const horns = (x, y, o = 1, t = 1) => `<g transform="translate(${x} ${y}) scale(${o} ${o * t})" fill="none" stroke="url(#m4gold)" stroke-width="3" stroke-linejoin="miter"><path d="M0 15V-16M-4 -7H-13V-17H-31V4H-18V-6H-24M4 -7H13V-17H31V4H18V-6H24"/><path d="M0 -14L6 -21L0 -28L-6 -21Z" fill="#d9b066" stroke="none"/></g>`;
const FRAMES = {
  btn: (w, hh) => `<path class="m4-hot m4-halo" d="${arrow(w, hh)}" fill="#ff7a1e" opacity=".9" filter="url(#m4heat)"/><path d="${arrow(w, hh)}" fill="url(#m4btn)"/><path class="m4-hot" d="${arrow(w, hh)}" fill="url(#m4lit)"/><path d="${arrow(w, hh, 1)}" fill="none" stroke="url(#m4gold)" stroke-width="2"/><path d="${arrow(w, hh, 6)}" fill="none" stroke="#c2934c" stroke-opacity=".38"/><path class="m4-hot" d="${arrow(w, hh, 1)}" fill="none" stroke="url(#m4ember)" stroke-width="2.6"/>`,
  plate: (w, hh, u) => `<path d="${stepped(w, hh, 2.2 * u)}" fill="url(#m4pane)"/><path d="${stepped(w, hh, 2.2 * u, 1)}" fill="none" stroke="url(#m4gold)" stroke-width="2"/><path d="${stepped(w, hh, 2.2 * u, 7)}" fill="none" stroke="#c2934c" stroke-opacity=".45"/><path d="M${-1.2 * u} ${2.2 * u}H${1.1 * u}M${w - 1.1 * u} ${2.2 * u}H${w + 1.2 * u}M${-1.2 * u} ${hh - 2.2 * u}H${1.1 * u}M${w - 1.1 * u} ${hh - 2.2 * u}H${w + 1.2 * u}" stroke="#c2934c" stroke-width="1.6"/><rect x="${3.4 * u}" y="${hh - 2.05 * u}" width="${Math.max(0, w - 6.8 * u)}" height="10" fill="url(#m4kilim)" opacity=".55"/>${horns(w / 2, -.4 * u, u / 11)}${horns(w / 2, hh + .3 * u, u / 14, -1)}`,
  pane: (w, hh, u) => `<path d="${stepped(w, hh, 1.8 * u)}" fill="url(#m4pane)"/><path d="${stepped(w, hh, 1.8 * u, 1)}" fill="none" stroke="url(#m4gold)" stroke-width="1.8"/><path d="${stepped(w, hh, 1.8 * u, 8)}" fill="none" stroke="#c2934c" stroke-opacity=".3"/>${horns(w / 2, hh + .1 * u, u / 13, -1)}`,
  round: (w, hh) => `<path d="${poly([[w * .3, 1], [w * .7, 1], [w - 1, hh * .3], [w - 1, hh * .7], [w * .7, hh - 1], [w * .3, hh - 1], [1, hh * .7], [1, hh * .3]])}" fill="rgba(11,18,32,.82)" stroke="url(#m4gold)" stroke-width="1.6"/>`,
  player: (w, hh) => `<path d="${poly([[1, hh * .28], [hh * .28, 1], [w - hh * .5, 1], [w - 1, hh / 2], [w - hh * .5, hh - 1], [hh * .28, hh - 1], [1, hh * .72]])}" fill="rgba(11,18,32,.82)" stroke="url(#m4gold)" stroke-width="1.6"/>`,
};
// the in-game interface's own frames (hud4.js)
export const addFrames = (o) => { Object.assign(FRAMES, o); };
let seer = null;
const unit = (e) => parseFloat(getComputedStyle(e).getPropertyValue('--r-px')) || Math.max(6.4, Math.min(innerWidth / 192, innerHeight / 108, 20));
function draw(e) {
  const w = e.offsetWidth, hh = e.offsetHeight; if (!w || !hh) return;
  let s = e.querySelector(':scope > svg.m4-fr');
  if (!s) { s = document.createElementNS(NS, 'svg'); s.setAttribute('class', 'm4-fr'); s.setAttribute('aria-hidden', 'true'); e.prepend(s); }
  const sig = w + 'x' + hh; if (s.dataset.sig === sig) return;
  s.dataset.sig = sig; s.setAttribute('viewBox', `0 0 ${w} ${hh}`); s.innerHTML = FRAMES[e.dataset.fr](w, hh, unit(e));
}
export function frame(e, kind) {
  if (!document.getElementById('m4-defs')) document.body.insertAdjacentHTML('beforeend', DEFS);
  seer ||= new ResizeObserver((l) => { for (const { target: t } of l) { if (t.isConnected) draw(t); else seer.unobserve(t); } });
  e.dataset.fr = kind; e.classList.add('m4-framed'); seer.observe(e); return e;
}

// Cormorant SC draws the Turkish small "i" without its dot: a smaller capital İ stands in for it
const dotted = (e) => {
  if (LANG !== 'tr') return;
  const t = e.textContent; if (!t.includes('i')) return;
  e.setAttribute('aria-label', t); e.textContent = '';
  for (const part of t.split(/(i)/)) e.append(part === 'i' ? h('span', 'm4-i', 'İ') : document.createTextNode(part));
};

const ICON = {
  friends: '<circle cx="9" cy="8" r="3.4"/><path d="M2.5 20c.4-4 3-6.2 6.5-6.200s6.1 2.2 6.5 6.2"/><circle cx="17" cy="9.4" r="2.6"/><path d="M17.4 14.600c2.5.2 4 1.9 4.3 4.6"/>',
  chat: '<path d="M3.5 5h17v11.500H11L6.5 20v-3.500h-3z"/><path d="M7.5 9.200h9M7.5 12.400h6"/>',
  idea: '<path d="M12 3.200a6.2 6.2 0 0 0-3.4 11.400V17h6.800v-2.400A6.2 6.2 0 0 0 12 3.200zM9.4 20.400h5.2"/>',
  sound: '<path d="M4 9.500h3.600L12.5 5v14l-4.9-4.500H4z"/><path class="m4-wave" d="M15.8 9c1.5 1.7 1.5 4.3 0 6M18.3 6.600c2.9 3.1 2.9 7.7 0 10.8"/>',
};
const icon = (k) => `<svg class="m4-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${ICON[k]}</svg>`;
const CORNER = '<svg viewBox="0 0 190 190" fill="none" stroke="url(#m4gold)" stroke-width="1.8"><path d="M4 186V60H14V40H24V24H40V14H60V4H186"/><path d="M14 120V70H24V50H34V34H50V24H70V14H128" stroke-opacity=".5"/><path d="M186 0L190 4L186 8L182 4ZM0 186L4 182L8 186L4 190Z" fill="#c2934c" stroke="none"/><path d="M46 112V46H112M60 92V60H92V78H76" stroke-width="2.4"/><path d="M112 42L116 46L112 50L108 46ZM42 112L46 108L50 112L46 116Z" fill="#c2934c" stroke="none"/></svg>';
const CHAT_KEY = 'otuken.menuChat';

// the general volume: off and back to what it was
function soundButton(ui, round) {
  const vol = () => ui.settings?.vol || {}, off = () => !(vol().master > 0);
  let before = off() ? .8 : vol().master;
  const b = round(icon('sound'), tr('Sesi kapat'), () => {
    if (!off()) before = vol().master;
    ui.settings.vol.master = off() ? before : 0;
    safe(() => ui.app.audio?.setVolume('master', ui.settings.vol.master)); safe(() => ui._saveSettings()); paint();
  });
  const paint = () => { b.classList.toggle('m4-mute', off()); b.title = off() ? tr('Sesi aç') : tr('Sesi kapat'); b.setAttribute('aria-label', b.title); };
  paint(); b._paint = paint; return b;
}

// the top bar (it also rides on every other menu screen, UI._menuBox)
export function steppeBar({ ui, topbar, pCard, topActs, mailBtn, gearBtn, roundBtn, friendsFn, chatFn }) {
  topbar.classList.add('m4-bar');
  frame(pCard, 'player');
  const f = roundBtn(icon('friends'), tr('Arkadaşlar'), () => { lookAt('dost'); return friendsFn(); });
  const c = roundBtn(icon('chat'), tr('Genel Sohbet'), chatFn); c.classList.add('m4-chatbtn');
  const s = roundBtn(icon('idea'), tr('Öneri yaz'), () => ui._fbBox());
  const v = soundButton(ui, roundBtn);
  topActs.prepend(f, c); mailBtn.after(s, v); gearBtn.classList.add('m4-gear');
  for (const b of topActs.querySelectorAll('.m3-rbtn')) frame(b, 'round');
  topbar.append(pCard, topActs);
  return { sound: v };
}

export function steppeLayout({ ui, root, body, listEl, notes, foot, chatCol, addItem, click }) {
  root.classList.add('m4');
  const col = h('div', 'm4-col'), plate = h('div', 'm4-plate'), nav = h('nav', 'm4-nav'), hint = h('p', 'm4-hint');
  const wolf = document.createElement('img');
  wolf.className = 'm4-wolf'; wolf.alt = ''; wolf.draggable = false; wolf.src = assetUrls('brand/bozkurt.webp')[0];
  const name = h('h1', 'm4-name', GAME_NAME.charAt(0) + GAME_NAME.slice(1).toLocaleLowerCase('tr')), runes = h('div', 'm4-runes', GAME_RUNES); runes.setAttribute('aria-hidden', 'true');
  plate.append(wolf, name, runes); frame(plate, 'plate');
  addItem('', tr('Nasıl Oynanır'), tr('Komutlar, binalar ve zafer yolu'), () => { lookAt('nasil'); return ui._menuHowto(); }, 'm4-how');
  addItem('', tr('Ayarlar'), tr('Ses, görüntü ve kamera'), () => { lookAt('ayar'); return ui._menuSettings(); }, 'm4-set');
  // the order of the trial: go on, new game, multiplayer (and a cut match under it), saves, sandbox, how to, settings
  const q = (c) => listEl.querySelector('.' + c);
  for (const c of ['m3-item-resume', 'm3-it-cont', 'm3-item-new', 'm3-it-multi', 'm3-it-saves', 'm3-it-sandbox', 'm4-how', 'm4-set']) { const b = q(c); if (b) listEl.append(b); }
  for (const b of listEl.children) dotted(b.querySelector('.m3-item-title'));

  // one lit button at a time; its line of detail stands under the list
  let lit = null;
  const sub = (b) => (b && (b.querySelector('.m3-item-sub, .mm') || {}).textContent) || '';
  const say = () => { const t = lit && lit.isConnected ? sub(lit) : ''; if (hint.textContent !== t) hint.textContent = t; };
  const light = (b, look) => { if (!b || b.disabled) return; if (lit !== b) { lit?.classList.remove('m4-on'); lit = b; b.classList.add('m4-on'); if (look) glow(.55); } say(); };
  const first = () => [...listEl.children].find((b) => b.classList.contains('int-resume') && !b.disabled) || [...listEl.children].find((b) => !b.disabled);
  let touched = false;
  const dress = () => {
    for (const b of listEl.children) if (!b.dataset.fr) { b.classList.remove('m3-item', 'm3-item-new', 'mbtn', 'mitem', 'primary'); frame(b, 'btn'); }   // (the older menus' looks off)
    nav.classList.toggle('m4-many', listEl.childElementCount > 7);
    if (!touched || !lit || !lit.isConnected || lit.disabled) light(first());
    say();
  };
  const on = (e) => { const b = e.target.closest?.('.m4-nav button'); if (b) { touched = true; light(b, true); } };
  listEl.addEventListener('pointerover', on); listEl.addEventListener('focusin', on);
  listEl.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const l = [...listEl.children].filter((b) => !b.disabled), i = l.indexOf(document.activeElement); if (!l.length) return;
    e.preventDefault(); e.stopPropagation(); l[(i + (e.key === 'ArrowDown' ? 1 : -1) + l.length) % l.length].focus();
  });
  new MutationObserver(dress).observe(listEl, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['disabled'] });
  nav.setAttribute('aria-label', tr('Ana Menü')); nav.append(listEl); frame(nav, 'pane');
  col.append(plate, nav, hint); dress();

  // the hour of the day
  const hours = h('div', 'm4-hours'), names = { aksam: tr('Gün batımı'), gece: tr('Gece'), safak: tr('Şafak') };
  hours.setAttribute('role', 'group'); hours.setAttribute('aria-label', tr('Menünün vakti'));
  const mark = () => { for (const b of hours.children) { const y = b.dataset.t === menuTime(); b.classList.toggle('on', y); b.setAttribute('aria-pressed', String(y)); } };
  for (const t of TIMES) { const b = h('button', '', names[t]); b.type = 'button'; b.dataset.t = t; dotted(b); b.onclick = click(() => { setMenuTime(t); mark(); }); hours.append(b); }
  mark();
  const compass = h('div', 'm4-compass'); compass.setAttribute('aria-hidden', 'true');
  compass.innerHTML = `<svg viewBox="-85 -85 170 170"><g fill="none" stroke="url(#m4gold)" stroke-width="1.6"><circle r="56"/><circle r="48" stroke-opacity=".5"/>${[0, 90, 180, 270].map((a) => `<path d="M0 -52L8 -13L0 0L-8 -13Z" transform="rotate(${a})" fill="${a ? '#6b4d24' : '#e9c783'}"/><path d="M0 -34L5 -12L-5 -12Z" transform="rotate(${a + 45})" stroke-opacity=".7"/>`).join('')}<circle r="6" fill="#0b1220"/></g>${horns(0, -66, .55)}${horns(0, 66, .55, -1)}</svg>`;
  const low = h('div', 'm4-low'); low.append(hours, compass);
  const corners = h('div', 'm4-corners'); corners.setAttribute('aria-hidden', 'true'); corners.innerHTML = CORNER.repeat(3);

  // Genel Sohbet and Haftanın Oyuncuları wait behind the chat button
  chatCol.classList.add('m4-chat');
  const show = (y, keep) => { root.classList.toggle('m4-talk', y); if (keep) { try { sessionStorage.setItem(CHAT_KEY, y ? '1' : ''); } catch { /* ignore */ } lookAt(y ? 'dost' : 'ana'); } };
  let open = false; try { open = sessionStorage.getItem(CHAT_KEY) === '1'; } catch { /* ignore */ }
  show(open);
  const left = h('div', 'm4-notes'); left.append(...notes); if (notes.length) col.prepend(left);
  body.append(corners, col, chatCol, low, foot);
  return { toggleChat: () => show(!root.classList.contains('m4-talk'), true), openChat: () => show(true, true) };
}
