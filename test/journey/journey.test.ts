import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Journey } from '../../src/journey/journey.ts';
import type { Store } from '../../src/journey/save.ts';
import { Book } from '../../src/journey/save.ts';

const LANDS = ['white', 'garden', 'loom'];
const CHARMS = ['drum', 'needle', 'yoyo'];
function table(): { store: Store; open: () => Journey } {
  const kept: Record<string, string> = {};
  const store: Store = {
    getItem: (key) => kept[key] ?? null,
    setItem: (key, value) => void (kept[key] = value),
  };
  return { store, open: () => new Journey(new Book(store, LANDS, CHARMS), LANDS) };
}
const halfway = {
  hollows: [true, false],
  rest: 2,
  points: 500,
  time: 40,
  falls: 0,
  trails: [1, 3],
  waiting: [0],
};

test('the first time there is nothing to continue, and the title shows the first land', () => {
  const journey = table().open();
  assert.equal(journey.canContinue, false);
  assert.equal(journey.home, 'white');
});

test('leave in the middle of a land and come back to it, charms and all', () => {
  const { open } = table();
  const before = open();
  before.begin(5);
  before.keep(['drum'], halfway);
  const after = open();
  assert.ok(after.canContinue);
  after.resume();
  assert.equal(after.land, 'white');
  assert.deepEqual(after.setup(), { charms: ['drum'], luck: 5, way: 'plain', from: halfway });
  after.again();
  assert.deepEqual(after.setup(), { charms: [], luck: 5, way: 'plain' }, 'over again as you came into it');
});

test('from land to land with your charms, and a total at the end', () => {
  const { open } = table();
  const journey = open();
  journey.begin(5);
  assert.equal(journey.won({ points: 100, time: 10 }, ['drum']).next, 'garden');
  // The window is shut on the ending: the next land waits.
  const later = open();
  later.resume();
  assert.equal(later.land, 'garden');
  assert.deepEqual(later.setup().charms, ['drum']);
  later.keep(['drum', 'yoyo'], halfway);
  later.won({ points: 200, time: 20 }, ['drum', 'yoyo']);
  assert.ok(later.goOn());
  assert.equal(later.land, 'loom');
  assert.deepEqual(later.setup().charms, ['drum', 'yoyo']);
  const { whole, next } = later.won({ points: 300, time: 30 }, ['drum', 'yoyo']);
  assert.equal(next, undefined);
  assert.deepEqual(whole, { points: 600, time: 60 });
  assert.equal(later.goOn(), false);
  assert.equal(open().canContinue, false, 'the journey is over');
  assert.deepEqual(open().book.saved.freed, LANDS);
  assert.deepEqual(open().book.saved.found, ['drum', 'yoyo']);
});

test('a land played again from its ending counts once', () => {
  const journey = table().open();
  journey.begin(5);
  journey.won({ points: 100, time: 10 }, ['drum']);
  journey.again();
  assert.deepEqual(journey.setup().charms, []);
  journey.won({ points: 150, time: 12 }, ['needle']);
  assert.deepEqual(journey.run.done, [{ land: 'white', points: 150, time: 12 }]);
  assert.deepEqual(journey.book.saved.bests.white!.plain, { points: 150, time: 10 });
});

test('a visit leaves the journey where it is', () => {
  const { open } = table();
  const journey = open();
  journey.begin(5);
  journey.keep(['drum'], halfway);
  journey.visit('white', 'restless', ['yoyo']);
  assert.equal(journey.setup().way, 'restless');
  journey.keep(['yoyo', 'needle'], { ...halfway, points: 9 });
  const verdict = journey.won({ points: 70, time: 9 }, ['yoyo', 'needle']);
  assert.deepEqual(verdict, {});
  assert.equal(journey.won({ points: 80, time: 9 }, []).before!.points, 70);
  const back = open();
  back.resume();
  assert.deepEqual(back.setup().from, halfway);
  assert.equal(back.book.saved.bests.white!.plain, undefined);
});

test('creatures only: those you have freed, in order, with a best of its own', () => {
  const { open } = table();
  const journey = open();
  journey.book.free('garden', 'plain', { points: 1, time: 1 });
  journey.book.free('white', 'plain', { points: 1, time: 1 });
  journey.meetCreatures(['drum', 'yoyo', 'needle']);
  assert.deepEqual(journey.run.order, ['white', 'garden']);
  assert.equal(journey.setup().way, 'creature');
  journey.won({ points: 10, time: 60 }, journey.run.charms);
  assert.ok(journey.goOn());
  assert.deepEqual(journey.won({ points: 20, time: 50 }, journey.run.charms).whole, {
    points: 30,
    time: 110,
  });
  assert.deepEqual(open().book.saved.creatures, { points: 30, time: 110 });
  assert.equal(journey.book.saved.bests.white!.plain!.points, 1, 'the land itself keeps its best');
});
