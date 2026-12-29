// The scenes: once only, any button ends them, and nothing can happen to you in one.
import { during } from '../../src/math/index.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Game, TICK } from '../../src/engine/sim/index.ts';
import type { GameEvent, World } from '../../src/engine/model/index.ts';
import { NO_INTENT } from '../../src/engine/model/index.ts';
import { furnish, isNew } from '../../src/journey/furnish.ts';
import { homeCountry } from '../../src/journey/home/index.ts';
import type { HomeScenery } from '../../src/journey/home/view/index.ts';
import { PLACES } from '../../src/journey/places.ts';
import { Journey } from '../../src/journey/journey.ts';
import { Book } from '../../src/journey/save.ts';
import type { Scene } from '../../src/journey/story/index.ts';
import {
  MEETS,
  Theatre,
  arriving,
  dance,
  fling,
  isMeeting,
  meeting,
  opening,
} from '../../src/journey/story/index.ts';
import { along, dress } from '../../src/journey/story/theatre.ts';
import type { Wave } from '../../src/journey/story/wave.ts';
import { WHITE } from '../../src/lands/white/sim/index.ts';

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

const journeyIn = (kept: Record<string, string>): Journey => new Journey(book(kept), LANDS);
const calls = (scene: Scene, world: World, calm = false): GameEvent['type'][] => {
  const heard: GameEvent[] = [];
  const dt = 1 / 60;
  for (let t = dt; t < scene.lasts; t += dt) {
    const moment = { t, dt, world, calm };
    scene.pose?.(moment, heard)?.();
    const film = scene.film?.(moment);
    if (film) assert.ok([...film.eye, ...film.at].every(Number.isFinite), `${scene.name} ${t}`);
    assert.ok(Number.isFinite(world.top.x + world.top.y + world.top.lift));
  }
  return heard.map(({ type }) => type);
};
const homely = (): { world: World; home: HomeScenery } => {
  const lands = PLACES.map(({ country }) => country.land.id);
  const game = new Game(7, homeCountry({ freed: lands, open: lands }));
  const home = { toys: [] } as unknown as HomeScenery;
  return { world: game.world, home };
};

test('how it began: the island goes white but for a round about the top, and the last bottle gets its surprise', () => {
  const { world, home } = homely();
  const blown: number[] = [];
  const wave = { blow: ({ id }: { id: number }) => blown.push(id) } as unknown as Wave;
  const scene = opening(world, home, wave, () => {});
  const heard = calls(scene, world);
  assert.equal(heard.filter((type) => type === 'blanch').length, 6);
  assert.equal(heard.filter((type) => type === 'chime').length, 10);
  assert.deepEqual(blown, [99]);
  const coloured = world.paint.amount.filter((amount) => amount > 0.5).length;
  assert.ok(coloured > 20 && coloured < world.paint.amount.length * 0.2, `${coloured}`);
  assert.equal(world.top.blades.filter(Boolean).length, 6);
});

test('the dance and the ways from land to land end where they should', () => {
  const { world, home } = homely();
  const heard = calls(
    dance(world, home, () => {}),
    world,
  );
  assert.ok(heard.includes('toss') && heard.filter((type) => type === 'chime').length > 20);
  const before = JSON.stringify(world.top);
  calls(
    fling(world, false, () => {}),
    world,
  );
  assert.equal(JSON.stringify(world.top), before);
});

test('how it began is told once, and only to somebody new', () => {
  const store: Record<string, string> = {};
  const fresh = journeyIn(store);
  assert.ok(isNew(fresh));
  assert.equal(furnish(fresh).freed.length, 6);
  fresh.opened();
  assert.ok(!isNew(fresh));
  assert.ok(!isNew(journeyIn(store)));
  assert.equal(furnish(fresh).freed.length, 0);
  // Nobody is free: there is one gate, and it leads out.
  assert.deepEqual(furnish(fresh).open, ['white']);
  fresh.through('white', 3);
  assert.equal(fresh.run.what, 'journey');
});

test('a gate leads on with your journey where it goes on, and elsewhere only to visit', () => {
  const journey = journeyIn({});
  journey.begin(5);
  journey.won({ points: 10, time: 60 }, []);
  assert.equal(journey.guests().next, 'garden');
  journey.through('white', 9);
  assert.equal(journey.run.what, 'visit');
  journey.through('garden', 9);
  assert.equal(journey.run.what, 'journey');
  assert.equal(journey.run.luck, 5);
  assert.equal(journey.land, 'garden');
});

test('whoever is free moves in at home, and only once', () => {
  const kept = {};
  const journey = journeyIn(kept);
  journey.begin(5);
  assert.deepEqual(journey.newcomers(), []);
  journey.won({ points: 10, time: 60 }, []);
  assert.deepEqual(journeyIn(kept).newcomers(), ['white']);
  assert.deepEqual(journeyIn(kept).newcomers(), []);
  const { world, home } = homely();
  const before = Array.from(world.paint.amount);
  const scene = arriving(
    world,
    home,
    ['white', 'pool'],
    () => undefined,
    () => {},
  );
  assert.ok(world.paint.share > 0);
  assert.notDeepEqual(Array.from(world.paint.amount), before);
  calls(scene, world);
  scene.ends!(true);
  assert.deepEqual(Array.from(world.paint.amount), before);
});
