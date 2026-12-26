// Marbles: each is given once, for the right thing, and nobody loses one.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEEDS, DEED_IDS, Onlooker, keptDeeds } from '../../src/journey/deeds.ts';
import { Journey } from '../../src/journey/journey.ts';
import { Book, mend, nothing } from '../../src/journey/save.ts';
import type { EventType, GameEvent, World } from '../../src/engine/model/index.ts';
import { Game } from '../../src/engine/sim/index.ts';
import { WHITE } from '../../src/lands/white/sim/index.ts';

const at = (type: EventType, more: Partial<GameEvent> = {}): GameEvent => ({ type, x: 0, y: 0, ...more });
const land = (): World => new Game(1, WHITE).world;
const ids = (deeds: readonly { id: string }[]): string => deeds.map(({ id }) => id).join();
const whole = { lands: 6, charms: 15, isGold: () => false };

test('every marble has its own name, its own look and one way to earn it', () => {
  assert.equal(new Set(DEED_IDS).size, DEEDS.length);
  assert.equal(new Set(DEEDS.map(({ name }) => name)).size, DEEDS.length);
  assert.equal(new Set(DEEDS.map(({ glass }) => glass.join())).size, DEEDS.length);
  for (const { id, seen, kept } of DEEDS) assert.ok(!!seen !== !!kept, id);
});

test('three thieves in a second make popcorn, three in four seconds do not', () => {
  const have = ['burst'];
  for (const [gap, want] of [
    [0.4, 'three'],
    [2, ''],
  ] as const) {
    const [eyes, world] = [new Onlooker(), land()];
    let got = '';
    for (let i = 0; i < 3; i++) {
      world.time = 10 + i * gap;
      got += ids(eyes.look(world, [at('foe-burst')], have));
    }
    assert.equal(got, want);
  }
});

test('one scratch and the fight no longer counts as spotless; another land starts afresh', () => {
  const eyes = new Onlooker();
  const free = (world: World, ...before: EventType[]): string =>
    ids(
      eyes.look(
        world,
        [...before, 'boss-freed' as const].map((type) => at(type)),
        [],
      ),
    );
  assert.equal(free(land(), 'hurt', 'boss-wake'), 'unhurt');
  assert.equal(free(land(), 'boss-wake', 'hurt'), '');
  assert.equal(free(land()), '');
});

test('a hollow won with one blade counts though they all come back at that moment', () => {
  const [eyes, world] = [new Onlooker(), land()];
  world.top.blades.fill(false, 1);
  assert.equal(ids(eyes.look(world, [], [])), '');
  world.top.blades.fill(true);
  assert.equal(ids(eyes.look(world, [at('hollow')], [])), 'last');
  assert.equal(ids(eyes.look(world, [at('hollow')], [])), '');
});

test('what was done before there were marbles counts, and a marble is kept', () => {
  const saved = {
    ...nothing(),
    freed: ['a', 'b', 'c', 'd', 'e', 'f'],
    cup: { points: 1, time: 1, round: 7 },
  };
  assert.equal(ids(keptDeeds(saved, whole)), 'home,cup');
  const kept = new Map<string, string>();
  const store = {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, it: string) => void kept.set(key, it),
  };
  const journey = new Journey(new Book(store, ['white'], []), ['white']);
  journey.award(['burst', 'cup']);
  journey.award(['burst']);
  assert.deepEqual(new Book(store, ['white'], []).saved.deeds, ['burst', 'cup']);
  assert.deepEqual(mend({ deeds: ['cup', 'nonsense', 7] }, [], []).deeds, ['cup']);
});
