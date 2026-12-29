#!/usr/bin/env node
// Photographs a scene at several moments and lays them out on one sheet, to judge how it moves.
//   node scripts/scene-sheet.mjs --land=pool,box meeting         2.9 s of it, there and there, into captures/story
//   node scripts/scene-sheet.mjs --at=0.5,1,2 --size=640x360 freeing
//   node scripts/scene-sheet.mjs --do="w.start()" --at=1,2 mine   a scene of your own
//   --single also keeps every picture by itself, --bare leaves out the words, --calm turns on calm motion
import { has, names, openGame, option, sizeOr } from './lib/game.mjs';

/** How each begins, and when to look. */
const SCENES = {
  meeting: [
    `w.start(); w.world.foes.length = 0; Object.assign(w.world.top, { x: 60, y: 1000, vx: 0, vy: -300 }); w.shell.tells = false; w.step(1.2, (it) => { Object.assign(it.top, { x: 60, y: 1010, vx: 0, vy: 0 }); return {}; }); Object.assign(w.world.top, { x: 0, y: 930, vx: 0, vy: 0, lift: 0, down: -1 }); w.shell.tells = true`,
    [0.3, 0.6, 0.9, 1.1, 1.4, 1.7, 2, 2.3, 2.6, 3.1],
  ],
  freeing: [
    `w.start(); Object.assign(w.world.top, { x: 120, y: 420, vx: 200, vy: 0 }); w.shell.tells = false; w.step(1, (it) => { Object.assign(it.top, { x: 120, y: 420, vx: 0, vy: 0, safe: 1 }); return {}; }); free(); w.shell.tells = true; w.step(0.02)`,
    [0.4, 1, 1.6, 2.1, 2.6, 3.2, 3.9, 4.6, 5.3, 6, 7, 8.2],
  ],
};
/** Everybody is home, and everything is found. */
const everything = `w.shell.stage.home = () => ({ freed: ALL, open: ALL, next: 'garden', honours: { white: { plain: 3, restless: 2 }, garden: { plain: 1 }, loom: { plain: 2 }, wheel: { plain: 0 }, pool: { plain: 3 }, box: { plain: 2, restless: 3 } }, found: FOUND });`;
Object.assign(SCENES, {
  // Everybody home, and hardly anybody.
  home: [`${everything} w.start(7, 'home'); w.world.phase = 'title'; w.step(1)`, [0.5]],
  few: [
    `w.shell.stage.home = () => ({ freed: ['white', 'garden'], open: ['white', 'garden', 'loom'], next: 'loom', honours: { white: { plain: 2 }, garden: { plain: 1 } }, found: FOUND.slice(0, 5) }); w.start(7, 'home'); w.world.phase = 'title'; w.step(1)`,
    [0.5],
  ],
  opening: [
    `w.shell.isLongAgo = true; w.shell.stage.home = () => ({ freed: ALL, open: ALL, honours: {}, found: [] }); w.start(7, 'home'); void w.shell.tellOpening(() => {})`,
    [
      0.4, 1.6, 2.6, 3.6, 4.5, 5.6, 7, 8, 9, 10.2, 11.5, 12.8, 14, 15, 16, 17, 17.9, 18.6, 19.6, 21, 22, 22.7,
      23.6, 24.4, 25.4,
    ],
  ],
  dance: [
    `${everything} w.start(7, 'home'); w.shell.tellDance(() => {})`,
    [0.5, 1.6, 3.5, 5, 7, 9.5, 11.5, 14.5, 15.1, 16.5, 18, 21],
  ],
  // Everybody from near by.
  faces: [
    `${everything} w.start(7, 'home'); w.step(1); let k = 0; const at = [[-431,360],[-461,-317],[-112,-549],[301,-472],[545,-131],[482,284],[-349,-548],[0,784]]; w.shell.stage.theatre.play({ name: 'faces', lasts: 99, deaf: 99, film: ({ t }) => { const [x, y] = at[Math.min(7, Math.floor(t))]; return { eye: [x + 30, 190, y + 470], at: [x, 80, y], share: 1 }; } })`,
    [0.8, 1.8, 2.8, 3.8, 4.8, 5.8, 6.8, 7.8],
  ],
  roll: [`${everything} w.start(7, 'home'); w.step(2)`, [0.5]],
});
const viewport = sizeOr('640x360');
const game = await openGame('story');
const LANDED = ['meeting', 'freeing', 'mine'];
const list = (names.length ? names : ['mine']).flatMap((name) =>
  (LANDED.includes(name) ? option('land', 'white').split(',') : ['home']).map((land) => [name, land]),
);
for (const [name, land] of list)
  try {
    await photograph(name, land);
  } catch (error) {
    game.fail(`${name} ${land} ${error.message.slice(0, 600)}`);
  }
await game.close();

async function photograph(name, land) {
  const [does, moments] = SCENES[name] ?? ['', [0.5, 1, 2, 3]];
  const at = option('at')?.split(',').map(Number) ?? moments;
  const page = await game.still(name, `story&land=${land === 'home' ? 'white' : land}`, {
    viewport,
    reducedMotion: has('calm') ? 'reduce' : 'no-preference',
  });
  const pictures = [];
  let now = 0;
  const file = land === 'home' ? name : `${name}-${land}`;
  await page.evaluate(`(async () => {
  const w = window.__white;
  const ALL = ['white', 'garden', 'loom', 'wheel', 'pool', 'box'];
  const FOUND = (await import('/src/journey/furnish.ts')).CHARMS;
  /** The last blow, as the simulation tells it. */
  const free = () => {
    const { creature, world } = w.game;
    const it = creature.flower ?? creature;
    if ('mood' in it) Object.assign(it, { mood: 'freed', since: 0 });
    if (creature.flower) creature.flower.layers.length = 0;
    if (creature.coats) creature.coats.length = 0;
    Object.assign(world.boss, { mood: 'freed', since: 0, wounds: 3 });
    world.events.push({ type: 'boss-freed', x: 0, y: 0 });
  };
  window.free = free;
  ${option('do') ?? does};
})()`);
  for (const moment of at) {
    const stats = await page.evaluate((seconds) => {
      const w = window.__white;
      if (seconds > 0) w.step(seconds, window.player ?? {});
      w.draw();
      const { calls, triangles } = w.view.renderer.info.render;
      return `${calls} calls ${triangles} triangles, ${w.shell.stage.theatre.scene?.name ?? 'no scene'}`;
    }, moment - now);
    now = moment;
    const picture = await page.screenshot(has('single') ? { path: game.file(`${file}-${moment}.png`) } : {});
    pictures.push(`data:image/png;base64,${picture.toString('base64')}`);
    console.log(`${file} ${moment}: ${stats}`);
  }
  const columns = Number(option('columns') ?? Math.min(3, pictures.length));
  const sheet = await game.browser.newPage({
    viewport: { width: viewport.width * columns, height: viewport.height },
  });
  await sheet.setContent(
    `<body style="margin:0;display:grid;grid-template-columns:repeat(${columns},${viewport.width}px)">${pictures.map((src) => `<img src="${src}" style="display:block">`).join('')}</body>`,
  );
  await sheet.screenshot({ path: game.file(`${file}.png`), fullPage: true });
  await page.close();
  await sheet.close();
}
