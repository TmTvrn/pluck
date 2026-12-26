// Silk under tension: it stretches, throws, bats, slings, snaps, and never holds you.
import assert from 'node:assert/strict';
import test from 'node:test';

import { fire } from '../../../src/engine/sim/index.ts';
import { drawnOf, silkOf, snap } from '../../../src/lands/loom/sim/index.ts';
import type { Thread } from '../../../src/lands/loom/sim/index.ts';
import { corner, push, run } from './support.ts';

const UP = push(0, -1);
const OFF = push(0, 0);

/** Leans in until it has been in the thread for this long. */
function lean(game: Parameters<typeof run>[0], thread: Thread, seconds: number): void {
  for (let i = 0; i < 600 && !thread.held; i++) game.tick(UP);
  run(game, seconds, UP);
}

test('leaning in stretches it, and it holds your weight', () => {
  const { game, thread } = corner();
  lean(game, thread, 0.8);
  const drawn = drawnOf(thread);
  assert.ok(drawn > 0.6 && drawn < 0.9, `drawn ${drawn}`);
});

test('the further you draw it, the faster it throws you', () => {
  const speeds = [0.12, 0.22, 0.35, 0.7].map((seconds) => {
    const { game, world, thread } = corner();
    lean(game, thread, seconds);
    let most = 0;
    run(game, 0.3, () => {
      most = Math.max(most, world.top.vy);
      return OFF;
    });
    return most;
  });
  for (let i = 1; i < speeds.length; i++) assert.ok(speeds[i]! > speeds[i - 1]!, speeds.join(' '));
  assert.ok(speeds.at(-1)! > 1100);
});

test('fully wound, letting go is a ram; a short draw is not', () => {
  for (const [seconds, isRam] of [
    [0.9, true],
    [0.25, false],
  ] as const) {
    const { game, world, thread } = corner();
    lean(game, thread, seconds);
    game.tick(OFF);
    game.tick(OFF);
    assert.equal(world.top.ram > 0, isRam);
  }
});

test('a dash from a drawn thread goes where you point, even with tired legs', () => {
  const { game, world, thread } = corner();
  lean(game, thread, 0.8);
  world.top.dashRest = 0.4;
  game.tick(push(0.7, 0.7, { dash: true }));
  assert.ok(world.top.vx > 600 && world.top.vy > 600, `${world.top.vx} ${world.top.vy}`);
});

test('it never holds you: away, along, or nothing, and you are out', () => {
  for (const seconds of [0.1, 0.4, 1, 1.8])
    for (const [x, y] of [
      [0, 1],
      [1, 0],
      [-1, 0],
      [0.8, 0.6],
      [0, 0],
    ] as const) {
      const { game, world, thread } = corner();
      lean(game, thread, seconds);
      const before = { x: world.top.x, y: world.top.y };
      run(game, 0.05, push(x, y));
      // At once: you are already moving out of it, unless you had only just run in and it is still catching you.
      const moved = (world.top.x - before.x) * x + (world.top.y - before.y) * (y || 1);
      assert.ok(moved > 4 || seconds < 0.3, `after ${seconds} s, pushing ${x} ${y}: ${moved}`);
      run(game, 0.55, push(x, y));
      assert.ok(!thread.held, `still in it after ${seconds} s, pushing ${x} ${y}`);
    }
});

test('changing your mind on the way out takes your weight again', () => {
  const { game, thread } = corner();
  lean(game, thread, 0.12);
  run(game, 0.03, OFF);
  run(game, 0.8, UP);
  assert.ok(!thread.isWhole || drawnOf(thread) > 0.4 || !thread.held);
  const { game: other, world, thread: second } = corner();
  lean(other, second, 0.05);
  second.held!.isLoose = true;
  run(other, 0.5, UP);
  assert.ok(world.top.y > 1700, 'it let you walk away with it');
});

test('drawn for too long it creeps, and snaps, and lets you through', () => {
  const { game, world, thread } = corner();
  lean(game, thread, 4);
  assert.equal(thread.isWhole, false);
  assert.ok(world.events.some(({ type }) => type === 'thread-snap'));
  assert.ok(world.top.y < 1960);
});

test('a snapped thread is spun again, but never through you', () => {
  const { game, world, thread } = corner();
  world.top.y = 2050;
  snap(world, thread);
  run(game, 11, OFF);
  assert.equal(thread.isWhole, false);
  world.top.y = 2250;
  run(game, 0.1, OFF);
  assert.equal(thread.isWhole, true);
});

test('a ram goes straight through and parts it', () => {
  const { game, world, thread } = corner();
  Object.assign(world.top, { charge: 2, y: 2200 });
  game.tick(push(0, -1, { dash: true }));
  run(game, 0.3, UP);
  assert.equal(thread.isWhole, false);
  assert.ok(world.top.y < 1960);
});

test('it bats a pellet back, and then the pellet is yours', () => {
  const { game, world } = corner();
  world.top.x = 1100;
  fire(world, 'pellet', 900, 1950, Math.PI / 2, 300);
  run(game, 0.5, OFF);
  assert.equal(world.shots.length, 1);
  assert.equal(world.shots[0]!.kind, 'thrown');
  assert.ok(world.shots[0]!.vy < -400);
});

test('your bolts go through it, pluck it, and wear it out in the end', () => {
  const { game, world, thread } = corner();
  world.top.x = 1100;
  fire(world, 'bolt', 900, 2090, -Math.PI / 2, 900);
  run(game, 0.12, OFF);
  assert.ok(world.shots.some(({ y }) => y < 2000));
  assert.ok(thread.isWhole && thread.beads.some(({ y }) => Math.abs(y) > 0.5));
  for (let i = 0; i < 16; i++) fire(world, 'bolt', 860 + i * 4, 2090, -Math.PI / 2, 900);
  run(game, 0.12, OFF);
  assert.equal(thread.isWhole, false);
});

test('it hums its own note: short ones high, long ones low', () => {
  const notes = [200, 420, 650].map((long) => {
    const { game, world, thread } = corner(long);
    lean(game, thread, 0.1);
    return world.events.find(({ type }) => type === 'thread-hum')!.n!;
  });
  assert.ok(notes[0]! > notes[1]! && notes[1]! > notes[2]!);
});

test('a post is no dead stop, however squarely you run at it', () => {
  for (const [x, y] of [
    [0, -1],
    [1, 0],
    [0.7, 0.7],
  ] as const) {
    const { game, world } = corner();
    silkOf(world).threads.length = 0;
    silkOf(world).posts.push({ x: 900, y: 2050 });
    Object.assign(world.top, { x: 900 - x * 90, y: 2050 - y * 90 });
    run(game, 0.7, push(x, y));
    const past = (world.top.x - 900) * x + (world.top.y - 2050) * y;
    assert.ok(past > 40, `pushing ${x} ${y}: ${past.toFixed(0)} past it`);
  }
});

test('the same hands do the same thing', () => {
  const play = (): string => {
    const { game, world } = corner();
    run(game, 3, (at) => push(Math.sin(at * 3), -Math.cos(at * 1.7), { dash: at % 1 < 0.005 }));
    return JSON.stringify([world.top, silkOf(world).threads]);
  };
  assert.equal(play(), play());
});
