// Turkish myth content in the AI (2026-12-13): node test/titan-ai-test.mjs [minutes]
// Two hard AIs from the Ergenekon Age (a watcher as player 0): both must gather bor and train titans (never more than
// TITAN_MAX at once), the Bozkurt and the Atlı Okçu; a Demir Kazık must go up; no NaN in any AI's villager split.
import { Game, TITAN_MAX } from '../src/sim/game.js';
import { UNITS } from '../src/data.js';

const MIN = +(process.argv[2] || 40);
const fails = [];
const ok = (c, m) => { if (!c) fails.push(m); console.log((c ? '  ok   ' : '  FAIL ') + m); };

const g = new Game({
  mapSize: 192, mapType: 'plains', seed: 41, difficulty: 'hard', startRes: 'high', startAge: 2, peaceTime: 25, mp: true,   // (mp: an all-AI match does not end at once)
  players: [{ kind: 'human', team: 9, spectator: true, name: 'Watcher' }].concat([1, 2].map(t => ({ kind: 'ai', team: t, difficulty: 'hard' }))),
});
// every villager split the AIs work out must be finite (a missing bor key would make it NaN silently)
let nan = 0;
const proto = Object.getPrototypeOf(g.ais[0]), eco = proto._economy;
proto._economy = function (c) { const r = eco.call(this, c); if (c.want) for (const k in c.want) if (!Number.isFinite(c.want[k])) nan++; return r; };
const trained = new Map(), kazik = new Set();
const bump = (k) => trained.set(k, (trained.get(k) || 0) + 1);
g.events.on('trained', (p) => { if (p && p.e) bump(p.e.owner + ':' + p.e.type); });
g.events.on('buildComplete', (p) => { const b = p && p.e; if (b && b.type === 'kazik') kazik.add(b.owner + ':' + b.id); });
let maxTitans = 0;
const dt = 1 / 10, steps = MIN * 60 / dt;
for (let i = 0; i < steps; i++) {
  g.update(dt);
  if (i % 50 === 0) for (const p of g.players) maxTitans = Math.max(maxTitans, g.titanCount(p.id));
  if (g.over) break;
}
proto._economy = eco;
const count = (pid, t) => trained.get(pid + ':' + t) || 0;
console.log('time', (g.time / 60).toFixed(1), 'min, over:', !!g.over);
for (const p of g.players) {
  const row = ['bozkurt', 'atliokcu', 'tepegoz', 'sahmaran', 'evren'].map(t => t + ' ' + count(p.id, t)).join(', ');
  console.log(`  P${p.id} age ${p.age}, bor gathered ${Math.round(p.stats.gathered.bor || 0)}, ${row}, kazık ${[...kazik].filter(k => k.startsWith(p.id + ':')).length}`);
}
const ais = g.players.filter(p => p.isAI);
const all = t => ais.reduce((n, p) => n + count(p.id, t), 0);
ok(ais.length === 2 && ais.every(p => (p.stats.gathered.bor || 0) > 0), 'every AI gathered bor');
ok(ais.filter(p => ['tepegoz', 'sahmaran', 'evren'].some(t => count(p.id, t) > 0)).length === 2, 'both AIs trained a titan');
ok(all('bozkurt') > 0, 'Bozkurt trained');
ok(all('atliokcu') > 0, 'Atlı Okçu trained');
ok(kazik.size > 0, 'a Demir Kazık was built');
ok(maxTitans <= TITAN_MAX, `never more than ${TITAN_MAX} titans a player (max seen ${maxTitans})`);
ok(nan === 0, 'no NaN in the AI villager split');
ok(Object.values(UNITS).filter(u => u.titan).length === 4, 'four titans in the data');
console.log(fails.length ? fails.length + ' FAILURES' : 'ALL OK');
process.exit(fails.length ? 1 : 0);
