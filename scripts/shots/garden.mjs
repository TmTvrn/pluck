#!/usr/bin/env node
// Photographs the garden: its places, its flowers and winds, and its thieves. The Bud itself is in bud-shots.mjs.
//   node scripts/garden-shots.mjs [--out=DIR] [--size=1280x720] [names, or `run` for the skilled bot's whole way]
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

/** Scenes: `at` puts you somewhere, `play` pushes something for a while, `wake` gives the ground its colour. */
const SCENES = {
  title: `w.step(0.4)`,
  cove: `at(-950, 8260); play(1.4)`,
  held: `at(-938, 8060, 0, -420); play(0.31, { y: -1 })`,
  toss: `at(-938, 8060, 0, -420); play(0.78, { y: -1 })`,
  land: `at(-938, 8060, 0, -420); play(1.42, { y: -1 })`,
  glade: `at(-300, 7430, 500, 60); play(0.9)`,
  gladeAwake: `wake(300, 7500, 700); at(-300, 7430, 500, 60); play(0.9)`,
  puff: `only(-201); at(1180, 7480); play(1.4)`,
  sneeze: `only(-201); at(870, 7300); until('sneezer', 'warning'); play(0.85); `,
  sneezed: `only(-201); at(870, 7300); until('sneezer', 'dizzy'); play(0.1); `,
  bells: `at(880, 6650, 0, -100); play(1.2)`,
  bellsAwake: `wake(880, 6250, 800); at(880, 6500, 0, -100); play(1.2)`,
  won: `at(880, 6450); play(0.4); win(0); play(2.2, { x: 0.01 })`,
  terrace: `at(60, 5830); play(1)`,
  gardener: `only(-220); at(120, 5790); until('gardener', 'warning'); play(0.6)`,
  tossed: `only(-220); at(-60, 5770); w.world.foes[0].x = 130; w.world.foes[0].y = 5775; w.step(0.1); Object.assign(w.world.foes[0], { x: 60, y: 5780, vx: -500, vy: 0, mood: 'charging', since: 0 }); play(0.36)`,
  belly: `only(-220); at(-60, 5770); Object.assign(w.world.foes[0], { x: 60, y: 5780, vx: -500, vy: 0, mood: 'charging', since: 0 }); play(1.1)`,
  kite: `only(-221); at(120, 5300); play(0.35)`,
  round: `at(-820, 4900, 300, 0); play(1.4)`,
  roundAwake: `wake(-820, 4350, 780); at(-820, 4900, 300, 0); play(1.4)`,
  roundWon: `at(-820, 4900); play(0.4); win(1); play(2.4, { x: 0.01 })`,
  lawn: `at(760, 2950); play(1.4)`,
  lawnAwake: `wake(760, 2650, 800); at(760, 2950); play(1.4)`,
  lawnWon: `at(760, 2900); play(0.4); win(2); play(3, { x: 0.01 })`,
  pool: `at(-280, 1750); play(1)`,
  squeeze: `at(-560, 1130); play(1)`,
  bowl: `at(-300, 720); play(0.5)`,
  first: `at(-300, 7280, 500, 0); play(1.75, { x: 1 })`,
  rim: `bud(0); rim(0); play(0.1, inward())`,
  pounce: `bud(0); rim(0); play(0.75, inward())`,
  pounced: `bud(0); rim(0); until(() => world.boss.life < 40, inward()); play(0.06)`,
  breezy: `bud(1); at(0, 660, 300, 0); play(1.2, { x: 1 })`,
  sigh: `bud(2); w.game.creature.flower.since = 0; at(0, 480); play(1.05, { x: 0.01 })`,
  open3: `bud(2); at(-480, 160); play(4.2, { x: 0.01 })`,
};
const words = process.argv.slice(2);
const option = (name) => words.find((word) => word.startsWith(`--${name}=`))?.split('=')[1];
const asked = words.filter((word) => !word.startsWith('--'));
const names = asked.length ? asked : [...Object.keys(SCENES), 'run'];
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(option('out') ?? join(root, 'captures/garden'));
const [width, height] = (option('size') ?? '1280x720').split('x').map(Number);
mkdirSync(out, { recursive: true });

const { chromium } = createRequire(import.meta.url)('playwright');
const server = await createServer({
  root,
  server: { port: 7500 + (process.pid % 900), host: '127.0.0.1', hmr: false, watch: null },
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
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/white.html?qa=1&land=garden`);
  await page.waitForFunction(() => window.__white);
  await page.addStyleTag({ content: '#ui * { transition: none !important }' });
  return page;
};
for (const name of names.filter((each) => each !== 'run')) {
  const page = await open(name);
  const stats = await page.evaluate(`(() => {
    const w = window.__white;
    const { world } = w;
    if ('${name}' !== 'title') { world.phase = 'play'; w.step(0.6); }
    const at = (x, y, vx = 0, vy = 0) => Object.assign(world.top, { x, y, vx, vy, safe: 0.2 });
    const play = (seconds, push = {}) => w.step(seconds, () => push);
    const only = (id) => { world.foes = world.foes.filter((foe) => foe.id === id); };
    const until = (kind, mood) => { if (typeof kind === 'function') { for (let i = 0; i < 400 && !kind(); i++) w.step(1 / 120, () => mood); return; } const { x, y } = world.top; for (let i = 0; i < 700 && !world.foes.some((foe) => foe.kind === kind && foe.mood === mood); i++) w.step(1 / 60, () => (at(x, y), {})); };
    const wake = (x, y, r) => { const { paint } = world; const { x0, y0 } = w.game.country.land.bounds; for (let i = 0; i < paint.amount.length; i++) { const px = x0 + ((i % paint.columns) + 0.5) * paint.cell; const py = y0 + (Math.floor(i / paint.columns) + 0.5) * paint.cell; paint.amount[i] = Math.max(paint.amount[i], Math.min(1, Math.max(0, (r - Math.hypot(px - x, py - y)) / 90))); } w.step(0.5); };
    const win = (which) => { const h = w.game.country.land.hollows[which]; const { x, y } = world.top; for (let i = 0; i < 40 && world.clearedAt[which] < 0; i++) { for (const foe of world.foes) if (Math.hypot(foe.home.x - h.x, foe.home.y - h.y) < 800) { foe.life = 0.1; world.shots.push({ id: 5e6 + i * 50 + world.shots.length, kind: 'thrown', x: foe.x, y: foe.y, vx: 0, vy: -10, r: 13, life: 1, age: 0 }); } w.step(1 / 30, () => (at(x, y), {})); } };
    const bud = (wounds) => {
      const { flower } = w.game.creature;
      world.foes = [];
      at(0, 560); w.step(0.1);
      for (let i = 0; i < 40 && world.boss.wounds < wounds; i++) {
        if (flower.mood === 'open') { world.boss.life = 0.1; world.shots.push({ id: 7e6 + i, kind: 'thrown', x: 0, y: 100, vx: 0, vy: -10, r: 13, life: 1, age: 0 }); }
        w.step(0.4, () => (at(0, 660), {}));
      }
      w.step(2.6, () => (at(0, 660), {}));
      world.shots.length = 0; Object.assign(flower, { mood: 'shut', since: 0 }); world.top.blades.fill(true);
    };
    let from = { x: 0, y: 1 };
    const inward = () => ({ x: -from.x, y: -from.y });
    const rim = (i) => { const angle = [0.62, 2.52, 3.77, 5.65][i]; from = { x: Math.cos(angle), y: Math.sin(angle) }; w.step(0.6, () => (at(0, 700), {})); at(from.x * 705, from.y * 705, from.x * 500, from.y * 500); };
    ${SCENES[name]};
    w.draw();
    const { calls, triangles } = w.view.renderer.info.render;
    const parts = {};
    w.view.scene.traverse((it) => {
      if (!it.isMesh || !it.visible) return;
      const { index, attributes, drawRange } = it.geometry;
      const n = Math.min(drawRange.count, (index ?? attributes.position).count) / 3;
      const key = it.material.name || it.material.type + (it.isInstancedMesh ? ' x' + it.count : '') + ' ' + Math.round(n);
      parts[key] = (parts[key] ?? 0) + n * (it.isInstancedMesh ? it.count : 1) * (it.castShadow ? 2 : 1);
    });
    return { calls, triangles, parts };
  })()`);
  if (option('parts'))
    console.log(
      Object.entries(stats.parts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 16),
    );
  await page.screenshot({ path: join(out, `${name}.png`) });
  console.log(`${name.padEnd(11)} calls=${stats.calls}  tris=${stats.triangles}`);
  await page.close();
}
if (names.includes('run')) {
  const page = await open('run');
  await page.evaluate(async () => {
    const { Wanderer } = await import('/test/lands/garden/wanderer.ts');
    const bot = new Wanderer('skilled', 2);
    window.__white.start(2, 'garden');
    window.__play = () => bot.play(window.__white.world);
  });
  for (let shot = 0; shot < 48; shot++) {
    const now = await page.evaluate(() => {
      const w = window.__white;
      w.step(3.3, () => window.__play());
      w.draw();
      const { calls, triangles } = w.view.renderer.info.render;
      return { time: w.world.time, phase: w.world.phase, wounds: w.world.boss.wounds, calls, triangles };
    });
    await page.screenshot({ path: join(out, `run-${String(shot).padStart(2, '0')}.png`) });
    console.log(
      `run-${shot}  ${now.time.toFixed(1)}s  wounds=${now.wounds}  calls=${now.calls}  tris=${now.triangles}`,
    );
    if (now.phase === 'won') break;
  }
}
await browser.close();
await server.close();
process.exit(failures ? 1 : 0);
