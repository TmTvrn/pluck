import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Store } from '../../src/journey/save.ts';
import { Book, anyStore, mend, nothing } from '../../src/journey/save.ts';

const LANDS = ['white', 'garden', 'loom'];
const CHARMS = ['drum', 'needle', 'yoyo'];
const memory = (kept: Record<string, string> = {}): Store & { kept: Record<string, string> } => ({
  kept,
  getItem: (key) => kept[key] ?? null,
  setItem: (key, value) => void (kept[key] = value),
});
const open = (store: Store): Book => new Book(store, LANDS, CHARMS);

test('a journey is still there after a reload', () => {
  const store = memory();
  const book = open(store);
  book.reach('white');
  assert.equal(book.free('white', 'plain', { points: 50_000, time: 120 }), undefined);
  book.reach('garden');
  book.saved.trip = {
    luck: 9,
    land: 'garden',
    charms: ['yoyo', 'drum'],
    brought: ['yoyo'],
    done: [{ land: 'white', points: 50_000, time: 120 }],
    from: { hollows: [true, false], rest: 3, points: 700, time: 20, falls: 1, trails: [1, 3], waiting: [0] },
  };
  book.write();
  assert.deepEqual(open(store).saved, book.saved);
});

test('a best is the most points and the least time', () => {
  const book = open(memory());
  book.free('white', 'plain', { points: 10, time: 90 });
  assert.deepEqual(book.free('white', 'plain', { points: 5, time: 60 }), { points: 10, time: 90 });
  book.free('white', 'restless', { points: 3, time: 70 });
  assert.deepEqual(book.saved.bests.white, {
    plain: { points: 10, time: 60 },
    restless: { points: 3, time: 70 },
  });
});

test('a save cut short falls back to the one before', () => {
  const store = memory();
  const book = open(store);
  book.reach('white');
  book.write();
  book.reach('garden');
  book.write();
  store.kept['pluck.journey'] = store.kept['pluck.journey']!.slice(0, 30);
  assert.deepEqual(open(store).saved.reached, ['white']);
});

test('nonsense is left out piece by piece', () => {
  const broken = {
    version: 99,
    reached: ['garden', 'atlantis', 4],
    freed: 'white',
    bests: { white: { plain: { points: NaN, time: 3 } }, garden: { plain: { points: 9, time: -3 } }, x: 1 },
    trip: {
      land: 'garden',
      luck: 'a',
      charms: ['drum', 'drum', 'sword'],
      done: [null, { land: 'white', points: 4 }],
    },
  };
  const saved = mend(broken, LANDS, CHARMS);
  assert.deepEqual(saved.reached, ['garden']);
  assert.deepEqual(saved.freed, []);
  assert.deepEqual(saved.bests, { garden: { plain: { points: 9, time: 0 } } });
  assert.deepEqual(saved.trip, {
    luck: 0,
    land: 'garden',
    charms: ['drum'],
    brought: [],
    done: [{ land: 'white', points: 4, time: 0 }],
  });
  for (const junk of [null, 3, 'x', [], { trip: { land: 'atlantis' } }])
    assert.deepEqual(mend(junk, LANDS, CHARMS), nothing());
});

test('what the first version kept is carried over', () => {
  const store = memory({
    'pluck.white.reached': 'garden',
    'pluck.white.score': '42000',
    'pluck.white.fastest': '95.5',
  });
  const { saved } = open(store);
  assert.deepEqual(saved.reached, ['white', 'garden']);
  assert.deepEqual(saved.freed, ['white']);
  assert.deepEqual(saved.bests, { white: { plain: { points: 42_000, time: 95.5 } } });
});

test('without any storage it lasts for the session', () => {
  const store = anyStore();
  store.setItem('a', '1');
  assert.equal(store.getItem('a'), '1');
});
