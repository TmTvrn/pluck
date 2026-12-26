#!/usr/bin/env node
// Lets the honest bot play a whole run of the white world and photographs it as it goes: real play, not posed scenes.
//   node scripts/white-run.mjs [--seed=7] [--skill=newcomer] [--every=3.5] [--out=DIR]
// Pictures go to captures/white-run. Takes the machine's heavy lock, like white-shots.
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
const option = (name, normal) =>
  process.argv.find((word) => word.startsWith(`--${name}=`))?.split('=')[1] ?? normal;
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(option('out', join(root, 'captures/white-run')));
mkdirSync(out, { recursive: true });

const { chromium } = createRequire(import.meta.url)('playwright');
const server = await createServer({
  root,
  server: { port: 6500 + (process.pid % 900), host: '127.0.0.1', hmr: false, watch: null },
  logLevel: 'error',
});
await server.listen();
const browser = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
let failures = 0;
page.on('pageerror', (error) => (failures++, console.error(error.message)));
await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/white.html?qa=1`);
await page.waitForFunction(() => window.__white);
await page.evaluate(
  async ({ seed, skill }) => {
    const { Bot } = await import('/test/engine/support/bot.ts');
    window.__white.start(seed);
    window.__bot = new Bot(skill);
  },
  { seed: Number(option('seed', '7')), skill: option('skill', 'skilled') },
);
for (let shot = 0; shot < 40; shot++) {
  const now = await page.evaluate(
    (every) => {
      const w = window.__white;
      w.step(every, (world) => window.__bot.play(world));
      w.draw();
      const { time, phase, top, boss, paint } = w.world;
      const blades = top.blades.filter(Boolean).length;
      return { time, phase, blades, mood: boss.mood, wounds: boss.wounds, share: paint.share };
    },
    Number(option('every', '3.5')),
  );
  await page.screenshot({ path: join(out, `${String(shot).padStart(2, '0')}.png`) });
  console.log(
    `${String(shot).padStart(2, '0')}  ${now.time.toFixed(1)}s  ${now.mood} wounds=${now.wounds} blades=${now.blades} colour=${now.share.toFixed(2)}`,
  );
  if (now.phase === 'won') break;
}
await browser.close();
await server.close();
process.exit(failures ? 1 : 0);
