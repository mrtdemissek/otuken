// Ötüken - Main Menu v3 draft (?menu3), after the owner's mockup (2026-11-27): a top bar (logo left, a few tabs in a
// framed group, round icon buttons right), a left column (player card on a red banner, Duyurular, the big gold
// "Yeni Oyun", the play list as framed cards), the live village in the middle ringed by a dark forest vignette, the
// Genel Sohbet on the right and a slim tip bar at the bottom. Off without ?menu3; reuses newsBox / gchatPanel.
import { levelOf } from '../rank.js';
import { avatarEl, tpText, loginScreen, googleBlock, rankBadge, placementBadge } from './cloud-ui.js';
import { BANNER_COLORS, getBanner, paintBanner, ornamentOf, ORNAMENT_IDS } from './banner.js';
import { interruptedEntry } from './notice-ui.js';
import { lastSaveText } from './mp-resume.js';
import { ico } from '../icons.js';
import { tr } from '../i18n.js';
import {
  MENU3, safe, h, htmlEl, ensureCss, clickOf, frameDemoCamera, confirmLogout, buildMenuChat, warmMenuModules, SVG_TROPHY,
  SVG_USER, SVG_GEAR, SVG_LOGOUT,
  SVG_NEWS, SVG_BULB, SVG_BELL, SVG_MAIL, SVG_GITHUB,
} from './menu-shared.js';
import { withBusy } from './busy.js';
import { privacyLink } from './privacy-ui.js';

// (owner 2026-12-03) the donation page
import { assetUrls, cdnFailed } from '../cdn.js';
import { ITEM_ARTS, SVG_CHEV, SVG_PLANE } from './menu3-art.js';
import { GAME_NAME, GAME_RUNES } from './theme3.js';
import { ICONS as OTK_ICONS, STEPPE_ARTS } from './menu3-otuken.js';
import { STEPPE, lookAt } from './backdrop.js';
import { steppeBar, steppeLayout } from './steppe.js';
// (owner 2026-12-16: "ana menüyü ... ötükene özgü bir şekilde düzenleyelim ... genel hissiyatı ve kullanışlılığı bozma")
// Ötüken's own icons and steppe scenes on the play list and tiles; ?menu=eski: the old painted icons and castle scenes
const OTK_MENU = typeof location === 'undefined' || !/[?&]menu=eski\b/.test(location.search);

export { MENU3 };

// (owner 2026-12-04: "süper durdu") the menu's buttons and tiles carry painted low-poly pictures in the style of the in-game
// icons, assets/icons/ui/menu/<key>.webp (128 px); the CDN first, the host if that fails (see the error listener in menu3Main)
const menuPic = (key) => {
  if (OTK_MENU && OTK_ICONS[key]) return OTK_ICONS[key];
  const u = assetUrls('icons/ui/menu/' + key + '.webp');
  return `<img class="m3-pic" src="${u[0]}"${u.length > 1 ? ` data-host="${u[1]}"` : ''} alt="" draggable="false" decoding="async">`;
};

const CSS_ID = 'otuken-menu3-css';
const FONT_ID = 'otuken-menu3-font';
const TIP_KEY = 'otuken.m3TipClosed';

const tipClosed = () => { try { return sessionStorage.getItem(TIP_KEY) === '1'; } catch { return false; } };
const closeTip = () => { try { sessionStorage.setItem(TIP_KEY, '1'); } catch { /* ignore */ } };
let mailDotNow = null, mailListening = false;   // the envelope's unread dot of the menu on screen (menu3Main)
let rankAskAt = 0;   // the last time the player card asked the server for the rank
let bannerDrawNow = null, bannerListening = false;   // the same for the player card's banner (one listener per session)

export function menu3Main(ui, note) {
  if (!ui._signedIn()) { loginScreen(ui); if (note) ui._menuNote(note); return; }
  ensureCss(FONT_ID, 'https://fonts.googleapis.com/css2?family=Cormorant+SC:wght@500;600;700&family=Literata:wght@500;600;700;800&family=Mulish:wght@500;600;700;800&display=swap');
  ensureCss(CSS_ID, new URL('./menu3.css', import.meta.url).href);
  ensureCss('brand-css', new URL('./brand.css', import.meta.url).href);   // (the game's own look, src/ui/brand.css; index.html links it already)
  if (STEPPE) { ensureCss('steppe-css', new URL('./steppe.css', import.meta.url).href); lookAt('ana'); }   // (owner 2026-12-22: the menu on the evening steppe)
  frameDemoCamera(ui, { dist: 46, pitch: 1.0 });

  ui.menuEl.innerHTML = '';
  ui.menuEl.classList.remove('with-hud', 'm-left', 'm3-sub');

  const cloud = ui.app.cloud;
  const prof = safe(() => ui.app.getProfile(), null);
  const root = h('div', 'm3-root' + (STEPPE ? '' : OTK_MENU ? ' m3-otk m3-otk-lay' : ''));
  root.addEventListener('error', (ev) => {
    const t = ev.target;
    if (!t || t.tagName !== 'IMG' || !t.dataset || !t.dataset.host) return;
    const host = t.dataset.host; delete t.dataset.host; cdnFailed(); t.src = host;
  }, true);
  const click = (fn) => clickOf(ui, fn);

  // the forest-dark ring around the village (under the panels, over the scene)
  if (!STEPPE) root.append(h('div', 'm3-vignette'));   // (owner 2026-11-27: no drawn trees, castle or flowers behind the menu)

  // ==================== TOP BAR ====================
  const topbar = h('header', 'm3-topbar');

  const brand = h('div', 'm3-brand');
  // the logo: ram horn, the wolf emblem, the name (theme3.js GAME_NAME) over its Old Turkic letters, ram horn (brand.css)
  brand.innerHTML = '<span class="brand-horn"></span><span class="brand-emblem" aria-hidden="true"></span><span class="m3-brand-txt"><span class="m3-logo brand-name"></span>' +
    '<span class="brand-runes" aria-hidden="true"></span><span class="m3-tagline"></span></span><span class="brand-horn brand-horn-r"></span>';
  brand.querySelector('.m3-logo').textContent = GAME_NAME;
  brand.querySelector('.brand-runes').textContent = GAME_RUNES;
  brand.querySelector('.m3-tagline').textContent = tr('Çağları aş · Uygarlığını kur');

  // (owner 2026-12-04: "ortada logo olacak, üst ortadaki menüleri oradan alalım, kutucuklara koyalım") Arkadaşlar /
  // Güncellemeler / Nasıl Oynanır are a row of tiles under the play list now; the top bar keeps profile, logo and actions
  const tabs = h('nav', 'm3-tiles');
  tabs.setAttribute('aria-label', tr('Ana Menü'));
  const addTab = (iconHtml, label, fn, opts = {}) => {
    const b = h('button', 'm3-tile');
    b.type = 'button';
    b.innerHTML = `<span class="m3-tile-ico">${iconHtml}</span><span class="m3-tile-lbl"></span>`;
    b.querySelector('.m3-tile-lbl').textContent = label;
    if (opts.dot) b.append(h('span', 'm3-dot'));
    b.onclick = click(fn);
    return b;
  };
  const tabFriends = addTab(menuPic('friends'), tr('Arkadaşlar'), () => import('./friends-ui.js').then((m) => m.menuFriends(ui)));
  // (owner 2026-12-14: the Güncellemeler tile with the old change history taken out)
  const tabHow = addTab(menuPic('howto'), tr('Nasıl Oynanır'), () => ui._menuHowto());
  tabs.append(tabFriends, tabHow);
  // (owner 2026-12-04: "bana özel istatistikler butonu olmasın, panel yaptık zaten") no owner-only Statistics tile: /admin has them

  const topActs = h('div', 'm3-top-actions');
  const roundBtn = (iconHtml, title, fn) => {
    const b = h('button', 'm3-rbtn');
    b.type = 'button'; b.title = title; b.setAttribute('aria-label', title);
    b.innerHTML = iconHtml;
    b.onclick = click(fn);
    return b;
  };
  // private messages (owner 2026-12-04: "sağ üstteki ikonlara mesaj ikonu ekleyelim, oradan görebilsin mesajlarını"):
  // the envelope opens the messages window (dm-ui.js); its gold dot follows the unread count (otuken:dm-unread)
  const mailDot = h('span', 'm3-dot m3-rbtn-dot hidden');
  const mailBtn = roundBtn(SVG_MAIL, tr('Mesajlar'), () => import('./dm-ui.js').then((d) => d.openMessages(ui)).catch((e) => console.warn('[dm]', e)));
  mailBtn.append(mailDot);
  if (typeof window !== 'undefined') {
    // one listener for the whole session that updates the dot of the menu on screen (a listener per menu build kept
    // every old menu alive: review 2026-12-04)
    mailDotNow = mailDot;
    if (!mailListening) {
      mailListening = true;
      window.addEventListener('otuken:dm-unread', (e) => { if (mailDotNow && mailDotNow.isConnected) mailDotNow.classList.toggle('hidden', !((e && e.detail && e.detail.n) > 0)); });
    }
    if (cloud && cloud.loggedIn) import('./dm-ui.js').then((d) => { mailDot.classList.toggle('hidden', !(d.dmUnread() > 0)); d.refreshDmUnread(ui); }).catch(() => {});
  }
  // (owner 2026-12-14: "... duyurular kısmı benim için geçerli değil") no donation
  // link and no announcements bell in Ötüken's top bar
  const gearBtn = roundBtn(SVG_GEAR, tr('Ayarlar'), () => ui._menuSettings());
  topActs.append(mailBtn, gearBtn);   // (+ Profil before the gear and Çıkış after it, added with the player card below)

  // (the player card is built below and goes first: profile top-left, logo in the middle, actions top-right)

  // ==================== BODY ====================
  const body = h('div', 'm3-body');
  const leftCol = h('aside', 'm3-left-col');
  const leftInner = h('div', 'm3-left-inner');

  if (note) { const nEl = h('div', 'm3-note', String(note)); nEl.setAttribute('role', 'status'); leftInner.append(nEl); }
  if (cloud && cloud.loggedIn && cloud.status === 'expired') {
    const exp = h('div', 'm3-frame m3-expired');
    exp.append(h('div', 'mperr', tr('Oturumun sona erdi: aynı Google hesabıyla tekrar giriş yap.')), googleBlock(ui, { small: true }));
    leftInner.append(exp);
  }

  // 1) the player card, top-left in the bar (owner 2026-12-04): the red banner with the avatar hangs from the top edge,
  //    beside it name, Profil / Çıkış, rank and the TP bar
  const openProfile = click(() => import('./profile-ui.js').then((m) => m.openProfile(ui)));
  const pCard = h('div', 'm3-player m3-tprof');
  const pBanner = h('button', 'm3-pbanner');
  pBanner.type = 'button'; pBanner.title = tr('Profil'); pBanner.tabIndex = -1;   // (the whole card opens the profile, below)
  // (owner 2026-12-04: "ikonları ürettiğimiz gibi bir şey üretelim, oyuna uyumlu olsun") a painted low-poly banner, the
  // avatar sits in its gold ring; the CDN first, the host if that fails (src/cdn.js)
  const bUrls = assetUrls('icons/ui/banner.webp');
  const bImg = document.createElement('img');
  bImg.className = 'm3-pbanner-img'; bImg.alt = ''; bImg.draggable = false; bImg.decoding = 'sync';   // (no blank frame when the bar is rebuilt)
  if (bUrls.length > 1) bImg.dataset.host = bUrls[1];   // (root's error listener falls back to the host)
  bImg.src = bUrls[0];
  pBanner.append(bImg);
  const avRing = h('span', 'm3-avring');
  pBanner.append(avRing);
  // (owner 2026-12-04: "sancak dursun", its colour is the player's own: Profil Ayarları > Sancağın, src/ui/banner.js;
  //  the ring holds the avatar, the same picture as the profile: "sancak resmi ile avatar resmi aynı olsun")
  const drawBanner = () => {
    const cur = safe(() => ui.app.getProfile(), prof) || prof;
    const b = getBanner(cur && cur.uid);
    paintBanner(bImg, b.c);
    const col = BANNER_COLORS.find((x) => x.id === b.c) || BANNER_COLORS[0];
    pCard.style.setProperty('--bn', col.rgb);
    avRing.textContent = '';
    avRing.append(avatarEl(cur ? cur.avatar : null, cur ? cur.uid : '', 'm3-av'));
  };

  const pBody = h('div', 'm3-pbody');
  const pTop = h('div', 'm3-ptop');
  const pName = h('button', 'm3-pname', (prof && prof.name) || tr('Oyuncu'));
  pName.title = pName.textContent;
  pName.type = 'button'; pName.tabIndex = -1;
  // (owner 2026-12-04: "profil ve çıkış şeylerini en sağa, ayarlar ikonlarının olduğu kısma ikon olarak koy")
  const profBtn = roundBtn(SVG_USER, tr('Profil'), () => import('./profile-ui.js').then((m) => m.openProfile(ui)));
  const outBtn = roundBtn(SVG_LOGOUT, tr('Çıkış'), () => confirmLogout(ui));
  if (!cloud || !cloud.loggedIn) outBtn.disabled = true;
  topActs.insertBefore(profBtn, gearBtn);
  topActs.append(outBtn);
  pTop.append(pName);
  const pRank = h('div', 'm3-prank');
  const tpBar = h('div', 'm3-tpbar'); const tpFill = document.createElement('i'); tpBar.append(tpFill);
  const tpRow = h('div', 'm3-tprow');
  const lvCircle = h('span', 'm3-lvcircle'); const tpNums = h('span', 'm3-tpnums');
  tpRow.append(lvCircle, tpNums);
  pBody.append(pTop, pRank, tpBar, tpRow);
  // (owner 2026-12-04) the level as a wax seal in the banner's colour at the card's right end
  const pSeal = h('span', 'm3-pseal'); pSeal.setAttribute('aria-hidden', 'true');
  pCard.append(pBanner, pBody, pSeal);
  pCard.classList.add('m3-pcard');
  drawBanner();
  bannerDrawNow = () => { if (pCard.isConnected) drawBanner(); };
  if (!bannerListening) { bannerListening = true; addEventListener('otuken-banner', () => { if (bannerDrawNow) bannerDrawNow(); }); }
  // (owner 2026-12-04: "kullanıcı profil kısmından tıkladığında da gidebilsin profiline") the whole block - banner, name, rank, TP bar - opens the profile
  pCard.title = tr('Profil'); pCard.setAttribute('role', 'button'); pCard.tabIndex = 0; pCard.onclick = openProfile;
  pCard.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openProfile(); } };
  const drawPlayer = () => {
    const cur = safe(() => ui.app.getProfile(), prof);
    if (cur && cur.name) { pName.textContent = cur.name; pName.title = cur.name; }
    const tpVal = cloud && cloud.loggedIn && cloud.tp ? cloud.tp.tp : 0;
    const L = levelOf(tpVal);
    pRank.textContent = tr('Seviye {0} · {1}', L.level, L.rank);
    lvCircle.textContent = String(L.level);
    pSeal.textContent = String(L.level);
    // the card is dressed by the level rank (bronze, silver, gold, imperial edges) and shows the skill rank beside the name
    pCard.dataset.orn = ORNAMENT_IDS[ornamentOf(L.level)];
    for (const o of pTop.querySelectorAll('.m3-ptier')) o.remove();
    const rk = cloud && cloud.loggedIn ? cloud.rank : null;
    if (rk && rk.placed) { const tb = rankBadge(rk.tier, 'm3-ptier'); if (tb) pTop.append(tb); }
    else if (rk) pTop.append(placementBadge(rk.mp, rk.mpNeed, 'm3-ptier'));   // (no tier yet: "Yerleştirme 3/10", a goal instead of a blank)
    // (owner 2026-12-04: "buradaki rank yazısı nerede") the rank only rides on a fresh ticket; a game opened again reuses the
    // stored ticket, so ask the server once (at most every 60 s after a failure). myRank() emits, which redraws this card.
    else if (cloud && cloud.loggedIn && typeof cloud.myRank === 'function' && Date.now() - rankAskAt > 60000) {
      rankAskAt = Date.now();
      safe(() => cloud.myRank().catch((e) => console.warn('[rank]', e && e.message)));
    }
    tpFill.style.width = Math.round(L.frac * 100) + '%';
    // (owner 2026-12-04: "şu alt kısmı toparla, bir karışıklık var") one reading: what you have / what the next level needs
    tpNums.textContent = '';
    const loc = (n) => (n | 0).toLocaleString(document.documentElement.lang || undefined);
    tpNums.append(h('b', 'm3-tpcur', loc(L.tp)), document.createTextNode(' / ' + tpText(L.next)));
    tpNums.title = tr('Seviye {0} için {1} TP kaldı', L.level + 1, Math.max(0, L.next - L.tp));
  };
  drawPlayer();
  if (cloud && typeof cloud.onChange === 'function') {
    const off = cloud.onChange(() => { if (!topbar.isConnected) { off(); return; } drawPlayer(); });   // (the bar also rides on the other menu screens)
  }
  let lay = null;   // (the steppe layout, built below)
  const bar = STEPPE ? steppeBar({ ui, topbar, pCard, topActs, mailBtn, gearBtn, roundBtn,
    friendsFn: () => import('./friends-ui.js').then((m) => m.menuFriends(ui)),
    chatFn: () => { if (lay && root.isConnected) lay.toggleChat(); else { ui._menuMain(); safe(() => ui._m4Chat?.()); } } }) : null;   // (on another menu screen: back to the main one, with the chat open)
  if (!STEPPE) topbar.append(pCard, brand, topActs);

  // (2) the Duyurular box was taken out, owner 2026-12-14)

  // 3) the play list, "Yeni Oyun" first (owner 2026-12-04: "diğerleriyle aynı olsun, ikon da onlarla aynı boyutta" - no big gold
  //    button any more, the same row as the others)
  const listEl = h('div', 'm3-list');
  const addItem = (iconHtml, title, sub, fn, cls = '', art = '') => {
    const b = h('button', 'm3-item' + (cls ? ' ' + cls : '') + (art ? ' m3-it-' + art : ''));
    b.type = 'button';
    const artSvg = OTK_MENU ? (STEPPE_ARTS[art] || '') : ITEM_ARTS[listEl.childElementCount % ITEM_ARTS.length];
    b.innerHTML = `<span class="m3-item-art" aria-hidden="true">${artSvg}</span><span class="m3-item-ico">${iconHtml}</span><span class="m3-item-txt"><b class="m3-item-title"></b><small class="m3-item-sub"></small></span><span class="m3-chev">${SVG_CHEV}</span>`;
    b.querySelector('.m3-item-title').textContent = title;
    b.querySelector('.m3-item-sub').textContent = sub || '';
    b.onclick = click(fn);
    listEl.append(b);
    return b;
  };
  addItem(menuPic('play'), tr('Yeni Oyun'), tr('Harita ve ayarlar'), () => { lookAt('yeni'); return ui._menuSetup(); }, 'm3-item-new');
  if (ui.game && !ui.game.over && !ui.app.demo && !ui.app.net) {
    addItem(ico('x-speed'), tr('Oyuna Dön'), tr('kaldığın yer'), () => { ui.showHUD(); ui.app.setPaused?.(false); }, 'm3-item-resume', 'resume');
  }
  const multiCard = addItem(menuPic('multi'), tr('Çok Oyunculu'), tr('Davet et, birlikte oyna'), () => { lookAt('coklu'); return ui._menuMulti(); }, '', 'multi');
  safe(() => interruptedEntry(ui, listEl, multiCard));
  addItem(menuPic('sandbox'), tr('Sandbox'), tr('Serbest kur'), () => { lookAt('yeni'); return ui._menuSetup(true); }, '', 'sandbox');
  // (opening the save freezes the page: the card shows its ring first, src/ui/busy.js)
  const contCard = addItem(menuPic('cont'), tr('Devam Et'), '…', () => withBusy(contCard, () => Promise.resolve(safe(() => ui.app.continueLast(), false)).then((ok) => {
    if (!ok && ui.app.lastLoadError && ui.mode === 'menu') ui._menuSaves(ui.app.lastLoadError);
  }).catch(() => {}), { paint: true }), '', 'cont');
  const savesCard = addItem(menuPic('saves'), tr('Kayıtlı Oyunlar'), '', () => { lookAt('kayit'); return ui._menuSaves(); }, '', 'saves');
  contCard.disabled = true;
  // (this PC's saves at once, the cloud's when they arrive: last = the list is complete. Until then no saves here
  //  is not yet "Kayıt yok": the sign stays "…")
  const fillSaves = (l, last) => {
    if (!listEl.isConnected) return;
    const n = (l && l.length) | 0;
    const ss = savesCard.querySelector('.m3-item-sub'); if (ss) ss.textContent = n ? n + tr(' kayıt') : last ? tr('Kayıt yok') : '';
  };
  // (the newest save of both kinds: a multiplayer match opens its room)
  if (ui.app.watchLast) safe(() => ui.app.watchLast((s, last) => {
    if (!listEl.isConnected) return;
    contCard.disabled = !s;
    const cs = contCard.querySelector('.m3-item-sub'); if (cs) cs.textContent = s ? lastSaveText(s) : last ? tr('Kayıt yok') : '…';
  }));
  if (ui.app.watchSaves) safe(() => ui.app.watchSaves(fillSaves));
  else Promise.resolve(safe(() => ui.app.listSaves(), [])).then((l) => fillSaves(l, true), () => fillSaves([], true));
  leftInner.append(listEl, tabs);
  leftCol.append(leftInner);
  // the bottom-left corner: the privacy link only (the old GitHub link taken out, owner 2026-12-14)
  const links = h('div', 'm3-flinks');
  links.append(privacyLink(ui, 'm3-flink m3-priv'));
  const foot = h('div', 'm3-foot');
  foot.append(links);
  leftCol.append(foot);

  // the middle: the live village and the tip bar at the bottom
  const stage = h('div', 'm3-stage');
  if (!tipClosed()) {
    const tip = h('div', 'm3-tip m3-frame');
    const tipBody = htmlEl('button', 'm3-tip-body',
      `<span class="m3-tip-ico" aria-hidden="true">${SVG_BULB}</span>` +
      `<span class="m3-tip-txt">${tr('<b>Önerin mi var?</b> <b>Buraya tıkla ve yaz</b> ya da sohbete <b class="cmention">@claude</b> ile yaz. Mesajın, oyunu açan bilgisayara kaydedilir; Claude bir sonraki çalışmada okuyup değerlendirir.')}</span>`);
    tipBody.type = 'button';
    tipBody.onclick = click(() => ui._fbBox());
    const tipX = htmlEl('button', 'm3-tip-x', '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3l10 10M13 3 3 13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>');
    tipX.type = 'button'; tipX.title = tr('Kapat'); tipX.setAttribute('aria-label', tr('Kapat'));
    tipX.onclick = (ev) => { ev.stopPropagation(); safe(() => ui._click()); closeTip(); tip.remove(); };
    tip.append(tipBody, tipX);
    stage.append(tip);
  }

  // the right: Genel Sohbet
  const chatCol = h('div', 'm3-chat-col');
  safe(() => {
    const gc = buildMenuChat(ui, { cls: 'm3-chat', titleWrapCls: 'm3-chat-titlewrap', icoCls: 'm3-card-ico', rulesIcoCls: 'm3-rules-ico', sendIcoCls: 'm3-send-ico', iconOnlySend: true });
    if (!gc) return;
    gc.classList.add('m3-frame');
    const plane = gc.querySelector('.m3-send-ico'); if (plane) plane.innerHTML = SVG_PLANE;
    chatCol.append(gc);
    // (owner 2026-12-02: "bitişik olmasın, biraz ayrı olsun") Haftanın Oyuncuları as its own card under the chat
    const ws = gc.querySelector('.gc-wsec');
    if (ws) {
      gc.classList.remove('gc-split');
      const wc = h('aside', 'gchat panel m3-chat m3-wcard m3-frame');
      const wt = ws.querySelector('.gc-wtitle');
      if (wt) wt.prepend(htmlEl('span', 'm3-card-ico', SVG_TROPHY));
      wc.append(ws);
      chatCol.append(wc);
    }
  });

  if (STEPPE) {
    const notes = [...leftInner.children].filter((el) => el !== listEl && el !== tabs);   // (the session note / expired sign-in)
    lay = steppeLayout({ ui, root, body, listEl, notes, foot, chatCol, addItem, click });
    ui._m4Chat = lay.openChat;
  } else if (OTK_MENU) otkLayout({ body, leftInner, listEl, tabs, stage, chatCol, foot });
  else body.append(leftCol, stage, chatCol);
  root.append(topbar, body);
  ui.menuEl.append(root);
  ui._m3Top = topbar;   // (owner 2026-12-04: "üst bar kaybolmasın") UI._menuBox puts this same bar over every other menu screen
  ui._m3Redraw = () => { drawBanner(); drawPlayer(); bar?.sound._paint(); };   // (UI._menuBox: the avatar / name may have changed meanwhile)
  warmMenuModules(ui);   // (once, in idle time: the modules behind the first clicks)
}

// (owner 2026-12-16: "genel yerleşimini de biraz değiştir eskisinden biraz uzaklaşalım") Ötüken's own arrangement of the
// same pieces: the name as a great crest over the field (like the loading screen), the play list as a row of cards
// along the bottom with Yeni Oyun in the middle, Arkadaşlar / Nasıl Oynanır under it, Genel Sohbet on the left,
// Haftanın Oyuncuları and the tip on the right. Every button and panel is the same element with the same click.
// The player card and the round buttons stay in the top bar (it rides on every other menu screen too).
function otkLayout({ body, leftInner, listEl, tabs, stage, chatCol, foot }) {
  const crest = h('div', 'm3-crest');
  crest.innerHTML = '<span class="brand-emblem m3-crest-emb" aria-hidden="true"></span><span class="m3-crest-row"><span class="brand-horn" aria-hidden="true"></span>' +
    '<span class="brand-name m3-crest-name"></span><span class="brand-horn brand-horn-r" aria-hidden="true"></span></span>' +
    '<span class="brand-runes m3-crest-runes" aria-hidden="true"></span><span class="m3-crest-tag"></span>';
  crest.querySelector('.m3-crest-name').textContent = GAME_NAME;
  crest.querySelector('.m3-crest-runes').textContent = GAME_RUNES;
  crest.querySelector('.m3-crest-tag').textContent = tr('Çağları aş · Uygarlığını kur');
  const side = h('aside', 'm3-side-col');
  const wcard = chatCol.querySelector('.m3-wcard'); if (wcard) side.append(wcard);
  const tip = stage.querySelector('.m3-tip'); if (tip) side.append(tip);
  side.append(foot);
  const notes = [...leftInner.children].filter((el) => el !== listEl && el !== tabs);   // (the session note / expired sign-in)
  const play = h('div', 'm3-playrow');
  play.append(...notes, listEl, tabs);
  stage.textContent = '';
  stage.append(crest, play);
  body.append(chatCol, stage, side);
}

export default { MENU3, menu3Main };
