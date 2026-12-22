// The main menu on the steppe (src/ui/steppe.js, backdrop.js, src/bozkir/): what can break without a browser.
//   node test/steppe-menu-test.mjs
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
const root = new URL('..', import.meta.url), P = (p) => new URL(p, root), read = (p) => readFileSync(P(p), 'utf8');
let bad = 0;
const ok = (c, t) => { console.log((c ? '  ok   ' : '  FAIL ') + t); if (!c) bad++; };

// every text of the menu exists in English
const EN = {};
for (const f of readdirSync(P('src/i18n'))) for (const v of Object.values(await import(P('src/i18n/' + f)))) if (v && typeof v === 'object') Object.assign(EN, v);
for (const f of ['src/ui/steppe.js', 'src/ui/backdrop.js', 'src/ui/menu3.js']) {
  const miss = [...read(f).matchAll(/\btr\('((?:[^'\\]|\\.)+)'/g)].map((m) => m[1].replace(/\\'/g, "'")).filter((t) => !(t in EN));
  ok(!miss.length, f + ': English for every text' + (miss.length ? ' - missing: ' + miss.join(' | ') : ''));
}

// the still picture of each hour (index.html asks for it early) and the wolf
for (const f of ['bozkir/aksam.webp', 'bozkir/gece.webp', 'bozkir/safak.webp', 'brand/bozkurt.webp', 'music/bozkir-girtlak.m4a']) ok(existsSync(P('assets/' + f)), 'assets/' + f);

// the scene's own weight: a visitor downloads it before the first match
let sum = 0; const walk = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) { const p = join(d, e.name); if (e.isDirectory()) walk(p); else sum += statSync(p).size; } };
walk(P('assets/bozkir').pathname.replace(/^\/(\w:)/, '$1').replace(/%20/g, ' ').replace(/%C3%BC/gi, 'ü'));
ok(sum < 8e6, `assets/bozkir under 8 MB (${(sum / 1e6).toFixed(1)})`);

// the wiring: thrown away before a match, never stepped or drawn behind the menu, the older menu one flag away
const main = read('src/main.js');
ok(/function attachGame\(game, demo\) \{\s*if \(!demo\) hideBackdrop\(\)/.test(main), 'attachGame() throws the scene away first');
ok(/if \(app\.demo && backdropOn\(\)[^\n]*return;/.test(main), 'the frame loop skips the game behind the scene');
ok(/menu=\(3\|eski\)/.test(read('src/ui/backdrop.js')) && /menu=\(3\|eski\)/.test(read('index.html')), '?menu=3 keeps the menu before it, in both places');
ok(/export (async )?function sahneKur/.test(read('src/bozkir/sahne.js')) && /kapat/.test(read('src/bozkir/sahne.js')), 'the scene has sahneKur() and kapat()');
// the scene must not reach into the game, nor the game's first load into the scene
for (const f of readdirSync(P('src/bozkir'))) ok(![...read('src/bozkir/' + f).matchAll(/from '(\.[^']+)'/g)].some((m) => m[1].startsWith('..')), 'src/bozkir/' + f + ' imports nothing of the game');
ok(!/modulepreload[^\n]*bozkir|PRE\w* = '[^']*bozkir/.test(read('index.html')), 'the scene is not in the first load');
// live 2026-12-23: menu3.css closes the children of .m3-body to the pointer, so no button of the new column could be clicked
const open = read('src/ui/steppe.css').split('}').filter((r) => /pointer-events:\s*auto/.test(r)).join(' ');
for (const c of ['.m4-nav', '.m4-low', '.m4-chat']) ok(open.includes('#ui .m4 ' + c), c + ' takes clicks again');
console.log(bad ? bad + ' FAILED' : 'ALL OK'); process.exit(bad ? 1 : 0);
