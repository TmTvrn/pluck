// OWNER: Mechanic. The hands: every arrow, at every place on a ring, has one meaning. And the body: spin, freedom, rails.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TAU, angleOf, pointAt, mod, shortestTurn } from '../src/types.ts';
import type { GameEvent, Intent, Power, World } from '../src/types.ts';
import {
  FREE,
  RIDE,
  SPIN,
  SURGE,
  holdInReach,
  grabTimeLeft,
  grabTop,
  makeNoise,
  makeTop,
  railRadiusAt,
  releaseTop,
  strikeTop,
  windUp,
} from '../src/sim/top.ts';
import { BLAST, FIELD } from '../src/sim/powers.ts';
import { D, DL, DR, DT, K, L, NONE, R, U, UL, UR, bench, has, idle, open, part, run, shot } from './bench.ts';

const ring = (w: World, id: string) => {
  const g = w.rails.find((q) => q.id === id);
  assert.ok(g, id);
  return g;
};
type Meaning = 'cw' | 'ccw' | 'in' | 'out';
function meaning(degrees: number, a: { x: number; y: number }, groove = 'looker:0'): Meaning | 'none' {
  const w = bench(groove, degrees);
  const e = run(w, 0.06, a);
  const s = w.top;
  const hop = e.find((q) => q.type === 'lane-change');
  if (has(e, 'let-go')) return 'out';
  if (hop?.type === 'lane-change') return hop.out ? 'out' : 'in';
  return s.orbit > 0.05 ? 'cw' : s.orbit < -0.05 ? 'ccw' : 'none';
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
    const w = bench('still:1', deg);
    const a = (to * TAU) / 360;
    for (let k = 0.1; k <= 1; k += 0.12) run(w, 1 / 60, { x: Math.sin(a) * k, y: -Math.cos(a) * k });
    return w;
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
      const w = push(deg, deg + turn);
      assert.equal(w.top.railId, lane, `${deg} + ${turn}`);
      if (way) assert.ok(w.top.orbit * way > 0.15, `${deg} + ${turn}: ${w.top.orbit}`);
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
    const w = bench('looker:0', deg);
    let turned = 0;
    let was = w.top.angle;
    let stalled = false;
    const e = run(w, 5, a, () => {
      turned += shortestTurn(was, w.top.angle);
      was = w.top.angle;
      stalled ||= w.top.orbit * way < 0;
    });
    assert.ok(turned * way > TAU * 1.2, `${deg}: ${turned}`);
    assert.ok(!stalled);
    assert.deepEqual(e, []);
  }
});
test('the opposite arrow reverses, whether or not the first is let go', () => {
  for (const gap of [0, 0.03, 0.12]) {
    const w = bench('looker:0', 0);
    while (mod(w.top.angle, TAU) < Math.PI) run(w, DT, R);
    if (gap) run(w, gap, NONE);
    run(w, 0.25, L);
    assert.ok(w.top.orbit < -0.5, `gap ${gap}: ${w.top.orbit}`);
  }
  const w = bench('looker:0', 0);
  while (mod(w.top.angle, TAU) < Math.PI) run(w, DT, R);
  run(w, 0.15, L);
  run(w, 0.3, R);
  assert.ok(w.top.orbit > 0.5);
});
test('rolling from arrow to arrow follows the ring, even when each comes early', () => {
  for (const early of [0, 20, 38]) {
    const w = bench('looker:1', 0);
    const e: GameEvent[] = [];
    const keys = [R, D, L, U];
    for (let q = 0; q < 8; q++) {
      const a = keys[q % 4]!;
      const b = keys[(q + 1) % 4]!;
      const until = (q + 1) * 90 - early - 25;
      let go = 0;
      while (shortestTurn((until * TAU) / 360, w.top.angle) < 0 && go++ < 400) e.push(...run(w, DT, a));
      e.push(...run(w, 0.05, { x: (a.x + b.x) * K, y: (a.y + b.y) * K }));
      assert.ok(w.top.orbit > 0.5, `early ${early}, quarter ${q}`);
    }
    assert.ok(!has(e, 'lane-change') && !has(e, 'let-go'), `early ${early}`);
  }
});
test('a hop is quick, buffered, and keeps its speed', () => {
  const w = bench('looker:0', 0);
  const d = (): number => Math.hypot(w.top.x, w.top.y);
  run(w, 0.5, R);
  const v = Math.hypot(w.top.vx, w.top.vy);
  w.top = makeTop(ring(w, 'looker:0'), 0);
  run(w, 0.02, U);
  assert.equal(w.top.railId, 'looker:1');
  run(w, RIDE.hop - 0.02, U);
  assert.ok(Math.abs(d() - 322) < 7, `${d()}`);
  run(w, 0.5, NONE);
  run(w, 0.5, R);
  assert.ok(Math.abs(Math.hypot(w.top.vx, w.top.vy) - v) < 12);
  w.top = makeTop(ring(w, 'looker:0'), 0);
  run(w, 0.03, U);
  run(w, 0.03, NONE);
  run(w, 0.03, U);
  assert.equal(w.top.mode, 'rail');
  assert.ok(has(run(w, 0.2, NONE), 'let-go'));
});
test('letting go: all of the swing and a shove outward', () => {
  const w = bench('looker:1', 0);
  w.top.orbit = 1.3;
  run(w, 0.05, R);
  const e = run(w, DT, UR);
  const c = e.find((q) => q.type === 'let-go');
  assert.ok(c?.type === 'let-go' && c.speed > 500, JSON.stringify(e));
  assert.ok(w.top.vx > 420 && w.top.vy < -250);
  assert.equal(w.top.mode, 'free');
  const f = run(w, 1, NONE);
  assert.ok(!has(f, 'latch'));
  assert.ok(Math.hypot(w.top.x, w.top.y) > 680);
});
test('a rail catches what flies past at an ordinary speed, keeps it moving and never yanks', () => {
  for (const miss of [-322, -280, -130, 0, 130, 280, 322]) {
    const w = open(bench(), miss, 470, 0, -450);
    w.rails = [ring(w, 'looker:1')];
    let ax = 0;
    let ay = -450;
    let jolt = 0;
    let hop = 0;
    let px = w.top.x;
    let py = w.top.y;
    const e = run(w, 1.2, NONE, () => {
      hop = Math.max(hop, Math.hypot(w.top.x - px, w.top.y - py));
      px = w.top.x;
      py = w.top.y;
      jolt = Math.max(jolt, Math.hypot(w.top.vx - ax, w.top.vy - ay));
      ax = w.top.vx;
      ay = w.top.vy;
    });
    assert.ok(has(e, 'latch'), `miss ${miss}`);
    assert.equal(w.top.mode, 'rail');
    assert.ok(hop < 7, `${miss}: moved ${hop} in a tick`);
    if (Math.abs(miss) > 270) assert.ok(jolt < 150, `${miss}: jolt ${jolt}`);
  }
});
test('a rail never steals a bounce line, unless you lean along it', () => {
  const fling = (i: Partial<Intent>, v = 800, bounced = true): World => {
    const w = open(bench(), 700, 0, -v, 0);
    w.holds = [];
    w.rails = [{ id: 'g', x: 0, y: 0, r: 300, lane: 0, land: 'suede' }];
    if (bounced) {
      w.parts = [part('bumper', 760, 0, 30)];
      w.top.x = 710;
      w.top.vx = 300;
      run(w, 0.02);
      assert.ok(w.top.vx < -500);
      run(w, DT);
    }
    w.top.x = 480;
    run(w, 0.6, i);
    return w;
  };
  assert.equal(fling(NONE).top.mode, 'free');
  assert.equal(fling(NONE, 800, false).top.mode, 'free');
  assert.equal(fling(U).top.mode, 'rail');
  assert.equal(fling(NONE, 450, false).top.mode, 'rail');
});
test('landing with an arrow held keeps you going round, and winds the surge', () => {
  const w = open(bench(), -640, -300, 420, 0);
  w.top.surgeCooldown = 1.9;
  w.top.y = -315;
  const e = run(w, 2.4, R);
  assert.ok(has(e, 'latch'));
  assert.ok(w.top.orbit * 322 > 380);
  assert.equal(w.top.surgeCooldown, 0);
});
test('where two rails touch, the arrow that points across carries you across: a figure of eight', () => {
  const w = bench('left:1', 0);
  const went: string[] = [];
  const note = (): void => {
    const g = w.top.railId ?? 'none';
    if (went.at(-1) !== g) went.push(g);
  };
  let least = Infinity;
  let jump = 0;
  let px = w.top.x;
  let py = w.top.y;
  run(w, 0.4, R, () => {
    px = w.top.x;
    py = w.top.y;
  });
  run(w, 1.5, R, () => {
    note();
    least = Math.min(least, Math.hypot(w.top.vx, w.top.vy));
    jump = Math.max(jump, Math.hypot(w.top.x - px, w.top.y - py));
    px = w.top.x;
    py = w.top.y;
  });
  assert.deepEqual(went, ['left:1', 'right:1']);
  assert.ok(w.top.orbit < 0);
  assert.ok(least > 390, `${least}`);
  assert.ok(jump < 5.5, `${jump}`);
  run(w, 4.2, L, note);
  assert.deepEqual(went, ['left:1', 'right:1', 'left:1']);
});
test('a spiral winds you in and out, and you can push off it anywhere', () => {
  const w = bench('coil:1', 180);
  run(w, 0.4, U);
  assert.equal(w.top.railId, 'coil:0', 'hops in from the ring');
  const g = ring(w, 'coil:0');
  const d = (): number => Math.hypot(w.top.x - g.x, w.top.y - g.y);
  let last = d();
  let jump = 0;
  run(w, 0.02, NONE); // clockwise from the bottom is to the left
  run(w, 6, L, () => {
    jump = Math.max(jump, Math.abs(d() - last));
    last = d();
  });
  assert.ok(Math.abs(d() - 118) < 3, `wound in to ${d()}`);
  assert.ok(jump < 3);
  assert.equal(w.top.mode, 'rail');
  assert.ok(w.top.angle > Math.PI + TAU, 'the angle keeps counting');
  const n = w.top.angle;
  run(w, 0.3, NONE);
  const back = pointAt(NONE, w.top.angle - Math.PI / 2, 1);
  const e = run(
    w,
    0.8,
    Math.abs(back.x) > Math.abs(back.y) ? { x: Math.sign(back.x) } : { y: Math.sign(back.y) },
  );
  assert.ok(w.top.angle < n - 1, 'and out again');
  assert.ok(!has(e, 'let-go'));
  const out = pointAt(NONE, w.top.angle, 1);
  run(w, 0.3, NONE);
  assert.ok(has(run(w, DT, out), 'let-go'));
  assert.equal(w.top.mode, 'free');
  assert.ok(railRadiusAt(g, Math.PI) === 330 && Math.abs(railRadiusAt(g, 99) - 118) < 1e-9);
});
test('an open rail takes you along and lets go at the end, along the tangent', () => {
  const w = bench('arc', 0);
  let e = run(w, 0.9, R);
  const c = e.find((q) => q.type === 'let-go');
  assert.ok(c?.type === 'let-go' && c.speed > 400);
  assert.ok(Math.abs(shortestTurn(angleOf(w.top.vx, w.top.vy), (TAU * 3) / 8)) < 0.3);
  open(w, 9000 - 500, 3000 - 20, 0, -420);
  e = run(w, 1.5);
  assert.ok(!has(e, 'latch'), 'not where the arc is not');
  open(w, 8700, 2640, 420, 0);
  e = run(w, 2);
  assert.ok(has(e, 'latch') && has(e, 'let-go'));
});
test('surge kicks on a rail and in the open, then rests', () => {
  const w = bench('looker:1', 0);
  run(w, 0.5, R);
  const e = run(w, 0.05, { ...R, surge: true });
  assert.ok(has(e, 'surge'));
  assert.ok(Math.hypot(w.top.vx, w.top.vy) > 760);
  assert.ok(has(run(w, 0.1, { ...R, surge: true }), 'no-surge'));
  run(w, 1.4, R);
  assert.ok(Math.hypot(w.top.vx, w.top.vy) < 560);
  open(w, 20000, 9000, -300, 0);
  run(w, 0.05, { ...R, surge: true });
  assert.ok(w.top.vx > 400);
  assert.ok(Math.hypot(w.top.vx, w.top.vy) <= SURGE.cap + 20);
});
test('free: quick to answer, slow to forget, and a soft ceiling', () => {
  const w = open(bench(), 20000, 9000, 0, 0);
  run(w, 0.25, R);
  assert.ok(w.top.vx > 180);
  run(w, 0.9, R);
  const v = w.top.vx;
  assert.ok(v > 480 && v <= FREE.cap + 5, `${v}`);
  run(w, 0.5, NONE);
  assert.ok(w.top.vx > v * 0.85);
  run(w, 0.8, U);
  assert.ok(Math.abs(shortestTurn(angleOf(w.top.vx, w.top.vy), 0)) < 0.65, 'turned well over half way');
  w.top.vx = 1000;
  w.top.vy = 0;
  run(w, 1, NONE);
  const u = Math.hypot(w.top.vx, w.top.vy);
  assert.ok(u > 580 && u < 780, `a good bounce lasts: ${u}`);
});
test('spin: won easily when low, held hardly when high, and safe at the bottom', () => {
  const w = open(bench(), 20000, 9000, 0, 0);
  const s = w.top;
  s.spin = 0.36;
  run(w, 20);
  assert.ok(Math.abs(s.spin - SPIN.rest) < 0.01 && s.spin >= SPIN.rest);
  s.spin = 0.2;
  run(w, 5);
  assert.equal(s.spin, 0.2);
  assert.ok(s.wobble > 0.3);
  const gain = (from: number): number => {
    s.spin = from;
    windUp(w, 0.05);
    return s.spin - from;
  };
  assert.ok(gain(0.1) > gain(0.8) * 1.8);
  s.spin = 0.7;
  run(w, DT);
  w.events = [];
  windUp(w, 0.5);
  let e = run(w, 0.1);
  assert.ok(has(e, 'singing'));
  s.spin = 1;
  run(w, 8);
  assert.ok(s.spin > 0.7 && s.spin < 0.85, `${s.spin}`);
  e = run(w, 1);
  assert.ok(!has(e, 'singing'));
});
test('struck: spin goes, a grace, what you carried spills; at nothing it topples once and lies still', () => {
  const w = bench('looker:1', 0);
  const s = w.top;
  s.held = [
    { power: 'push', hot: false },
    { power: 'burst', hot: false },
  ];
  assert.ok(strikeTop(w, 0.2, 't'));
  assert.ok(!strikeTop(w, 0.2, 't'));
  assert.ok(Math.abs(s.spin - 0.4) < 1e-9);
  assert.equal(s.held.length, 0);
  assert.equal(w.shots.length, 2);
  assert.ok(w.shots.every((q) => q.life < s.safeFor));
  run(w, DT, { field: true });
  assert.equal(s.held.length, 2);
  s.safeFor = 0;
  assert.ok(strikeTop(w, 0.9, 't'));
  assert.equal(s.mode, 'down');
  assert.equal(s.spin, 0);
  s.safeFor = 0;
  assert.ok(!strikeTop(w, 1, 't'));
  windUp(w, 1);
  assert.equal(s.spin, 0);
  const { x, y } = s;
  run(w, 1, { ...R, surge: true, field: true, wear: true });
  assert.ok(Math.hypot(s.x - x, s.y - y) < 40);
  assert.equal(w.events.filter((q) => q.type === 'topple').length, 1);
  assert.equal(s.mode, 'down');
});
test('a shove swings you on a rail and throws you in the open', () => {
  const w = bench('looker:1', 0);
  strikeTop(w, 0.1, 't', 300, 0);
  assert.ok(w.top.orbit > 0.8);
  open(w, 20000, 9000, 0, 0);
  strikeTop(w, 0.1, 't', 300, 0);
  assert.equal(w.top.vx, 300);
});
test('held: whoever holds it moves it, mashing shortens it, and nobody can forget to let go', () => {
  const time = (mash: boolean): number => {
    const w = open(bench(), 20000, 9000, 500, 0);
    grabTop(w, 2);
    grabTop(w, 9);
    let t = 0;
    while (grabTimeLeft(w) > 0 && t < 5) {
      run(w, DT, mash && Math.floor(t * 16) % 2 ? { ...R, surge: Math.floor(t * 120) % 8 === 0 } : NONE);
      w.top.x += 3;
      t += DT;
    }
    releaseTop(w, 0, 700);
    assert.equal(w.top.mode, 'free');
    run(w, 0.1);
    assert.ok(w.top.vy > 600);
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
  const w = bench();
  w.time = 5;
  makeNoise(w, 1, 1, 1);
  makeNoise(w, 2, 2, 0.2);
  assert.equal(w.noise.x, 1);
  w.time = 6;
  makeNoise(w, 2, 2, 0.2);
  assert.equal(w.noise.x, 2);
});
test('Holds are solid at any speed, from any side, breached or not, and a hard run cracks them', () => {
  const w = bench();
  w.rails = [];
  const random = w.random;
  let cracks = 0;
  let most = 0;
  for (const h of w.holds) {
    w.holds = [h];
    for (let n = 0; n < 60; n++) {
      for (const c of h.cells) c.hp = random() < 0.6 ? c.maxHp : 0;
      h.organ.hp = h.organ.maxHp;
      delete h.freedAt;
      const a = random() * TAU;
      const p = pointAt(h, a, 560);
      const v = 300 + random() * 850;
      open(w, p.x, p.y, -Math.sin(a + random() * 0.6 - 0.3) * v, Math.cos(a) * v);
      let stuck = 0;
      let long = 0;
      const e = run(w, 1.5, { x: -(p.x - h.x) / 560, y: -(p.y - h.y) / 560 }, () => {
        assert.ok(Math.hypot(w.top.x - h.x, w.top.y - h.y) > h.organ.r + 22, `${h.id} organ`);
        for (const c of h.cells)
          if (c.hp > 0 && c.kind === 'gem')
            assert.ok(Math.hypot(w.top.x - c.x, w.top.y - c.y) > c.r + 21, `${h.id} gem`);
          else if (c.hp > 0) {
            const b = Math.abs(shortestTurn(c.angle, angleOf(w.top.x - c.x, w.top.y - c.y)));
            if (b < c.halfAngle)
              assert.ok(
                Math.abs(Math.hypot(w.top.x - c.x, w.top.y - c.y) - c.r) > c.thickness / 2 + 21,
                `${h.id} slab`,
              );
          }
        stuck = Math.hypot(w.top.vx, w.top.vy) < 15 ? stuck + 1 : 0;
        long = Math.max(long, stuck);
      });
      cracks += e.filter((q) => q.type === 'crack' || q.type === 'break').length;
      most = Math.max(most, long);
    }
  }
  assert.ok(cracks > 60, `${cracks}`);
  assert.ok(most < 30, `${most} ticks nearly still`);
});
test('a cell that turns or grows into you puts you out again', () => {
  const w = bench();
  const h = w.holds[0]!;
  w.holds = [h];
  w.rails = [];
  for (let n = 0; n < 40; n++) {
    const a = (n / 40) * TAU;
    for (const c of h.cells) c.hp = Math.abs(shortestTurn(c.angle, a)) < 0.5 ? 0 : 2;
    const p = pointAt(h, a, 150 + (n % 4) * 12);
    open(w, p.x, p.y, 0, 0);
    run(w, 0.1, NONE, () => {
      for (const c of h.cells) c.angle += 0.003;
    });
    for (const c of h.cells) c.hp = 2;
    run(w, 1.6, NONE, () => {
      for (const c of h.cells) c.angle += 0.003;
    });
    assert.ok(Math.hypot(w.top.x - h.x, w.top.y - h.y) > 200, `${n}: ${Math.hypot(w.top.x, w.top.y)}`);
  }
});
test('a pull bends you round, and is only a breath on a rail', () => {
  const w = open(bench(), 20000, 9000, 0, -460);
  w.parts = [part('well', 20170, 8700, 340, { state: 1 })];
  run(w, 1.4);
  assert.ok(w.top.vx > 120, `bent: ${w.top.vx}`);
  const v = bench('looker:0', 0);
  const h = v.holds[0]!;
  h.pull = 900;
  run(v, 2, R);
  assert.equal(v.top.railId, 'looker:0');
  assert.ok(Math.abs(Math.hypot(v.top.vx, v.top.vy) - RIDE.cruise) < 60);
});
test('the field catches crystals, is hot when it is late, and never touches glass', () => {
  const w = bench('looker:1', 180);
  const s = w.top;
  s.spin = 0.4;
  run(w, 0.3, { field: true });
  assert.ok(s.fieldUp);
  shot(w, s.x, s.y - 20, 0, 0, 'push');
  const glass = shot(w, s.x, s.y - 20, 0, 0);
  let e = run(w, DT, { field: true });
  const c = e.find((q) => q.type === 'catch');
  assert.ok(c?.type === 'catch' && !c.hot && c.count === 1);
  assert.ok(w.shots.includes(glass));
  w.shots = [];
  assert.ok(s.spin <= 0.4);
  e = run(w, 0.3, {});
  assert.equal(e.filter((q) => q.type === 'throw').length, 1);
  run(w, 1.5);
  shot(w, s.x, s.y - 25, 0, 0, 'bore');
  const was = s.spin;
  e = run(w, DT, { field: true });
  assert.ok(e.some((q) => q.type === 'catch' && q.hot));
  assert.ok(s.spin > was + 0.05);
  for (const p of ['push', 'burst', 'mend'] as const) {
    shot(w, s.x, s.y - 20, 0, 0, p);
    run(w, DT, { field: true });
  }
  assert.equal(s.held.length, FIELD.capacity);
  assert.equal(w.shots.length, 1);
});
test('letting go throws everything in order, a beat apart, at the Hold', () => {
  const w = bench('looker:1', 90);
  w.holds[0]!.cells = [];
  w.top.held = [
    { power: 'push', hot: false },
    { power: 'bore', hot: true },
    { power: 'split', hot: false },
  ];
  run(w, 0.05, { field: true });
  const when: number[] = [];
  const what: string[] = [];
  const start = w.time;
  run(w, 0.3, {}, () => {
    for (const q of w.events.splice(0))
      if (q.type === 'throw') {
        when.push(w.time - start);
        what.push(q.power);
        assert.ok(Math.abs(shortestTurn(q.angle, w.top.angle + Math.PI)) < 0.02);
      }
  });
  assert.deepEqual(what, ['push', 'bore', 'split']);
  assert.ok(when[0]! < 0.02 && Math.abs(when[2]! - when[0]! - 0.14) < 0.03, when.join());
  assert.equal(w.top.held.length, 0);
});
test('in the open a throw goes to the waking Hold with hands off, and where the arrows point otherwise', () => {
  const w = open(bench(), 500, 60, 200, 0);
  const h = w.holds[0]!;
  h.awake = true;
  w.top.held = [{ power: 'push', hot: false }];
  run(w, 0.02, { field: true });
  assert.equal(holdInReach(w), h);
  let e = run(w, 0.02, {});
  let t = e.find((q) => q.type === 'throw');
  assert.ok(
    t?.type === 'throw' && Math.abs(shortestTurn(t.angle, angleOf(h.x - w.top.x, h.y - w.top.y))) < 0.05,
  );
  w.top.held = [{ power: 'push', hot: false }];
  run(w, 0.1, { ...R, field: true });
  e = run(w, 0.02, R);
  t = e.find((q) => q.type === 'throw');
  assert.ok(t?.type === 'throw' && Math.abs(shortestTurn(t.angle, Math.PI / 2)) < 0.05);
});
test('breath runs out, keeps what you carry, and comes back; an empty tap is harmless', () => {
  const w = bench('looker:1', 0);
  let e = run(w, 1.6, { field: true });
  assert.ok(has(e, 'field-close'));
  assert.ok(!w.top.fieldUp);
  w.top.held = [{ power: 'push', hot: false }];
  run(w, 0.5, { field: true });
  assert.equal(w.top.held.length, 1);
  e = run(w, 0.1);
  assert.ok(has(e, 'throw'));
  run(w, 1.3);
  assert.equal(w.top.breath, 1);
  e = run(w, 0.05, { field: true });
  e.push(...run(w, 0.3));
  assert.deepEqual(
    e.map((q) => q.type),
    ['field-open', 'field-close'],
  );
});
function throwAt(
  power: Power,
  hot = false,
  spin = 0.6,
): { w: World; broken: number; cracked: number; e: GameEvent[] } {
  const w = bench('looker:0', 0);
  const h = w.holds[0]!;
  w.holds = [h];
  w.top.spin = spin;
  run(w, 0.02, { field: true });
  w.top.held = [{ power, hot }];
  const e = run(w, 1.4, {});
  return {
    w,
    e,
    broken: h.cells.filter((q) => q.hp === 0).length,
    cracked: h.cells.filter((q) => q.hp === 1).length,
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
  assert.ok(bore.e.some((q) => q.type === 'organ-hit' || q.type === 'organ-shut'));
  const burst = throwAt('burst');
  assert.ok(burst.broken >= 3 && burst.broken <= 6, `${burst.broken}`);
  assert.ok(has(burst.e, 'blast'));
  assert.ok(throwAt('burst', true).broken > burst.broken);
  const mend = throwAt('mend');
  assert.equal(mend.broken + mend.cracked, 0);
  assert.ok(mend.w.holds[0]!.organ.stunLeft > 0);
});
test('the five powers, worn', () => {
  const w = bench('looker:1', 0);
  const s = w.top;
  const put = (power: Power): void => {
    s.held = [{ power, hot: false }];
    run(w, DT, { field: true, wear: true });
    assert.equal(s.held.length, 0);
  };
  put('push');
  const was = s.spin;
  assert.equal(strikeTop(w, 0.2, 't'), false);
  assert.equal(s.spin, was);
  assert.equal(s.worn, undefined);
  run(w, 0.6);
  put('bore');
  run(w, DT);
  assert.equal(strikeTop(w, 0.2, 't'), false);
  assert.ok(Math.hypot(s.vx, s.vy) > 850);
  run(w, 0.6);
  assert.equal(s.worn, undefined);
  s.spin = 0.3;
  put('mend');
  assert.ok(s.spin > 0.6);
  const near = shot(w, s.x + 80, s.y, 0, 0);
  const far = shot(w, s.x + 900, s.y, 0, 0);
  put('burst');
  assert.ok(!w.shots.includes(near) && w.shots.includes(far));
  put('split');
  w.shots = [];
  shot(w, s.x + 54, s.y, 0, 0);
  shot(w, s.x - 54, s.y, 0, 0, 'push');
  run(w, 1.2);
  assert.equal(w.shots.length, 1);
  assert.equal(w.shots[0]!.power, 'push');
});
test('a burst flings you if you are free and close, and only rocks you on a rail', () => {
  const w = open(bench(), 90, 9000, 0, 0);
  w.rails = [];
  w.parts = [part('post', 0, 9000, 15)];
  w.top.held = [{ power: 'burst', hot: false }];
  run(w, 0.05, { ...L, field: true });
  w.top.vx = 0;
  const e = run(w, 0.3, L);
  assert.ok(has(e, 'blast'));
  assert.ok(w.top.vx > 200, `${w.top.vx}`);
  assert.ok(BLAST.close > 90);
});
test('ten minutes of mashing among everything: never lost, never flung, never frozen', () => {
  const w = bench('looker:1', 0);
  w.holds.forEach((h) => {
    h.awake = true;
  });
  const kinds: Power[] = ['push', 'split', 'bore', 'burst', 'mend'];
  const r = w.random;
  let i: Intent = idle;
  let px = w.top.x;
  let py = w.top.y;
  const seen = new Set<string>();
  for (let n = 0; n < 9; n++)
    w.parts.push(part('bumper', Math.cos(n * 0.7) * 560, Math.sin(n * 0.7) * 560, 50));
  w.parts.push(part('well', 0, 800, 260, { state: 1 }));
  for (let n = 0; n < 72000; n++) {
    const s = w.top;
    if (r() < 0.05)
      i = {
        x: Math.round(r() * 2 - 1),
        y: Math.round(r() * 2 - 1),
        field: r() < 0.4,
        surge: r() < 0.3,
        wear: r() < 0.1,
      };
    if (i.x && i.y) i = { ...i, x: i.x * K, y: i.y * K };
    if (r() < 0.004) shot(w, s.x + 15, s.y, 0, 0, kinds[Math.floor(r() * 5)]);
    for (const h of w.holds) {
      for (const c of h.cells) {
        c.angle += 0.003;
        if (r() < 0.0004) c.hp = c.maxHp;
      }
      h.organ.hp = h.organ.maxHp;
    }
    run(w, DT, i);
    i = { ...i, surge: false, wear: false };
    for (const e of w.events.splice(0)) seen.add(e.type);
    assert.ok(Number.isFinite(s.x + s.y + s.vx + s.vy + s.facing + s.orbit + s.breath + s.spin));
    assert.ok(Math.hypot(s.x - px, s.y - py) < 34, `${n}: ${Math.hypot(s.x - px, s.y - py)}`);
    assert.ok(Math.hypot(s.vx, s.vy) < 1300);
    if (n % 600 === 0) w.shots = w.shots.filter((q) => q.fromPlayer);
    assert.ok(w.shots.length < 80);
    if (Math.hypot(s.x, s.y) > 1500 && s.mode === 'free') {
      s.vx = -s.x / 4;
      s.vy = -s.y / 4;
    }
    s.spin = Math.max(s.spin, 0.3);
    px = s.x;
    py = s.y;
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
