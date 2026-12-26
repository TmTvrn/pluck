#!/usr/bin/env node
// Plays the whole game in a real browser with the test pilot, photographing each land and Hold.
//   node scripts/capture.mjs [outDir] [name filter]     (needs Playwright; software 3D, so timings mean nothing)
// Several can run at once with different filters, which is much faster than one doing everything.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const outDir = resolve(process.argv[2] ?? join(root, 'captures'));
const filter = process.argv[3];

const DESK = { viewport: { width: 1280, height: 800 } };
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
/** Pages open at the same time. */
const WORKERS = 3;

/** Each Hold, and those that must be free before you can reach it. */
const FREED_BEFORE = {
  looker: [],
  listener: ['looker'],
  gulper: ['looker'],
  throb: ['looker'],
  clutch: ['looker'],
  still: ['looker', 'listener', 'gulper', 'throb', 'clutch'],
};

mkdirSync(outDir, { recursive: true });
const server = await createServer({
  root,
  server: { port: 4392 + (process.pid % 900), host: '127.0.0.1', hmr: false, watch: null },
  logLevel: 'error',
});
await server.listen();
const address = `http://127.0.0.1:${server.httpServer.address().port}/`;
const browser = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const errors = [];
const report = {};

async function openPage(query, options = DESK) {
  const page = await browser.newPage(options);
  page.on('pageerror', (error) => errors.push(String(error.stack)));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text().slice(0, 600));
  });
  await page.goto(address + query);
  await page.waitForFunction(() => document.fonts.status === 'loaded');
  return page;
}

const photograph = (page, name) => page.screenshot({ path: join(outDir, `${name}.png`) });

async function captureTitle() {
  const page = await openPage('');
  await page.waitForTimeout(4000);
  await photograph(page, 'title');
  await page.keyboard.press('KeyX');
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(3000);
  await page.keyboard.up('ArrowRight');
  await photograph(page, 'live');
  await page.close();
}

/** Four moments of one fight, from the first shots to the land set free. */
async function captureHold(holdId) {
  const page = await openPage('?qa=1');
  await page.addStyleTag({ content: '#ui *{transition-duration:.01s!important}' });
  await page.evaluate(preparePilot, [holdId, FREED_BEFORE[holdId]]);

  // These run in the page, where `playUntil` and `hold` come from preparePilot.
  const moments = {
    '1-fight': () =>
      playUntil((world) => hold().awake && world.shots.length > 1 && hold().organ.windUp > 0.5, 25),
    '2-late': () =>
      playUntil(
        (world) => (hold().organ.phase >= 1 && world.shots.length > 1) || world.phase !== 'play',
        200,
      ),
    '3-freed': () =>
      playUntil((world) => hold().freedAt !== undefined && world.time - hold().freedAt > 1.6, 400),
    '4-after': () =>
      playUntil(
        ({ phase, phaseTime }) =>
          (phase === 'play' && phaseTime > 1.5) || (phase === 'ending' && phaseTime > 9),
        20,
      ),
  };
  for (const [moment, reach] of Object.entries(moments)) {
    const name = `${holdId}-${moment}`;
    report[name] = await page.evaluate(reach);
    await page.waitForTimeout(250);
    await photograph(page, name);
    console.log(name, JSON.stringify(report[name]));
  }
  await page.close();
}

/** Runs in the page: sets the pilot down before a Hold, and gives it a way to play on. */
async function preparePilot([holdId, freed]) {
  const { Bot, SKILLS, sit } = await import('/test/classic/support/bot.ts');
  const game = window.__pluck;
  game.load({ freed, score: 0 });
  sit(game.world, holdId);
  const bot = new Bot(SKILLS[1], 3);
  const play = (seconds, isDrawn) => game.step(seconds, (world) => bot.intent(world), isDrawn);

  window.hold = () => game.world.holds.find((hold) => hold.id === holdId);
  window.playUntil = (isReached, longest) => {
    let seconds = 0;
    while (!isReached(game.world) && seconds < longest) {
      play(1 / 60, false);
      seconds += 1 / 60;
    }
    // Let eased poses catch up with the time that was not drawn.
    for (let i = 0; i < 4; i++) game.view.draw(game.world, game.camera, [], 0.4);
    play(0.1, true);
    const { calls, triangles } = game.view.stage.renderer.info.render;
    return { t: +seconds.toFixed(1), phase: game.world.phase, calls, tris: triangles };
  };
}

async function capturePhone() {
  const page = await openPage('?qa=1', PHONE);
  await page.evaluate(() => {
    window.__pluck.load();
    window.__pluck.step(3, { x: 1 }, false);
    window.__pluck.step(0.1);
  });
  await page.waitForTimeout(2500);
  await photograph(page, 'phone');
  await page.close();
}

const jobs = [
  ['title', captureTitle],
  ...Object.keys(FREED_BEFORE).map((holdId) => [holdId, () => captureHold(holdId)]),
  ['phone', capturePhone],
].filter(([name]) => !filter || name.includes(filter));

async function work() {
  for (let job; (job = jobs.shift());) await job[1]();
}
await Promise.all(Array.from({ length: WORKERS }, work));

report.errors = errors;
writeFileSync(join(outDir, `report${filter ? `-${filter}` : ''}.json`), JSON.stringify(report, null, 1));
console.log('errors', errors.length, errors.slice(0, 3));
await browser.close();
await server.close();
process.exit(errors.length ? 1 : 0);
