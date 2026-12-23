#!/usr/bin/env node
// Flies the whole journey in a real browser with the test pilot, photographing key moments and timing frames.
//   node scripts/capture.mjs [outDir]
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..'); const out = resolve(process.argv[2] ?? join(root, 'captures')); mkdirSync(out, { recursive: true });
const server = await createServer({ root, server: { port: 4391, host: '127.0.0.1', hmr: false, watch: null }, logLevel: 'error' }); await server.listen(); const base = 'http://127.0.0.1:4391/';
const browser = await chromium.launch(); const errors = []; const report = {};
const open = async (query, o = {}) => { const p = await browser.newPage({ viewport: { width: 1440, height: 900 }, ...o }); p.on('pageerror', (e) => errors.push(String(e.stack))); p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); }); await p.goto(base + query); await p.waitForFunction(() => document.fonts.status === 'loaded'); return p; };
const arm = (p) => p.evaluate(async () => {
  const { Voyager } = await import('/test/voyager.ts'); const S = window.__sky; const draw = S.view.draw.bind(S.view); let quiet = true; window.ms = [];
  S.view.draw = (...a) => { if (quiet) { S.view.fx.update; return; } const t = performance.now(); draw(...a); window.ms.push(performance.now() - t); };
  window.pilot = new Voyager(2, 3); window.fly = (test, max = 200, tail = 1.2) => { const go = (s) => { for (let t = 0; t < s; t += 1 / 60) { S.step(1 / 60, (w) => window.pilot.intent(w)); } }; quiet = true; let t = 0; while (!test(S.w) && t < max) { go(1 / 60); t += 1 / 60; } quiet = false; window.ms = []; go(tail); const m = window.ms.sort((a, b) => a - b); return { waited: +t.toFixed(1), p50: +m[m.length >> 1].toFixed(2), p95: +m[Math.floor(m.length * 0.95)].toFixed(2), phase: S.w.phase, at: S.w.here }; };
});
const shot = async (p, name, info) => { await p.waitForTimeout(150); await p.screenshot({ path: join(out, `${name}.png`) }); report[name] = info; console.log(name, JSON.stringify(info)); };
const chapter = async (shut, list) => { const p = await open('?qa=1'); await arm(p); await p.evaluate((s) => window.__sky.load({ shut: s, scraps: [] }), shut); for (const [name, test, max, tail] of list) await shot(p, name, await p.evaluate(`window.fly(${test}, ${max ?? 120}, ${tail ?? 1.2})`)); await p.close(); };
const near = (id) => `(w) => { const c = w.castles.find((q) => q.id === '${id}'); return c.awake && c.rings.some((r) => r.cells.some((q) => q.hp <= 0)) && w.shots.length > 1; }`;
await Promise.all([
  (async () => { const p = await open(''); await p.waitForTimeout(1500); await p.screenshot({ path: join(out, '00-title.png') }); await p.keyboard.press('KeyX'); await p.evaluate(() => { window.f = []; let l = performance.now(); const t = (n) => { window.f.push(n - l); l = n; requestAnimationFrame(t); }; requestAnimationFrame(t); });
    for (const k of ['ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowDown']) { await p.keyboard.down(k); await p.keyboard.down('KeyX'); await p.waitForTimeout(900); await p.keyboard.up('KeyX'); await p.keyboard.press('KeyZ'); await p.waitForTimeout(500); await p.keyboard.up(k); } const f = (await p.evaluate(() => window.f.slice(10))).sort((a, b) => a - b); await shot(p, '01-live', { p50: f[f.length >> 1], p95: f[Math.floor(f.length * 0.95)] }); await p.close(); })(),
  chapter([], [['02-harbor', near('blink')], ['03-harbor-shut', "(w) => w.castles[0].shutAt !== undefined", 200, 0.5], ['04-harbor-flower', '() => true', 1, 1.6], ['05-unfolding', "(w) => w.phase === 'unfolding' && w.since > 1.4", 20, 0.5], ['06-travel', "(w) => w.phase === 'play' && w.ship.mode === 'flight' && Math.hypot(w.ship.x, w.ship.y) > 800", 60, 0.4]]),
  chapter(['blink'], [['07-belt', near('squint')]]), chapter(['blink', 'squint'], [['08-twins', near('right')]]), chapter(['blink', 'squint', 'left', 'right'], [['09-loom', near('sleepless')]]),
  chapter(['blink', 'squint', 'left', 'right', 'sleepless'], [['10-great', near('great')], ['11-great-shut', "(w) => w.castles.at(-1).shutAt !== undefined", 400, 0.9], ['12-ending', "(w) => w.phase === 'ending' && w.since > 15", 60, 0.5]]),
  (async () => { const p = await open('?qa=1', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }); await arm(p); await p.evaluate(() => window.__sky.load({ shut: [], scraps: [] })); await shot(p, '13-phone', await p.evaluate(`window.fly(${near('blink')}, 60, 1)`)); await p.close(); })(),
]);
report.errors = errors; writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 1)); console.log('errors', errors.length, errors.slice(0, 3)); await browser.close(); await server.close(); process.exit(errors.length ? 1 : 0);
