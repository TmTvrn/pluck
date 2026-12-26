import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Intent } from '../../../src/engine/model/index.ts';
import { NO_INTENT } from '../../../src/engine/model/index.ts';
import { TICK } from '../../../src/engine/sim/index.ts';
import { BUD, isShut, middleOf, petalOver } from '../../../src/lands/garden/sim/index.ts';
import type { BudGame } from './support.ts';
import { budGame } from './support.ts';
import { play } from './bot.ts';

type Hands = (game: BudGame) => Partial<Intent>;
const still: Hands = () => ({});

function run(game: BudGame, seconds: number, hands: Hands = still, until?: () => boolean): void {
  for (let t = 0; t < seconds; t += TICK) {
    game.tick({ ...NO_INTENT, ...hands(game) });
    if (until?.()) return;
  }
}

/** Awake, with you parked out of reach. */
function awake(): BudGame {
  const game = budGame();
  game.start();
  Object.assign(game.world.top, { x: 0, y: 590 });
  run(game, 0.05);
  return game;
}
const until = (game: BudGame, mood: string, hands?: Hands): void => {
  run(game, 12, hands, () => game.flower.mood === mood);
  assert.equal(game.flower.mood, mood);
};
const park = (game: BudGame, x: number, y: number): void => {
  Object.assign(game.world.top, { x, y, vx: 0, vy: 0, safe: 0 });
};

test('It keeps a rhythm: shut, swelling, open, folding, shut', () => {
  const game = awake();
  const moods: string[] = [];
  run(game, 9, (g) => {
    park(g, 0, 700);
    if (moods.at(-1) !== g.flower.mood) moods.push(g.flower.mood);
    return {};
  });
  assert.deepEqual(moods.slice(0, 5), ['shut', 'swelling', 'open', 'folding', 'shut']);
});

test('A shut petal swallows three bolts and throws one shot back, which you can catch and throw to break it', () => {
  const game = awake();
  const { world, flower } = game;
  const layer = flower.layers[0]!;
  const angle = middleOf(layer, 0);
  const at = (r: number) => ({ x: Math.cos(angle) * r, y: Math.sin(angle) * r });
  const shoot = (kind: 'bolt' | 'thrown') => {
    const v = { vx: -Math.cos(angle) * 900, vy: -Math.sin(angle) * 900 };
    world.shots.push({ id: world.nextId++, kind, ...at(layer.r + 50), ...v, r: 9, life: 1, age: 0 });
    game.tick(NO_INTENT);
    run(game, 0.05);
  };
  for (let i = 0; i < BUD.swallows; i++) shoot('bolt');
  const back = world.shots.filter(({ kind }) => kind === 'pellet');
  assert.equal(back.length, 1);
  assert.ok(back[0]!.x * back[0]!.vx + back[0]!.y * back[0]!.vy > 0, 'it flies outward');
  assert.equal(layer.petals[0]!.life, BUD.petalLife);
  shoot('thrown');
  assert.equal(layer.petals[0]!.life, 1);
  shoot('thrown');
  assert.equal(layer.petals[0]!.life, 0);
});

test('Where the floor shows a petal falling is exactly where it hits, and between the tips you are safe', () => {
  for (const isUnder of [true, false]) {
    const game = awake();
    until(game, 'swelling');
    run(game, BUD.swell - BUD.still + 0.05);
    const layer = game.flower.layers[0]!;
    const angle = middleOf(layer, 1) + (isUnder ? 0 : Math.PI / layer.petals.length);
    const [x, y] = [
      Math.cos(angle) * (layer.r + layer.long * 0.85),
      Math.sin(angle) * (layer.r + layer.long * 0.85),
    ];
    assert.equal(petalOver(layer, x, y) >= 0, isUnder);
    run(
      game,
      0.9,
      (g) => (park(g, x, y), {}),
      () => layer.open >= 1,
    );
    const blades = game.world.top.blades.filter(Boolean).length;
    assert.equal(blades, isUnder ? 5 : 6);
  }
});

test('Open, a dash tears a petal off. Shut, the same dash bounces', () => {
  for (const mood of ['open', 'shut']) {
    const game = awake();
    if (mood === 'open') until(game, 'open');
    run(game, 0.3);
    const layer = game.flower.layers[0]!;
    const angle = middleOf(layer, 2);
    const from = layer.r + layer.long + 40;
    park(game, Math.cos(angle) * from, Math.sin(angle) * from);
    const push = { x: -Math.cos(angle), y: -Math.sin(angle) };
    game.tick({ ...NO_INTENT, ...push, dash: true });
    run(game, 0.12, () => push);
    const torn = layer.petals.filter(({ life }) => life <= 0).length;
    if (mood === 'open') assert.ok(torn >= 1);
    else {
      assert.equal(torn, 0);
      assert.ok(Math.hypot(game.world.top.x, game.world.top.y) > layer.r + BUD.half);
    }
  }
});

test('Folding petals throw you out, never hold you, and never hurt', () => {
  for (let slot = 0; slot < 12; slot++) {
    const game = awake();
    until(game, 'folding');
    game.world.shots.length = 0;
    const angle = (slot / 12) * Math.PI * 2;
    park(game, Math.cos(angle) * 190, Math.sin(angle) * 190);
    game.world.top.blades.fill(true);
    run(game, BUD.tremble + 0.9);
    assert.ok(isShut(game.flower.layers[0]!));
    const { top } = game.world;
    assert.ok(Math.hypot(top.x, top.y) > game.flower.layers[0]!.r, `${slot}: still inside`);
    assert.equal(top.blades.filter(Boolean).length, 6);
  }
});

test('Inside the bowl you can always get away, whatever you push', () => {
  const game = awake();
  let seed = 5;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0), seed / 2 ** 32);
  let push = { x: 0, y: -1 };
  let stuck = 0;
  let [x, y] = [0, 0];
  for (let i = 0; i < 120 * 90; i++) {
    if (i % 40 === 0) push = { x: random() * 2 - 1, y: random() * 2 - 1 };
    game.tick({ ...NO_INTENT, ...push, dash: random() < 0.01, shoot: random() < 0.5 });
    const { top } = game.world;
    assert.ok(Number.isFinite(top.x + top.y + top.vx + top.vy));
    if (i % 60) continue;
    stuck = Math.hypot(top.x - x, top.y - y) < 2 && top.down < 0 ? stuck + 1 : 0;
    assert.ok(stuck < 6, `stuck at ${Math.round(x)}, ${Math.round(y)}`);
    [x, y] = [top.x, top.y];
  }
});

test('An honest bot frees it, with a flower that is one petal ring larger after each wound', () => {
  for (const seed of [1, 2, 3, 4]) {
    const game = budGame(seed);
    game.start();
    const most = [0, 0, 0];
    run(
      game,
      150,
      (g) => {
        const { wounds } = g.world.boss;
        if (wounds < 3) most[wounds] = Math.max(most[wounds]!, g.flower.layers.length);
        return play(g);
      },
      () => game.world.phase === 'won',
    );
    const { time, top, boss } = game.world;
    console.log(
      `seed ${seed}: ${time.toFixed(1)}s, wounds ${boss.wounds}, blades ${top.blades.filter(Boolean).length}`,
    );
    assert.equal(game.world.phase, 'won');
    assert.deepEqual(most, [1, 2, 3]);
  }
});

test('The same hands give the same fight', () => {
  const [a, b] = [budGame(9), budGame(9)];
  for (const game of [a, b]) {
    game.start();
    run(game, 14, (g) => play(g));
  }
  assert.deepEqual(a.world.top, b.world.top);
  assert.deepEqual(a.flower, b.flower);
});

test('Free at last, it blooms once more and hurts nobody', () => {
  const game = awake();
  const { world, flower } = game;
  world.boss.wounds = 2;
  world.boss.life = 1;
  until(game, 'open', (g) => (park(g, 0, 640), {}));
  // The petals need a moment to fall before anything passes over them.
  run(game, 0.4, (g) => (park(g, 0, 640), {}));
  world.shots.push({ id: 1e6, kind: 'thrown', x: 0, y: 120, vx: 0, vy: -900, r: 13, life: 1, age: 0 });
  run(game, 4, (g) => (park(g, 0, 210), {}));
  assert.equal(world.boss.mood, 'freed');
  assert.equal(flower.layers.length, 3);
  assert.ok(flower.layers.every(({ open, grown }) => open > 0.95 && grown === 1));
  assert.equal(world.top.blades.filter(Boolean).length, 6);
});
