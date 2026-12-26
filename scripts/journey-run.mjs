#!/usr/bin/env node
// Walks the whole journey on the real page with real keys: title, land, charm, ending, next land, reload, continue, pause,
// settings, the lands, restless, the creatures, the end, and a page without storage.
//   node scripts/journey-run.mjs [--out=DIR]
//   node scripts/journey-run.mjs --mash=300    presses keys at random that often instead, and nothing may break
//   node scripts/journey-run.mjs --touch       a telephone held upright, by finger
// The fights themselves are cut short: what is on trial is every way from one page to another. Needs Playwright.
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
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(
  process.argv.find((word) => word.startsWith('--out='))?.slice(6) ?? join(root, 'captures/journey'),
);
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
const url = `http://127.0.0.1:${server.httpServer.address().port}/white.html?qa=live`;
const context = await browser.newContext({ viewport: { width: 960, height: 540 } });
const page = await context.newPage();
let failures = 0;
page.on('pageerror', (error) => (failures++, console.error('! ' + error.stack)));
page.on('console', (line) => line.type() === 'error' && (failures++, console.error('! ' + line.text())));

let shots = 0;
const shot = (name) =>
  page.screenshot({ path: join(out, `${String(++shots).padStart(2, '0')}-${name}.png`) });
// A flight takes over a minute where a slow machine draws every picture by itself.
const until = async (what, test, arg, timeout = 300_000) => {
  const started = Date.now();
  try {
    await page.waitForFunction(test, arg, { timeout, polling: 100 });
    console.log(`  ${what} (${((Date.now() - started) / 1000).toFixed(1)} s)`);
  } catch {
    failures++;
    console.error(`! never: ${what}`);
    await shot('failed');
    throw new Error(what);
  }
};
const check = (what, isTrue) => {
  if (!isTrue) failures++;
  console.log(`${isTrue ? '  ' : '! '}${what}`);
};
const onPage = (name) =>
  until(
    `page ${name}`,
    (name) => document.body.dataset.page?.split(' ')[0] === name && !window.__white.shell.isBusy,
    name,
  );
const press = async (...keys) => {
  for (const key of keys) {
    await page.keyboard.press(key);
    await page.waitForTimeout(90);
  }
};
/** Along the page with the arrows until the button is the one you are on, then Enter. */
const choose = async (label, key = 'ArrowRight') => {
  for (let i = 0; i < 12; i++) {
    const now = await page.evaluate(() => document.querySelector('.page .at')?.textContent ?? '');
    if (now.startsWith(label)) return press('Enter');
    await press(key);
  }
  failures++;
  console.error(`! could not reach "${label}" with ${key}`);
  await shot('unreached');
};
/** Whatever scene is on: any button ends it. */
const skip = async (name) => {
  await until(`the ${name}`, (name) => window.__white.shell.stage.theatre.scene?.name === name, name);
  await until('listening', () => {
    const { scene, t } = window.__white.shell.stage.theatre;
    return !scene || t > scene.deaf + 0.2;
  });
  await shot(name);
  // It is deaf for its first moments, and a slow machine makes those long.
  const isOver = (name) => window.__white.shell.stage.theatre.scene?.name !== name;
  for (let i = 0; i < 60 && !(await page.evaluate(isOver, name)); i++) {
    await press('Enter');
    if (!(await page.evaluate(isOver, name))) await page.waitForTimeout(500);
  }
  await until('skipped', isOver, name);
};
const landed = (land) =>
  until(
    `down in ${land}`,
    (land) => {
      const { world, game, shell } = window.__white;
      return (
        !shell.isBusy &&
        world.phase === 'play' &&
        world.thrown < 0 &&
        game.country.land.id === land &&
        !document.body.dataset.page
      );
    },
    land,
  );
const free = () =>
  page.evaluate(() => {
    const { world } = window.__white;
    world.boss.mood = 'freed';
    Object.assign(world, { phase: 'won', phaseTime: 1.5 });
  });
const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('pluck.journey')));

const end = async () => {
  console.log(failures ? `${failures} went wrong` : 'Every way is open');
  await browser.close();
  await server.close();
  process.exit(failures ? 1 : 0);
};
const mash = Number(process.argv.find((word) => word.startsWith('--mash='))?.slice(7) ?? 0);
if (mash) {
  await page.goto(url);
  await onPage('home');
  const keys = [
    'Enter',
    'Escape',
    'KeyP',
    'KeyR',
    'KeyZ',
    'KeyX',
    'ArrowLeft',
    'ArrowRight',
    'ArrowUp',
    'ArrowDown',
    'Enter',
  ];
  let seed = 7;
  const seen = {};
  for (let i = 0; i < mash; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    await page.keyboard.press(keys[(seed >>> 9) % keys.length]);
    await page.waitForTimeout(40);
    if (i % 23 === 22) await free();
    const now = await page.evaluate(() => document.body.dataset.page?.split(' ')[0] ?? 'playing');
    seen[now] = (seen[now] ?? 0) + 1;
  }
  console.log(seen);
  await until('still alive', () => !window.__white.shell.isBusy && !document.querySelector('#cover.on'));
  const { textures, geometries } = await page.evaluate(() => window.__white.view.renderer.info.memory);
  console.log(`  textures=${textures} geometries=${geometries}`);
  await shot('mashed');
  await end();
}
if (process.argv.includes('--touch')) {
  const phone = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  const hand = await phone.newPage();
  hand.on('pageerror', (error) => (failures++, console.error('! ' + error.stack)));
  const see = (name) => hand.screenshot({ path: join(out, `touch-${name}.png`) });
  const wait = (test) => hand.waitForFunction(test, undefined, { timeout: 90_000, polling: 100 });
  const at = (name) =>
    hand.waitForFunction(
      (name) => document.body.dataset.page?.split(' ')[0] === name && !window.__white.shell.isBusy,
      name,
      { timeout: 90_000 },
    );
  await hand.goto(url);
  await at('home');
  await hand.waitForTimeout(900);
  await see('home');
  await hand.tap('[data-do=settings]');
  await at('settings');
  await see('settings');
  await hand.tap('[data-do=back]');
  await at('home');
  await hand.touchscreen.tap(200, 420);
  await wait(() => window.__white.shell.stage.theatre.scene?.name === 'opening');
  await hand.waitForTimeout(900);
  await see('opening');
  await hand.touchscreen.tap(200, 420);
  await wait(() => window.__white.world.phase === 'play' && window.__white.world.thrown < 0);
  console.log('  a tap on the picture begins');
  await hand.evaluate(() => {
    const { world } = window.__white;
    world.foes.length = 0;
    world.clearedAt[0] = world.time;
    Object.assign(world.top, { x: -320, y: 7640, vx: 0, vy: 0, safe: 30 });
    ['globe', 'pinwheel'].forEach((charm, i) =>
      world.gifts.push({
        charm,
        which: 0,
        age: 0,
        isReady: false,
        taken: -1,
        sunk: -1,
        x: i ? -145 : -495,
        y: 7440,
      }),
    );
  });
  await wait(() => window.__white.world.gifts[0].age > 1.2);
  await see('offer');
  await hand.evaluate(() => window.__white.world.charms.push('drum', 'ladle', 'hourglass'));
  await hand.tap('.pause');
  await at('paused');
  await see('pause');
  await hand.tap('[data-do=continue]');
  await hand.evaluate(() => Object.assign(window.__white.world, { phase: 'won', phaseTime: 1.5 }));
  await at('won');
  await hand.waitForTimeout(600);
  await see('ending');
  await hand.tap('[data-do=visit]');
  await wait(() => document.body.classList.contains('home') && !document.body.dataset.page);
  await hand.waitForTimeout(1500);
  await see('at-home');
  await hand.tap('.pause');
  await at('paused');
  await hand.tap('[data-do=title]');
  await at('home');
  await hand.tap('[data-do=lands]');
  await at('lands');
  await hand.waitForTimeout(500);
  await see('lands');
  await hand.tap('[data-do=back]');
  await at('home');
  await hand.waitForTimeout(700);
  await see('home-again');
  await hand.tap('[data-do=games]');
  await wait(() => document.querySelector('.page.games'));
  await hand.waitForTimeout(500);
  await see('games');
  await hand.tap('[data-do=creatures]');
  await at('choose');
  await see('choose');
  await end();
}

console.log('The first time');
await page.goto(url);
await onPage('home');
await shot('first');
check('Begin and Settings only', (await page.locator('.page button').count()) === 2);
await page.evaluate(() => (window.first = window.__white.view));
await press('Enter');
check('nobody waits twice', await page.evaluate(() => window.first === window.__white.view));
await skip('opening');
await until('the name of the land', () =>
  document.querySelector('.arrival.on')?.textContent.includes('White World'),
);
await shot('arrival');
await landed('white');

console.log('A hollow and a charm');
await page.evaluate(() => {
  const { world } = window.__white;
  world.secondAt[0] = 0;
  const mine = world.foes.filter((foe) => foe.home.y > 6700 && Math.abs(foe.home.x + 320) < 800);
  world.foes = world.foes.filter((foe) => !mine.includes(foe) || foe === mine[0]);
  Object.assign(mine[0], { life: 0.5, x: -320, y: 7560, alert: 0 });
  Object.assign(world.top, { x: -320, y: 7640, vx: 0, vy: 0, safe: 30 });
  world.shots.push({ id: 9001, kind: 'thrown', x: -320, y: 7600, vx: 0, vy: -900, r: 13, life: 1, age: 0 });
});
await until('two charms', () => window.__white.world.gifts.filter(({ age }) => age > 1).length === 2);
await shot('offer');
let held = [];
for (let i = 0; i < 160; i++) {
  const { d, done } = await page.evaluate(() => {
    const { top, gifts, charms } = window.__white.world;
    return { d: [gifts[0].x - top.x, gifts[0].y - top.y], done: charms.length };
  });
  if (done) break;
  const want = [];
  if (Math.abs(d[0]) > 24) want.push(d[0] > 0 ? 'ArrowRight' : 'ArrowLeft');
  if (Math.abs(d[1]) > 24) want.push(d[1] > 0 ? 'ArrowDown' : 'ArrowUp');
  for (const key of held) if (!want.includes(key)) await page.keyboard.up(key);
  for (const key of want) if (!held.includes(key)) await page.keyboard.down(key);
  held = want;
  await page.waitForTimeout(60);
}
for (const key of held) await page.keyboard.up(key);
const mine = await page.evaluate(() => [...window.__white.world.charms]);
check(`rolled over ${mine}`, mine.length === 1);
await shot('taken');
check('written down', (await saved()).trip.charms.join() === mine.join());

console.log('Pause and settings');
await press('KeyP');
await onPage('paused');
await shot('pause');
await choose('Settings', 'ArrowDown');
await onPage('settings');
await press('ArrowDown', 'ArrowLeft', 'ArrowLeft');
check('music turned down', (await page.evaluate(() => localStorage.getItem('pluck.white.music'))) === '80');
await shot('settings');
await press('Escape');
await onPage('paused');
await press('Escape');
await landed('white');

console.log('Another key for the dash, another window, and a key held down all the while');
await press('KeyP');
await onPage('paused');
await choose('Settings', 'ArrowDown');
await onPage('settings');
await page.click('[data-code=KeyZ]');
await press('KeyV');
check('dash is on V', (await page.locator('[data-code=KeyZ]').textContent()).includes('V'));
await page.click('[name=isBig]');
await shot('bigger');
await page.click('[name=isBig]');
await page.click('[data-code=KeyZ]');
await press('KeyZ', 'Escape');
await onPage('paused');
await press('Escape');
await landed('white');
await page.evaluate(() => dispatchEvent(new Event('blur')));
await onPage('paused');
await page.evaluate(() => dispatchEvent(new Event('focus')));
await page.keyboard.down('ArrowUp');
await page.keyboard.press('Escape');
await landed('white');
await page.keyboard.down('ArrowUp');
check('still held', await page.evaluate(() => window.__white.read().y < -0.9));
await page.keyboard.up('ArrowUp');

console.log('Shut in the middle of a land, and back');
await page.reload();
await onPage('home');
await shot('back');
await press('Enter');
await landed('white');
check(
  'the hollow and the charm are still yours',
  await page.evaluate(
    (mine) =>
      window.__white.world.clearedAt[0] >= 0 &&
      window.__white.world.charms.join() === mine &&
      !window.__white.world.gifts.length,
    mine.join(),
  ),
);

console.log('The ending and on');
await free();
await onPage('won');
await page.waitForTimeout(500);
await shot('ending');
check('the next land waits', (await saved()).trip.land === 'garden');
await press('Enter');
await page.waitForTimeout(350);
await shot('cover');
await until('the garden', () => document.querySelector('.arrival.on')?.textContent.includes('Garden'));
await shot('garden');
await landed('garden');
check('with your charm', (await page.evaluate(() => window.__white.world.charms.join())) === mine.join());

console.log('Reload, continue');
await page.reload();
await onPage('home');
await shot('continue');
check('it says where', (await page.locator('.page .main').textContent()).includes('Garden'));
await press('Enter');
await landed('garden');
check('with your charm', (await page.evaluate(() => window.__white.world.charms.join())) === mine.join());

console.log('Meeting its creature, once, and freeing it');
const toBowl = () =>
  page.evaluate(() => {
    const { world } = window.__white;
    world.foes.length = 0;
    Object.assign(world.top, { x: 0, y: 930, vx: 0, vy: 0, lift: 0, down: -1, safe: 9 });
  });
await toBowl();
await skip('meeting');
check('it has been met', (await saved()).met.includes('garden'));
await toBowl();
await page.waitForTimeout(1500);
check(
  'and only once',
  (await page.evaluate(() => window.__white.shell.stage.theatre.scene?.name)) === undefined,
);
await page.evaluate(() => {
  const { game, world } = window.__white;
  Object.assign(game.creature.flower, { mood: 'freed', since: 0 });
  Object.assign(world.boss, { mood: 'freed', since: 0, wounds: 3 });
  world.events.push({ type: 'boss-freed', x: 0, y: 0 });
});
await skip('freeing');
await onPage('won');
await shot('freed');
await press('Enter');
await landed('loom');

console.log('Every land after that, to the end of the journey');
for (let i = 0; i < 6; i++) {
  await free();
  await onPage('won');
  const isLast = (await page.locator('.page .main').textContent()) === 'On';
  if (isLast) break;
  await press('Enter');
  await until(
    'down',
    () =>
      window.__white.world.phase === 'play' &&
      window.__white.world.thrown < 0 &&
      !window.__white.shell.isBusy,
  );
}
await press('Enter');
await skip('dance');
await onPage('finale');
await page.waitForTimeout(1500);
await shot('finale');
await press('Enter');
await onPage('home');
check('nothing to continue', !(await saved()).trip);
await shot('home');

console.log('How it began, once more, and home');
const pottering = () =>
  until('about at home', () => window.__white.world.phase === 'play' && !document.body.dataset.page);
await choose('Home');
await pottering();
await press('KeyP');
await onPage('paused');
await choose('How it began', 'ArrowDown');
await skip('opening');
await onPage('home');
await choose('Home');
await pottering();
await page.waitForTimeout(1500);
await shot('at-home');
await page.evaluate(() => Object.assign(window.__white.world.top, { x: -270, y: -420, vx: 0, vy: 0 }));
await page.waitForTimeout(700);
await shot('at-a-gate');
await page.evaluate(() => Object.assign(window.__white.world.top, { vx: -400, vy: -628 }));
await page.keyboard.down('ArrowUp');
await until('through the gate', () => window.__white.game.country.land.id === 'white');
await page.keyboard.up('ArrowUp');
await landed('white');
check('only a visit', !(await saved()).trip);
await press('KeyP');
await onPage('paused');
await choose('Back', 'ArrowDown');
await onPage('home');

console.log('The lands you have reached');
await choose('Lands');
await onPage('lands');
await page.waitForTimeout(400);
await shot('lands');
const first = await page.evaluate(() => window.__white.game.country.land.id);
await press('ArrowLeft');
await until(
  'another land behind the words',
  (first) => window.__white.game.country.land.id !== first && !window.__white.shell.isBusy,
  first,
);
await page.waitForTimeout(700);
await shot('lands-other');
const other = await page.evaluate(() => window.__white.game.country.land.id);
await choose('Restless', 'ArrowDown');
await onPage('choose');
await shot('choose');
await choose('Go', 'ArrowDown');
await landed(other);
check('restless', (await page.evaluate(() => window.__white.world.way)) === 'restless');
await press('KeyP');
await onPage('paused');
await choose('Start', 'ArrowDown');
await landed(other);
check('still restless', (await page.evaluate(() => window.__white.world.way)) === 'restless');
await free();
await onPage('won');
await shot('restless-ending');
check('a restless best', !!(await saved()).bests[other].restless);
await choose('Lands');
await onPage('lands');
await shot('lands-restless');
await press('Escape');
await onPage('home');

console.log('The games');
const games = async () => {
  await choose('Games');
  await until('page games', () => document.querySelector('.page.games'));
};
const leaveIt = async () => {
  await press('KeyP');
  await onPage('paused');
  await choose('Back', 'ArrowDown');
  await onPage('home');
};
await games();
await shot('games');
await choose('Two Tops');
await landed('two');
await page.keyboard.down('KeyA');
await page.keyboard.down('ArrowRight');
await until('two at once', () => {
  const { second } = window.__white.game.creature;
  return second.intent.x === 1;
});
await page.keyboard.up('KeyA');
await page.keyboard.up('ArrowRight');
await shot('two');
await leaveIt();
await games();
await choose('The Cup');
await landed('cup');
await shot('cup');
await page.evaluate(() => Object.assign(window.__white.game.creature, { beaten: 4, falls: 3, since: 9 }));
await onPage('won');
await shot('cup-ending');
await choose('Home');
await pottering();
await leaveIt();
check('four beaten', (await saved()).cup?.round === 4);

console.log('The creatures');
await games();
await choose('Creatures');
await onPage('choose');
await choose('Go', 'ArrowDown');
for (let i = 0; i < 6; i++) {
  await until(
    'at a creature',
    () =>
      window.__white.world.way === 'creature' &&
      window.__white.world.phase === 'play' &&
      window.__white.world.thrown < 0 &&
      !window.__white.shell.isBusy,
  );
  if (!i) await shot('creature');
  await free();
  await onPage('won');
  const isLast = (await page.locator('.page .main').textContent()) === 'On';
  await press('Enter');
  if (isLast) break;
}
await onPage('finale');
await page.waitForTimeout(1200);
await shot('creatures-end');
check('a best of its own', !!(await saved()).creatures);
await press('Enter');
await onPage('home');

console.log('A new journey while one is running');
await choose('New journey');
await landed('white');
await press('KeyP');
await onPage('paused');
await choose('Back', 'ArrowDown');
await onPage('home');
await choose('New journey');
check('asks once more', (await page.locator('.page .at').textContent()).startsWith('Leave'));
await shot('sure');
await press('Enter');
await landed('white');

console.log('Shut the moment the creature is free');
await page.evaluate(() => (window.__white.world.boss.mood = 'freed'));
await page.reload();
await onPage('home');
check('it stays free', (await saved()).trip.land === 'garden');

console.log('A broken save, and no storage at all');
await page.evaluate(() => {
  addEventListener('pagehide', (event) => event.stopImmediatePropagation(), true);
  localStorage.setItem(
    'pluck.journey',
    '{"trip":{"land":"white","charms":7,"done":"x"},"bests":[],"reached":3',
  );
  localStorage.setItem(
    'pluck.journey.spare',
    '{"trip":{"land":"white","charms":7,"done":"x"},"bests":[],"reached":3}',
  );
});
await page.reload();
await onPage('home');
await context.addInitScript(() =>
  Object.defineProperty(window, 'localStorage', {
    get() {
      throw new Error('no storage');
    },
  }),
);
await page.reload();
await onPage('home');
await press('Enter');
await landed('white');

await end();
