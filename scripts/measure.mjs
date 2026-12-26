#!/usr/bin/env node
// Measures what each land costs to draw, shadows included, in every place that matters, and says where the triangles go.
//   node scripts/measure.mjs [--out=DIR] [--top=8] [--size=1280x720] [white garden ... ] [--quality=low] [--only=title,shore,hollow0,bowl,fight,freed]
// Pictures go to --out, so that two states of the game can be laid side by side. Exits with 1 when a land is over budget.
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
const CALLS = 220;
const TRIANGLES = 1.2e6;
const words = process.argv.slice(2);
const option = (name) => words.find((word) => word.startsWith(`--${name}=`))?.split('=')[1];
const asked = words.filter((word) => !word.startsWith('--'));
const lands = asked.length ? asked : ['white', 'garden', 'loom', 'wheel', 'pool', 'box'];
const only = option('only')?.split(',');
const top = Number(option('top') ?? 0);
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(option('out') ?? join(root, 'captures/measure'));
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
/** Goes through every hollow and meets the creature, hitting and dodging, and lists what had to be made on the way: every
 * shader among it is a moment in which the picture stands still. */
async function play(page, land) {
  await page.setViewportSize({ width: 320, height: 180 });
  const { built, warmed, late, geometries, textures } = await page.evaluate(async (land) => {
    const w = window.__white;
    const from = performance.now();
    w.start(7, land);
    const built = performance.now() - from;
    const { renderer } = w.view;
    const began = performance.now();
    await w.view.warm();
    w.step(1 / 30, {}, true);
    const warmed = performance.now() - began;
    const known = new Set(renderer.info.programs);
    const before = renderer.info.memory.geometries;
    const textures = renderer.info.memory.textures;
    const late = [];
    // Who uses it: what it is made of, and what it hangs on.
    const whose = (program) => {
      let found = '?';
      w.view.scene.traverse((it) => {
        for (const material of [it.material ?? []].flat())
          if (renderer.properties.get(material).programs?.has(program.cacheKey))
            found = `${window.__owners?.get(it.id) ?? ''} ${it.name || it.type} ${it.geometry.type} ${material.color?.getHexString() ?? ''}`;
      });
      return found;
    };
    let n = 0;
    const run = (what, seconds, near) => {
      for (let t = 0; t < seconds; t += 0.1) {
        w.step(0.1, (world) => {
          n++;
          const { top } = world;
          top.safe = 1;
          top.mass = Math.max(top.mass ?? 0, 3);
          let [to, far] = [near, 1e9];
          for (const foe of world.foes) {
            const d = Math.hypot(foe.x - near.x, foe.y - near.y);
            if (d < 700 && d < far) [to, far] = [foe, d];
          }
          const [dx, dy] = [to.x - top.x, to.y - top.y];
          const d = Math.hypot(dx, dy) || 1;
          const side = Math.sin(n / 90);
          const beat = n % 260;
          return {
            x: (dx / d) * (d > 200 ? 1 : -0.4) - (dy / d) * side,
            y: (dy / d) * (d > 200 ? 1 : -0.4) + (dx / d) * side,
            shoot: beat < 110,
            hold: beat > 120 && beat < 210,
            dash: n % 75 === 0,
          };
        });
        w.draw();
        for (const program of renderer.info.programs) {
          if (known.has(program)) continue;
          known.add(program);
          late.push(`${what}: ${whose(program)} ${program.name || program.cacheKey.slice(0, 40)}`);
        }
      }
    };
    for (const [i, hollow] of w.game.country.land.hollows.entries()) {
      Object.assign(w.world.top, { x: hollow.x, y: hollow.y + 150, vx: 0, vy: 0 });
      run(`hollow ${i}`, 12, hollow);
    }
    w.start(7, land, { way: 'creature' });
    await w.view.warm();
    w.step(1 / 30, {}, true);
    for (const program of renderer.info.programs) known.add(program);
    run('creature', 25, { x: 0, y: 200 });
    w.world.boss.mood = 'freed';
    w.world.boss.since = 0;
    run('freed', 4, { x: 0, y: 200 });
    return {
      built,
      warmed,
      late,
      geometries: renderer.info.memory.geometries - before,
      textures: renderer.info.memory.textures - textures,
    };
  }, land);
  console.log(
    `  ${land.padEnd(7)}played    built in ${Math.round(built)} ms, shaders made before in ${Math.round(warmed)} ms, during play: ${late.length}  shapes ${geometries}  textures ${textures}`,
  );
  for (const line of late) console.log(`      ${line}`);
  if (late.length) failures++;
}
for (const land of lands) {
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('pageerror', (error) => (failures++, console.error(`${land}: ${error.message}`)));
  page.on(
    'console',
    (line) => line.type() === 'error' && (failures++, console.error(`${land}: ${line.text().slice(0, 600)}`)),
  );
  await page.goto(
    `http://127.0.0.1:${server.httpServer.address().port}/white.html?qa=1&quality=${option('quality') ?? 'high'}&land=${land}`,
    { timeout: 180_000 },
  );
  await page.waitForFunction(() => window.__white);
  await page.addStyleTag({ content: '#ui { display: none }' });
  const names = await page.evaluate((land) => {
    const w = window.__white;
    const places = [];
    const { hollows, start } = w.game.country.land;
    // Everything of a frame, shadows included, goes through here.
    let tally;
    const owners = (window.__owners = new Map());
    // Who put it there: the file and line that first added it to anything.
    const thing = Object.getPrototypeOf(Object.getPrototypeOf(w.view.scene));
    const { add } = thing;
    thing.add = function (...all) {
      const line = new Error().stack.split('\n').find((each) => each.includes('/src/'));
      const from = line?.match(/src\/(.+?\.ts).*?:(\d+):/);
      for (const each of all)
        if (from && !owners.has(each.id)) owners.set(each.id, `${from[1].replace('view/', '')}:${from[2]}`);
      return add.apply(this, all);
    };
    const watch = () => {
      const { renderer } = w.view;
      if (renderer.isWatched) return;
      renderer.isWatched = true;
      const plain = renderer.renderBufferDirect;
      renderer.renderBufferDirect = (camera, scene, geometry, material, object, group) => {
        const count = geometry.index ? geometry.index.count : (geometry.attributes.position?.count ?? 0);
        const many = object.isInstancedMesh ? object.count : 1;
        const length = Math.min(count, geometry.drawRange.count, group?.count ?? Infinity);
        const triangles = object.isMesh ? (length / 3) * many : 0;
        const isShadow = camera.isOrthographicCamera && camera.right > 10;
        const about = `${owners.get(object.id) ?? '?'} ${geometry.type.replace('Geometry', '')} ${material.name || object.material?.name || ''}${object.isInstancedMesh ? ` x${object.count}` : ''}`;
        const row = (tally[about] ??= { calls: 0, triangles: 0, shadow: 0 });
        row.calls++;
        row.triangles += triangles;
        if (isShadow) row.shadow += triangles;
        plain(camera, scene, geometry, material, object, group);
      };
    };
    const hold = (x, y) => (world) => {
      Object.assign(world.top, { x, y, vx: 0, vy: 0, safe: 0.3 });
      return {};
    };
    const wake = (x, y, r) => {
      const { paint } = w.world;
      const { bounds } = w.game.country.land;
      for (let i = 0; i < paint.amount.length; i++) {
        const dx = bounds.x0 + ((i % paint.columns) + 0.5) * paint.cell - x;
        const dy = bounds.y0 + (Math.floor(i / paint.columns) + 0.5) * paint.cell - y;
        const full = Math.min(1, Math.max(0, (1 - Math.hypot(dx, dy) / r) * 2.2));
        paint.amount[i] = Math.max(paint.amount[i], full);
      }
      paint.version++;
    };
    const go = (x, y, isAwake = true) => {
      w.start(7, land);
      if (isAwake) wake(x, y, 900);
      w.step(2.5, hold(x, y));
    };
    const scenes = {
      title() {
        w.start(7, land);
        w.world.phase = 'title';
        Object.assign(w.world.top, w.game.country.land.overlook);
        w.step(0.5);
      },
      shore: () => go(start.x, start.y - 60, false),
      ...Object.fromEntries(hollows.map(({ x, y }, i) => [`hollow${i}`, () => go(x + 60, y + 190)])),
      bowl: () => go(0, 700),
      fight() {
        w.start(7, land, { way: 'creature' });
        wake(0, 0, 900);
        w.step(9, hold(0, 560));
      },
      freed() {
        w.start(7, land, { way: 'creature' });
        wake(0, 0, 1500);
        w.step(3, hold(0, 560));
        w.world.boss.mood = 'freed';
        w.world.boss.since = 0;
        w.step(3, hold(0, 560));
      },
    };
    window.__measure = (name) => {
      scenes[name]();
      watch();
      tally = {};
      w.draw();
      const { calls, triangles } = w.view.renderer.info.render;
      const { geometries, textures } = w.view.renderer.info.memory;
      const rows = Object.entries(tally).sort(([, a], [, b]) => b.triangles - a.triangles);
      const shadow = rows.reduce((sum, [, row]) => sum + row.shadow, 0);
      return {
        calls,
        triangles,
        shadow,
        rows,
        geometries,
        textures,
        programs: w.view.renderer.info.programs.length,
      };
    };
    return Object.keys(scenes);
  }, land);
  for (const name of names) {
    if (only && !only.includes(name)) continue;
    const it = await page.evaluate((name) => window.__measure(name), name);
    await page.screenshot({ path: join(out, `${land}-${name}.png`) });
    const isOver = it.calls > CALLS || it.triangles > TRIANGLES;
    if (isOver) failures++;
    console.log(
      `${isOver ? '!' : ' '} ${land.padEnd(7)}${name.padEnd(9)} calls=${String(it.calls).padEnd(4)} triangles=${(it.triangles / 1e6).toFixed(2)} M (shadow ${(it.shadow / 1e6).toFixed(2)})  geometries=${it.geometries} textures=${it.textures} shaders=${it.programs}`,
    );
    for (const [about, row] of it.rows.slice(0, top))
      console.log(
        `      ${String(Math.round(row.triangles / 1000)).padStart(5)} k (shadow ${Math.round(row.shadow / 1000)}) ${row.calls} calls  ${about}`,
      );
  }
  if (words.includes('--play')) await play(page, land);
  await page.close();
}
await browser.close();
await server.close();
process.exit(failures ? 1 : 0);
