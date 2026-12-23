// Ötüken: war tactics (owner 2026-12-23 "orduya savaş taktikleri getirilmeli turan taktiği gibi"). Part of the
// deterministic simulation: no Math.random, no clock but game.time, only dmath.
//
// Two one-shot manoeuvres, run by the simulation until they end or the player gives another order:
//   turan  (Hilal): the centre baits the enemy, flees, the wings close the ring; pays only if the enemy followed
//   yarma  (Kama):  the melee units ride through the front line to the archers and engines behind it, tired afterwards
// Two ways of fighting that stay on until switched off:
//   kalkan (Kalkan Duvarı): slow, hits less hard, but arrows do little; stones and cannonballs hurt it more
//   vurkac (Vur-Kaç): shooters step back from foes that come close and shoot again; they shoot a little weaker
// State: u.tac ('kalkan' | 'vurkac'), u.tg (id of the running manoeuvre in game.tacs), u.tbT / u.tbK (attack bonus until
// / times), u.trT (fleeing on purpose until: hard to hit, fast), u.twT (tired until), u.tcd (next manoeuvre at)
import { UNITS } from '../data.js';
import { datan2, dhypot, sq } from './dmath.js';

export const TACTICS = {
  turan: {
    name: 'Turan', full: 'Turan Taktiği', icon: 'x-turan', min: 8, cd: 70, sight: 26, form: 'line',
    desc: 'Merkez düşmana saldırır, sonra kaçar gibi geri çekilir; iki kanat hilal gibi kapanır. Düşman peşinize düşerse 14 saniye %45 fazla hasar verirsiniz. Yerinden ayrılmayan (Mevzi Koru) düşmana işlemez. En az 8 asker ister.',
  },
  yarma: {
    name: 'Yarma', full: 'Kama Hücumu', icon: 'x-yarma', min: 5, cd: 50, sight: 24, form: 'wedge',
    desc: 'Yakın dövüşçüler kama düzeninde düşman hattını yarıp arkadaki okçulara ve kuşatma silahlarına ulaşır: 8 saniye %40 fazla hasar. Ardından 7 saniye yorulur, %20 fazla hasar alırlar. En az 5 asker ister.',
  },
  kalkan: {
    name: 'Kalkan Duvarı', full: 'Kalkan Duvarı', icon: 'x-kalkan', mode: true, form: 'box',
    desc: 'Piyade ve okçular sıkı düzene geçer: oklardan %40, yakın dövüşten %10 az hasar alırlar. Yarı yavaş yürür, %15 az hasar verir, taş ve gülleden %25 fazla hasar alırlar. Tekrar basınca bozulur.',
  },
  vurkac: {
    name: 'Vur-Kaç', full: 'Vur-Kaç', icon: 'x-vurkac', mode: true, form: 'line',
    desc: 'Okçular ve atlı okçular atıştan sonra yaklaşan düşmandan geri çekilip yeniden atar. Yavaş piyadeye karşı güçlü, hızlı süvariye karşı işe yaramaz. %15 az hasar verirler. Tekrar basınca kapanır.',
  },
};
const TURAN_K = 1.45, TURAN_S = 14, YARMA_K = 1.4, YARMA_S = 8, YARMA_TIRED = 7;
export const DIG_S = 3;   // a "Mevzi Koru" unit that has stood this long is dug in

const soldier = u => { const d = UNITS[u.type]; return !!d && d.cls !== 'civil' && d.atk > 0 && !u.naval; };
export function canTactic(u, k) {
  const d = UNITS[u.type]; if (!d || !soldier(u) || d.titan || d.life) return false;
  if (k === 'kalkan') return d.cls === 'infantry' || d.cls === 'ranged';
  if (k === 'vurkac') return d.range >= 3 && d.cls !== 'siege';
  return d.cls !== 'siege';
}

// ---------- damage and speed (called from Game._uAttack / _applyDamage / _speed / _wRange) ----------
export function atkK(g, u) {
  let k = 1;
  if (u.stance === 'defensive') k *= 0.9; else if (u.stance === 'hold' && u.dig >= DIG_S) k *= 1.1;
  if (u.tac === 'kalkan') k *= 0.85; else if (u.tac === 'vurkac') k *= 0.85;
  if (u.tbT > g.time) k *= u.tbK || 1;
  return k;
}
export function takeK(g, u, proj) {
  let k = 1;
  if (u.stance === 'defensive') k *= 0.94;
  else if (u.stance === 'hold' && u.dig >= DIG_S) k *= 0.7;
  if (u.tac === 'kalkan') k *= proj === 'arrow' || proj === 'bullet' ? 0.6 : proj === 'stone' || proj === 'cannonball' ? 1.25 : 0.9;
  if (u.trT > g.time) k *= 0.55;
  if (u.twT > g.time) k *= 1.2;
  return k;
}
export function speedK(g, u) {
  let k = 1;
  if (u.tac === 'kalkan') k *= 0.55;
  if (u.trT > g.time) k *= 1.3;
  return k;
}

// ---------- shooters that step back (Vur-Kaç) ----------
// true when the unit used this tick to walk away from a foe that came close (it is between two shots)
export function kite(g, u, o, dt) {
  const lord = !!UNITS[u.type].lord;   // Erlik Han backs off slowly, his face to the foe
  if (!(u.tac === 'vurkac' || lord) || !(u.cd > 0) || u.stance === 'hold') return false;
  const r = g._wRange(u), R = Math.max(2.2, r * (lord ? 0.65 : 0.5));
  if (!(g.time < (u.ktT || 0))) {   // (looks round three times a second)
    u.ktT = g.time + 0.3; u.kt = 0; let bd = R * R;
    g._near(u.x, u.z, R, e => {
      if (e.dead || e.naval || !g.isEnemy(u.owner, e.owner) || (UNITS[e.type].range > 0 && !lord) || !(UNITS[e.type].atk > 0)) return;
      const d = sq(e.x - u.x) + sq(e.z - u.z); if (d < bd || (d === bd && u.kt && e.id < u.kt)) { bd = d; u.kt = e.id; }
    });
  }
  const f = u.kt ? g.entities.get(u.kt) : null; if (!f || f.dead) return false;
  const dx = u.x - f.x, dz = u.z - f.z, L = dhypot(dx, dz); if (L >= R) return false;
  const s = g._speed(u) * dt * (UNITS[u.type].cls === 'cavalry' ? 0.68 : 0.92), ax = L > 0.01 ? dx / L : 1, az = L > 0.01 ? dz / L : 0;
  // straight away, else a little to either side
  for (const [c, n] of [[1, 0], [0.6, 0.8], [0.6, -0.8]]) {
    const nx = u.x + (ax * c - az * n) * s, nz = u.z + (az * c + ax * n) * s;
    if (nx < 1 || nz < 1 || nx > g.map.size - 1 || nz > g.map.size - 1 || !g._canStep(u.x, u.z, nx, nz, u.owner) || g.map.tiles[(nz | 0) * g.map.size + (nx | 0)] === 3) continue;
    u.x = nx; u.z = nz; u.rot = lord ? datan2(-ax, -az) : datan2(ax * c - az * n, az * c + ax * n); u.state = 'move'; u.anim = 'walk'; u.path = null; u.pk = null;
    if (o.auto) { o.ox = u.x; o.oz = u.z; }
    return true;
  }
  return false;
}

// ---------- the two manoeuvres ----------
const mid = us => { let x = 0, z = 0; for (const u of us) { x += u.x; z += u.z; } return { x: x / us.length, z: z / us.length }; };
// the enemy force nearest to (x, z) that the player can see: { x, z, n, list } or null
function foes(g, owner, x, z, R, r = 9) {
  let best = null, bd = R * R;
  g._near(x, z, R, e => {
    if (e.dead || e.naval || e.aboard || e.garrisoned || !g.isEnemy(owner, e.owner) || !soldier(e) || !g.isVisibleTo(owner, e.x, e.z)) return;
    const d = sq(e.x - x) + sq(e.z - z); if (d < bd || (d === bd && best && e.id < best.id)) { bd = d; best = e; }
  });
  if (!best) return null;
  const list = [];
  g._near(best.x, best.z, r, e => { if (!e.dead && !e.naval && !e.aboard && !e.garrisoned && g.isEnemy(owner, e.owner) && soldier(e) && sq(e.x - best.x) + sq(e.z - best.z) <= r * r) list.push(e); });
  list.sort((a, b) => a.id - b.id);
  const m = mid(list); return { x: m.x, z: m.z, n: list.length, list };
}
function order(g, u, o) { g._tacSet = true; g._setOrder(u, o, false); g._tacSet = false; }
function walk(g, T, us, x, z, more) {
  if (!us.length) return;
  for (const s of g._formation(us, x, z)) { const f = g._freeNear(s.x, s.z, s.u.owner); order(g, s.u, Object.assign({ type: 'move', x: f.x, z: f.z, ns: 1, tac: T.id }, more)); }
}
function strike(g, T, us, x, z) {
  for (const s of g._formation(us, x, z)) { const f = g._freeNear(s.x, s.z, s.u.owner); order(g, s.u, { type: 'move', x: f.x, z: f.z, am: 1, tac: T.id }); }
}
const say = (g, owner, text, type) => { if (owner === g.me) g.events.emit('notify', { text: g._tr(text), type: type || 'info' }); };

// can this selection start tactic k now: { ok, reason?, left? (s of rest), on? (a mode that is on for all) }
export function tacticState(g, ids, k) {
  const T = TACTICS[k]; if (!T) return { ok: false, reason: 'Bilinmeyen taktik' };
  const us = g._live(ids).filter(u => canTactic(u, k));
  if (!us.length) return { ok: false, reason: k === 'vurkac' ? 'Bunu yalnız okçular ve atlı okçular yapar' : k === 'kalkan' ? 'Bunu yalnız piyade ve okçular yapar' : 'Bu birlikler taktik uygulayamaz' };
  if (T.mode) return { ok: true, on: us.every(u => u.tac === k) };
  const rested = us.filter(u => !(u.tcd > g.time));
  if (rested.length < T.min) {
    if (us.length < T.min) return { ok: false, reason: k === 'turan' ? 'En az 8 asker gerekir' : 'En az 5 asker gerekir' };
    const l = us.map(u => Math.max(0, (u.tcd || 0) - g.time)).sort((a, b) => a - b); return { ok: false, reason: 'Askerler dinleniyor', left: Math.ceil(l[T.min - 1]) };
  }
  if (k === 'yarma' && rested.filter(u => !(UNITS[u.type].range > 0)).length < 3) return { ok: false, reason: 'En az 3 yakın dövüşçü gerekir' };
  if (g.isPeace()) return { ok: false, reason: 'Barış süresinde saldırılamaz' };
  const c = mid(rested); if (!foes(g, us[0].owner, c.x, c.z, T.sight)) return { ok: false, reason: 'Yakında görünen düşman ordusu yok' };
  return { ok: true };
}

export function cmdTactic(g, ids, k) {
  const T = TACTICS[k], st = tacticState(g, ids, k), all = g._live(ids).filter(u => canTactic(u, k));
  if (!st.ok) { if (all.length || g._live(ids).length) say(g, (all[0] || g._live(ids)[0]).owner, st.reason, 'warn'); return false; }
  if (T.mode) {
    for (const u of all) { if (st.on) { delete u.tac; u.form = undefined; } else { u.tac = k; u.form = T.form === 'line' ? undefined : T.form; } }
    g.events.emit('tactic', { k, on: !st.on, owner: all[0].owner, x: all[0].x, z: all[0].z });
    return true;
  }
  const us = all.filter(u => !(u.tcd > g.time)), owner = us[0].owner, c = mid(us), e = foes(g, owner, c.x, c.z, T.sight);
  if (!e) return false;
  let fx = e.x - c.x, fz = e.z - c.z; const L = dhypot(fx, fz) || 1; fx /= L; fz /= L;
  const M = { id: g.nextId++, k, owner, ph: 0, t: g.time, ex: e.x, ez: e.z, en: e.n, fx, fz, a: [], b: [], c: [] };
  for (const u of us) { delete u.tac; u.form = T.form === 'line' ? undefined : T.form; u.tcd = g.time + T.cd; }
  if (k === 'turan') {
    // the bait in the middle (the slower two fifths), the fast ones on the wings, left and right by where they stand
    const lat = u => (u.x - c.x) * fz - (u.z - c.z) * fx;
    const bySpeed = us.slice().sort((p, q) => UNITS[p.type].speed - UNITS[q.type].speed || (UNITS[q.type].range > 0) - (UNITS[p.type].range > 0) || p.id - q.id);
    const nb = Math.max(3, Math.round(us.length * 0.4)), bait = bySpeed.slice(0, nb), wing = bySpeed.slice(nb).sort((p, q) => lat(p) - lat(q) || p.id - q.id), h = wing.length >> 1;
    M.a = bait.map(u => u.id); M.b = wing.slice(0, h).map(u => u.id); M.c = wing.slice(h).map(u => u.id);
    // the place of the trap: on our side of the enemy, never behind where we stand by more than a few tiles
    const back = Math.min(9, Math.max(6, L - 2)); M.tx = e.x - fx * back; M.tz = e.z - fz * back;
    for (const u of us) u.tg = M.id;
    walk(g, M, bait, M.tx, M.tz, { wait: 1 });
    walk(g, M, wing.slice(0, h), M.tx - fz * 8, M.tz + fx * 8, { wait: 1 });
    walk(g, M, wing.slice(h), M.tx + fz * 8, M.tz - fx * 8, { wait: 1 });
  } else {
    const mel = us.filter(u => !(UNITS[u.type].range > 0)), far = us.filter(u => UNITS[u.type].range > 0);
    M.a = mel.map(u => u.id); M.b = far.map(u => u.id);
    for (const u of us) u.tg = M.id;
    // through the line to what stands behind it: the middle of the shooters and engines, else of the whole force
    const soft = e.list.filter(x => UNITS[x.type].range > 0), s = soft.length ? mid(soft) : { x: e.x, z: e.z };
    M.tx = s.x; M.tz = s.z; for (const u of mel) u.trT = g.time + 6;
    walk(g, M, mel, s.x, s.z, { rush: 1 }); strike(g, M, far, e.x, e.z);
  }
  g.tacs.push(M);
  g.events.emit('tactic', { k, on: true, owner, x: c.x, z: c.z });
  return true;
}

function end(g, M) {
  for (const id of [...M.a, ...M.b, ...M.c]) { const u = g.entities.get(id); if (u && u.tg === M.id) { delete u.tg; if (u.order && u.order.tac === M.id) { delete u.order.tac; delete u.order.ns; delete u.order.wait; if (u.order.type === 'move' && !u.order.am) g._next(u); } } }
  const i = g.tacs.indexOf(M); if (i >= 0) g.tacs.splice(i, 1);
}
// four times a second (Game.update)
export function tickTactics(g) {
  for (const M of g.tacs.slice()) {
    const live = l => l.map(id => g.entities.get(id)).filter(u => u && !u.dead && !u.aboard && !u.garrisoned && u.tg === M.id);
    const A = live(M.a), B = live(M.b), C = live(M.c), all = A.concat(B, C), el = g.time - M.t;
    const next = p => { M.ph = p; M.t = g.time; };
    if (!A.length || !all.length || !g.players[M.owner] || g.players[M.owner].defeated) { end(g, M); continue; }
    if (M.k === 'yarma') {
      if (M.ph === 0) {
        const there = A.filter(u => sq(u.x - M.tx) + sq(u.z - M.tz) < 9).length;
        if (there * 2 < A.length && el < 6) continue;
        // among them: everyone takes the nearest shooter / engine, then whoever is nearest
        next(1);
        const m = mid(A), e = foes(g, M.owner, m.x, m.z, 16, 10); if (!e) { end(g, M); continue; }
        const soft = e.list.filter(x => UNITS[x.type].range > 0);
        for (const u of A) {
          let b = null, bd = 1e9; for (const x of (soft.length ? soft : e.list)) { const d = sq(x.x - u.x) + sq(x.z - u.z); if (d < bd) { bd = d; b = x; } }
          u.tbT = g.time + YARMA_S; u.tbK = YARMA_K; u.twT = 0; u.trT = 0;
          order(g, u, { type: 'attack', targetId: b.id, tac: M.id });
        }
        g.events.emit('tactic', { k: 'yarma', hit: true, owner: M.owner, x: m.x, z: m.z });
      } else if (el >= YARMA_S) { for (const u of A) u.twT = g.time + YARMA_TIRED; end(g, M); }
      continue;
    }
    // turan
    const hitNow = l => l.some(u => g.time - (u.hitT || -99) < 0.6);
    if (M.ph === 0) {
      // the wings take their places; the bait goes in when they are there (or the enemy came by itself)
      const w = B.concat(C), ready = w.filter(u => u.order && u.order.wait && sq(u.x - u.order.x) + sq(u.z - u.order.z) < 6).length;
      if (hitNow(all)) { next(1); M.hit = 1; strike(g, M, A, M.ex, M.ez); continue; }
      if (ready < w.length * 0.8 && el < 9) continue;
      const e = foes(g, M.owner, M.tx, M.tz, 26); if (!e) { end(g, M); continue; }
      M.ex = e.x; M.ez = e.z; M.en = Math.max(M.en, e.n); next(1); strike(g, M, A, e.x, e.z);
    } else if (M.ph === 1) {
      if (!M.hit && hitNow(A)) { M.hit = 1; M.t = g.time; continue; }
      if (M.hit ? el < 1.6 : el < 10) continue;
      if (!M.hit && !A.some(u => u.order && u.order.type === 'attack')) { say(g, M.owner, 'Turan bozuldu: düşman yeme gelmedi', 'warn'); strike(g, M, all, M.ex, M.ez); end(g, M); continue; }
      next(2); for (const u of A) u.trT = g.time + 5;
      walk(g, M, A, M.tx - M.fx * 5, M.tz - M.fz * 5, { wait: 1 });
      g.events.emit('tactic', { k: 'turan', flee: true, owner: M.owner, x: M.tx, z: M.tz });
    } else if (M.ph === 2) {
      const home = A.filter(u => u.order && u.order.wait && sq(u.x - u.order.x) + sq(u.z - u.order.z) < 6).length;
      let inn = 0; g._near(M.tx, M.tz, 8, e => { if (!e.dead && !e.naval && g.isEnemy(M.owner, e.owner) && soldier(e) && sq(e.x - M.tx) + sq(e.z - M.tz) < 64) inn++; });
      const caught = inn >= Math.max(3, Math.min(M.en, 40) * 0.4);
      if (!(caught && (home * 2 >= A.length || el > 2)) && el < 5.5) continue;
      next(3); for (const u of all) u.trT = 0;
      const e = foes(g, M.owner, M.tx, M.tz, 20);
      if (caught) { for (const u of all) { u.tbT = g.time + TURAN_S; u.tbK = TURAN_K; } say(g, M.owner, 'Hilal kapandı! Düşman çemberde.', 'good'); }
      else say(g, M.owner, 'Turan tutmadı: düşman peşinizden gelmedi', 'warn');
      if (e) strike(g, M, all, e.x, e.z);
      g.events.emit('tactic', { k: 'turan', hit: caught, owner: M.owner, x: M.tx, z: M.tz });
      end(g, M);
    }
  }
}
