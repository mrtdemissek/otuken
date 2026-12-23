// Titan cap (friends' notes 2026-12-14): at most TITAN_MAX of EACH titan, so 9 in all but never 4 of one kind.
// node test/titan-cap-test.mjs
import { Game, TITAN_MAX } from '../src/sim/game.js';
import { UNITS } from '../src/data.js';

const fails = [];
const ok = (c, m) => { if (!c) fails.push(m); console.log((c ? '  ok   ' : '  FAIL ') + m); return !!c; };

const g = new Game({ mapSize: 160, enemies: 1, difficulty: 'easy', seed: 7, startRes: 'high', mapType: 'continent' });
g.ais.length = 0;
const p = g.players[0];
p.age = 4;
for (const k of Object.keys(p.res)) p.res[k] = 1e7;
p.res.bor = 1e7;
p.popCap = 1000;
const titans = Object.keys(UNITS).filter(k => UNITS[k].titan);
ok(titans.length === 4, 'four titans: ' + titans.join(', '));
// a finished temple of each, so queues are not the limit
const temples = [];
for (let i = 0; i < 6; i++) {
  const b = g._addBuilding('otuken', 0, 40 + i * 14, 40, true);
  temples.push(b);
}
const trainOne = (t) => temples.some(b => g.train(b.id, t));
const cap = t => UNITS[t].max || TITAN_MAX;   // (2026-12-23: only one Erlik Han)
for (const t of titans) {
  for (let i = 0; i < cap(t); i++) ok(trainOne(t), `${t} #${i + 1} may be trained`);
  ok(!trainOne(t), `${t} #${cap(t) + 1} is refused`);
  ok(g.titanCount(0, t) === cap(t), `${cap(t)} ${t} counted`);
}
const all = titans.reduce((n, t) => n + cap(t), 0); ok(all === 10 && g.titanCount(0) === all, `${all} titans in all`);
{ const c = UNITS.erlik.cost, o = ['tepegoz', 'sahmaran', 'evren']; ok(Object.keys(c).every(k => Math.abs(c[k] - o.reduce((n, t) => n + UNITS[t].cost[k], 0)) <= 50), 'Erlik Han costs as much as the other three together'); }

if (fails.length) { console.log('\n' + fails.length + ' failed'); process.exit(1); }
console.log('\nall ok');
