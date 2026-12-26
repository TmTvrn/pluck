#!/usr/bin/env node
// Photographs the Bud's page at fixed moments of its rhythm, and an honest run of it.
//   node scripts/bud-shots.mjs [--out=DIR] [--size=1280x720] [shut swelling open three torn folding freed run]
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

/** `until(mood)` plays on, with the top parked, until the flower is in that mood. */
const SCENES = {
  title: `w.step(0.4)`,
  shut: `wound(1); park(-300, 480); until('shut'); w.step(1.2, hold)`,
  swelling: `park(-300, 480); until('swelling'); w.step(0.72, hold)`,
  open: `park(-240, 440); until('open'); w.step(0.9, hold)`,
  three: `wound(2); park(-330, 500); until('swelling'); w.step(1.05, hold)`,
  bloom: `wound(2); park(-330, 500); until('open'); w.step(0.8, hold)`,
  torn: `wound(2); park(-330, 500); until('open'); w.step(0.4, hold); go({ x: -0.55, y: 0.83 }); w.step(0.2, { x: 0.55, y: -0.83, dash: true })`,
  flung: `wound(2); park(-330, 500); until('open'); w.step(0.4, hold); go({ x: -0.55, y: 0.83 }); w.step(0.2, { x: 0.55, y: -0.83, dash: true }); w.step(0.32, hold)`,
  folding: `wound(1); park(-300, 480); until('folding'); w.step(0.72, hold)`,
  freed: `wound(2); park(-240, 400); w.world.boss.life = 1; until('open'); w.step(0.2, hold); w.world.shots.push({ id: 9999, kind: 'thrown', x: 0, y: 140, vx: 0, vy: -900, r: 13, life: 1, age: 0 }); w.step(4.2)`,
};
const words = process.argv.slice(2);
const option = (name) => words.find((word) => word.startsWith(`--${name}=`))?.split('=')[1];
const asked = words.filter((word) => !word.startsWith('--'));
const names = asked.length ? asked : [...Object.keys(SCENES), 'run'];
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(option('out') ?? join(root, 'captures/bud'));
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
    let at = { x: 0, y: 700 };
    const hold = (world) => { Object.assign(world.top, at, { vx: 0, vy: 0, safe: 0.1 }); return {}; };
    const park = (x, y) => { at = { x, y }; };
    const go = ({ x, y }) => { const r = 490; at = { x: x * r, y: y * r }; w.step(0.02, hold); };
    const until = (mood) => { if ('${name}' !== 'title') w.world.phase = 'play'; w.step('${name}' === 'swelling' ? 0.6 : 1.6, hold); for (let i = 0; i < 800 && w.game.creature.flower.mood !== mood; i++) w.step(1 / 60, hold); };
    const wound = (n) => { w.world.phase = 'play'; w.step(0.1, hold); while (w.world.boss.wounds < n) w.game.creature.wound(); };
    ${SCENES[name]};
    w.draw();
    const { calls, triangles } = w.view.renderer.info.render;
    return { calls, triangles, mood: w.game.creature.flower.mood };
  })()`);
  await page.screenshot({ path: join(out, `${name}.png`) });
  console.log(`${name.padEnd(9)} ${stats.mood}  calls=${stats.calls}  tris=${stats.triangles}`);
  await page.close();
}
if (names.includes('run')) {
  const page = await open('run');
  await page.evaluate(async () => {
    const { play } = await import('/test/lands/garden/bot.ts');
    window.__play = () => play({ world: window.__white.world, flower: window.__white.game.creature.flower });
    window.__white.start(1);
    Object.assign(window.__white.world.top, { x: 0, y: 700 });
  });
  for (let shot = 0; shot < 30; shot++) {
    const now = await page.evaluate(() => {
      const w = window.__white;
      w.step(4.1, () => window.__play());
      w.draw();
      return {
        time: w.world.time,
        phase: w.world.phase,
        mood: w.game.creature.flower.mood,
        wounds: w.world.boss.wounds,
      };
    });
    await page.screenshot({ path: join(out, `run-${String(shot).padStart(2, '0')}.png`) });
    console.log(`run-${shot}  ${now.time.toFixed(1)}s  ${now.mood} wounds=${now.wounds}`);
    if (now.phase === 'won') break;
  }
}
await browser.close();
await server.close();
process.exit(failures ? 1 : 0);
