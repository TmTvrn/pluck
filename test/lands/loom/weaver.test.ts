import assert from 'node:assert/strict';
import { test } from 'node:test';
import { begin, push, run } from './support.ts';
import { fire } from '../../../src/engine/sim/index.ts';
import { WEAVER } from '../../../src/lands/loom/sim/index.ts';
import type { Weaver } from '../../../src/lands/loom/sim/index.ts';
import type { World } from '../../../src/engine/model/index.ts';
import type { Game } from '../../../src/engine/sim/index.ts';

/** The bowl, with the Weaver awake and in the coat it wears after that many wounds. */
function fight(wounds = 0): { game: Game; world: World; weaver: Weaver } {
  const all = begin();
  const { game, world, weaver } = all;
  world.foes.length = 0;
  world.boss.wounds = wounds;
  hold(game, world, 1.5);
  // As after a wound: that many rounds and one more.
  (weaver as unknown as { toKnit: number }).toKnit = wounds + 1;
  hold(game, world, 3);
  (weaver as unknown as { toKnit: number }).toKnit = Math.max(0, wounds + 1 - weaver.coats.length);
  hold(game, world, 2.5);
  return all;
}

function hold(game: Game, world: World, seconds: number): void {
  run(game, seconds, () => {
    Object.assign(world.top, { x: 0, y: 600, vx: 0, vy: 0, safe: 0.2 });
    world.boss.rest = 9;
    return push(0, 0);
  });
}

test('it sleeps until you come, then wakes, dresses and ties its loose end to a pin', () => {
  const { game, world, weaver } = begin();
  run(game, 1, push(0, 0));
  assert.equal(world.boss.mood, 'asleep');
  hold(game, world, 5);
  assert.equal(world.boss.mood, 'awake');
  assert.equal(weaver.coats.length, 1);
  assert.ok(weaver.tail?.isTail && weaver.tail.isWhole);
});

test('lean on the loose end and it unravels, spins, and stands there undressed', () => {
  const { game, world, weaver } = fight();
  const tail = weaver.tail!;
  const at = Math.atan2(tail.b.y, tail.b.x);
  Object.assign(world.top, { x: Math.cos(at + 0.3) * 480, y: Math.sin(at + 0.3) * 480, vx: 0, vy: 0 });
  let spun = 0;
  let stitches = 0;
  let took = -1;
  for (let i = 0; i < 120 * 8 && took < 0; i++) {
    world.top.safe = 0.2;
    world.boss.rest = 9;
    game.tick(push(Math.sin(at), -Math.cos(at)));
    spun = Math.max(spun, Math.abs(weaver.whirl));
    for (const { type } of game.takeEvents()) if (type === 'unravel') stitches++;
    if (weaver.bare > 0) took = i / 120;
  }
  assert.ok(took > 0.8 && took < 5, `it takes ${took.toFixed(1)} s`);
  assert.ok(stitches >= 8, `${stitches} stitches slip off`);
  assert.ok(spun > 5, 'it spins');
  assert.ok(world.boss.open > 0);
});

test('nothing you shoot parts its loose end', () => {
  const { game, world, weaver } = fight();
  const tail = weaver.tail!;
  const [x, y] = [(tail.a.x + tail.b.x) / 2, (tail.a.y + tail.b.y) / 2];
  const at = Math.atan2(y, x);
  for (let i = 0; i < 40; i++) {
    fire(world, 'bolt', x - Math.sin(at) * 60, y + Math.cos(at) * 60, at - Math.PI / 2, 900);
    world.boss.rest = 9;
    game.tick(push(0, 0));
  }
  run(game, 0.3, push(0, 0));
  assert.ok(weaver.tail === tail && tail.isWhole);
});

test('dressed it hardly feels a bolt; undressed it does', () => {
  const felt = (isBare: boolean): number => {
    const { game, world, weaver } = fight();
    if (isBare) {
      weaver.coats.length = 1;
      weaver.coats[0]!.left = 0.001;
      weaver.bare = 0;
      Object.assign(world.top, { x: 0, y: 360 });
      run(game, 0.1, push(0, 0, { shoot: true }));
    }
    const before = world.boss.life;
    run(game, 0.9, () => {
      Object.assign(world.top, { x: 0, y: 420, vx: 0, vy: 0, safe: 0.2 });
      world.boss.rest = 9;
      return push(0, 0, { shoot: true });
    });
    return before - world.boss.life;
  };
  const [dressed, bare] = [felt(false), felt(true)];
  assert.ok(bare > dressed * 2 + 2, `${dressed.toFixed(1)} dressed, ${bare.toFixed(1)} bare`);
});

test('every stamp is on the ground, still, long enough to step out of', () => {
  for (const wounds of [0, 1, 2]) {
    const { game, world, weaver } = fight(wounds);
    const locked = new Map<number, { x: number; y: number; at: number }>();
    let stamps = 0;
    for (let i = 0; i < 120 * 40; i++) {
      Object.assign(world.top, { x: 300 * Math.sin(i / 200), y: 560, safe: 0.2 });
      game.tick(push(0, 0));
      weaver.feet.forEach((foot, which) => {
        if (foot.does === 'aim' && foot.isLocked && !locked.has(which))
          locked.set(which, { ...foot.to, at: world.time });
        const mark = locked.get(which);
        if (foot.does === 'planted' && mark) {
          stamps++;
          assert.ok(Math.hypot(foot.x - mark.x, foot.y - mark.y) < 2, 'it lands where it said');
          assert.ok(world.time - mark.at >= WEAVER.stampLocked, 'and gives you time');
          locked.delete(which);
        }
        if (foot.does === 'stand') locked.delete(which);
      });
    }
    assert.ok(stamps > 2, `${stamps} stamps after ${wounds} wounds`);
  }
});

test('each wound shows: one more round of wool, and more silk in the room', () => {
  const rooms = [0, 1, 2].map((wounds) => fight(wounds).weaver);
  assert.deepEqual(
    rooms.map(({ coats }) => coats.length),
    [1, 2, 3],
  );
});

test('three wounds free it, and it knits a rug for joy before the land is won', () => {
  const { game, world, weaver } = fight(2);
  world.boss.life = 0.1;
  weaver.coats.length = 0;
  weaver.bare = 4;
  world.boss.open = 4;
  Object.assign(world.top, { x: 0, y: 300, vx: 0, vy: 0 });
  run(game, 0.8, push(0, 0, { shoot: true }));
  assert.equal(world.boss.mood, 'freed');
  assert.equal(world.shots.filter(({ kind }) => kind !== 'bolt').length, 0);
  run(game, WEAVER.joy + 0.2, push(0, 0));
  assert.equal(world.phase, 'won');
  assert.equal(weaver.rug, 1);
});

test('a loaded arrow through the hole you made goes to its heart: more than you could shoot in that time', () => {
  const { game, world, weaver } = fight();
  const chord = weaver.chords[0]!;
  const [x, y] = [(chord.a.x + chord.b.x) / 2, (chord.a.y + chord.b.y) / 2];
  const away = Math.hypot(x, y);
  const out = { x: x / away, y: y / away };
  Object.assign(weaver.coats[0]!, { left: 0.4, head: Math.atan2(y, x) + 1, idle: 0 });
  Object.assign(world.top, { x: x - out.x * 60, y: y - out.y * 60, vx: 0, vy: 0 });
  const before = world.boss.life;
  for (let i = 0; i < 190; i++) {
    world.boss.rest = 9;
    world.boss.bored = 0;
    game.tick(i < 130 ? push(out.x, out.y) : push(-out.x, -out.y, { dash: i === 130 }));
  }
  assert.ok(before - world.boss.life >= 8, `it costs ${(before - world.boss.life).toFixed(1)}`);
});

test('without its silk you get nowhere fast: not by circling, nor from afar, nor by dashing at it for ever', () => {
  type Lazy = (x: number, y: number, away: number, canDash: boolean) => ReturnType<typeof push>;
  const round = (r: number): Lazy => {
    return (x, y, away) => {
      const out = (r - away) / 60 / away;
      return push(-y / away + x * out, x / away + y * out, { shoot: true });
    };
  };
  const ways: Record<string, Lazy> = {
    circling: round(480),
    'round the groove': round(725),
    dashing: (x, y, away, canDash) => push(-x / away, -y / away, { shoot: true, dash: canDash }),
  };
  for (const [name, way] of Object.entries(ways)) {
    const { game, world } = begin();
    world.foes.length = 0;
    Object.assign(world.top, { x: 0, y: 640 });
    run(game, 40, () => {
      const { x, y, dashRest } = world.top;
      return way(x, y, Math.hypot(x, y) || 1, dashRest <= 0);
    });
    assert.equal(world.boss.wounds, 0, `${name}: wounded in 40 s`);
  }
});

test('nobody is left inside a round of its coat while it is knitted', () => {
  const { game, world, weaver } = fight(1);
  weaver.coats.length = 0;
  (weaver as unknown as { toKnit: number }).toKnit = 2;
  Object.assign(world.top, { x: 0, y: 125, vx: 0, vy: 0 });
  run(game, 1.6, () => {
    world.boss.rest = 9;
    return push(0, -1);
  });
  assert.ok(Math.hypot(world.top.x, world.top.y) > WEAVER.coats[1]!, `${world.top.y}`);
});
