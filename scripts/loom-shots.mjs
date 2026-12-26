#!/usr/bin/env node
// Photographs the Loom at fixed moments, and an honest run of it.
//   node scripts/loom-shots.mjs [--out=DIR] [--size=1280x720] [--bare] [shore draw snap yard ... run]
import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

if (!process.env.PLUCK_LOCKED && spawnSync('which', ['flock']).status === 0) {
  const run = spawnSync('flock', ['/tmp/pluck-heavy', process.execPath, ...process.argv.slice(1)], {
    stdio: 'inherit',
    env: { ...process.env, PLUCK_LOCKED: '1' },
  });
  process.exit(run.status ?? 1);
}

/** `settle(x, y)` parks you there until the camera has come; `fight(wounds)` wakes the Weaver with that many wounds. */
const SCENES = {
  title: `w.world.phase = 'title'; w.step(0.5)`,
  shore: `settle(-690, 8560); w.step(0.3, { y: -1 })`,
  draw: `settle(-685, 8300); w.step(0.95, { y: -1 })`,
  arrow: `settle(-685, 8180); w.step(0.9, { y: 1 }); w.step(0.2, {})`,
  parted: `settle(-685, 8300); w.step(3.75, { y: -1 })`,
  yard: `paint(420, 7300, 520); settle(420, 7690); w.step(0.6, { x: -0.3 })`,
  flick: `paint(420, 7300, 520); settle(420, 7640); w.step(0.75, { y: -1 }); w.step(0.12, {})`,
  crossing: `settle(-160, 6420); w.step(0.4, { x: 0.5, y: -0.5 })`,
  loft: `paint(-620, 5350, 420); settle(-620, 5480); w.step(0.8, calm)`,
  drop: `paint(-620, 5350, 420); settle(-620, 5010); w.step(1.6, calm)`,
  hall: `paint(330, 3350, 420); settle(200, 3440); w.step(1.7, calm)`,
  walk: `paint(900, 2050, 420); settle(880, 2210); w.step(0.4, { y: -1 })`,
  squeeze: `settle(420, 1120); w.step(1.2, calm)`,
  asleep: `settle(60, 740); w.step(0.2, calm)`,
  waking: `settle(40, 560); w.step(1.4, calm)`,
  first: `fight(0); settle(-330, 470); w.step(0.9, calm)`,
  pull: `fight(0); haul(1.2)`,
  hoop: `fight(1); settle(0, 520); c.next = ['hoop']; w.world.boss.rest = 0; w.step(1.05, calm)`,
  hooped: `fight(1); settle(0, 640); c.next = ['hoop']; w.world.boss.rest = 0; w.step(1.6, calm)`,
  stamp: `fight(1); settle(200, 460); c.next = ['stamp', 'stamp']; w.world.boss.rest = 0; w.step(0.85, calm)`,
  three: `fight(2); settle(-60, 600); w.step(0.5, calm)`,
  undone: `fight(2); settle(-60, 480); undo(2); w.step(0.5, calm)`,
  bare: `fight(1); settle(0, 420); undo(0); w.step(1.6, calm)`,
  freed: `fight(2); settle(0, 520); undo(0); c.wound(); w.step(3.4, {})`,
  rug: `fight(2); settle(0, 620); undo(0); c.wound(); w.step(6.6, {})`,
};
const words = process.argv.slice(2);
const option = (name) => words.find((word) => word.startsWith(`--${name}=`))?.split('=')[1];
const asked = words.filter((word) => !word.startsWith('--'));
const names = asked.length ? asked : Object.keys(SCENES);
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(option('out') ?? join(root, 'captures/loom'));
const [width, height] = (option('size') ?? '1280x720').split('x').map(Number);
mkdirSync(out, { recursive: true });

const { chromium } = createRequire(import.meta.url)('playwright');
const server = await createServer({
  root,
  server: {
    port: 6500 + (process.pid % 900),
    host: '127.0.0.1',
    hmr: false,
    watch: null,
    fs: { strict: false },
  },
  logLevel: 'error',
});
await server.listen();
const browser = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
let failures = 0;
const open = async (name) => {
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('pageerror', (error) => (failures++, console.error(`${name}: ${error.message}`)));
  page.on(
    'console',
    (line) => line.type() === 'error' && (failures++, console.error(`${name}: ${line.text().slice(0, 900)}`)),
  );
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/white.html?qa=1&land=loom`);
  await page.waitForFunction(() => window.__white);
  const hidden = words.includes('--bare') ? '#ui { display: none }' : '';
  await page.addStyleTag({ content: `#ui * { transition: none !important } ${hidden}` });
  return page;
};
for (const name of names.filter((each) => each !== 'run')) {
  const page = await open(name);
  const stats = await page.evaluate(`(() => {
    const w = window.__white, c = w.game.creature;
    if ('${name}' !== 'title') w.world.phase = 'play';
    const calm = (world) => { world.boss.bored = 0; world.top.safe = Math.max(world.top.safe, 0.05); return {}; };
    const settle = (x, y) => { const hold = (world) => { Object.assign(world.top, { x, y, vx: 0, vy: 0, safe: 0.1 }); if (world.boss.mood !== 'asleep') world.boss.rest = 9; return {}; }; w.step(1.3, hold); Object.assign(w.world.top, { x, y, vx: 0, vy: 0, safe: 0 }); };
    const paint = (x, y, r) => { const p = w.world.paint; for (let i = 0; i < p.amount.length; i++) { const dx = -1504 + (i % p.columns + .5) * p.cell - x, dy = -1024 + (Math.floor(i / p.columns) + .5) * p.cell - y; p.amount[i] = Math.max(p.amount[i], Math.min(1, Math.max(0, (1 - Math.hypot(dx, dy) / r) * 2.2))); } };
    const fight = (wounds) => { w.world.foes.length = 0; Object.assign(w.world.top, { x: 0, y: 640 }); w.world.boss.wounds = wounds; w.world.boss.full = 1 - wounds / 3; w.step(1.75, calm); c.toKnit = wounds + 1 - c.coats.length; w.step(2.6, (world) => { Object.assign(world.top, { x: 0, y: 640, vx: 0, vy: 0, safe: 0.1 }); world.boss.rest = 9; return {}; }); };
    const undo = (left) => { while (c.coats.length > left) c.loosen(c.coats.at(-1), 2, true); };
    const haul = (seconds) => { const t = c.tail, at = Math.atan2(t.b.y, t.b.x); settle(Math.cos(at + 0.35) * 480, Math.sin(at + 0.35) * 480); w.step(0.5 + seconds, (world) => { world.top.safe = 0.05; world.boss.rest = 9; return { x: Math.sin(at), y: -Math.cos(at) }; }); };
    ${SCENES[name]};
    w.draw();
    const { calls, triangles } = w.view.renderer.info.render;
    return { calls, triangles };
  })()`);
  await page.screenshot({ path: join(out, `${name}.png`) });
  console.log(`${name.padEnd(9)} calls=${stats.calls}  tris=${stats.triangles}`);
  await page.close();
}
if (names.includes('run')) {
  const page = await open('run');
  await page.evaluate(async () => {
    const { Bot } = await import('/test/lands/loom/bot.ts');
    const bot = new Bot(1, 2);
    window.__play = () => bot.play(window.__white.game);
    window.__white.start(2);
  });
  for (let shot = 0; shot < 60; shot++) {
    const now = await page.evaluate(() => {
      const w = window.__white;
      w.step(4.1, () => window.__play());
      w.draw();
      const { calls, triangles } = w.view.renderer.info.render;
      return { time: w.world.time, phase: w.world.phase, wounds: w.world.boss.wounds, calls, triangles };
    });
    await page.screenshot({ path: join(out, `run-${String(shot).padStart(2, '0')}.png`) });
    console.log(
      `run-${shot}  ${now.time.toFixed(1)}s  wounds=${now.wounds} calls=${now.calls} tris=${now.triangles}`,
    );
    if (now.phase === 'won') break;
  }
}
await browser.close();
await server.close();
process.exit(failures ? 1 : 0);
