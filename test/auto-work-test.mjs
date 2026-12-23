// (2026-12-23) villagers with nothing to do find work by themselves: what the town needs most, never after "Dur", never for
// the AI, and one that cannot get out rests instead of trying for ever. node test/auto-work-test.mjs
import { Game, IDLE_WORK_S, IDLE_WAIT_S, CMD_METHODS } from '../src/sim/game.js';
import { METHODS } from '../src/net/session.js';
let fails = 0; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) fails++; };
const mk = (o) => { const g = new Game(Object.assign({ mapSize: 96, enemies: 1, difficulty: 'easy', seed: 5, mapType: 'plains', startAge: 2, startRes: 'normal' }, o)); g.ais.length = 0; return g; };
const run = (g, s) => { for (let i = 0; i < s * 30; i++) g.update(1 / 30); };
const vil = g => g.units.filter(u => u.owner === 0 && u.type === 'villager' && !u.dead);
{
  const g = mk(); run(g, IDLE_WAIT_S + 2); const v = vil(g), n = v.filter(u => u.order).length;
  ok(n >= v.length * .9, `idle villagers went to work (${n} of ${v.length})`);
  const c = {}; for (const u of v) if (u.order) c[u.order.res] = (c[u.order.res] || 0) + 1;
  ok((c.gold || 0) >= 2 && (c.food || 0) >= 2, 'gold and food both got hands: ' + JSON.stringify(c));
  g.cmdStop(v.map(u => u.id)); run(g, IDLE_WAIT_S + 10); ok(v.every(u => !u.order), '"Dur" keeps them standing');
}
{
  const g = mk(), v = vil(g)[0], p = g.players[0], t = g._freeNear(p.startX + 9, p.startZ + 9, 0);
  g.cmdMove([v.id], t.x, t.z); let i = 0; while (v.order && i++ < 900) g.update(1 / 30);
  run(g, IDLE_WAIT_S - 3); ok(!v.order, `a villager the player walked somewhere waits there first (${IDLE_WAIT_S} s)`);
  run(g, 6); ok(!!v.order, 'then it finds work');
}
{
  const g = mk(), v = vil(g)[0], x = v.x | 0, z = v.z | 0; for (const u of vil(g)) if (u !== v) u.dead = true;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (i || j) g._complete(g._addBuilding('wall', 1, x + i, z + j, true));
  v.x = x + .5; v.z = z + .5; let tries = 0; const f = g._autoWork.bind(g); g._autoWork = (u) => { const r = f(u); if (r) tries++; return r; };
  run(g, 90); ok(tries >= 1 && tries <= 14, `a walled-in villager rests between its tries (${tries} in 90 s)`);
}
{ const g = mk({ noAutoWork: true }); run(g, IDLE_WAIT_S + 5); ok(vil(g).every(u => !u.order), 'noAutoWork switches it off'); }
{ const a = mk(), b = mk(); run(a, 40); run(b, 40); ok(a.hash() === b.hash(), 'two machines agree'); }
ok(CMD_METHODS.every(m => METHODS.includes(m)) && METHODS.every(m => CMD_METHODS.includes(m)), 'every command also travels in multiplayer');
console.log(fails ? fails + ' FAILED' : 'ALL OK'); process.exit(fails ? 1 : 0);
