#!/usr/bin/env node
// Deterministic screenshots and a browser smoke test of the production build.
//   npm run build && node scripts/capture.mjs [outDir]
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(process.argv[2] ?? join(root, 'captures')); mkdirSync(out, { recursive: true });
const server = await preview({ root, preview: { port: 4390, host: '127.0.0.1' }, logLevel: 'error' });
const base = server.resolvedUrls.local[0]; const errors = [];
const browser = await chromium.launch();
const open = async (url, options = {}) => { const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, ...options }); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); }); page.on('pageerror', (e) => errors.push(String(e.stack))); await page.goto(url); await page.evaluate(() => document.fonts.ready); if (url.includes('qa=1')) await page.addStyleTag({ content: '*{transition:none!important}' }); return page; };
const page = await open(`${base}?qa=1`);
const report = {};
// The same crude player the balance script uses, inlined for the page.
await page.evaluate(() => {
  const T = window.__tacet; const turnTo = (a, b) => { const d = b - a + Math.PI; return ((d % 6.283185) + 6.283185) % 6.283185 - Math.PI; };
  const W = [0.27, 0.15, 0.07, 0.055]; let hold = 0;
  window.bot = (g) => { if (g.state !== 'play') return { x: 0, y: 0, hold: false }; const r = Math.hypot(g.moth.x, g.moth.y); const a = Math.atan2(g.moth.x, -g.moth.y);
    const soon = g.notes.some((n) => { const eta = (r - 28 - n.r) / n.speed; return Math.abs(turnTo(n.angle, a)) < W[n.voice] + 0.1 && eta < 0.05 && eta > -0.3; });
    if (soon && hold <= 0) hold = 0.42; if (g.bat?.mode === 'swoop' && hold <= 0 && Math.hypot(g.bat.x - g.moth.x, g.bat.y - g.moth.y) < 130) hold = 0.25; hold -= 1 / 60;
    const t = g.notes.filter((n) => n.r < 200).sort((p, q) => Math.abs(turnTo(a, p.angle)) - Math.abs(turnTo(a, q.angle)))[0]; const b = t ? t.angle : a;
    const dx = Math.sin(b) * 236 - g.moth.x; const dy = -Math.cos(b) * 236 - g.moth.y; const d = Math.max(40, Math.hypot(dx, dy)); return { x: dx / d, y: dy / d, hold: hold > 0 }; };
  window.until = (f, max = 90) => { let t = 0; while (!f(T.game) && t < max) { T.step(1 / 60, window.bot); t += 1 / 60; } return t; };
});
const shot = async (name, fn, p = page) => { const info = await p.evaluate(fn); await p.waitForTimeout(80); await p.screenshot({ path: join(out, `${name}.png`) }); const ms = await p.evaluate(() => { const t = performance.now(); for (let i = 0; i < 20; i++) window.__tacet.view.draw(window.__tacet.game, 0); return +((performance.now() - t) / 20).toFixed(2); }); report[name] = { info, drawMs: ms }; console.log(name, ms, 'ms', JSON.stringify(info)); };
await shot('00-title', () => { __tacet.step(6.2); return __tacet.game.notes.length; });
await shot('01-andante', () => { __tacet.begin(0); __tacet.step(2.6); __tacet.step(0.6, { x: 0.4, y: 0, hold: false }); return __tacet.game.notes.length; });
await shot('02-catch', () => { until((g) => g.held.length >= 2); return __tacet.game.held; });
await shot('02-mend', () => { __tacet.begin(1); until((g) => g.held.length >= 2); const g = __tacet.game; while (g.held.length < 3) g.held.push({ voice: 2, pitch: 74, clean: true }); g.lights = 3; __tacet.step(0.1, { x: 0, y: 0, hold: true }); const before = g.canMend; __tacet.step(1 / 60, { x: 0, y: 0, hold: true, mend: true }); __tacet.step(0.1); return [before, g.lights]; });
await page.evaluate(() => __tacet.begin(0));
await shot('03-break', () => { until((g) => !g.held.length && g.litLeft < 9); __tacet.step(0.12); return __tacet.game.litLeft; });
await shot('04-moto', () => { __tacet.begin(1); until((g) => g.litLeft < 11 && g.notes.length > 4); return __tacet.game.litLeft; });
await shot('05-duetto', () => { __tacet.begin(2); until((g) => g.litLeft < 8 && g.notes.length > 4); return __tacet.game.litLeft; });
await shot('06-valse-coda', () => { __tacet.begin(3); until((g) => g.coda); const fell = 0.4; __tacet.step(fell); return __tacet.game.coda; });
await shot('07-coda', () => { until((g) => g.coda && g.notes.length > 0 && g.notes[0].r > 110); return __tacet.game.heart; });
await shot('08-exhale', () => { until((g) => g.state !== 'play'); __tacet.step(1.15); return __tacet.game.state; });
await shot('08-hush', () => { __tacet.step(4); return __tacet.game.state; });
await shot('09-presto', () => { __tacet.begin(4); until((g) => g.litLeft < 12 && g.notes.length > 6); return __tacet.game.litLeft; });
await shot('09-bat', () => { until((g) => g.bat && g.bat.mode === 'aim' && g.bat.t > 0.95); return __tacet.game.bat.mode; });
await shot('10-sunrise', () => { until((g) => g.state !== 'play'); __tacet.step(1.5); return __tacet.game.state; });
await shot('10-dawn', () => { __tacet.step(40); return [__tacet.game.state, __tacet.game.song.length]; });
await shot('11-wake', () => { __tacet.begin(1); __tacet.step(60); return __tacet.game.state; });
const phone = await open(`${base}?qa=1`, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
await shot('12-phone', () => { __tacet.begin(0); __tacet.step(4); return 1; }, phone);
// A real player at a real keyboard, with real audio.
const live = await open(base); await live.keyboard.press('Space');
await live.evaluate(() => { window.f = []; let l = performance.now(); const t = (n) => { window.f.push(n - l); l = n; requestAnimationFrame(t); }; requestAnimationFrame(t); });
for (let i = 0; i < 14; i++) { const k = ['ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowDown'][i % 4]; await live.keyboard.down(k); await live.keyboard.down('Space'); await live.waitForTimeout(420); await live.keyboard.up('Space'); await live.waitForTimeout(260); await live.keyboard.up(k); }
const f = (await live.evaluate(() => window.f.slice(5))).sort((a, b) => a - b); report.live = { p50: f[f.length >> 1], p95: f[Math.floor(f.length * 0.95)] };
report.errors = errors; writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 1)); console.log('live', report.live, 'errors', errors.length, errors.slice(0, 3));
await browser.close(); await server.close(); process.exit(errors.length ? 1 : 0);
