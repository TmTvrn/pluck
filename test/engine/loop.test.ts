import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Intent, World } from '../../src/engine/model/index.ts';
import { GROOVES, HOLLOWS, NO_INTENT } from '../../src/engine/model/index.ts';
import { FIGHT, Game, RISE, SCORE, TICK, rankFor, tally, timesFor } from '../../src/engine/sim/index.ts';
import { Teacher, type Lesson } from '../../src/engine/ui/teach.ts';
import { Bot, playThrough } from './support/bot.ts';
import { WHITE } from '../../src/lands/white/sim/index.ts';

const quiet = (): Game => {
  const game = new Game(7, WHITE);
  game.start();
  game.world.foes.length = game.world.drops.length = 0;
  Object.assign(game.world.top, { x: 760, y: 1290 });
  return game;
};
const run = (game: Game, seconds: number, intent: Intent = NO_INTENT) => {
  const events = [];
  for (let t = 0; t < seconds; t += TICK) {
    game.tick(intent);
    events.push(...game.takeEvents());
  }
  return events;
};
const pellet = (world: World, x: number, y: number, vx: number) =>
  world.shots.push({ id: world.nextId++, kind: 'pellet', x, y, vx, vy: 0, r: 13, life: 1, age: 0 });

/** A pot of 500, three times over. */
const earn = ({ world }: Game): void => {
  Object.assign(world.score, { pot: 500, drive: SCORE.steps[1], times: 3 });
  Object.assign(world, { chain: 3, chainLeft: FIGHT.chainLasts });
};

test('a pause pays the pot out, times the combo, coin by coin', () => {
  const game = quiet();
  earn(game);
  const events = run(game, FIGHT.chainLasts + 1.5);
  assert.equal(events.find(({ type }) => type === 'payout')?.n, 1500);
  assert.ok(events.filter(({ type }) => type === 'coin').length >= 10);
  assert.equal(game.world.score.points, 1500);
  assert.equal(game.world.score.times, 1);
});

test('a blow spills the pot but leaves what is already yours', () => {
  const game = quiet();
  earn(game);
  game.world.score.points = 1000;
  pellet(game.world, 760, 1290, 0);
  const events = run(game, 0.1);
  assert.equal(events.find(({ type }) => type === 'spill')?.n, 1500);
  assert.equal(game.world.score.points, 1000);
  assert.equal(game.world.score.pot, 0);
});

test('a hollow is a jackpot: the prize and the pot, times the combo, at once', () => {
  const game = quiet();
  earn(game);
  const [thief] = new Game(7, WHITE).world.foes.filter(({ id }) => id === -112);
  const { x, y } = HOLLOWS[0]!;
  Object.assign(game.world.top, { x: x + 200, y });
  // Its second wave has been and gone: this is the last one.
  game.world.secondAt[0] = 0;
  game.world.foes.push(Object.assign(thief!, { x, y, home: { x, y }, life: 0.5 }));
  const events = run(game, 1, { ...NO_INTENT, shoot: true });
  const jackpot = events.find(({ type }) => type === 'jackpot');
  assert.ok(jackpot && jackpot.n! >= (SCORE.hollow + 500) * 3, `got ${jackpot?.n}`);
});

test('a shot that misses by a hair counts once; one that misses by far does not', () => {
  const near = (off: number): number => {
    const game = quiet();
    pellet(game.world, 660, 1290 + off, 400);
    return run(game, 0.8).filter(({ type }) => type === 'near').length;
  };
  assert.equal(near(50), 1);
  assert.equal(near(120), 0);
});

test('a fall: up again within two seconds, whole, where you fell, for a tenth of the points', () => {
  const game = quiet();
  const { top, score } = game.world;
  score.points = 5000;
  top.blades.fill(false);
  pellet(game.world, top.x, top.y, 0);
  const [x, y] = [top.x, top.y];
  const events = run(game, RISE.after + 0.1);
  assert.ok(events.some(({ type }) => type === 'rise'));
  assert.ok(RISE.after < 2);
  assert.ok(top.down < 0 && top.blades.every(Boolean));
  assert.ok(Math.hypot(top.x - x, top.y - y) < 100, 'no walk back');
  assert.equal(score.points, 4500);
  assert.equal(score.falls, 1);
});

test('whoever falls by the Still rises clear of its shield', () => {
  const game = quiet();
  Object.assign(game.world.top, { x: 0, y: 200, down: 0 });
  Object.assign(game.world.boss, { mood: 'awake', rest: 99 });
  run(game, RISE.after + 0.02);
  assert.ok(Math.hypot(game.world.top.x, game.world.top.y) > 500);
});

test('the combo climbs step by step, and the medals ask for more each time', () => {
  assert.equal(timesFor(0), 1);
  assert.equal(timesFor(SCORE.steps.at(-1)!), 8);
  assert.deepEqual(
    [0, 40000, 80000, 150000].map((points) => rankFor(points)),
    [0, 1, 2, 3],
  );
});

test('a clean run is worth more than a clumsy one, and the last coins are never lost', () => {
  const { game } = playThrough(200, 7, 'skilled');
  run(game, 0.1);
  assert.equal(game.world.score.owed, 0);
  assert.ok(tally(game.world).total > 80000);
});

/** Knows nothing but what the hints say. Without one it wanders on, and shoots only once told to. */
class Reader {
  readonly seen: Lesson[] = [];
  private readonly teacher = new Teacher();
  private readonly walker = new Bot('newcomer');
  private line: Lesson | null = null;
  private readAt = 0;
  private readonly slow: number;

  /** `slow`: seconds to read a line before doing as it says. */
  constructor(slow: number) {
    this.slow = slow;
  }

  hear(world: World, events: Parameters<Teacher['update']>[1]): void {
    const line = this.teacher.update(world, events);
    if (line === this.line) return;
    this.line = line;
    this.readAt = world.time;
    if (line && !this.seen.includes(line)) this.seen.push(line);
  }

  play(world: World): Intent {
    const { top } = world;
    const knows = this.teacher.has;
    const walk = this.walker.play(world);
    const does = world.time - this.readAt > this.slow ? this.line : null;
    const plain = { ...walk, dash: false, hold: false, shoot: knows('shoot') || does === 'shoot' };
    if (does === 'ram') return { ...plain, dash: true };
    if (does === 'catch') return { ...plain, hold: true, shoot: false };
    if (top.held && !knows('throw')) return { ...plain, hold: does !== 'throw', shoot: false };
    if (does === 'dash') return { ...plain, dash: true };
    if (does === 'whirl' || (this.line === 'ram' && top.groove >= 0)) {
      const [groove] = [...GROOVES].sort(
        (a, b) =>
          Math.abs(Math.hypot(a.x - top.x, a.y - top.y) - a.r) -
          Math.abs(Math.hypot(b.x - top.x, b.y - top.y) - b.r),
      );
      const [dx, dy] = [top.x - groove!.x, top.y - groove!.y];
      const away = Math.hypot(dx, dy) || 1;
      const out = Math.max(-1, Math.min(1, (groove!.r - away) / 60));
      const [x, y] = [-dy / away + (dx / away) * out, dx / away + (dy / away) * out];
      const eighth = Math.round(Math.atan2(y, x) / (Math.PI / 4)) * (Math.PI / 4);
      return { ...plain, x: Math.cos(eighth), y: Math.sin(eighth) };
    }
    return plain;
  }
}

test('who only reads the hints has rammed before the Still wakes', () => {
  for (const slow of [0.3, 0.5, 0.8, 1.2]) {
    const game = new Game(7, WHITE);
    const reader = new Reader(slow);
    game.start();
    let rammedAt = -1;
    while (game.world.time < 180 && game.world.boss.mood === 'asleep') {
      game.tick(reader.play(game.world));
      const events = game.takeEvents();
      reader.hear(game.world, events);
      if (rammedAt < 0 && game.world.top.ram > 0) rammedAt = game.world.time;
    }
    const at = game.world.time;
    process.env.SHOW && console.log(slow, rammedAt.toFixed(1), at.toFixed(1), reader.seen.join(' '));
    assert.ok(rammedAt > 0, `reading for ${slow}s: at the Still after ${at.toFixed(0)}s without a ram`);
    // Not on its doorstep either.
    assert.ok(
      rammedAt < at - 4,
      `reading for ${slow}s: first ram at ${rammedAt.toFixed(0)} of ${at.toFixed(0)}s`,
    );
  }
});
