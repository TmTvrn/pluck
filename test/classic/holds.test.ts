import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TAU, angleOf, pointAt, seededRandom, shortestTurn } from '../../src/math/index.ts';
import type { Cell, GameEvent, Hold, World } from '../../src/classic/model/index.ts';
import { NO_INTENT, TICK } from '../../src/classic/sim/game.ts';
import {
  damageCell,
  damageOrgan,
  makeHolds,
  cellCentre,
  pullAt,
  recoverHold,
  stunOrgan,
  traceHold,
  traceHolds,
  DAMAGE,
  HOLD_BEHAVIOURS,
  sendRing,
} from '../../src/classic/sim/holds/index.ts';
import { MINION_RADIUS, damageMinion, traceMinions } from '../../src/classic/sim/hostiles/index.ts';
import { HOLD_SPECS } from '../../src/classic/sim/layout/index.ts';
import { makeNoise } from '../../src/classic/sim/top/index.ts';
import { Bot, SKILLS, arrive, fight, sit } from './support/bot.ts';

const IDS = HOLD_SPECS.map((spec) => spec.id);
/** Distance from a point to a solid cell, by plain projection. */
function gap(cell: Cell, x: number, y: number): number {
  const px = x - cell.x;
  const py = y - cell.y;
  const r = Math.hypot(px, py);
  if (cell.kind === 'gem') return Math.max(0, r - cell.r);
  const inner = cell.r - cell.thickness / 2;
  const outer = cell.r + cell.thickness / 2;
  const seg = (q: number): number => {
    const ux = Math.sin(q);
    const uy = -Math.cos(q);
    const l = Math.max(inner, Math.min(outer, px * ux + py * uy));
    return Math.hypot(px - ux * l, py - uy * l);
  };
  return Math.abs(shortestTurn(cell.angle, angleOf(px, py))) <= cell.halfAngle
    ? Math.max(0, inner - r, r - outer)
    : Math.min(seg(cell.angle - cell.halfAngle), seg(cell.angle + cell.halfAngle));
}
/** Any pose at all, not only those a fight would reach. */
function shuffle(hold: Hold, random: () => number): void {
  for (const cell of hold.cells) {
    cell.hp = random() < 0.4 ? 2 : 0;
    if (cell.kind === 'arc') {
      cell.angle = random() * TAU;
      cell.halfAngle = 0.1 + random() * 0.5;
      if (random() < 0.3) {
        cell.x = hold.x + random() * 80 - 40;
        cell.y = hold.y + random() * 80 - 40;
      }
    } else {
      const p = pointAt(hold, random() * TAU, hold.organ.r + 40 + random() * 200);
      cell.x = p.x;
      cell.y = p.y;
    }
  }
}
test('a swept circle meets exactly what a fine march meets, arcs and lumps, in any pose', () => {
  const random = seededRandom(77);
  const holds = makeHolds();
  let hits = 0;
  let arcs = 0;
  let gems = 0;
  for (let n = 0; n < 4200; n++) {
    const hold = holds[n % holds.length]!;
    shuffle(hold, random);
    const radius = 3 + random() * 22;
    const p = pointAt(hold, random() * TAU, Math.sqrt(random()) * 330);
    const b = random() * TAU;
    const len = random() < 0.5 ? 7 : 240;
    const dx = Math.sin(b) * len;
    const dy = -Math.cos(b) * len;
    const free = (x: number, y: number): number => {
      let d = Math.hypot(x - hold.x, y - hold.y) - hold.organ.r;
      for (const cell of hold.cells) if (cell.hp > 0) d = Math.min(d, gap(cell, x, y));
      return d - radius;
    };
    if (free(p.x, p.y) < 1e-3) continue; // starts in contact: covered below
    const hit = traceHold(hold, p.x, p.y, p.x + dx, p.y + dy, radius);
    let t = 0;
    while (t < 1) {
      const d = free(p.x + dx * t, p.y + dy * t);
      if (d < 1e-4) break;
      t += Math.max(d, 0.01) / len;
    }
    if (t >= 1) {
      if (hit) assert.ok(free(p.x + dx * hit.t, p.y + dy * hit.t) < 1e-3, 'phantom hit');
      continue;
    }
    assert.ok(hit, `missed at t=${t}`);
    hits++;
    assert.ok(Math.abs(hit.t - t) * len < 0.15, `${hit.t} vs ${t} of ${len}`);
    assert.ok(Math.abs(Math.hypot(hit.nx, hit.ny) - 1) < 1e-6);
    assert.ok(hit.nx * dx + hit.ny * dy <= 1e-6, 'normal faces the mover');
    if (hit.kind === 'cell') {
      if (hold.cells[hit.cell]!.kind === 'arc') arcs++;
      else gems++;
    }
    const d =
      hit.kind === 'organ'
        ? Math.hypot(hit.x + hit.nx - hold.x, hit.y + hit.ny - hold.y) - hold.organ.r
        : gap(hold.cells[hit.cell]!, hit.x + hit.nx, hit.y + hit.ny);
    assert.ok(d > 0.9, `normal leads out: ${d}`);
  }
  assert.ok(hits > 500 && arcs > 100 && gems > 100, `${hits} hits, ${arcs} arcs, ${gems} lumps`);
});
test('touching while leaving is not a hit, buried always is, and the freed are not solid', () => {
  const hold = makeHolds()[0]!;
  const cell = hold.cells[10]!;
  const p = pointAt(hold, cell.angle, cell.r + 17 + 5 - 0.5);
  const out = pointAt(hold, cell.angle, 230);
  const m = cellCentre(cell);
  assert.equal(traceHold(hold, p.x, p.y, out.x, out.y, 5), undefined);
  assert.equal(traceHold(hold, p.x, p.y, hold.x, hold.y, 5)?.t, 0);
  assert.equal(traceHold(hold, m.x, m.y, out.x, out.y, 5)?.kind, 'cell');
  hold.freedAt = 1;
  assert.equal(traceHold(hold, m.x, m.y, hold.x, hold.y, 5), undefined);
});

// ---- The fights -----------------------------------------------------------------------------
type Scene = ReturnType<typeof arrive> & {
  run(seconds: number, each?: (e: GameEvent[]) => void): GameEvent[];
};
function scene(id: string, angle = Math.PI): Scene {
  const s = arrive(id, angle);
  return {
    ...s,
    run(seconds, each) {
      const all: GameEvent[] = [];
      for (let t = 0; t < seconds; t += TICK) {
        s.game.tick(NO_INTENT);
        const e = s.game.takeEvents();
        each?.(e);
        all.push(...e);
      }
      return all;
    },
  };
}
const immortal = (world: World) => (): void => {
  world.top.safeFor = 1;
  world.top.spin = 0.7;
};
/** Brings an organ to its next phase, or frees it. */
const press = (world: World, hold: Hold): void => {
  hold.organ.stunLeft = 0.1;
  hold.organ.windUp = 0;
  damageOrgan(world, hold, 99, hold.x, hold.y);
};
test('the anatomy is what the Sculptor was told, and it leaves the rails clear', () => {
  const want: Record<string, [number, number]> = {
    looker: [24, 0],
    listener: [20, 1],
    gulper: [20, 3],
    throb: [23, 5],
    clutch: [20, 25],
    still: [48, 17],
  };
  for (const id of IDS) {
    const { w: world, h: hold, run } = scene(id);
    assert.deepEqual([hold.cells.length, hold.joints.length], want[id]);
    run(2, immortal(world));
    assert.deepEqual([hold.cells.length, hold.joints.length], want[id]);
    if (id === 'listener') {
      const rail = world.rails.find((otherRail) => otherRail.holdId === id && otherRail.spiral)!;
      const q = rail.spiral!;
      for (let t = 0; t <= 1; t += 0.002) {
        const p = pointAt(rail, q.from + t * q.turns * TAU, rail.r + (q.inner - rail.r) * t);
        for (const cell of hold.cells)
          assert.ok(
            gap(cell, p.x, p.y) > 40,
            `wall ${cell.index} is ${gap(cell, p.x, p.y).toFixed(0)} from the rail`,
          );
      }
    } else if (id !== 'clutch') {
      const inner = Math.min(...world.rails.filter((rail) => rail.holdId === id).map((rail) => rail.r));
      for (const cell of hold.cells) {
        const p = cellCentre(cell);
        assert.ok(
          inner -
            Math.hypot(p.x - hold.x, p.y - hold.y) -
            (cell.kind === 'arc' ? cell.thickness / 2 : cell.r) >
            14,
          `${id} crowds its rail`,
        );
      }
    }
  }
});
test('a Hold sleeps until you come, wakes once, and settles again if left', () => {
  const { w: world, h: hold, run } = scene('looker');
  assert.equal(run(0.1).filter((event) => event.type === 'wake').length, 1);
  assert.ok(!world.holds[1]!.awake);
  damageCell(world, hold, 1, 3);
  for (let i = 0; i < 9; i++) {
    Object.assign(world.top, { x: 0, y: 1100, vx: 0, vy: 0, mode: 'free' });
    delete world.top.railId;
    run(1, immortal(world));
  }
  assert.equal(hold.awake, false);
  assert.equal(hold.cells[1]!.hp, 0, 'keeps its wounds');
  assert.equal(hold.organ.act, undefined);
  sit(world, 'looker');
  assert.equal(run(1).filter((event) => event.type === 'wake').length, 0);
  assert.ok(hold.awake);
});
test('every crystal from a cell swells first, and there is always something to catch', () => {
  for (const id of IDS)
    for (const stripped of [false, true]) {
      const { w: world, h: hold, run } = scene(id);
      let quiet = 0;
      let since = 0;
      let fired = 0;
      const charged = new Map<number, number>();
      if (stripped)
        for (const cell of hold.cells)
          if (cell.power) {
            cell.hp = 0;
            cell.changedAt = Infinity;
          }
      run(30, (es) => {
        immortal(world)();
        since += TICK;
        for (const event of es) {
          if (event.type === 'charge' && event.holdId === id) charged.set(event.cell, world.time);
          if (event.type === 'fire' && event.holdId === id && event.power) {
            fired++;
            quiet = Math.max(quiet, since);
            since = 0;
          }
        }
        for (const [i, t] of charged) {
          const cell = hold.cells[i]!;
          if (cell.reload > 0 && cell.charge === 0) {
            assert.ok(world.time - t > 0.5, `${id} fired without a swell`);
            charged.delete(i);
          }
        }
      });
      assert.ok(fired >= 4, `${id} fired ${fired}`);
      assert.ok(
        Math.max(quiet, since) < 9,
        `${id} went ${Math.max(quiet, since).toFixed(1)} s without a gift, stripped ${stripped}`,
      );
    }
});
test('everything it does is wound up first, in every phase', () => {
  const least: Record<string, number> = {
    aim: 0.7,
    inhale: 0.5,
    blow: 0.6,
    draw: 0.6,
    pulse: 0.6,
    race: 0.45,
    skip: 0.5,
    tap: 0.5,
    sweep: 0.7,
    fence: 0.7,
    pinch: 0.5,
    reach: 0.8,
    fist: 1.3,
    prick: 0.35,
    answer: 0.5,
    yank: 0.5,
    shriek: 1,
  };
  const seen = new Set<string>();
  for (const id of IDS)
    for (let p = 0; p <= 2; p++) {
      const { w: world, h: hold, run } = scene(id, 1.1);
      run(0.2, immortal(world));
      for (let k = 0; k < p; k++) press(world, hold);
      assert.equal(hold.organ.phase, p);
      const began = new Map<string, number>();
      let fed = 0;
      run(32, (es) => {
        immortal(world)();
        for (const event of es) {
          if (event.type === 'act' && event.holdId === id) {
            if (!event.act.endsWith('!')) began.set(event.act, world.time);
            else {
              const a = event.act.slice(0, -1);
              seen.add(a);
              if (least[a])
                assert.ok(
                  world.time - (began.get(a) ?? world.time) >= least[a]! - 0.02,
                  `${id} ${a} after ${(world.time - (began.get(a) ?? world.time)).toFixed(2)}`,
                );
            }
          }
          if (event.type === 'fire' && event.holdId === id && !event.power) {
            fed++;
            assert.ok(
              ['aim', 'blow', 'answer'].some((a) => world.time - (began.get(a) ?? -9) < 6),
              `${id} glass out of nowhere`,
            );
          }
        }
      });
      if (id === 'looker') assert.equal(fed > 0, p > 0, 'no glass in the first lesson, some after');
    }
  for (const a of [
    'aim',
    'inhale',
    'blow',
    'draw',
    'pulse',
    'race',
    'skip',
    'tap',
    'sweep',
    'fence',
    'reach',
    'fist',
    'prick',
    'answer',
    'yank',
    'shriek',
  ])
    assert.ok(seen.has(a), `never saw ${a}`);
});
test('a shut organ takes nothing; a blow during a wind-up counts double and spoils it; no act is skipped', () => {
  const { w: world, h: hold, run } = scene('clutch');
  run(0.5, immortal(world));
  hold.organ.open = 0.1;
  hold.organ.stunLeft = 0;
  world.events = [];
  damageOrgan(world, hold, 1, hold.x, hold.y);
  assert.equal(hold.organ.hp, hold.organ.maxHp);
  assert.equal(world.events[0]?.type, 'organ-shut');
  let t = 0;
  while (!(hold.organ.act === 'fist' && hold.organ.windUp > 0.5) && t < 40) {
    run(TICK, immortal(world));
    t += TICK;
  }
  assert.ok(hold.organ.open > 0.6, 'the palm opens as it makes a fist');
  world.events = [];
  damageOrgan(world, hold, 1, hold.x, hold.y);
  assert.equal(hold.organ.hp, hold.organ.maxHp - 2);
  assert.ok(hold.organ.stunLeft > 1 && !hold.organ.act);
  const hit = world.events.find((event) => event.type === 'organ-hit');
  assert.ok(hit && hit.type === 'organ-hit' && hit.counter);
  press(world, hold);
  assert.equal(hold.organ.phase, 1);
  assert.ok(hold.organ.hp > 0);
  run(3, immortal(world));
  stunOrgan(world, hold, 2);
  run(0.4, immortal(world));
  assert.ok(hold.organ.open > 0.7, 'green opens anything');
});
test('the top is the best thing to throw: a flipper shot into an open organ is worth three', () => {
  for (const [speed, worth] of [
    [450, 1],
    [700, 2],
    [950, 3],
  ] as const) {
    const q = scene('gulper');
    q.run(1, immortal(q.w));
    for (const cell of q.h.cells) cell.hp = 0;
    stunOrgan(q.w, q.h, 2);
    q.run(0.3, immortal(q.w));
    delete q.w.top.railId;
    Object.assign(q.w.top, {
      ...pointAt(q.h, 1, 180),
      mode: 'free',
      vx: -Math.sin(1) * speed,
      vy: Math.cos(1) * speed,
    });
    const big = q.run(0.5).find((event) => event.type === 'organ-hit');
    assert.ok(big && big.type === 'organ-hit');
    assert.equal(big.damage, worth);
  }
});
test('freed is free: nothing it made can hurt, and it stays that way', () => {
  for (const id of IDS) {
    const { w: world, h: hold, run } = scene(id);
    run(9, immortal(world));
    while (hold.freedAt === undefined) press(world, hold);
    run(TICK);
    assert.ok(!world.shots.some((shot) => !shot.fromPlayer && shot.firedBy === id));
    assert.ok(!world.minions.some((minion) => minion.homeId === id));
    world.top.safeFor = 0;
    const es = run(8, () => {
      world.top.spin = 0.7;
    });
    assert.ok(
      !es.some(
        (event) =>
          (event.type === 'hit' && event.from !== 'burr') || (event.type === 'act' && event.holdId === id),
      ),
    );
    assert.equal(hold.organ.mood, 'free');
    assert.ok(Math.abs(hold.pull) < 2);
    assert.ok(hold.cells.every((cell) => cell.charge === 0));
  }
});
test('a topple gives back a little, never a phase, and puts it to sleep', () => {
  const { w: world, h: hold, run } = scene('gulper');
  run(1, immortal(world));
  press(world, hold);
  hold.organ.stunLeft = 0.1;
  damageOrgan(world, hold, 2, hold.x, hold.y);
  const hp = hold.organ.hp;
  recoverHold(world, hold);
  assert.ok(hold.organ.hp > hp && hold.organ.hp <= HOLD_BEHAVIOURS.gulper.phases[0]!);
  assert.equal(hold.organ.phase, 1);
  assert.equal(hold.awake, false);
  assert.equal(hold.organ.act, undefined);
});

// ---- What makes each one itself ---------------------------------------------------------------
test('the Listener turns to the last loud place, fires there and yanks things toward it', () => {
  const { w: world, h: hold, run } = scene('listener');
  run(1.25, immortal(world));
  const p = pointAt(hold, 0.4, 330);
  hold.memory.rest = 9;
  makeNoise(world, p.x, p.y, 1);
  const es = run(2, immortal(world));
  assert.deepEqual(es.flatMap((event) => (event.type === 'act' ? [event.act] : [])).slice(0, 5), [
    'prick',
    'prick!',
    'answer',
    'answer!',
    'yank',
  ]);
  assert.ok(Math.abs(shortestTurn(hold.organ.facing, angleOf(p.x - hold.x, p.y - hold.y))) < 0.1);
  assert.ok(hold.organ.open > 0.6, 'open while it listens elsewhere');
  let most = 0;
  const near = pointAt(hold, 0.9, 330);
  run(1.2, () => {
    immortal(world)();
    const a = pullAt(world, near);
    if (a.x * (p.x - near.x) + a.y * (p.y - near.y) > 0) most = Math.max(most, Math.hypot(a.x, a.y));
  });
  assert.ok(most > 300, `yanks at ${most}`);
});
test('slip in along the spiral, quietly, and the drum lies open in front of you', () => {
  const { game: s, w: world, h, run } = scene('listener');
  const rail = world.rails.find((otherRail) => otherRail.holdId === 'listener' && otherRail.spiral)!;
  const a = Math.PI + 1.42 * TAU;
  Object.assign(world.top, {
    railId: rail.id,
    mode: 'rail',
    angle: a,
    orbit: 0,
    ...pointAt(rail, a, rail.r + ((rail.spiral!.inner - rail.r) * 1.42) / 1.5),
  });
  run(3.2, immortal(world));
  assert.ok(h.organ.open > 0.45, `open ${h.organ.open}`);
  assert.equal(traceHold(h, world.top.x, world.top.y, h.x, h.y, 9)?.kind, 'organ');
  world.top.held = [{ power: 'push', hot: true }];
  const hp = h.organ.hp;
  const hold = { ...NO_INTENT, field: true };
  for (let n = 0; n < 30; n++) {
    immortal(world)();
    game(world, hold);
  }
  run(0.5, immortal(world));
  assert.ok(h.organ.hp < hp, 'the throw lands before it can flinch');
  function game(_: World, intent: typeof NO_INTENT): void {
    s.tick(intent);
  }
});
test('the Gulper eats what you feed it, and chokes on a burst', () => {
  const { w: world, h: hold, run } = scene('gulper');
  let t = 0;
  while (!(hold.organ.act === 'inhale' && hold.memory.going && hold.memory.actTime! > 0.6) && t < 20) {
    run(TICK, immortal(world));
    t += TICK;
  }
  assert.ok(hold.pull > 350);
  const p = pointAt(hold, hold.organ.facing, 86);
  const hp = hold.organ.hp;
  world.shots.push({
    id: 9999,
    x: p.x,
    y: p.y,
    vx: 0,
    vy: 0,
    r: 12,
    power: 'burst',
    fromPlayer: true,
    hot: false,
    strength: 1,
    age: 0,
    life: 2,
  });
  run(0.1, immortal(world));
  assert.ok(hold.organ.hp <= hp - 3);
  assert.ok(hold.organ.stunLeft > 1);
  assert.ok(!world.shots.some((shot) => shot.id === 9999));
  const g = scene('gulper');
  g.run(1.5, immortal(g.w));
  let got = false;
  for (let k = 0; k < 20 && !got; k += TICK) {
    if (g.h.organ.act === 'inhale' && g.h.memory.going && g.w.top.mode !== 'held') {
      delete g.w.top.railId;
      Object.assign(g.w.top, {
        ...pointAt(g.h, g.h.organ.facing, 96),
        mode: 'free',
        safeFor: 0,
        vx: 0,
        vy: 0,
      });
    }
    got = g.run(TICK).some((event) => event.type === 'grab');
  }
  assert.ok(got);
  const es = g.run(2);
  assert.ok(
    es.some((event) => event.type === 'hit' && event.from === 'gulper') &&
      es.some((event) => event.type === 'fling'),
  );
  assert.ok(Math.hypot(g.w.top.x - g.h.x, g.w.top.y - g.h.y) > 150);
});
test('Throb: pull and push take turns, popping a chamber brings the missed beat, and shelter is real', () => {
  const { w: world, h: hold, run } = scene('throb');
  const acts = run(9, immortal(world)).flatMap((event) =>
    event.type === 'act' && !event.act.endsWith('!') ? [event.act] : [],
  );
  assert.deepEqual(acts.slice(0, 4), ['draw', 'pulse', 'draw', 'pulse']);
  damageCell(world, hold, 0, 9);
  assert.ok(hold.cells[1]!.hp === 0 && hold.cells[2]!.hp === 0);
  assert.ok(run(4, immortal(world)).some((event) => event.type === 'act' && event.act === 'skip'));
  for (const sheltered of [true, false]) {
    const q = scene('throb');
    q.run(0.05);
    sit(q.w, 'throb', q.h.memory.turn! + (sheltered ? 0.13 : TAU / 10 + 0.13));
    q.w.top.safeFor = 0;
    q.w.shots = [];
    sendRing(q.w, q.h, q.h, 260, 520, [], 130);
    const spin = q.w.top.spin;
    const es = q.run(1.25);
    assert.equal(
      es.some((event) => event.type === 'hit' && event.from === 'ring'),
      !sheltered,
    );
    if (sheltered) assert.ok(q.w.top.spin > spin - 0.01, 'riding through a gap winds you up');
  }
});
test('Clutch: breaking a knuckle drops the rest of the finger, it grows back from the root, and being caught is a ride', () => {
  const { w: world, h: hold, run } = scene('clutch');
  run(0.2, immortal(world));
  damageCell(world, hold, 1, 9);
  assert.deepEqual(
    hold.cells.slice(0, 4).map((cell) => cell.hp > 0),
    [true, false, false, false],
  );
  hold.cells[3]!.reload = 0.01;
  run(0.1, immortal(world));
  assert.deepEqual(
    hold.cells.slice(0, 4).map((cell) => cell.hp > 0),
    [true, true, false, false],
  );
  let grabbed = false;
  let flung = 0;
  for (let k = 0; k < 90 && !flung; k += TICK) {
    world.top.spin = 0.7;
    if (world.top.mode === 'free') sit(world, 'clutch', 2);
    for (const event of run(TICK)) {
      if (event.type === 'grab') grabbed = true;
      if (event.type === 'fling') flung = Math.hypot(world.top.vx, world.top.vy);
    }
  }
  assert.ok(grabbed && flung > 700, `flung at ${flung}`);
});
test('the Still lets go of something in each act, and ends by being touched, answered, struck or waited for', () => {
  for (const how of ['touch', 'green', 'strike', 'wait']) {
    const { w: world, h: hold, run } = scene('still');
    run(0.3, immortal(world));
    const left: number[] = [];
    for (let k = 0; k < 3; k++) {
      press(world, hold);
      run(2, immortal(world));
      left.push(hold.cells.filter((cell) => cell.changedAt !== Infinity).length);
    }
    assert.deepEqual(left, [34, 17, 0]);
    assert.equal(hold.organ.phase, 3);
    world.top.safeFor = 0;
    assert.ok(
      !run(6).some((event) => event.type === 'hit' && event.from !== 'burr' && event.from !== 'mend'),
    );
    assert.equal(hold.freedAt, undefined);
    if (how === 'touch') {
      Object.assign(world.top, { ...pointAt(hold, 1, 112), mode: 'free' });
      delete world.top.railId;
    } else if (how === 'green') stunOrgan(world, hold, 1);
    else if (how === 'strike') damageOrgan(world, hold, 1, hold.x, hold.y);
    run(how === 'wait' ? 40 : 0.2, immortal(world));
    assert.ok(hold.freedAt !== undefined, how);
  }
});
test('minions: motes die with their cell, lumps come only if you sit still', () => {
  const { w: world, run } = scene('gulper');
  let out = 0;
  run(14, (e) => {
    immortal(world)();
    out += e.filter((event) => event.type === 'minion-out' && event.kind === 'lump').length;
  });
  assert.ok(out >= 1);
  const c = scene('gulper');
  let k = 0;
  while (!c.w.minions.some((minion) => minion.mode === 'docked') && k++ < 4000) c.run(TICK, immortal(c.w));
  const m = c.w.minions.find((minion) => minion.mode === 'docked');
  assert.ok(m);
  for (let i = 0; i < c.h.cells.length; i++) damageCell(c.w, c.h, i, 9);
  c.run(0.05);
  assert.equal(m.hp, 0);
  const d = scene('looker').w;
  d.minions.push({
    id: 5,
    kind: 'lump',
    x: 500,
    y: 500,
    vx: 0,
    vy: 0,
    facing: 0,
    hp: 2,
    age: 0,
    mode: 'hunting',
    flash: 0,
  });
  const lump = d.minions.at(-1)!;
  const t = traceMinions(d, 420, 500, 500, 500, 5);
  assert.equal(t?.minion, lump);
  assert.ok(Math.abs(t.t * 80 - (80 - 5 - MINION_RADIUS.lump)) < 0.01);
  damageMinion(d, lump, 5);
  assert.equal(lump.hp, 0);
  let still = 0;
  const q = scene('looker');
  for (let n = 0; n < 14; n += TICK) {
    immortal(q.w)();
    q.game.tick(Math.floor(n * 2) % 4 ? { ...NO_INTENT, x: 1, y: 0 } : NO_INTENT);
    still += q.game
      .takeEvents()
      .filter((event) => event.type === 'minion-out' && event.kind === 'lump').length;
    if (q.w.top.mode !== 'rail') sit(q.w, 'looker');
  }
  assert.equal(still, 0);
});
test('no fight can stick: a tireless player frees every Hold', () => {
  for (const id of IDS) {
    const { game, w: world, h: hold } = arrive(id);
    const bot = new Bot(SKILLS[1]!, 5);
    let t = 0;
    for (; t < 480 && hold.freedAt === undefined; t += TICK) {
      world.top.spin = Math.max(world.top.spin, 0.4);
      game.tick(bot.intent(world));
      game.takeEvents();
      if (Math.hypot(world.top.x - hold.x, world.top.y - hold.y) > 1000) sit(world, id);
    }
    assert.ok(
      hold.freedAt !== undefined,
      `${id} still holding after ${t.toFixed(0)} s at ${hold.organ.hp} hp, phase ${hold.organ.phase}`,
    );
  }
});
test('long clumsy lives leave no NaN and nothing piling up', () => {
  for (const id of IDS) {
    const random = seededRandom(9 + id.length);
    const { game, w: world, h: hold } = arrive(id);
    let i = { ...NO_INTENT };
    for (let n = 0; n < 70 / TICK; n++) {
      if (n % 24 === 0)
        i = {
          x: Math.round(random() * 2 - 1),
          y: Math.round(random() * 2 - 1),
          field: random() < 0.5,
          surge: random() < 0.1,
          wear: random() < 0.05,
        };
      if (n % 1200 === 0)
        for (let k = 0; k < 3; k++) damageCell(world, hold, Math.floor(random() * hold.cells.length), 2);
      if (n % 2400 === 2000) {
        hold.organ.stunLeft = 0.2;
        damageOrgan(world, hold, 3, hold.x, hold.y);
      }
      if (
        world.phase === 'play' &&
        world.top.mode === 'free' &&
        Math.hypot(world.top.x - hold.x, world.top.y - hold.y) > 900
      )
        sit(world, id);
      game.tick(i);
      if (n % 60) continue;
      game.takeEvents();
      assert.ok(
        world.shots.length < 90 && world.minions.length < 30,
        `${id}: ${world.shots.length} shots, ${world.minions.length} minions`,
      );
      for (const q of [...world.shots, ...world.minions, world.top])
        assert.ok(Number.isFinite(q.x + q.y + q.vx + q.vy), id);
      for (const shot of world.shots) assert.ok(!shot.ring || shot.ring.gaps.length < 16);
      const organ = hold.organ;
      assert.ok(
        Number.isFinite(organ.facing + organ.open + organ.hp + organ.beat + organ.windUp + hold.pull),
      );
      assert.ok(
        organ.open >= -0.01 &&
          organ.open <= 1.01 &&
          organ.windUp >= 0 &&
          organ.windUp <= 1 &&
          Math.abs(organ.beat) <= 1.01,
        `${id} ${organ.open} ${organ.windUp} ${organ.beat}`,
      );
      for (const cell of hold.cells) {
        assert.ok(Number.isFinite(cell.x + cell.y + cell.angle));
        assert.ok(cell.hp >= 0 && cell.hp <= cell.maxHp && cell.charge >= 0 && cell.charge <= 1);
      }
      for (const joint of hold.joints)
        assert.ok(Number.isFinite(joint.x + joint.y + joint.angle + joint.value + joint.r));
      for (const v of Object.values(hold.memory)) assert.ok(!Number.isNaN(v));
    }
  }
});
test('the same hands make the same fight, and no blow takes more than a fifth of a full spin', () => {
  assert.deepEqual(fight('looker', SKILLS[2]!, 3, 60), fight('looker', SKILLS[2]!, 3, 60));
  for (const v of Object.values(DAMAGE)) assert.ok(v <= 0.2);
});
test('tracing every Hold finds the nearest', () => {
  const { w: world, h: hold } = arrive('gulper');
  const impact = traceHolds(world, hold.x + 400, hold.y, hold.x, hold.y, 9);
  const b = traceHold(hold, hold.x + 400, hold.y, hold.x, hold.y, 9);
  assert.deepEqual(impact && [impact.kind, impact.t], b && [b.kind, b.t]);
});
