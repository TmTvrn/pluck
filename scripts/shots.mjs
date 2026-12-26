#!/usr/bin/env node
// Photographs a land at fixed moments, so that everybody judges the same pictures, or while a bot plays it.
//   node scripts/shots.mjs                         every scene of the White World, into captures/white
//   node scripts/shots.mjs shore fight             only these
//   node scripts/shots.mjs --land=garden shut      in another land. white, garden and loom have scenes, all have `title`
//   node scripts/shots.mjs run                     the honest bot plays it, a picture every few seconds. Look at this before
//                                                  you call something finished: posed scenes flatter. --skill=newcomer
//                                                  --seed=3 --every=2
//   node scripts/shots.mjs --do="w.start(); w.step(1)" mine   a scene of your own, with the tools of that land
//   --out=DIR --size=1920x1080, and --bare leaves out the words
import { names, openGame, option, sizeOr } from './lib/game.mjs';

/** The files in shots/ with the scenes of each land. */
const FILES = { white: ['white'], garden: ['garden', 'bud'], loom: ['loom'] };

const land = option('land', 'white');
const sets = await Promise.all(
  (FILES[land] ?? []).map(async (file) => ({ file, ...(await import(`./shots/${file}.mjs`)) })),
);
if (!sets.length) sets.push({ file: 'plain', ...(await import('./shots/plain.mjs')) });
const wanted = names.length
  ? names
  : option('do')
    ? ['mine']
    : sets.flatMap(({ scenes }) => Object.keys(scenes));

const game = await openGame(land);
const viewport = sizeOr('1280x720');
for (const name of wanted) {
  const set = option('do') ? sets[0] : sets.find(({ scenes, runs }) => name in scenes || name in runs);
  if (!set) {
    game.fail(`${land} has no scene "${name}"`);
    continue;
  }
  const page = await game.still(name, `land=${land}`, { viewport });
  await (name in set.runs ? film(page, name, set) : pose(page, name, set));
  await page.close();
}
await game.close();

/** What it costs to draw goes with every picture. */
async function shoot(page, name, about = '') {
  const { calls, triangles } = await page.evaluate(() => {
    const { view, draw } = window.__white;
    draw();
    return view.renderer.info.render;
  });
  await page.screenshot({ path: game.file(`${name}.png`) });
  console.log(`${name.padEnd(12)} calls=${calls} triangles=${triangles} ${about}`);
}

async function pose(page, name, { file }) {
  await page.evaluate(
    async ({ file, name, own }) => {
      const { before, scenes, tools } = await import(`/scripts/shots/${file}.mjs`);
      before?.(name);
      if (own) new Function('w', ...Object.keys(tools), own)(window.__white, ...Object.values(tools));
      else scenes[name]();
    },
    { file, name, own: option('do') },
  );
  await shoot(page, name);
}

async function film(page, name, { file, runs }) {
  const every = Number(option('every', runs[name].lasts));
  const asks = {
    ...(option('seed') && { seed: Number(option('seed')) }),
    ...(option('skill') && { skill: option('skill') }),
  };
  await page.evaluate(
    async ({ file, name, asks }) => {
      const { runs } = await import(`/scripts/shots/${file}.mjs`);
      window.__play = await runs[name].begin(asks);
    },
    { file, name, asks },
  );
  for (let shot = 0; shot < runs[name].many; shot++) {
    const now = await page.evaluate((every) => {
      const w = window.__white;
      w.step(every, () => window.__play());
      const { time, phase, top, boss, paint } = w.world;
      const about = `${time.toFixed(1)} s ${boss.mood} wounds=${boss.wounds} blades=${top.blades.filter(Boolean).length} colour=${paint.share.toFixed(2)}`;
      return { about, isWon: phase === 'won' };
    }, every);
    await shoot(page, `${name}-${String(shot).padStart(2, '0')}`, now.about);
    if (now.isWon) break;
  }
}
