// The table: everything kicks as it should, nothing tunnels, sticks or runs away.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TAU, angleOf, shortestTurn } from '../../src/math/index.ts';
import type { GameEvent, Part, World } from '../../src/classic/model/index.ts';
import {
  BUMPER,
  FLIPPER,
  RETURN_AFTER,
  SAUCER,
  SLING,
  awardPoints,
  flipperInReach,
  flipperTip,
} from '../../src/classic/sim/table/index.ts';
import { FLIGHT } from '../../src/classic/sim/movement/index.ts';
import { TOP_RADIUS, grabTimeLeft } from '../../src/classic/sim/top/index.ts';
import { D, DT, L, NONE, R, U, bench, has, idle, open, part, run } from './support/bench.ts';

const table = (...parts: Part[]): World => {
  const world = open(bench(), 0, 0, 0, 0);
  world.holds = [];
  world.rails = [];
  world.parts = parts;
  return world;
};
const speed = (world: World): number => Math.hypot(world.top.vx, world.top.vy);
const parts = (e: GameEvent[], kind: Part['kind']): GameEvent[] =>
  e.filter((event) => event.type === 'part' && event.kind === kind);
const go = (world: World, x: number, y: number, vx: number, vy: number): void => {
  Object.assign(world.top, { x, y, vx, vy, mode: 'free', railId: undefined });
};

test('a bumper always kicks, even at a crawl, and rests a beat', () => {
  for (const v of [30, 200, 700, 1100]) {
    const world = table(part('bumper', 300, 0, 50));
    world.top.spin = 0.4;
    go(world, 215, 0, v, 0);
    const e = run(world, 0.6);
    assert.equal(parts(e, 'bumper').length, 1, `${v}`);
    assert.ok(world.top.vx < -BUMPER.least * 0.7 && speed(world) <= FLIGHT.hard, `${v}: ${world.top.vx}`);
    assert.ok(world.top.spin > 0.42);
    assert.ok(world.score > 0);
  }
});
test('the top walks to the same side off everything it touches, further when it spins fast', () => {
  const side = (spin: number, a: number): number => {
    const world = table(part('bumper', 0, 0, 40));
    world.top.spin = spin;
    go(world, Math.sin(a) * 120, -Math.cos(a) * 120, -Math.sin(a) * 500, Math.cos(a) * 500);
    run(world, 0.25);
    return shortestTurn(a, angleOf(world.top.vx, world.top.vy));
  };
  for (let a = 0; a < TAU; a += 0.5) {
    const k = side(1, a);
    assert.ok(k > 0.08 && k < 0.25, `${k}`);
    assert.ok(side(0.1, a) < k * 0.6);
  }
});
test('a sling throws you along its normal when you mean it, from either side', () => {
  for (const s of [1, -1]) {
    const world = table(part('sling', 300, -100, 12, { x2: 300, y2: 100 }));
    go(world, 300 - s * 100, 0, 400 * s, 0);
    const e = run(world, 0.4);
    assert.ok(world.top.vx * -s > SLING.least * 0.75, `${world.top.vx}`);
    assert.equal(parts(e, 'sling').length, 1);
    go(world, 300 - s * 45, 0, 60 * s, 0);
    run(world, 0.3);
    assert.ok(speed(world) < 120, 'a nudge is only a nudge');
  }
});
test('steel: a glancing touch slides along at speed, chained pieces and all; a square one springs back', () => {
  const chain: Part[] = [];
  for (let n = 0; n < 8; n++) {
    const p = (k: number): { x: number; y: number } => ({
      x: Math.sin(k * 0.16) * 600,
      y: 600 - Math.cos(k * 0.16) * 600,
    });
    const a = p(n);
    const b = p(n + 1);
    chain.push(part('wall', a.x, a.y, 8, { x2: b.x, y2: b.y }));
  }
  const world = table(...chain);
  go(world, 10, 40, 700, 0);
  let least = Infinity;
  run(world, 1.1, NONE, () => {
    least = Math.min(least, speed(world));
  });
  assert.ok(least > 560, `${least}`);
  assert.ok(world.top.y > 280, `followed the bend: ${world.top.y}`);
  go(world, 300, 300, -20, -700);
  const e = run(world, 0.6);
  assert.ok(parts(e, 'wall').length >= 1 && speed(world) < 640);
  const v = table(part('wall', -900, 0, 8, { x2: 900, y2: 0 }));
  go(v, -800, -60, 600, 0);
  run(v, 2.2, D);
  assert.equal(
    v.events.filter((event) => event.type === 'part').length <= 2,
    true,
    'leaning on it does not chatter',
  );
  assert.ok(v.top.y < -31.9 && v.top.y > -36);
});
test('a flipper is a lever: faster at the tip, only with Z, and only within reach', () => {
  const thrown = (from: number, z = true): number => {
    const p = part('flipper', 0, 0, 10, { x2: 120, y2: 0, side: -1 });
    const world = table(p);
    go(world, from, -50, 0, 60);
    assert.equal(flipperInReach(world), p);
    const e = run(world, 0.35, { surge: z });
    assert.equal(has(e, 'surge'), false);
    return speed(world);
  };
  assert.ok(
    thrown(110) > thrown(80) + 60 && thrown(80) > thrown(50) + 120,
    `${thrown(110)} ${thrown(80)} ${thrown(50)}`,
  );
  assert.ok(thrown(110) > 850 && thrown(110) <= FLIPPER.most + 50);
  assert.ok(Math.abs(thrown(110, false)) < 90);
  const p = part('flipper', 0, 0, 10, { x2: 120, y2: 0, side: -1 });
  const w = table(p);
  go(w, 400, -50, 0, 0);
  assert.ok(has(run(w, 0.1, { surge: true }), 'surge'));
  assert.equal(p.state, 0);
  go(w, 90, 60, 0, 0);
  w.top.surgeCooldown = 0;
  assert.ok(has(run(w, 0.1, { surge: true }), 'surge'), 'behind it is not in reach');
  go(w, 90, -40, 0, 0);
  run(w, 0.09, { surge: true });
  assert.ok(p.state > 0.6 && flipperTip(p).y < -50);
  run(w, 1);
  assert.equal(p.state, 0);
});
test('a flipper lifts you off a rail', () => {
  const world = bench('looker:1', 0);
  world.holds = [];
  world.parts = [part('flipper', -40, -268, 10, { x2: 90, y2: -268, side: -1 })];
  const e = run(world, 0.4, { surge: true });
  assert.equal(world.top.mode, 'free');
  assert.ok(world.top.vy < -400, `${world.top.vy}`);
  assert.ok(has(e, 'let-go'));
});
test('targets fall, a finished set pays once, opens its gate, brings its crystal, and stands up again', () => {
  const gate = part('gate', 600, -80, 7, { x2: 600, y2: 80, bank: 'a' });
  const gem = part('crystal', 0, 300, 18, { bank: 'a', power: 'bore', state: 1 });
  const world = table(
    part('drop', 200, 0, 18, { bank: 'a' }),
    part('drop', 200, 60, 18, { bank: 'a' }),
    gate,
    gem,
  );
  const [a, b] = [world.parts[0]!, world.parts[1]!];
  go(world, 100, 0, 500, 0);
  let e = run(world, 0.3);
  assert.equal(a.state, 1);
  assert.ok(world.top.vx < 0);
  assert.ok(!has(e, 'bank-cleared'));
  go(world, 100, 60, 500, 0);
  e = run(world, 0.3);
  assert.equal(b.state, 1);
  assert.equal(e.filter((event) => event.type === 'bank-cleared').length, 1);
  assert.equal(gate.state, 1);
  assert.equal(gem.state, 0);
  go(world, 520, 0, 600, 0);
  run(world, 0.4);
  assert.ok(world.top.x > 700, 'the gate is open');
  go(world, 0, 0, 0, 0);
  run(world, RETURN_AFTER.drop);
  assert.equal(a.state, 0);
  assert.equal(b.state, 0);
  go(world, 0, 260, 0, 100);
  e = run(world, 0.3);
  assert.deepEqual(world.top.held, [{ power: 'bore', hot: false }]);
  assert.equal(gem.state, 1);
});
test('a shut gate is a wall; a one-way gate is a wall one way', () => {
  const world = table(part('gate', 300, -200, 7, { x2: 300, y2: 200, bank: 'land:gill' }));
  go(world, 200, 0, 1100, 0);
  run(world, 0.3);
  assert.ok(world.top.x < 270);
  go(world, 100, 0, 900, 0);
  world.top.worn = { power: 'bore', left: 0.42 };
  run(world, 0.5);
  assert.ok(world.top.x < 270, 'not even a dash gets through');
  const v = table(part('gate', -200, 0, 7, { x2: 200, y2: 0, side: 1 }));
  go(v, 0, 200, 0, -600);
  run(v, 0.6);
  assert.ok(v.top.y < -60);
  go(v, 0, -200, 0, 600);
  run(v, 0.6);
  assert.ok(v.top.y < -30);
});
test('a spinner whirls and lets you through; a lane rolls; a saucer holds a beat and fires', () => {
  const world = table(part('spinner', 200, 0, 40), part('lane', 400, 0, 24));
  go(world, 60, 0, 600, 0);
  let e = run(world, 0.6);
  assert.ok(world.top.vx > 550);
  assert.equal(parts(e, 'spinner').length, 1);
  assert.equal(parts(e, 'lane').length, 1);
  assert.ok(world.parts[0]!.state > 15);
  go(world, 1000, 0, 0, 0);
  e = run(world, 6);
  assert.ok(e.filter((event) => event.type === 'score').length >= 4, 'each turn pays');
  assert.equal(world.parts[0]!.state, 0);
  assert.equal(world.parts[1]!.state, 0);
  const s = part('saucer', 200, 0, 34, { angle: Math.PI / 2 });
  const v = table(s);
  go(v, 100, 0, 400, 0);
  run(v, 0.4);
  assert.equal(v.top.mode, 'held');
  assert.ok(grabTimeLeft(v) > 0 && s.state > 0);
  assert.ok(Math.hypot(v.top.x - 200, v.top.y) < 4);
  e = run(v, SAUCER.holds);
  assert.equal(v.top.mode, 'free');
  assert.ok(v.top.vx > 700 && Math.abs(v.top.vy) < 20);
  assert.equal(s.state, 0);
  go(v, 100, 0, 900, 0);
  run(v, 0.4);
  assert.equal(v.top.mode, 'free', 'too fast to be taken');
  assert.ok(v.top.x > 300);
});
test('a well throws you on if you swing round it, and always lets you leave', () => {
  const world = table(part('well', 0, 0, 300, { state: 1 }));
  let best = 0;
  for (let miss = 90; miss < 260; miss += 10) {
    go(world, -420, miss, 480, 0);
    world.time += 5;
    const e = run(world, 2.2);
    for (const event of parts(e, 'well')) if (event.type === 'part') best = Math.max(best, event.speed);
  }
  assert.ok(best > 560, `${best}`);
  for (const a of [U, R, D, L]) {
    go(world, 0, 0, 0, 0);
    run(world, 1);
    run(world, 3, a);
    assert.ok(Math.hypot(world.top.x, world.top.y) > 300, `left ${Math.hypot(world.top.x, world.top.y)}`);
  }
});
test('combos count hits off the rails, multiply what they pay, wind the surge, and end on landing', () => {
  const world = table(part('bumper', -120, 0, 40), part('bumper', 120, 0, 40));
  world.top.spin = 0.1;
  world.top.surgeCooldown = 2;
  go(world, 0, 0, 300, 0);
  const e = run(world, 0.8);
  const c = e.filter((event) => event.type === 'combo');
  assert.ok(c.length >= 2);
  assert.ok(world.top.surgeCooldown === 0);
  const pay = e.flatMap((event) => (event.type === 'score' ? [event.points] : []));
  assert.ok(pay.at(-1)! > pay[0]!);
  assert.equal(
    world.score,
    pay.reduce((a, b) => a + b, 0),
  );
  go(world, 0, 900, 0, 0);
  run(world, 4);
  assert.equal(world.combo, 0);
  world.combo = 7;
  world.rails = [{ id: 'g', x: 0, y: 900, r: 80, lane: 0, land: 'suede' }];
  go(world, 0, 900, 300, 0);
  assert.ok(has(run(world, 0.5), 'latch'));
  assert.equal(world.combo, 0);
  assert.ok(awardPoints(world, 100, 0, 0) >= 100);
});
test('shots bank off bumpers with one more point of strength, and knock targets down', () => {
  const world = table(part('bumper', 300, 0, 50), part('drop', -200, 0, 18));
  go(world, 0, 300, 0, 0);
  world.shots = [
    {
      id: 1,
      x: 100,
      y: 0,
      vx: 700,
      vy: 0,
      r: 12,
      power: 'push',
      fromPlayer: true,
      hot: false,
      strength: 1,
      age: 0,
      life: 1.5,
    },
  ];
  const e = run(world, 0.6);
  assert.equal(world.shots[0]!.strength, 2);
  assert.ok(world.shots[0]!.vx < 0);
  assert.equal(parts(e, 'bumper').length, 1);
  assert.equal(world.combo, 0);
  run(world, 0.3);
  assert.equal(world.parts[1]!.state, 1);
});
test('long soaks among dozens of parts at every speed: nothing tunnels, sticks, breaks or runs away', () => {
  for (let seed = 1; seed <= 14; seed++) {
    const world = table();
    const r = world.random;
    for (let n = 0; n < seed * 31; n++) r();
    const S = 700;
    // A closed box, so anything that gets out has gone through a wall.
    for (const [x, y, x2, y2] of [
      [-S, -S, S, -S],
      [S, -S, S, S],
      [S, S, -S, S],
      [-S, S, -S, -S],
    ] as const)
      world.parts.push(
        part(seed % 2 ? 'wall' : 'gate', x, y, 4, { x2, y2, ...(seed % 2 ? {} : { bank: 'never' }) }),
      );
    for (let n = 0; n < 46; n++) {
      const kind = (
        ['bumper', 'sling', 'post', 'wall', 'drop', 'flipper', 'spinner', 'saucer', 'well', 'lane'] as const
      )[n % 10]!;
      const x = (r() * 2 - 1) * 600;
      const y = (r() * 2 - 1) * 600;
      if (Math.hypot(x, y) < 130) continue;
      const a = r() * TAU;
      const l = 60 + r() * 120;
      const seg = kind === 'sling' || kind === 'wall' || kind === 'flipper';
      world.parts.push(
        part(kind, x, y, seg ? 4 + r() * 8 : kind === 'well' ? 220 : 12 + r() * 40, {
          angle: r() * TAU,
          side: r() < 0.5 ? 1 : -1,
          state: kind === 'well' ? 1 : 0,
          ...(seg ? { x2: x + Math.sin(a) * l, y2: y - Math.cos(a) * l } : {}),
          ...(kind === 'drop' ? { bank: `s${n % 3}` } : {}),
        }),
      );
    }
    const top = world.top;
    const a = r() * TAU;
    go(world, 0, 0, Math.sin(a) * 1100, Math.cos(a) * 1100);
    let px = 0;
    let py = 0;
    let i = { ...idle };
    let ax = 0;
    let ay = 0;
    let since = 0;
    let slow = 0;
    let fast = 0;
    for (let n = 0; n < 120 * 60; n++) {
      if (r() < 0.02) {
        const b = Math.floor(r() * 9);
        i = { ...idle, x: (b % 3) - 1, y: Math.floor(b / 3) - 1, surge: r() < 0.6 };
        if (i.x && i.y) {
          i.x *= Math.SQRT1_2;
          i.y *= Math.SQRT1_2;
        }
      }
      run(world, DT, i);
      i.surge = false;
      if (n % 900 === 0 && top.mode === 'free') {
        const v = r() * TAU;
        top.vx = Math.sin(v) * 1100;
        top.vy = Math.cos(v) * 1100;
      }
      assert.ok(Number.isFinite(top.x + top.y + top.vx + top.vy));
      assert.ok(Math.abs(top.x) < S && Math.abs(top.y) < S, `${seed}: out at ${top.x}, ${top.y}`);
      assert.ok(speed(world) <= FLIGHT.hard + 1);
      assert.ok(
        Math.hypot(top.x - px, top.y - py) < 40,
        `${seed}/${n}: jumped ${Math.hypot(top.x - px, top.y - py)}`,
      );
      for (const part of world.parts)
        if (part.kind === 'bumper' || part.kind === 'post' || (part.kind === 'drop' && part.state < 1))
          assert.ok(
            Math.hypot(top.x - part.x, top.y - part.y) > part.r + TOP_RADIUS - 3,
            `${seed}: inside a ${part.kind} by ${part.r + TOP_RADIUS - Math.hypot(top.x - part.x, top.y - part.y)}`,
          );
      fast = Math.max(fast, speed(world));
      if (top.mode === 'free' && !i.x && !i.y && Math.hypot(top.x - ax, top.y - ay) < 3) {
        since++;
        slow = Math.max(slow, since);
      } else {
        since = 0;
        ax = top.x;
        ay = top.y;
      }
      px = top.x;
      py = top.y;
      world.events.length = 0;
    }
    assert.ok(fast > 700);
    assert.ok(slow < 120 * 6, `${seed}: ${slow} ticks in one place`);
  }
});
test('a rattle through three bumpers beats steering: faster out, wound up, and paid', () => {
  const world = table();
  go(world, 0, 0, 420, 0);
  run(world, 1, R);
  let good = 0;
  for (let y = -60; y <= 60; y += 4) {
    const w = table(part('bumper', 300, -110, 50), part('bumper', 300, 110, 50), part('bumper', 480, 0, 50));
    go(w, 0, y, 420, 0);
    let top = 0;
    let n = 0;
    run(w, 1.6, R, () => {
      top = Math.max(top, speed(w));
      n = Math.max(n, w.combo);
    });
    if (n >= 3 && top > speed(world) + 80 && w.top.spin > 0.63 && w.score > 1000) good++;
  }
  assert.ok(good >= 12, `${good} of 31`);
});
