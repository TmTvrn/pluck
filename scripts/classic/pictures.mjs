#!/usr/bin/env node
// Proves that a change to the code did not change the picture: eight fixed moments, with all chance fixed too.
//   npm run pictures -- before     ...change something...     npm run pictures -- after before
// The second folder is what to compare with. Needs Playwright, and the same machine for both.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const [out, reference] = process.argv.slice(2);
if (!out) throw new Error('Name a folder for the pictures');
/** Browsers open at the same time. */
const WORKERS = 3;

const FIVE = ['looker', 'listener', 'gulper', 'throb', 'clutch'];
/** Fight `hold` with these already free, until so many seconds have passed or something happens. */
const SCENES = [
  { name: 'looker', freed: [], hold: 'looker', until: 14 },
  ...FIVE.slice(1).map((hold) => ({ name: hold, freed: ['looker'], hold, until: 14 })),
  { name: 'still', freed: FIVE, hold: 'still', until: 14 },
  { name: 'freed', freed: [], hold: 'looker', until: 'freed' },
  { name: 'ending', freed: FIVE, hold: 'still', until: 'ending' },
];

mkdirSync(out, { recursive: true });
const server = await createServer({
  root,
  server: { port: 4500 + (process.pid % 900), host: '127.0.0.1', hmr: false, watch: null },
  logLevel: 'error',
});
await server.listen();
const address = `http://127.0.0.1:${server.httpServer.address().port}/?qa=1`;
const problems = [];
const waiting = [...SCENES];
await Promise.all(Array.from({ length: WORKERS }, work));
await server.close();
for (const problem of problems) console.error(problem);
process.exit(problems.length ? 1 : 0);

async function work() {
  for (let scene = waiting.shift(); scene; scene = waiting.shift()) await photograph(scene);
}

async function photograph(scene) {
  const browser = await chromium.launch({
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  const page = await browser.newPage({ viewport: { width: 720, height: 450 } });
  page.on('pageerror', (error) => problems.push(`${scene.name}: ${error.message}`));
  page.on('console', (line) => line.type() === 'error' && problems.push(`${scene.name}: ${line.text()}`));
  await page.addInitScript(fixChance);
  await page.goto(address);
  await page.waitForFunction(() => window.__pluck && document.fonts.status === 'loaded');
  const picture = Buffer.from(await page.evaluate(playAndDraw, scene), 'base64');
  await browser.close();
  writeFileSync(join(out, `${scene.name}.png`), picture);
  if (!reference) return console.log(scene.name);
  const isSame = picture.equals(readFileSync(join(reference, `${scene.name}.png`)));
  console.log(scene.name.padEnd(9), isSame ? 'IDENTICAL' : 'DIFFERS');
  if (!isSame) problems.push(`${scene.name} differs: compare ${out} and ${reference}`);
}

/** Runs in the page. three.js draws a random id for every object it makes, so those come from a sequence of their own. */
function fixChance() {
  let seed = 12345;
  let ids = 0;
  Math.random = () => {
    if (new Error().stack.includes('generateUUID')) return (++ids % 1e6) / 1e6;
    seed = (seed + 0x6d2b79f5) | 0;
    let mixed = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** Runs in the page. Returns the picture as base64 PNG. */
async function playAndDraw({ freed, hold: id, until }) {
  const { Bot, SKILLS, sit } = await import('/test/classic/support/bot.ts');
  const game = window.__pluck;
  game.load({ freed, score: 0 });
  sit(game.world, id);
  const bot = new Bot(SKILLS[1], 3);
  const play = (seconds, isDrawn) => game.step(seconds, (world) => bot.intent(world), isDrawn);
  const isDone = () =>
    until === 'ending'
      ? game.world.phase === 'ending'
      : game.world.holds.find((hold) => hold.id === id).freedAt !== undefined;
  if (typeof until === 'number') play(until - 0.1, false);
  else {
    for (let elapsed = 0; !isDone() && elapsed < 400; elapsed += 1 / 60) play(1 / 60, false);
    play(until === 'freed' ? 1.2 : 8, false);
  }
  play(0.05, true);
  for (let i = 0; i < 3; i++) game.view.draw(game.world, game.camera, [], 1 / 60);
  return document.querySelector('canvas').toDataURL('image/png').split(',')[1];
}
