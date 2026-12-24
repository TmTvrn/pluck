#!/usr/bin/env node
// Photographs the white world at fixed moments, so that everyone judges the same pictures.
//   node scripts/white-shots.mjs                    all of them, into captures/white
//   node scripts/white-shots.mjs shore fight        only these
//   node scripts/white-shots.mjs --out=DIR --size=1920x1080 --bare fight
// --bare leaves out the words. Needs Playwright. It takes the machine's heavy lock, so two never run at once.
import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const LOCK = '/tmp/pluck-heavy';
if (!process.env.PLUCK_LOCKED && spawnSync('which', ['flock']).status === 0) {
  const env = { ...process.env, PLUCK_LOCKED: '1' };
  const run = spawnSync('flock', [LOCK, process.execPath, ...process.argv.slice(1)], {
    stdio: 'inherit',
    env,
  });
  process.exit(run.status ?? 1);
}

/** Each sets the stage with plain changes to the world, then plays on for a moment. Runs inside the page. */
const SCENES = {
  shore: `w.step(0.4, { x: 1, y: -0.6 })`,
  slope: `put(180, 1850, 420, -260); paint(-200, 2250, 420); paint(0, 2020, 260); w.step(0.35, { x: 0.8, y: -0.6 })`,
  bowl: `paint(300, 1700, 380); paint(560, 1480, 260); put(760, 1560, 560, 0); w.step(0.9, {})`,
  duel: `paint(700, 1350, 330); put(900, 1420, 0, -300); w.step(0.75, { y: -1, shoot: true })`,
  meadow: `paint(-960, 1080, 520); put(-960, 1250, 100, -400); w.step(0.4, { y: -1 })`,
  reveal: `paint(200, 850, 460); put(80, 800, -60, -460); w.step(0.6, { y: -1 })`,
  fight: `paint(0, 520, 300); foesOff(); put(0, 500, 600, 0); w.step(3.2, { shoot: true })`,
  open: `paint(0, 500, 420); foesOff(); put(0, 500, 620, 0); breakTo(1); w.step(1.6, { shoot: true })`,
  warned: `paint(0, 480, 460); foesOff(); put(0, 500, 0, 0); breakTo(0); w.step(1.25, {})`,
  blast: `paint(0, 480, 460); foesOff(); put(330, 420, 0, 0); breakTo(0); w.step(1.72, {})`,
  hurt: `paint(0, 500, 420); foesOff(); put(0, 520, 200, 0); breakTo(0); w.world.top.blades[1] = false; w.step(1.85, {})`,
  freed: `foesOff(); put(0, 520, 0, 0); breakTo(1); free(); w.step(2.4, {})`,
  won: `foesOff(); put(0, 640, 0, 0); free(); w.step(9, {})`,
};
const options = process.argv.slice(2).filter((word) => word.startsWith('--'));
const names = process.argv.slice(2).filter((word) => !word.startsWith('--'));
const option = (name) => options.find((word) => word.startsWith(`--${name}=`))?.split('=')[1];
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(option('out') ?? join(root, 'captures/white'));
const [width, height] = (option('size') ?? '1280x720').split('x').map(Number);
mkdirSync(out, { recursive: true });

const { chromium } = createRequire(import.meta.url)('playwright');
const server = await createServer({
  root,
  server: { port: 5500 + (process.pid % 900), host: '127.0.0.1', hmr: false, watch: null },
  logLevel: 'error',
});
await server.listen();
const browser = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
let failures = 0;
for (const name of names.length ? names : Object.keys(SCENES)) {
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('pageerror', (error) => (failures++, console.error(`${name}: ${error.message}`)));
  page.on(
    'console',
    (line) => line.type() === 'error' && (failures++, console.error(`${name}: ${line.text()}`)),
  );
  const loadStart = Date.now();
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/white.html?qa=1`);
  await page.waitForFunction(() => window.__white);
  const loadMs = Date.now() - loadStart;
  await page.addStyleTag({
    content: `#ui * { transition: none !important } ${options.includes('--bare') ? '#ui { display: none }' : ''}`,
  });
  const started = Date.now();
  const stats = await page.evaluate(`(() => {
    const w = window.__white;
    w.world.phase = 'play';
    const put = (x, y, vx, vy) => { Object.assign(w.world.top, { x, y, vx, vy }); w.step(1.2, (world) => { Object.assign(world.top, { x, y, vx: 0, vy: 0, safe: 0.1 }); world.boss.mood = 'asleep'; return {}; }); Object.assign(w.world.top, { x, y, vx, vy, safe: 0 }); };
    const paint = (x, y, r) => { const p = w.world.paint; for (let i = 0; i < p.amount.length; i++) { const dx = -1504 + (i % p.columns + .5) * p.cell - x, dy = -1024 + (Math.floor(i / p.columns) + .5) * p.cell - y; p.amount[i] = Math.max(p.amount[i], Math.min(1, Math.max(0, (1 - Math.hypot(dx, dy) / r) * 2.2))); } };
    const foesOff = () => { w.world.foes.length = 0; };
    const breakTo = (left) => w.world.boss.rings.forEach((ring, place) => ring.arcs.forEach((arc, i) => { if (place >= left || i % 3 === 0) Object.assign(arc, { life: 0, sinceHit: 0 }); }));
    const free = () => { Object.assign(w.world.boss, { mood: 'freed', since: 0 }); };
    ${SCENES[name]};
    w.draw();
    const { calls, triangles } = w.view.renderer.info.render;
    return { calls, triangles };
  })()`);
  await page.screenshot({ path: join(out, `${name}.png`) });
  console.log(
    `${name.padEnd(8)} ${((Date.now() - started) / 1000).toFixed(1)}s  load=${loadMs}ms  calls=${stats.calls}  tris=${stats.triangles}`,
  );
  await page.close();
}
await browser.close();
await server.close();
process.exit(failures ? 1 : 0);
