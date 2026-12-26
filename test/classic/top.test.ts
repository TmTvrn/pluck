// The hands: every arrow, at every place on a ring, has one meaning. And the body: spin, freedom, rails.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TAU, angleOf, pointAt, mod, shortestTurn } from '../../src/math/index.ts';
import type { GameEvent, Intent, Power, World } from '../../src/classic/model/index.ts';
import { BLAST, FIELD } from '../../src/classic/sim/powers/index.ts';
import { FLIGHT, RIDING_TUNING, SURGE } from '../../src/classic/sim/movement/index.ts';
import {
  SPIN,
  holdInReach,
  grabTimeLeft,
  grabTop,
  makeNoise,
  makeTop,
  railRadiusAt,
  releaseTop,
  strikeTop,
  addSpin,
} from '../../src/classic/sim/top/index.ts';
import {
  D,
  DL,
  DR,
  DT,
  K,
  L,
  NONE,
  R,
  U,
  UL,
  UR,
  bench,
  has,
  idle,
  open,
  part,
  run,
  shot,
} from './support/bench.ts';

const ring = (world: World, id: string) => {
  const rail = world.rails.find((otherRail) => otherRail.id === id);
  assert.ok(rail, id);
  return rail;
};
type Meaning = 'cw' | 'ccw' | 'in' | 'out';
function meaning(degrees: number, a: { x: number; y: number }, groove = 'looker:0'): Meaning | 'none' {
  const world = bench(groove, degrees);
  const e = run(world, 0.06, a);
  const top = world.top;
  const hop = e.find((event) => event.type === 'lane-change');
  if (has(e, 'let-go')) return 'out';
  if (hop?.type === 'lane-change') return hop.out ? 'out' : 'in';
  return top.orbit > 0.05 ? 'cw' : top.orbit < -0.05 ? 'ccw' : 'none';
}
test('eight places, eight arrows, no doubt', () => {
  const table: [number, string][] = [
    [0, 'out cw in ccw cw cw ccw ccw'],
    [45, 'ccw cw cw ccw out cw in ccw'],
    [90, 'ccw out cw in ccw cw cw ccw'],
    [135, 'ccw ccw cw cw ccw out cw in'],
    [180, 'in ccw out cw ccw ccw cw cw'],
    [225, 'cw ccw ccw cw in ccw out cw'],
    [270, 'cw in ccw out cw ccw ccw cw'],
    [315, 'cw cw ccw ccw cw in ccw out'],
  ];
  const arrows = [U, R, D, L, UR, DR, DL, UL];
  for (const [deg, row] of table)
    row
      .split(' ')
      .forEach((want, n) =>
        assert.equal(meaning(deg, arrows[n]!, 'still:1'), want, `${deg} degrees, arrow ${n}`),
      );
});
test('small errors of position never change what an arrow means', () => {
  for (let q = 0; q < 4; q++)
    for (let off = -28; off <= 28; off += 4) {
      assert.equal(meaning(q * 90 + off, [U, R, D, L][q]!, 'still:1'), 'out', `${q * 90 + off}`);
      assert.equal(meaning(q * 90 + off, [D, L, U, R][q]!, 'still:1'), 'in', `${q * 90 + off}`);
      assert.equal(meaning(q * 90 + off, [R, D, L, U][q]!, 'still:1'), 'cw', `${q * 90 + off}`);
    }
});
test('a stick means exactly where it points, and keys struck one after the other mean both', () => {
  const push = (deg: number, to: number): World => {
    const world = bench('still:1', deg);
    const a = (to * TAU) / 360;
    for (let k = 0.1; k <= 1; k += 0.12) run(world, 1 / 60, { x: Math.sin(a) * k, y: -Math.cos(a) * k });
    return world;
  };
  for (let deg = 0; deg < 360; deg += 15)
    for (const [turn, lane, way] of [
      [0, 'still:2', 0],
      [180, 'still:0', 0],
      [25, 'still:2', 0],
      [90, 'still:1', 1],
      [270, 'still:1', -1],
      [50, 'still:1', 1],
      [-50, 'still:1', -1],
    ] as const) {
      const world = push(deg, deg + turn);
      assert.equal(world.top.railId, lane, `${deg} + ${turn}`);
      if (way) assert.ok(world.top.orbit * way > 0.15, `${deg} + ${turn}: ${world.top.orbit}`);
    }
  const w = bench('still:1', 0);
  run(w, 0.2, R);
  run(w, 0.1, UR);
  assert.equal(w.top.railId, 'still:2');
  assert.ok(w.top.orbit > 0.4);
});
test('one held arrow goes all the way round, from anywhere, either way', () => {
  for (const [deg, a, way] of [
    [0, R, 1],
    [0, L, -1],
    [90, D, 1],
    [90, U, -1],
    [180, L, 1],
    [180, R, -1],
    [270, U, 1],
    [270, D, -1],
  ] as const) {
    const world = bench('looker:0', deg);
    let turned = 0;
    let was = world.top.angle;
    let stalled = false;
    const e = run(world, 5, a, () => {
      turned += shortestTurn(was, world.top.angle);
      was = world.top.angle;
      stalled ||= world.top.orbit * way < 0;
    });
    assert.ok(turned * way > TAU * 1.2, `${deg}: ${turned}`);
    assert.ok(!stalled);
    assert.deepEqual(e, []);
  }
});
test('the opposite arrow reverses, whether or not the first is let go', () => {
  for (const gap of [0, 0.03, 0.12]) {
    const world = bench('looker:0', 0);
    while (mod(world.top.angle, TAU) < Math.PI) run(world, DT, R);
    if (gap) run(world, gap, NONE);
    run(world, 0.25, L);
    assert.ok(world.top.orbit < -0.5, `gap ${gap}: ${world.top.orbit}`);
  }
  const w = bench('looker:0', 0);
  while (mod(w.top.angle, TAU) < Math.PI) run(w, DT, R);
  run(w, 0.15, L);
  run(w, 0.3, R);
  assert.ok(w.top.orbit > 0.5);
});
test('rolling from arrow to arrow follows the ring, even when each comes early', () => {
  for (const early of [0, 20, 38]) {
    const world = bench('looker:1', 0);
    const e: GameEvent[] = [];
    const keys = [R, D, L, U];
    for (let q = 0; q < 8; q++) {
      const a = keys[q % 4]!;
      const b = keys[(q + 1) % 4]!;
      const until = (q + 1) * 90 - early - 25;
      let go = 0;
      while (shortestTurn((until * TAU) / 360, world.top.angle) < 0 && go++ < 400)
        e.push(...run(world, DT, a));
      e.push(...run(world, 0.05, { x: (a.x + b.x) * K, y: (a.y + b.y) * K }));
      assert.ok(world.top.orbit > 0.5, `early ${early}, quarter ${q}`);
    }
    assert.ok(!has(e, 'lane-change') && !has(e, 'let-go'), `early ${early}`);
  }
});
test('a hop is quick, buffered, and keeps its speed', () => {
  const world = bench('looker:0', 0);
  const d = (): number => Math.hypot(world.top.x, world.top.y);
  run(world, 0.5, R);
  const v = Math.hypot(world.top.vx, world.top.vy);
  world.top = makeTop(ring(world, 'looker:0'), 0);
  run(world, 0.02, U);
  assert.equal(world.top.railId, 'looker:1');
  run(world, RIDING_TUNING.hop - 0.02, U);
  assert.ok(Math.abs(d() - 322) < 7, `${d()}`);
  run(world, 0.5, NONE);
  run(world, 0.5, R);
  assert.ok(Math.abs(Math.hypot(world.top.vx, world.top.vy) - v) < 12);
  world.top = makeTop(ring(world, 'looker:0'), 0);
  run(world, 0.03, U);
  run(world, 0.03, NONE);
  run(world, 0.03, U);
  assert.equal(world.top.mode, 'rail');
  assert.ok(has(run(world, 0.2, NONE), 'let-go'));
});
test('letting go: all of the swing and a shove outward', () => {
  const world = bench('looker:1', 0);
  world.top.orbit = 1.3;
  run(world, 0.05, R);
  const e = run(world, DT, UR);
  const c = e.find((event) => event.type === 'let-go');
  assert.ok(c?.type === 'let-go' && c.speed > 500, JSON.stringify(e));
  assert.ok(world.top.vx > 420 && world.top.vy < -250);
  assert.equal(world.top.mode, 'free');
  const f = run(world, 1, NONE);
  assert.ok(!has(f, 'latch'));
  assert.ok(Math.hypot(world.top.x, world.top.y) > 680);
});
test('a rail catches what flies past at an ordinary speed, keeps it moving and never yanks', () => {
  for (const miss of [-322, -280, -130, 0, 130, 280, 322]) {
    const world = open(bench(), miss, 470, 0, -450);
    world.rails = [ring(world, 'looker:1')];
    let ax = 0;
    let ay = -450;
    let jolt = 0;
    let hop = 0;
    let px = world.top.x;
    let py = world.top.y;
    const e = run(world, 1.2, NONE, () => {
      hop = Math.max(hop, Math.hypot(world.top.x - px, world.top.y - py));
      px = world.top.x;
      py = world.top.y;
      jolt = Math.max(jolt, Math.hypot(world.top.vx - ax, world.top.vy - ay));
      ax = world.top.vx;
      ay = world.top.vy;
    });
    assert.ok(has(e, 'latch'), `miss ${miss}`);
    assert.equal(world.top.mode, 'rail');
    assert.ok(hop < 7, `${miss}: moved ${hop} in a tick`);
    if (Math.abs(miss) > 270) assert.ok(jolt < 150, `${miss}: jolt ${jolt}`);
  }
});
test('a rail never steals a bounce line, unless you lean along it', () => {
  const fling = (i: Partial<Intent>, v = 800, bounced = true): World => {
    const world = open(bench(), 700, 0, -v, 0);
    world.holds = [];
    world.rails = [{ id: 'g', x: 0, y: 0, r: 300, lane: 0, land: 'suede' }];
    if (bounced) {
      world.parts = [part('bumper', 760, 0, 30)];
      world.top.x = 710;
      world.top.vx = 300;
      run(world, 0.02);
      assert.ok(world.top.vx < -500);
      run(world, DT);
    }
    world.top.x = 480;
    run(world, 0.6, i);
    return world;
  };
  assert.equal(fling(NONE).top.mode, 'free');
  assert.equal(fling(NONE, 800, false).top.mode, 'free');
  assert.equal(fling(U).top.mode, 'rail');
  assert.equal(fling(NONE, 450, false).top.mode, 'rail');
});
test('landing with an arrow held keeps you going round, and winds the surge', () => {
  const world = open(bench(), -640, -300, 420, 0);
  world.top.surgeCooldown = 1.9;
  world.top.y = -315;
  const e = run(world, 2.4, R);
  assert.ok(has(e, 'latch'));
  assert.ok(world.top.orbit * 322 > 380);
  assert.equal(world.top.surgeCooldown, 0);
});
test('where two rails touch, the arrow that points across carries you across: a figure of eight', () => {
  const world = bench('left:1', 0);
  const went: string[] = [];
  const note = (): void => {
    const g = world.top.railId ?? 'none';
    if (went.at(-1) !== g) went.push(g);
  };
  let least = Infinity;
  let jump = 0;
  let px = world.top.x;
  let py = world.top.y;
  run(world, 0.4, R, () => {
    px = world.top.x;
    py = world.top.y;
  });
  run(world, 1.5, R, () => {
    note();
    least = Math.min(least, Math.hypot(world.top.vx, world.top.vy));
    jump = Math.max(jump, Math.hypot(world.top.x - px, world.top.y - py));
    px = world.top.x;
    py = world.top.y;
  });
  assert.deepEqual(went, ['left:1', 'right:1']);
  assert.ok(world.top.orbit < 0);
  assert.ok(least > 390, `${least}`);
  assert.ok(jump < 5.5, `${jump}`);
  run(world, 4.2, L, note);
  assert.deepEqual(went, ['left:1', 'right:1', 'left:1']);
});
test('a spiral winds you in and out, and you can push off it anywhere', () => {
  const world = bench('coil:1', 180);
  run(world, 0.4, U);
  assert.equal(world.top.railId, 'coil:0', 'hops in from the ring');
  const rail = ring(world, 'coil:0');
  const d = (): number => Math.hypot(world.top.x - rail.x, world.top.y - rail.y);
  let last = d();
  let jump = 0;
  run(world, 0.02, NONE); // clockwise from the bottom is to the left
  run(world, 6, L, () => {
    jump = Math.max(jump, Math.abs(d() - last));
    last = d();
  });
  assert.ok(Math.abs(d() - 118) < 3, `wound in to ${d()}`);
  assert.ok(jump < 3);
  assert.equal(world.top.mode, 'rail');
  assert.ok(world.top.angle > Math.PI + TAU, 'the angle keeps counting');
  const n = world.top.angle;
  run(world, 0.3, NONE);
  const back = pointAt(NONE, world.top.angle - Math.PI / 2, 1);
  const e = run(
    world,
    0.8,
    Math.abs(back.x) > Math.abs(back.y) ? { x: Math.sign(back.x) } : { y: Math.sign(back.y) },
  );
  assert.ok(world.top.angle < n - 1, 'and out again');
  assert.ok(!has(e, 'let-go'));
  const out = pointAt(NONE, world.top.angle, 1);
  run(world, 0.3, NONE);
  assert.ok(has(run(world, DT, out), 'let-go'));
  assert.equal(world.top.mode, 'free');
  assert.ok(railRadiusAt(rail, Math.PI) === 330 && Math.abs(railRadiusAt(rail, 99) - 118) < 1e-9);
});
test('an open rail takes you along and lets go at the end, along the tangent', () => {
  const world = bench('arc', 0);
  let e = run(world, 0.9, R);
  const c = e.find((event) => event.type === 'let-go');
  assert.ok(c?.type === 'let-go' && c.speed > 400);
  assert.ok(Math.abs(shortestTurn(angleOf(world.top.vx, world.top.vy), (TAU * 3) / 8)) < 0.3);
  open(world, 9000 - 500, 3000 - 20, 0, -420);
  e = run(world, 1.5);
  assert.ok(!has(e, 'latch'), 'not where the arc is not');
  open(world, 8700, 2640, 420, 0);
  e = run(world, 2);
  assert.ok(has(e, 'latch') && has(e, 'let-go'));
});
test('surge kicks on a rail and in the open, then rests', () => {
  const world = bench('looker:1', 0);
  run(world, 0.5, R);
  const e = run(world, 0.05, { ...R, surge: true });
  assert.ok(has(e, 'surge'));
  assert.ok(Math.hypot(world.top.vx, world.top.vy) > 760);
  assert.ok(has(run(world, 0.1, { ...R, surge: true }), 'no-surge'));
  run(world, 1.4, R);
  assert.ok(Math.hypot(world.top.vx, world.top.vy) < 560);
  open(world, 20000, 9000, -300, 0);
  run(world, 0.05, { ...R, surge: true });
  assert.ok(world.top.vx > 400);
  assert.ok(Math.hypot(world.top.vx, world.top.vy) <= SURGE.cap + 20);
});
test('free: quick to answer, slow to forget, and a soft ceiling', () => {
  const world = open(bench(), 20000, 9000, 0, 0);
  run(world, 0.25, R);
  assert.ok(world.top.vx > 180);
  run(world, 0.9, R);
  const v = world.top.vx;
  assert.ok(v > 480 && v <= FLIGHT.cap + 5, `${v}`);
  run(world, 0.5, NONE);
  assert.ok(world.top.vx > v * 0.85);
  run(world, 0.8, U);
  assert.ok(
    Math.abs(shortestTurn(angleOf(world.top.vx, world.top.vy), 0)) < 0.65,
    'turned well over half way',
  );
  world.top.vx = 1000;
  world.top.vy = 0;
  run(world, 1, NONE);
  const u = Math.hypot(world.top.vx, world.top.vy);
  assert.ok(u > 580 && u < 780, `a good bounce lasts: ${u}`);
});
test('spin: won easily when low, held hardly when high, and safe at the bottom', () => {
  const world = open(bench(), 20000, 9000, 0, 0);
  const top = world.top;
  top.spin = 0.36;
  run(world, 20);
  assert.ok(Math.abs(top.spin - SPIN.rest) < 0.01 && top.spin >= SPIN.rest);
  top.spin = 0.2;
  run(world, 5);
  assert.equal(top.spin, 0.2);
  assert.ok(top.wobble > 0.3);
  const gain = (from: number): number => {
    top.spin = from;
    addSpin(world, 0.05);
    return top.spin - from;
  };
  assert.ok(gain(0.1) > gain(0.8) * 1.8);
  top.spin = 0.7;
  run(world, DT);
  world.events = [];
  addSpin(world, 0.5);
  let e = run(world, 0.1);
  assert.ok(has(e, 'singing'));
  top.spin = 1;
  run(world, 8);
  assert.ok(top.spin > 0.7 && top.spin < 0.85, `${top.spin}`);
  e = run(world, 1);
  assert.ok(!has(e, 'singing'));
});
test('struck: spin goes, a grace, what you carried spills; at nothing it topples once and lies still', () => {
  const world = bench('looker:1', 0);
  const top = world.top;
  top.held = [
    { power: 'push', hot: false },
    { power: 'burst', hot: false },
  ];
  assert.ok(strikeTop(world, 0.2, 't'));
  assert.ok(!strikeTop(world, 0.2, 't'));
  assert.ok(Math.abs(top.spin - 0.4) < 1e-9);
  assert.equal(top.held.length, 0);
  assert.equal(world.shots.length, 2);
  assert.ok(world.shots.every((shot) => shot.life < top.safeFor));
  run(world, DT, { field: true });
  assert.equal(top.held.length, 2);
  top.safeFor = 0;
  assert.ok(strikeTop(world, 0.9, 't'));
  assert.equal(top.mode, 'down');
  assert.equal(top.spin, 0);
  top.safeFor = 0;
  assert.ok(!strikeTop(world, 1, 't'));
  addSpin(world, 1);
  assert.equal(top.spin, 0);
  const { x, y } = top;
  run(world, 1, { ...R, surge: true, field: true, wear: true });
  assert.ok(Math.hypot(top.x - x, top.y - y) < 40);
  assert.equal(world.events.filter((event) => event.type === 'topple').length, 1);
  assert.equal(top.mode, 'down');
});
test('a shove swings you on a rail and throws you in the open', () => {
  const world = bench('looker:1', 0);
  strikeTop(world, 0.1, 't', 300, 0);
  assert.ok(world.top.orbit > 0.8);
  open(world, 20000, 9000, 0, 0);
  strikeTop(world, 0.1, 't', 300, 0);
  assert.equal(world.top.vx, 300);
});
test('held: whoever holds it moves it, mashing shortens it, and nobody can forget to let go', () => {
  const time = (mash: boolean): number => {
    const world = open(bench(), 20000, 9000, 500, 0);
    grabTop(world, 2);
    grabTop(world, 9);
    let t = 0;
    while (grabTimeLeft(world) > 0 && t < 5) {
      run(world, DT, mash && Math.floor(t * 16) % 2 ? { ...R, surge: Math.floor(t * 120) % 8 === 0 } : NONE);
      world.top.x += 3;
      t += DT;
    }
    releaseTop(world, 0, 700);
    assert.equal(world.top.mode, 'free');
    run(world, 0.1);
    assert.ok(world.top.vy > 600);
    return t;
  };
  assert.ok(Math.abs(time(false) - 2) < 0.05);
  assert.ok(time(true) < 1.1);
  const w = open(bench(), 20000, 9000, 0, 0);
  grabTop(w, 0.3);
  run(w, 1.2);
  assert.equal(w.top.mode, 'free');
});
test('noise: a whisper does not cover a shout', () => {
  const world = bench();
  world.time = 5;
  makeNoise(world, 1, 1, 1);
  makeNoise(world, 2, 2, 0.2);
  assert.equal(world.noise.x, 1);
  world.time = 6;
  makeNoise(world, 2, 2, 0.2);
  assert.equal(world.noise.x, 2);
});
test('Holds are solid at any speed, from any side, breached or not, and a hard run cracks them', () => {
  const world = bench();
  world.rails = [];
  const random = world.random;
  let cracks = 0;
  let most = 0;
  for (const hold of world.holds) {
    world.holds = [hold];
    for (let n = 0; n < 60; n++) {
      for (const cell of hold.cells) cell.hp = random() < 0.6 ? cell.maxHp : 0;
      hold.organ.hp = hold.organ.maxHp;
      delete hold.freedAt;
      const a = random() * TAU;
      const p = pointAt(hold, a, 560);
      const v = 300 + random() * 850;
      open(world, p.x, p.y, -Math.sin(a + random() * 0.6 - 0.3) * v, Math.cos(a) * v);
      let stuck = 0;
      let long = 0;
      const e = run(world, 1.5, { x: -(p.x - hold.x) / 560, y: -(p.y - hold.y) / 560 }, () => {
        assert.ok(
          Math.hypot(world.top.x - hold.x, world.top.y - hold.y) > hold.organ.r + 22,
          `${hold.id} organ`,
        );
        for (const cell of hold.cells)
          if (cell.hp > 0 && cell.kind === 'gem')
            assert.ok(Math.hypot(world.top.x - cell.x, world.top.y - cell.y) > cell.r + 21, `${hold.id} gem`);
          else if (cell.hp > 0) {
            const b = Math.abs(shortestTurn(cell.angle, angleOf(world.top.x - cell.x, world.top.y - cell.y)));
            if (b < cell.halfAngle)
              assert.ok(
                Math.abs(Math.hypot(world.top.x - cell.x, world.top.y - cell.y) - cell.r) >
                  cell.thickness / 2 + 21,
                `${hold.id} slab`,
              );
          }
        stuck = Math.hypot(world.top.vx, world.top.vy) < 15 ? stuck + 1 : 0;
        long = Math.max(long, stuck);
      });
      cracks += e.filter((event) => event.type === 'crack' || event.type === 'break').length;
      most = Math.max(most, long);
    }
  }
  assert.ok(cracks > 60, `${cracks}`);
  assert.ok(most < 30, `${most} ticks nearly still`);
});
test('a cell that turns or grows into you puts you out again', () => {
  const world = bench();
  const hold = world.holds[0]!;
  world.holds = [hold];
  world.rails = [];
  for (let n = 0; n < 40; n++) {
    const a = (n / 40) * TAU;
    for (const cell of hold.cells) cell.hp = Math.abs(shortestTurn(cell.angle, a)) < 0.5 ? 0 : 2;
    const p = pointAt(hold, a, 150 + (n % 4) * 12);
    open(world, p.x, p.y, 0, 0);
    run(world, 0.1, NONE, () => {
      for (const cell of hold.cells) cell.angle += 0.003;
    });
    for (const cell of hold.cells) cell.hp = 2;
    run(world, 1.6, NONE, () => {
      for (const cell of hold.cells) cell.angle += 0.003;
    });
    assert.ok(
      Math.hypot(world.top.x - hold.x, world.top.y - hold.y) > 200,
      `${n}: ${Math.hypot(world.top.x, world.top.y)}`,
    );
  }
});
test('a pull bends you round, and is only a breath on a rail', () => {
  const world = open(bench(), 20000, 9000, 0, -460);
  world.parts = [part('well', 20170, 8700, 340, { state: 1 })];
  run(world, 1.4);
  assert.ok(world.top.vx > 120, `bent: ${world.top.vx}`);
  const v = bench('looker:0', 0);
  const hold = v.holds[0]!;
  hold.pull = 900;
  run(v, 2, R);
  assert.equal(v.top.railId, 'looker:0');
  assert.ok(Math.abs(Math.hypot(v.top.vx, v.top.vy) - RIDING_TUNING.cruise) < 60);
});
test('the field catches crystals, is hot when it is late, and never touches glass', () => {
  const world = bench('looker:1', 180);
  const top = world.top;
  top.spin = 0.4;
  run(world, 0.3, { field: true });
  assert.ok(top.fieldUp);
  shot(world, top.x, top.y - 20, 0, 0, 'push');
  const glass = shot(world, top.x, top.y - 20, 0, 0);
  let e = run(world, DT, { field: true });
  const c = e.find((event) => event.type === 'catch');
  assert.ok(c?.type === 'catch' && !c.hot && c.count === 1);
  assert.ok(world.shots.includes(glass));
  world.shots = [];
  assert.ok(top.spin <= 0.4);
  e = run(world, 0.3, {});
  assert.equal(e.filter((event) => event.type === 'throw').length, 1);
  run(world, 1.5);
  shot(world, top.x, top.y - 25, 0, 0, 'bore');
  const was = top.spin;
  e = run(world, DT, { field: true });
  assert.ok(e.some((event) => event.type === 'catch' && event.hot));
  assert.ok(top.spin > was + 0.05);
  for (const p of ['push', 'burst', 'mend'] as const) {
    shot(world, top.x, top.y - 20, 0, 0, p);
    run(world, DT, { field: true });
  }
  assert.equal(top.held.length, FIELD.capacity);
  assert.equal(world.shots.length, 1);
});
test('letting go throws everything in order, a beat apart, at the Hold', () => {
  const world = bench('looker:1', 90);
  world.holds[0]!.cells = [];
  world.top.held = [
    { power: 'push', hot: false },
    { power: 'bore', hot: true },
    { power: 'split', hot: false },
  ];
  run(world, 0.05, { field: true });
  const when: number[] = [];
  const what: string[] = [];
  const start = world.time;
  run(world, 0.3, {}, () => {
    for (const event of world.events.splice(0))
      if (event.type === 'throw') {
        when.push(world.time - start);
        what.push(event.power);
        assert.ok(Math.abs(shortestTurn(event.angle, world.top.angle + Math.PI)) < 0.02);
      }
  });
  assert.deepEqual(what, ['push', 'bore', 'split']);
  assert.ok(when[0]! < 0.02 && Math.abs(when[2]! - when[0]! - 0.14) < 0.03, when.join());
  assert.equal(world.top.held.length, 0);
});
test('in the open a throw goes to the waking Hold with hands off, and where the arrows point otherwise', () => {
  const world = open(bench(), 500, 60, 200, 0);
  const hold = world.holds[0]!;
  hold.awake = true;
  world.top.held = [{ power: 'push', hot: false }];
  run(world, 0.02, { field: true });
  assert.equal(holdInReach(world), hold);
  let e = run(world, 0.02, {});
  let t = e.find((event) => event.type === 'throw');
  assert.ok(
    t?.type === 'throw' &&
      Math.abs(shortestTurn(t.angle, angleOf(hold.x - world.top.x, hold.y - world.top.y))) < 0.05,
  );
  world.top.held = [{ power: 'push', hot: false }];
  run(world, 0.1, { ...R, field: true });
  e = run(world, 0.02, R);
  t = e.find((event) => event.type === 'throw');
  assert.ok(t?.type === 'throw' && Math.abs(shortestTurn(t.angle, Math.PI / 2)) < 0.05);
});
test('breath runs out, keeps what you carry, and comes back; an empty tap is harmless', () => {
  const world = bench('looker:1', 0);
  let e = run(world, 1.6, { field: true });
  assert.ok(has(e, 'field-close'));
  assert.ok(!world.top.fieldUp);
  world.top.held = [{ power: 'push', hot: false }];
  run(world, 0.5, { field: true });
  assert.equal(world.top.held.length, 1);
  e = run(world, 0.1);
  assert.ok(has(e, 'throw'));
  run(world, 1.3);
  assert.equal(world.top.breath, 1);
  e = run(world, 0.05, { field: true });
  e.push(...run(world, 0.3));
  assert.deepEqual(
    e.map((event) => event.type),
    ['field-open', 'field-close'],
  );
});
function throwAt(
  power: Power,
  hot = false,
  spin = 0.6,
): { w: World; broken: number; cracked: number; e: GameEvent[] } {
  const world = bench('looker:0', 0);
  const hold = world.holds[0]!;
  world.holds = [hold];
  world.top.spin = spin;
  run(world, 0.02, { field: true });
  world.top.held = [{ power, hot }];
  const e = run(world, 1.4, {});
  return {
    w: world,
    e,
    broken: hold.cells.filter((cell) => cell.hp === 0).length,
    cracked: hold.cells.filter((cell) => cell.hp === 1).length,
  };
}
test('the five powers, thrown, and stronger when singing', () => {
  assert.equal(throwAt('push').broken, 1);
  assert.equal(throwAt('push', true).broken, 2);
  assert.equal(throwAt('push', false, 0.95).broken, 2);
  const split = throwAt('split');
  assert.ok(split.broken + split.cracked >= 2, `${split.broken} ${split.cracked}`);
  const bore = throwAt('bore');
  assert.equal(bore.broken, 2);
  assert.ok(bore.e.some((event) => event.type === 'organ-hit' || event.type === 'organ-shut'));
  const burst = throwAt('burst');
  assert.ok(burst.broken >= 3 && burst.broken <= 6, `${burst.broken}`);
  assert.ok(has(burst.e, 'blast'));
  assert.ok(throwAt('burst', true).broken > burst.broken);
  const mend = throwAt('mend');
  assert.equal(mend.broken + mend.cracked, 0);
  assert.ok(mend.w.holds[0]!.organ.stunLeft > 0);
});
test('the five powers, worn', () => {
  const world = bench('looker:1', 0);
  const top = world.top;
  const put = (power: Power): void => {
    top.held = [{ power, hot: false }];
    run(world, DT, { field: true, wear: true });
    assert.equal(top.held.length, 0);
  };
  put('push');
  const was = top.spin;
  assert.equal(strikeTop(world, 0.2, 't'), false);
  assert.equal(top.spin, was);
  assert.equal(top.worn, undefined);
  run(world, 0.6);
  put('bore');
  run(world, DT);
  assert.equal(strikeTop(world, 0.2, 't'), false);
  assert.ok(Math.hypot(top.vx, top.vy) > 850);
  run(world, 0.6);
  assert.equal(top.worn, undefined);
  top.spin = 0.3;
  put('mend');
  assert.ok(top.spin > 0.6);
  const near = shot(world, top.x + 80, top.y, 0, 0);
  const far = shot(world, top.x + 900, top.y, 0, 0);
  put('burst');
  assert.ok(!world.shots.includes(near) && world.shots.includes(far));
  put('split');
  world.shots = [];
  shot(world, top.x + 54, top.y, 0, 0);
  shot(world, top.x - 54, top.y, 0, 0, 'push');
  run(world, 1.2);
  assert.equal(world.shots.length, 1);
  assert.equal(world.shots[0]!.power, 'push');
});
test('a burst flings you if you are free and close, and only rocks you on a rail', () => {
  const world = open(bench(), 90, 9000, 0, 0);
  world.rails = [];
  world.parts = [part('post', 0, 9000, 15)];
  world.top.held = [{ power: 'burst', hot: false }];
  run(world, 0.05, { ...L, field: true });
  world.top.vx = 0;
  const e = run(world, 0.3, L);
  assert.ok(has(e, 'blast'));
  assert.ok(world.top.vx > 200, `${world.top.vx}`);
  assert.ok(BLAST.close > 90);
});
test('ten minutes of mashing among everything: never lost, never flung, never frozen', () => {
  const world = bench('looker:1', 0);
  world.holds.forEach((hold) => {
    hold.awake = true;
  });
  const kinds: Power[] = ['push', 'split', 'bore', 'burst', 'mend'];
  const r = world.random;
  let intent: Intent = idle;
  let px = world.top.x;
  let py = world.top.y;
  const seen = new Set<string>();
  for (let n = 0; n < 9; n++)
    world.parts.push(part('bumper', Math.cos(n * 0.7) * 560, Math.sin(n * 0.7) * 560, 50));
  world.parts.push(part('well', 0, 800, 260, { state: 1 }));
  for (let n = 0; n < 72000; n++) {
    const top = world.top;
    if (r() < 0.05)
      intent = {
        x: Math.round(r() * 2 - 1),
        y: Math.round(r() * 2 - 1),
        field: r() < 0.4,
        surge: r() < 0.3,
        wear: r() < 0.1,
      };
    if (intent.x && intent.y) intent = { ...intent, x: intent.x * K, y: intent.y * K };
    if (r() < 0.004) shot(world, top.x + 15, top.y, 0, 0, kinds[Math.floor(r() * 5)]);
    for (const hold of world.holds) {
      for (const cell of hold.cells) {
        cell.angle += 0.003;
        if (r() < 0.0004) cell.hp = cell.maxHp;
      }
      hold.organ.hp = hold.organ.maxHp;
    }
    run(world, DT, intent);
    intent = { ...intent, surge: false, wear: false };
    for (const event of world.events.splice(0)) seen.add(event.type);
    assert.ok(
      Number.isFinite(top.x + top.y + top.vx + top.vy + top.facing + top.orbit + top.breath + top.spin),
    );
    assert.ok(Math.hypot(top.x - px, top.y - py) < 34, `${n}: ${Math.hypot(top.x - px, top.y - py)}`);
    assert.ok(Math.hypot(top.vx, top.vy) < 1300);
    if (n % 600 === 0) world.shots = world.shots.filter((shot) => shot.fromPlayer);
    assert.ok(world.shots.length < 80);
    if (Math.hypot(top.x, top.y) > 1500 && top.mode === 'free') {
      top.vx = -top.x / 4;
      top.vy = -top.y / 4;
    }
    top.spin = Math.max(top.spin, 0.3);
    px = top.x;
    py = top.y;
  }
  for (const t of [
    'lane-change',
    'let-go',
    'latch',
    'surge',
    'catch',
    'throw',
    'wear',
    'blast',
    'break',
    'field-close',
    'field-full',
    'part',
    'combo',
    'bump',
  ])
    assert.ok(seen.has(t), t);
});
