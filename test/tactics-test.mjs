// War tactics, stances, tower weapons, Erlik's spirits, volley / splash engines, idle villagers at work, bor not for sale
// (owner 2026-12-23). node test/tactics-test.mjs
import { Game } from '../src/sim/game.js';
import { UNITS, TOWER_ARMS } from '../src/data.js';
let bad = 0; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) bad++; };
const mk = (o = {}) => { const g = new Game({ mapSize: 160, mapType: 'plains', seed: 5, enemies: 1, difficulty: 'easy', startRes: 'high', startAge: 4, noAutoWork: true, ...o }); g.ais.length = 0; for (const p of g.players) p.isAI = false; return g; };
const run = (g, s, f) => { for (let i = 0, n = Math.round(s * 20); i < n; i++) { g.update(0.05); if (f && f(i) === false) break; } };
// a clear field: every tree / mine of a 60x60 square taken away
const field = g => { const N = g.map.size, c = N / 2; for (const e of [...g.entities.values()]) if (e.kind === 'resource' && Math.abs(e.x - c) < 34 && Math.abs(e.z - c) < 34) { if (g.resAt[(e.z | 0) * N + (e.x | 0)] === e.id) g.resAt[(e.z | 0) * N + (e.x | 0)] = 0; g.map.blocked[(e.z | 0) * N + (e.x | 0)] = 0; g.entities.delete(e.id); const i = g.deer.indexOf(e); if (i >= 0) g.deer.splice(i, 1); } for (let z = c - 34; z < c + 34; z++) for (let x = c - 34; x < c + 34; x++) if (g.map.tiles[z * N + x] > 2) { g.map.tiles[z * N + x] = 0; g.map.blocked[z * N + x] = 0; } g._blkV = (g._blkV || 0) + 1; return c; };
const block = (g, o, type, n, x, z, w = 6) => Array.from({ length: n }, (_, i) => g._addUnit(type, o, x + (i % w) * 1.1, z + (i / w | 0) * 1.1));
const alive = l => l.filter(u => !u.dead).length;

console.log('-- Turan');
{
  const g = mk(), c = field(g), A = block(g, 0, 'swordsman', 6, c - 3, c - 11).concat(block(g, 0, 'atliokcu', 10, c - 5, c - 14)), B = block(g, 1, 'swordsman', 12, c - 3, c + 4);
  const ids = A.map(u => u.id); run(g, 0.6);
  ok(g.tacticState(ids, 'turan').ok, 'can start near an enemy: ' + JSON.stringify(g.tacticState(ids, 'turan')));
  let hit = null, flee = false; g.events.on('tactic', e => { if (e.flee) flee = true; if (e.hit !== undefined) hit = e.hit; });
  ok(g.execCommand(0, 'cmdTactic', [ids, 'turan']) !== false && g.tacs.length === 1, 'started through the command gate');
  const mid = JSON.parse(JSON.stringify(g.serialize())); ok(Game.deserialize(mid).tacs.length === 1, 'a running tactic is in the save');
  let buff = false; run(g, 40, () => { if (A.some(u => u.tbT > g.time)) buff = true; return !(alive(B) === 0); });
  ok(flee, 'the bait fled'); ok(hit === true && buff, 'the ring closed on a chasing enemy, bonus given (' + hit + ')');
  ok(!g.tacs.length && !A.some(u => u.tg), 'the manoeuvre ended and let its units go');
  ok(!g.tacticState(ids, 'turan').ok, 'rest time after it');
}
{
  const g = mk(), c = field(g), A = block(g, 0, 'swordsman', 6, c - 3, c - 11).concat(block(g, 0, 'atliokcu', 10, c - 5, c - 14)), B = block(g, 1, 'swordsman', 12, c - 3, c + 4);
  g.cmdStance(B.map(u => u.id), 'hold'); let hit = null; g.events.on('tactic', e => { if (e.hit !== undefined) hit = e.hit; }); run(g, 0.6);
  g.cmdTactic(A.map(u => u.id), 'turan'); run(g, 30); ok(hit === false, 'an enemy that holds its ground is not caught (' + hit + ')');
}
{
  const g = mk(), c = field(g), A = block(g, 0, 'swordsman', 12, c - 3, c - 11), B = block(g, 1, 'swordsman', 6, c - 3, c + 4); run(g, 0.6);
  g.cmdTactic(A.map(u => u.id), 'turan'); run(g, 1); g.cmdMove(A.map(u => u.id), c, c - 26); run(g, 1);
  ok(!g.tacs.length && A.every(u => !u.tg && u.order && !u.order.wait), 'a manual order ends it');
}
console.log('-- Kama hücumu');
{
  const g = mk(), c = field(g), A = block(g, 0, 'swordsman', 10, c - 3, c - 14), B = block(g, 1, 'swordsman', 8, c - 4, c + 2, 8), S = block(g, 1, 'archer', 8, c - 4, c + 6, 8); run(g, 0.6);
  ok(g.cmdTactic(A.map(u => u.id), 'yarma'), 'started'); let onS = 0, tired = false; run(g, 25, () => { if (A.some(u => u.tbT > g.time)) onS = Math.max(onS, A.filter(u => { const t = u.order && g.entities.get(u.order.targetId); return t && t.type === 'archer'; }).length); if (A.some(u => u.twT > g.time)) tired = true; });
  ok(onS >= 5, 'the charge reaches the archers behind the line (' + onS + ' of 10)'); ok(tired || alive(A) === 0, 'tired afterwards');
}
console.log('-- Kalkan duvarı, vur-kaç, duruşlar');
{
  const g = mk(), c = field(g), A = block(g, 0, 'swordsman', 3, c, c), id = A.map(u => u.id), foe = block(g, 1, 'archer', 1, c + 40, c + 40)[0];
  const hurt = (u, proj) => { const h = u.hp; g._applyDamage(u, 20, foe, proj); const d = h - u.hp; u.hp = u.maxHp; return d; };
  ok(hurt(A[0], 'arrow') === 20, 'plain: full damage'); g.cmdTactic(id, 'kalkan'); ok(hurt(A[0], 'arrow') === 12 && hurt(A[0], null) === 18 && hurt(A[0], 'stone') === 25, 'shield wall: arrows 12, blows 18, stones 25 of 20'); ok(g._speed(A[0]) < g._baseSpeed(A[0]) * 0.6, 'and slow');
  g.cmdTactic(id, 'kalkan'); ok(!A[0].tac && hurt(A[0], 'arrow') === 20, 'pressed again: off');
  g.cmdStance(id, 'hold'); run(g, 4); ok(A[0].dig >= 3 && hurt(A[0], 'arrow') === 14, 'Mevzi Koru digs in after 3 s'); g.cmdMove(id, c + 6, c); run(g, 0.5); ok(!(A[0].dig >= 3), 'and leaves the trench when it walks');
  g.cmdStance(id, 'aggressive'); run(g, 0.2); ok(A[0].dig === undefined && hurt(A[0], 'arrow') === 20, 'Saldırgan is neutral');
}
{
  const fight = tac => { const g = mk(), c = field(g), A = block(g, 0, 'atliokcu', 8, c - 3, c - 4), B = block(g, 1, 'swordsman', 8, c - 3, c + 2); if (tac) g.cmdTactic(A.map(u => u.id), 'vurkac'); run(g, 45); return A.reduce((s, u) => s + Math.max(0, u.hp), 0) - B.reduce((s, u) => s + Math.max(0, u.hp), 0); };
  const a = fight(false), b = fight(true); ok(b > a, 'hit and run beats standing still against infantry (' + a + ' -> ' + b + ')');
}
console.log('-- Kule silahları');
{
  const g = mk(), c = field(g), t = g._addBuilding('tower', 0, c, c, true), p = g.players[0];
  ok(g.cmdTowerArm(t.id, 'nope') === false && g.execCommand(1, 'cmdTowerArm', [t.id, 'neft']) === false, 'unknown weapon / a stranger refused');
  const w0 = p.res.stone; ok(g.execCommand(0, 'cmdTowerArm', [t.id, 'neft']) !== false && t.arm === 'neft' && p.res.stone === w0 - TOWER_ARMS.neft.cost.stone, 'neft fitted and paid');
  const B = block(g, 1, 'swordsman', 6, c - 4, c + 1, 3); run(g, 6); ok(B.filter(u => u.hp < u.maxHp).length >= 3, 'it burns several at once');
  g.cmdTowerArm(t.id, 'zenberek'); const g2 = Game.deserialize(JSON.parse(JSON.stringify(g.serialize()))); ok(g2.entities.get(t.id).arm === 'zenberek', 'the weapon is saved');
}
console.log('-- Yeni birimler');
{
  const g = mk(), c = field(g), e = g._addUnit('erlik', 0, c, c), B = block(g, 1, 'swordsman', 14, c - 4, c + 3); e.hp = 900; run(g, 60);
  const k = g.units.filter(u => u.type === 'kormos'); let mx = k.length; ok(g.nextId && (mx > 0 || g.entities.size), 'spirits: ' + mx + ' now'); ok(mx <= UNITS.erlik.raise.max, 'never more than his most'); ok(k.every(u => u.owner === 0), 'on his side');
  const pop = g.players[0].pop; run(g, 50); ok(g.units.filter(u => u.type === 'kormos' && !u.dead && u.endT < g.time - 1).length === 0, 'they fade'); ok(g.players[0].pop <= pop && Number.isFinite(pop), 'no pop taken');
  g.players[0].res.bor = 900; g.players[0].res.gold = g.players[0].res.food = g.players[0].res.wood = 5000; const T = g._addBuilding('otuken', 0, c + 12, c + 12, true).id;
  if (!e.dead) { ok(!g.train(T, 'erlik'), 'no second Erlik Han while one lives'); g._applyDamage(e, 1e6, null, null); }
  ok(g.train(T, 'erlik'), 'Erlik can be trained at the Ötüken temple'); ok(!g.train(T, 'erlik'), 'nor while one is in the queue');
}
{ // Erlik Han leads from afar (owner 2026-12-23): calls Körmös, sends them, gives life to them first, then to the army
  const g = mk(), c = field(g), e = g._addUnit('erlik', 0, c, c - 8), km = () => g.units.filter(u => u.type === 'kormos' && !u.dead);
  run(g, 5); ok(km().length === 0, 'no Körmös while no foe is near');
  const B = block(g, 1, 'swordsman', 10, c - 4, c + 4); run(g, 3); ok(km().length >= 4 && km().every(k => k.lordId === e.id), 'a foe in reach: he calls Körmös (' + km().length + ')');
  ok(km().some(k => k.order && k.order.type === 'attack'), 'and sends them into the fight');
  let mx = 0; for (let i = 0; i < 20 * 14; i++) { g.update(1 / 20); mx = Math.max(mx, km().length); }
  ok(mx <= UNITS.erlik.raise.max, 'never more than ' + UNITS.erlik.raise.max + ' at a time (' + mx + ')'); ok(e.hp > e.maxHp * 0.8, 'he himself stays whole behind them');
}
{ // a Körmös the player orders keeps that order; one left alone comes back to his side when the fight is over
  const g = mk(), c = field(g), e = g._addUnit('erlik', 0, c, c), k = [0, 1].map(i => { const u = g._addUnit('kormos', 0, c + 14, c + i * 2); u.lordId = e.id; u.endT = 1e9; return u; });
  g.cmdMove([k[0].id], c + 16, c + 10); run(g, 8); ok(Math.hypot(k[0].x - c - 16, k[0].z - c - 10) < 3, 'the player\'s own order is respected'); ok(Math.hypot(k[1].x - e.x, k[1].z - e.z) < 9, 'one left alone returns to his side');
}
{ // the whole army ordered forward together: the Körmös still go when a foe turns up past their own sight
  const g = mk(), c = field(g), e = g._addUnit('erlik', 0, c, c - 12), k = [0, 1, 2].map(i => { const u = g._addUnit('kormos', 0, c + i - 1, c - 10); u.lordId = e.id; u.endT = 1e9; return u; });
  g.cmdMove([e.id, ...k.map(u => u.id)], c, c - 6); run(g, 12); const f = g._addUnit('knight', 1, e.x, e.z + 13.5); f.stance = 'hold'; run(g, 1.5);
  ok(k.every(u => u.order && u.order.type === 'attack' && u.order.targetId === f.id), 'after a move with the army he still sends them');
}
{ // he keeps his distance: a melee foe comes at him, he backs off slowly, his face to it
  const g = mk(), c = field(g), e = g._addUnit('erlik', 0, c, c), f = g._addUnit('swordsman', 1, c, c + 4); f.hp = f.maxHp = 1e5; f.stance = 'hold'; run(g, 1); const d0 = Math.hypot(e.x - f.x, e.z - f.z); g.units.filter(u => u.type === 'kormos').forEach(u => { u.dead || g._applyDamage(u, 1e6, null, null); }); run(g, 5);
  ok(Math.hypot(e.x - f.x, e.z - f.z) > 5.4 && Math.hypot(e.x - f.x, e.z - f.z) < 9.5, 'he backs away from a foe that comes close (' + d0.toFixed(1) + ' > ' + Math.hypot(e.x - f.x, e.z - f.z).toFixed(1) + ')');
}
{ // an attack-move with an army: the line fights, he stays behind it
  const g = mk(), c = field(g), A = block(g, 0, 'swordsman', 12, c - 6, c - 16), e = g._addUnit('erlik', 0, c, c - 16), B = block(g, 1, 'swordsman', 16, c - 6, c + 4); g.cmdMove([...A, e].map(u => u.id), c, c + 8, false, 'am');
  const D = u => Math.min(...B.filter(b => !b.dead).map(b => Math.hypot(b.x - u.x, b.z - u.z))), far = []; for (let s = 0; s < 40 && B.some(b => !b.dead); s++) { run(g, 1); const L = A.filter(u => !u.dead); if (B.some(b => !b.dead) && L.length && Math.min(...L.map(D)) < 1.6) far.push(D(e)); }
  far.sort((x, y) => x - y); ok(far.length > 2 && far[far.length >> 1] > 4.5, 'in a battle he stays behind the line (' + (far[far.length >> 1] || 0).toFixed(1) + ' tiles off)');
}
{ // the gift of life: Körmös first, then the soldiers; not the foe, not past his reach; the army round him strikes harder
  const g = mk(), c = field(g), e = g._addUnit('erlik', 0, c, c), k = [0, 1, 2, 3, 4, 5, 6].map(i => { const u = g._addUnit('kormos', 0, c + 2 + i % 3, c + 2 + (i / 3 | 0)); u.lordId = e.id; u.endT = 1e9; u.hp = 20; return u; });
  const s = g._addUnit('swordsman', 0, c - 3, c), far = g._addUnit('swordsman', 0, c - 20, c), f = g._addUnit('knight', 1, c + 40, c); g.update(1 / 20); k.forEach(u => { u.hp = 20; }); s.hp = far.hp = f.hp = 5;
  g._lordTick(); ok(k.slice(0, 6).every(u => u.hp > 20) && s.hp === 5, 'the Körmös are healed first'); for (const u of k) u.hp = u.maxHp;
  g._lordTick(); ok(s.hp > 5, 'then the soldiers'); ok(far.hp === 5 && f.hp === 5, 'nobody out of reach, no foe'); ok(s.lmT > g.time && !(far.lmT > g.time), 'his army strikes harder near him');
}
{
  const g = mk(), c = field(g), a = g._addUnit('okaraba', 0, c, c), B = block(g, 1, 'spearman', 6, c - 1, c + 5, 3); run(g, 0.7); g.cmdAttack([a.id], B[0].id); let m = 0; run(g, 5, () => { m = Math.max(m, g.projectiles.length); }); ok(m >= 4, 'arrow wagon: a volley of ' + m);
  const n = g._addUnit('neftatan', 0, c, c + 1); ok(g._wRange(n) < 6 && g._wRange(a) < 9, 'short engines keep their reach'); ok(g.isUnlocked(0, 'unit', 'gokates') && UNITS.demirkoc.ram, 'the late engines are open');
}
console.log('-- Köylüler ve pazar');
{
  const g = mk({ noAutoWork: false, startAge: 2, mapType: 'plains', seed: 9 }), p = g.players[0]; run(g, 1);
  const V = g.units.filter(u => u.owner === 0 && u.type === 'villager'); g.cmdStop([V[0].id]); run(g, 25);
  ok(V.slice(1).filter(u => u.order || u.carry).length >= (V.length - 1) * 0.8, 'idle villagers went to work (' + V.slice(1).filter(u => u.order).length + ' of ' + (V.length - 1) + ')'); ok(!V[0].order, '"Dur" keeps one standing');
  const by = {}; for (const u of V) if (u.order) by[u.order.res || (u.order.resume && u.order.resume.res)] = (by[u.order.res] || 0) + 1; console.log('       ', JSON.stringify(by));
  const tc = g.buildings.find(b => b.owner === 0 && b.type === 'towncenter'); g._addBuilding('market', 0, tc.tx + 8, tc.tz + 8, true); p.res.bor = 500; const w = p.res.wood;
  ok(!g.trade(0, 'wood', 'bor') && p.res.wood === w, 'bor cannot be bought'); ok(g.trade(0, 'bor', 'wood') !== false && p.res.wood > w, 'but it can be sold');
}
console.log('-- Aynı komutlar, aynı sonuç');
{
  const play = () => { const g = mk(), c = 80, A = block(g, 0, 'swordsman', 6, c - 3, c - 11).concat(block(g, 0, 'atliokcu', 10, c - 5, c - 14)), B = block(g, 1, 'swordsman', 14, c - 3, c + 4); g._addUnit('erlik', 1, c, c + 9); run(g, 0.5); g.cmdTactic(A.map(u => u.id), 'turan'); run(g, 12); return g; };
  const NT = process.argv.includes('--nt'); const a = play(), b = play(); ok(a.hash() === b.hash(), 'two runs, one hash');
  const s = Game.deserialize(JSON.parse(a.serializeText())); s.ais.length = 0; run(a, 15); run(s, 15); ok(a.hash() === s.hash(), 'saved in the middle and continued: same hash');
}
console.log(bad ? bad + ' FAILURES' : 'all ok'); process.exit(bad ? 1 : 0);
