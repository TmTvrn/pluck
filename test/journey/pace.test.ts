// Frames of any length in, an even picture out. The land itself is played exactly as if nobody were looking.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Pace, frameTime } from '../../src/journey/pace.ts';
import { PLACES } from '../../src/journey/places.ts';
import type { Intent } from '../../src/engine/model/index.ts';
import { NO_INTENT } from '../../src/engine/model/index.ts';
import { Game, MOVE, TICK } from '../../src/engine/sim/index.ts';
import { WHITE } from '../../src/lands/white/sim/index.ts';

const right: Intent = { ...NO_INTENT, x: 1 };
function empty(): Game {
  const game = new Game(5, WHITE);
  game.start();
  game.world.foes.length = game.world.stalks.length = game.world.drops.length = 0;
  return game;
}

/** Something that runs along at an even speed. By how much its steps on the screen differ from even ones, as a share. */
function judder(frames: Iterable<number>, isSmooth: boolean): number {
  const { world } = empty();
  const { top } = world;
  const game = { world, creature: {}, tick: () => void (top.x += 400 * TICK) };
  const pace = new Pace();
  let [last, worst, n] = [NaN, 0, 0];
  for (const frame of frames) {
    pace.advance(game, frame, right);
    let x = top.x;
    if (isSmooth) pace.show(() => (x = top.x));
    if (n++ > 3) worst = Math.max(worst, Math.abs((x - last) / frame / 400 - 1));
    last = x;
  }
  return worst;
}
function* screen(rate: number, wobble = 0): Generator<number> {
  for (let i = 0; i < rate; i++) yield (1 / rate) * (1 + wobble * Math.sin(i * 2.1));
}

test('things move evenly on the screen at 60, 90, 120, 144 and 240 Hz, and when frames are uneven', () => {
  for (const rate of [60, 90, 120, 144, 165, 240]) {
    const off = judder(screen(rate), true);
    assert.ok(off < 0.001, `${rate} Hz: steps differ by ${(off * 100).toFixed(1)}%`);
  }
  assert.ok(judder(screen(90, 0.3), true) < 0.001);
  // And that this is what does it: without it a step at 144 Hz is now and then no step at all.
  assert.ok(judder(screen(144), false) > 0.5);
});

test('showing the moment between two ticks changes nothing in any land', () => {
  for (const { country } of PLACES) {
    const [seen, unseen] = [new Game(7, country), new Game(7, country)];
    for (const game of [seen, unseen]) game.start();
    const [a, b] = [new Pace(), new Pace()];
    for (let i = 0; i < 900; i++) {
      const intent = {
        x: Math.sin(i / 40),
        y: -1,
        shoot: i % 90 < 60,
        hold: i % 90 >= 60,
        dash: i % 50 === 0,
      };
      const frame = 1 / 100 + 0.004 * Math.sin(i);
      a.advance(seen, frame, intent);
      b.advance(unseen, frame, intent);
      a.show(() => {});
    }
    assert.deepEqual(seen.world, unseen.world, country.land.id);
  }
});

test('a long hitch neither jumps nor sets off a race to catch up', () => {
  assert.equal(frameTime(3), 1 / 60);
  assert.equal(frameTime(0.2), 0.05);
  assert.equal(frameTime(-1), 0);
  const game = empty();
  const pace = new Pace();
  for (const took of [1 / 60, 0.2, 5, 0.09]) {
    const { time } = game.world;
    pace.advance(game, frameTime(took), NO_INTENT);
    assert.ok(game.world.time - time < 0.05 + TICK * 1.01);
  }
});

test('a dash pressed a little too early happens at the first moment it can', () => {
  const game = empty();
  const pace = new Pace();
  game.world.top.dashRest = 0.1;
  pace.advance(game, 1 / 60, { ...right, dash: true });
  let at = -1;
  for (let i = 0; i < 30 && at < 0; i++) {
    pace.advance(game, 1 / 60, right);
    if (game.takeEvents().some(({ type }) => type === 'dash')) at = game.world.time;
  }
  assert.ok(at > 0.09 && at < 0.13, `dashed at ${at}`);
  assert.ok(Math.hypot(game.world.top.vx, game.world.top.vy) > MOVE.cruise);
  // One press, one dash.
  for (let i = 0; i < 60; i++) pace.advance(game, 1 / 60, right);
  assert.ok(!game.takeEvents().some(({ type }) => type === 'dash'));
  // Much too early is not remembered.
  game.world.top.dashRest = 0.5;
  pace.advance(game, 1 / 60, { ...right, dash: true });
  for (let i = 0; i < 60; i++) pace.advance(game, 1 / 60, right);
  assert.ok(!game.takeEvents().some(({ type }) => type === 'dash'));
});

test('standing still after a heavy blow eats no press, and none is lost between two ticks', () => {
  const game = empty();
  const pace = new Pace();
  pace.feel([{ type: 'boss-freed', x: 0, y: 0 }]);
  pace.advance(game, 1 / 60, { ...right, dash: true }, { shoot: true, hold: false });
  assert.equal(game.world.time, 0);
  let events: string[] = [];
  for (let i = 0; i < 60; i++) {
    pace.advance(game, 1 / 60, right);
    events = events.concat(game.takeEvents().map(({ type }) => type));
  }
  assert.ok(events.includes('dash'));
  assert.equal(events.filter((type) => type === 'shoot').length, 1);
  // Four pictures for every tick: the press falls on one without.
  const quick = empty();
  const fine = new Pace();
  fine.advance(quick, 1 / 480, { ...right, dash: true });
  for (let i = 0; i < 8; i++) fine.advance(quick, 1 / 480, right);
  assert.ok(quick.takeEvents().some(({ type }) => type === 'dash'));
});
