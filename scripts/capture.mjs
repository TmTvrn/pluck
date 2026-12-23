#!/usr/bin/env node
// Plays the whole game in a real browser with the test pilot, photographing each land and Hold.
//   node scripts/capture.mjs [outDir] [name filter]     (needs Playwright; software 3D, so timings mean nothing)
// Several can run at once with different filters, which is much faster than one doing everything.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(process.argv[2] ?? join(root, 'captures'));
const only = process.argv[3];
mkdirSync(out, { recursive: true });
const server = await createServer({
  root,
  server: { port: 4392 + (process.pid % 900), host: '127.0.0.1', hmr: false, watch: null },
  logLevel: 'error',
});
await server.listen();
const base = `http://127.0.0.1:${server.httpServer.address().port}/`;
const browser = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const errors = [];
const report = {};
const open = async (query, o = {}) => {
  const p = await browser.newPage({ viewport: { width: 1280, height: 800 }, ...o });
  p.on('pageerror', (e) => errors.push(String(e.stack)));
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 600));
  });
  await p.goto(base + query);
  await p.waitForFunction(() => document.fonts.status === 'loaded');
  return p;
};
const all = {
  looker: [],
  listener: ['looker'],
  gulper: ['looker'],
  throb: ['looker'],
  clutch: ['looker'],
  still: ['looker', 'listener', 'gulper', 'throb', 'clutch'],
};
const chapter = async (hold, freed) => {
  const p = await open('?qa=1');
  await p.addStyleTag({ content: '#ui *{transition-duration:.01s!important}' });
  await p.evaluate(
    async ([id, freed]) => {
      const { Bot, SKILLS, sit } = await import('/test/support/bot.ts');
      const S = window.__un;
      S.load({ freed, score: 0 });
      sit(S.world, id);
      const bot = new Bot(SKILLS[1], 3);
      window.until = (f, max) => {
        let t = 0;
        while (!f(S.world) && t < max) {
          S.step(1 / 60, (w) => bot.intent(w), false);
          t += 1 / 60;
        }
        for (let k = 0; k < 4; k++) S.view.draw(S.world, S.camera, [], 0.4);
        /* let eased poses catch up with the undrawn time */ S.step(0.1, (w) => bot.intent(w), true);
        const i = S.view.stage.renderer.info;
        return { t: +t.toFixed(1), phase: S.world.phase, calls: i.render.calls, tris: i.render.triangles };
      };
      window.H = () => S.world.holds.find((h) => h.id === id);
    },
    [hold, freed],
  );
  const shot = async (name, info) => {
    await p.waitForTimeout(250);
    await p.screenshot({ path: join(out, `${name}.png`) });
    report[name] = info;
    console.log(name, JSON.stringify(info));
  };
  await shot(
    `${hold}-1-fight`,
    await p.evaluate(() => until((w) => H().awake && w.shots.length > 1 && H().organ.windUp > 0.5, 25)),
  );
  await shot(
    `${hold}-2-late`,
    await p.evaluate(() =>
      until((w) => (H().organ.phase >= 1 && w.shots.length > 1) || w.phase !== 'play', 200),
    ),
  );
  await shot(
    `${hold}-3-freed`,
    await p.evaluate(() => until((w) => H().freedAt !== undefined && w.time - H().freedAt > 1.6, 400)),
  );
  await p
    .evaluate(() =>
      until(
        (w) => (w.phase === 'play' && w.phaseTime > 1.5) || (w.phase === 'ending' && w.phaseTime > 9),
        20,
      ),
    )
    .then((i) => shot(`${hold}-4-after`, i));
  await p.close();
};
const jobs = Object.entries(all).map(([h, f]) => [h, () => chapter(h, f)]);
jobs.unshift([
  'title',
  async () => {
    const p = await open('');
    await p.waitForTimeout(4000);
    await p.screenshot({ path: join(out, 'title.png') });
    await p.keyboard.press('KeyX');
    await p.keyboard.down('ArrowRight');
    await p.waitForTimeout(3000);
    await p.keyboard.up('ArrowRight');
    await p.screenshot({ path: join(out, 'live.png') });
    await p.close();
  },
]);
jobs.push([
  'phone',
  async () => {
    const p = await open('?qa=1', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await p.evaluate(() => {
      __un.load();
      __un.step(3, { x: 1 }, false);
      __un.step(0.1);
    });
    await p.waitForTimeout(2500);
    await p.screenshot({ path: join(out, 'phone.png') });
    await p.close();
  },
]);
const todo = jobs.filter(([n]) => !only || n.includes(only));
const work = async () => {
  for (let j; (j = todo.shift());) await j[1]();
};
await Promise.all([work(), work(), work()]);
report.errors = errors;
writeFileSync(join(out, `report${only ? `-${only}` : ''}.json`), JSON.stringify(report, null, 1));
console.log('errors', errors.length, errors.slice(0, 3));
await browser.close();
await server.close();
process.exit(errors.length ? 1 : 0);
