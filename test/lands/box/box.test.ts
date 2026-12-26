import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOX_LAND, COURSES, HUM } from '../../../src/lands/box/sim/index.ts';
import type { GameEvent } from '../../../src/engine/model/index.ts';
import { NO_INTENT, outside } from '../../../src/engine/model/index.ts';
import { TICK, fire, makeTop } from '../../../src/engine/sim/index.ts';
import type { HumGame } from './support.ts';
import { alongRow, boxGame, humBot, humGame, play } from './support.ts';
import { walkMusicBox } from './walker.ts';

const run = (game: HumGame, seconds: number, x = 0, y = 0): GameEvent[] => {
  const heard: GameEvent[] = [];
  for (let i = 0; i < seconds / TICK; i++) {
    game.tick({ ...NO_INTENT, x, y });
    heard.push(...game.takeEvents());
  }
  return heard;
};

test('every bar lies on the floor, near enough to the next one to be played', () => {
  boxGame();
  for (const { bars } of COURSES)
    bars.forEach((bar, i) => {
      assert.ok(outside(bar.x, bar.y) < -60, `${bar.x}, ${bar.y}`);
      const next = bars[i + 1];
      if (next) assert.ok(Math.hypot(next.x - bar.x, next.y - bar.y) < 125);
    });
  assert.equal(BOX_LAND.hollows.length, 3);
});

test('a row played to its end rings a chord that bowls thieves over; half a row does not', () => {
  const game = boxGame();
  const { world, box } = game;
  const row = box.rows[0]!;
  const thief = world.foes.find(({ id }) => id === -600)!;
  world.foes = [thief];
  Object.assign(world.top, makeTop({ x: row.bars[0]!.x + 15, y: row.bars[0]!.y + 90 }), { safe: 99 });
  const { life } = thief;
  let chords = 0;
  for (let i = 0; i < 3 / TICK && !chords; i++) {
    game.tick({ ...alongRow(game, row), shoot: false });
    chords += game.takeEvents().filter(({ type }) => type === 'chord').length;
  }
  assert.equal(chords, 1);
  run(game, 0.5);
  assert.ok(thief.life < life && thief.mood === 'dizzy');

  const half = boxGame();
  const [a] = half.box.rows[0]!.bars;
  Object.assign(half.world.top, makeTop({ x: a!.x, y: a!.y + 60 }), { safe: 99 });
  const heard = [...run(half, 0.45, -0.2, -1), ...run(half, 0.8), ...run(half, 0.8, -0.2, -1)];
  assert.ok(heard.some(({ type }) => type === 'chime'));
  assert.ok(!heard.some(({ type }) => type === 'chord'));
});

test('the blades of Old Hum stop a bolt, and under its high side one gets in', () => {
  const game = humGame();
  const { world, hum, box } = game;
  Object.assign(world.top, { safe: 999 });
  run(game, 0.8);
  world.boss.mood = 'awake';
  const { life } = world.boss;
  const blade = 1;
  box.low = box.turn + ((blade + 0.37) * Math.PI) / 3;
  const angle = box.low;
  assert.ok(!hum.isOpenTo(angle));
  fire(world, 'bolt', Math.cos(angle) * 260, Math.sin(angle) * 260, angle + Math.PI, 1150);
  run(game, 0.12);
  assert.equal(world.boss.life, life);
  assert.ok(box.blades[blade]!.holds < HUM.holds);
  const high = box.low + Math.PI;
  assert.ok(hum.isOpenTo(high));
  fire(world, 'bolt', Math.cos(high) * 260, Math.sin(high) * 260, high + Math.PI, 1150);
  run(game, 0.16);
  assert.ok(world.boss.life < life);
});

test('Old Hum falls after three wounds, and only running round it sets it free', () => {
  const game = humGame(5);
  for (let i = 0; i < 200 / TICK && game.hum.mood !== 'falling'; i++) game.tick(humBot(game));
  assert.equal(game.hum.mood, 'falling');
  game.world.top.safe = 0;
  const blades = game.world.top.blades.filter(Boolean).length;
  run(game, 6);
  assert.equal(game.hum.mood, 'falling');
  // Nothing hurts any more.
  assert.equal(game.world.top.blades.filter(Boolean).length, blades);
  play(game, 14, humBot);
  assert.equal(game.hum.mood, 'freed');
  assert.equal(game.world.phase, 'won');
});

test('the Music Box can be walked from shore to Old Hum by good hands and new ones', () => {
  for (const isGood of [true, false]) {
    const { wonAt, hollows, stuck, counts } = walkMusicBox(isGood, 1, 500);
    assert.ok(wonAt > 60, `never freed it: ${hollows.join()}`);
    assert.equal(hollows.length, 3);
    assert.ok(stuck < 5, `went nowhere for ${stuck} s`);
    assert.ok((counts.chord ?? 0) >= 4, 'nobody made music');
  }
});
