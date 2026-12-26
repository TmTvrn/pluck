// The scenes: once only, any button ends them, and nothing can happen to you in one.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WHITE, Game, TICK } from '../../src/white/sim/index.ts';
import type { GameEvent } from '../../src/white/model/index.ts';
import { NO_INTENT } from '../../src/white/model/index.ts';
import { PLACES } from '../../src/journey/places.ts';
import { Journey } from '../../src/journey/journey.ts';
import { Book } from '../../src/journey/save.ts';
import { MEETS, Theatre, isMeeting, meeting } from '../../src/journey/story/index.ts';
import { along, dress, during } from '../../src/journey/story/theatre.ts';

const LANDS = PLACES.map(({ country }) => country.land.id);
const book = (kept: Record<string, string> = {}): Book =>
  new Book(
    { getItem: (key) => kept[key] ?? null, setItem: (key, value) => void (kept[key] = value) },
    LANDS,
    [],
  );

test('you meet every creature once, also after a reload', () => {
  const kept = {};
  const journey = new Journey(book(kept), LANDS);
  journey.begin(3);
  assert.ok(journey.meets());
  assert.equal(journey.meets(), false, 'not again on a retry');
  const later = new Journey(book(kept), LANDS);
  later.resume();
  assert.equal(later.meets(), false);
  later.visit('garden');
  assert.ok(later.meets(), 'the next one is new');
});

test('you meet it at the edge of its bowl, before it can wake', () => {
  const { world } = new Game(7, WHITE);
  assert.equal(isMeeting(world), false, 'not at the title');
  world.phase = 'play';
  Object.assign(world.top, { x: 0, y: 1200 });
  assert.equal(isMeeting(world), false, 'not from afar');
  Object.assign(world.top, { x: 0, y: 960 });
  assert.ok(isMeeting(world));
  world.top.lift = 40;
  assert.equal(isMeeting(world), false, 'not in the air');
  world.top.lift = 0;
  world.boss.mood = 'awake';
  assert.equal(isMeeting(world), false, 'not when it is awake already');
});

test('a scene ends by itself or by any button, and says so once', () => {
  const theatre = new Theatre();
  const ends: boolean[] = [];
  const scene = { name: 'one', lasts: 1, deaf: 0.3, ends: (isSkipped: boolean) => void ends.push(isSkipped) };
  assert.equal(theatre.skip(), false, 'nothing is on: the button is for the game');
  theatre.play(scene);
  theatre.advance(0.1);
  assert.ok(theatre.skip(), 'too early, but it does nothing else either');
  assert.ok(theatre.scene);
  theatre.advance(0.3);
  assert.ok(theatre.skip());
  assert.equal(theatre.scene, undefined);
  theatre.play(scene);
  for (let i = 0; i < 20; i++) theatre.advance(0.1);
  assert.deepEqual(ends, [true, false]);
});

for (const { country } of PLACES)
  test(`meeting ${country.land.creature} leaves the land exactly as it was, and takes under three seconds`, () => {
    const game = new Game(7, country);
    const { world, creature } = game;
    game.start();
    Object.assign(world.top, { x: 40, y: 960 });
    game.tick(NO_INTENT);
    game.takeEvents();
    const about = (): string =>
      JSON.stringify([world, creature], (key, value: unknown) =>
        key === 'world' && value === world ? 0 : value,
      );
    const before = about();
    const scene = meeting(game, () => {});
    assert.ok(scene.holds, 'nothing moves, so nothing can hurt');
    assert.ok(MEETS < 3);
    let told = 0;
    for (let t = 1 / 60; t < scene.lasts; t += 1 / 60) {
      const moment = { t, dt: 1 / 60, world, calm: false };
      const tells: GameEvent[] = [];
      const undo = scene.pose!(moment, tells);
      told += tells.length;
      undo?.();
      assert.equal(about(), before, `at ${t.toFixed(2)}`);
      assert.ok(scene.film!(moment)!.share <= 1);
    }
    assert.ok(told > 0, 'it can be heard');
  });

test('the camera goes through every mark and starts and ends at rest', () => {
  const marks = [
    [0, 0, 500, 200, 0, 0, 0],
    [1, 1, 700, 300, 10, 0, 0],
    [3, 3, 400, 100, 20, 0, 0],
  ] as const;
  for (const [t, way, far, high, x] of marks) {
    const { eye, at } = along(marks, t);
    assert.ok(Math.abs(eye[0] - (x + Math.sin(way) * far)) < 1e-6);
    assert.ok(Math.abs(eye[1] - high) < 1e-6);
    assert.ok(Math.abs(at[0] - x) < 1e-6);
  }
  const slow = along(marks, 0.02).eye[0] - along(marks, 0).eye[0];
  assert.ok(Math.abs(slow) < 5);
  assert.equal(during(0, 1, 2, 3, 1.5), 1);
  const it = { a: 1, b: 2 };
  dress(it, { a: 5 })();
  assert.deepEqual(it, { a: 1, b: 2 });
  assert.ok(TICK > 0);
});
