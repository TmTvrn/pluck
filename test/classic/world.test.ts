import assert from 'node:assert/strict';
import test from 'node:test';
import { makeCamera, onScreen, updateCamera } from '../../src/classic/camera/index.ts';
import type { Vec } from '../../src/math/index.ts';
import { TAU, pointAt } from '../../src/math/index.ts';
import type { GameEvent, Intent, LandId, World } from '../../src/classic/model/index.ts';
import { Game, NO_INTENT, TICK } from '../../src/classic/sim/game.ts';
import { markFree } from '../../src/classic/sim/holds/index.ts';
import type { PartSpec } from '../../src/classic/sim/layout/index.ts';
import {
  BURR_POSTS,
  RAIL_CLEARANCE,
  WELL_DISH,
  FREE_RAILS,
  HOLD_SPECS,
  LAMP_SPECS,
  LAMP_JOBS,
  LAND_SPECS,
  PART_SPECS,
  ROADS,
  SOLID_KINDS,
  makeRails,
  flatness,
  gapBetweenParts,
  landAt,
  landSpec,
  outerRailRadius,
  distanceOutside,
} from '../../src/classic/sim/layout/index.ts';
import { TOP_RADIUS, makeTop, railRadiusAt } from '../../src/classic/sim/top/index.ts';
import {
  TOPPLE_TIME,
  FREEING_TIME,
  RESET_SPIN,
  makeWorld,
  nextHold,
  progressOf,
  routeTo,
} from '../../src/classic/sim/world/index.ts';

const ALL = HOLD_SPECS.map((spec) => spec.id);
const OUTER = ['looker', 'listener', 'gulper', 'throb', 'clutch'];
const start = (freed: string[] = []): Game => {
  const game = new Game({ freed, score: 0 });
  game.start();
  return game;
};
/** Arrows as fingers hold them: eight ways only. */
const keys = (x: number, y: number): Intent => {
  const a = (Math.round(Math.atan2(y, x) / (Math.PI / 4)) * Math.PI) / 4;
  const q = (v: number): number => (Math.abs(v) < 0.01 ? 0 : v);
  return { ...NO_INTENT, x: q(Math.cos(a)), y: q(Math.sin(a)) };
};
const run = (
  game: Game,
  seconds: number,
  i: (w: World) => Intent,
  each?: (w: World, e: GameEvent[]) => boolean | void,
): boolean => {
  for (let t = 0; t < seconds; t += TICK) {
    game.tick(i(game.world));
    if (each?.(game.world, game.takeEvents())) return true;
  }
  return false;
};
const free = (game: Game, x: number, y: number, vx = 0, vy = 0): void => {
  Object.assign(game.world.top, {
    mode: 'free',
    railId: undefined,
    x,
    y,
    vx,
    vy,
    orbit: 0,
    safeFor: 99,
    spin: 0.7,
  });
};
const shape = (part: PartSpec): PartSpec =>
  part.kind === 'sling' || part.kind === 'wall' || part.kind === 'gate' || part.kind === 'flipper'
    ? part
    : { ...part, x2: part.x, y2: part.y, r: part.kind === 'well' ? part.r * WELL_DISH : part.r };
const shapes = PART_SPECS.map(shape);
const linked = (part: PartSpec, otherPart: PartSpec): boolean =>
  [
    [part.x, part.y],
    [part.x2, part.y2],
  ].some(([x, y]) =>
    [
      [otherPart.x, otherPart.y],
      [otherPart.x2, otherPart.y2],
    ].some(([u, v]) => Math.hypot(x! - u!, y! - v!) < 1),
  );

test('nothing on the tables overlaps, and the top fits between any two solid things', () => {
  for (let i = 0; i < shapes.length; i++)
    for (let j = i + 1; j < shapes.length; j++) {
      const part = shapes[i]!;
      const otherPart = shapes[j]!;
      if (linked(part, otherPart) || (part.bank && part.bank === otherPart.bank)) continue;
      const gap = gapBetweenParts(part, otherPart);
      const solid = SOLID_KINDS.has(part.kind) && SOLID_KINDS.has(otherPart.kind);
      assert.ok(gap >= (solid ? TOP_RADIUS * 2 - 3 : 4), `${part.id} and ${otherPart.id}: ${gap.toFixed(0)}`);
    }
  assert.equal(new Set(PART_SPECS.map((part) => part.id)).size, PART_SPECS.length);
});
test('no part stands on a rail', () => {
  for (const rail of makeRails())
    for (let k = 0; k < 120; k++) {
      const a = rail.spiral ? rail.spiral.from + (rail.spiral.turns * TAU * k) / 119 : (k * TAU) / 120;
      const p = pointAt(rail, a, railRadiusAt(rail, a));
      for (const part of shapes)
        assert.ok(
          gapBetweenParts({ ...p, x2: p.x, y2: p.y, r: 0 }, part) >= (part.kind === 'well' ? 10 : TOP_RADIUS),
          `${part.id} on ${rail.id}`,
        );
    }
  const rails = makeRails().filter((rail) => !rail.holdId && !rail.spiral);
  for (const rail of rails)
    for (const otherRail of rails)
      if (rail !== otherRail)
        assert.ok(
          Math.hypot(rail.x - otherRail.x, rail.y - otherRail.y) > rail.r + otherRail.r + 60,
          `${rail.id} ${otherRail.id}`,
        );
});
test('every arena is clear, and its table begins just beyond', () => {
  for (const spec of HOLD_SPECS) {
    const c = { x: spec.x, y: spec.y, x2: spec.x, y2: spec.y, r: outerRailRadius(spec) + RAIL_CLEARANCE };
    let near = 0;
    let flips = 0;
    for (const part of shapes) {
      const gap = gapBetweenParts(c, part);
      if (SOLID_KINDS.has(part.kind)) assert.ok(gap >= 0, `${part.id} crowds ${spec.id}: ${gap}`);
      if (gap < 330) {
        near += Number(part.kind === 'bumper');
        flips += Number(part.kind === 'flipper');
      }
    }
    assert.ok(
      near >= (spec.kind === 'listener' ? 1 : 2) && flips >= 3,
      `${spec.id}: ${near} bumpers, ${flips} flippers`,
    );
  }
});
test('saucers and flippers have somewhere to send you', () => {
  for (const part of PART_SPECS)
    if (part.kind === 'saucer') {
      for (const otherPart of shapes)
        if (SOLID_KINDS.has(otherPart.kind) && otherPart.kind !== 'gate')
          assert.ok(
            gapBetweenParts({ x: part.x, y: part.y, x2: part.x2, y2: part.y2, r: 0 }, otherPart) > 4,
            `${part.id} fires into ${otherPart.id}`,
          );
    }
  for (const s of new Set(
    PART_SPECS.filter((part) => part.bank && part.kind !== 'gate').map((part) => part.bank),
  ))
    assert.ok(
      PART_SPECS.filter((part) => part.bank === s && (part.kind === 'drop' || part.kind === 'lane')).length >=
        3,
      s,
    );
});
test('play is on flat ground and lamps lie on it', () => {
  for (const part of PART_SPECS) {
    const least = part.kind === 'gate' ? 0.55 : 0.97;
    assert.ok(flatness(part.x, part.y) > least && flatness(part.x2, part.y2) > least, part.id);
  }
  for (const rail of FREE_RAILS) assert.ok(distanceOutside(rail.x, rail.y) < 60, rail.id);
  assert.equal(LAMP_SPECS.length, LAMP_JOBS.length);
  assert.ok(LAMP_SPECS.length > 200 && LAMP_SPECS.length < 520);
  for (const b of BURR_POSTS) {
    assert.equal(landAt(b.x, b.y), b.land);
    for (const part of shapes)
      if (SOLID_KINDS.has(part.kind))
        assert.ok(gapBetweenParts({ ...b, x2: b.x, y2: b.y, r: 20 }, part) > 0, `burr in ${part.id}`);
  }
});

/** Holds the arrows toward the next thing on the way, stepping aside when stuck. No flippers, no surges: the least a player will do. */
function travel(game: Game, landId: LandId, seconds: number): { ok: boolean; time: number; hits: number } {
  let best = Infinity;
  let stuck = 0;
  let side = 0;
  let time = 0;
  let hits = 0;
  const goal = landSpec(landId);
  const hold = HOLD_SPECS.find((spec) => spec.land === landId)!;
  let loose = 0;
  const ok = run(
    game,
    seconds,
    (world) => {
      const top = world.top;
      top.safeFor = 9;
      top.spin = Math.max(top.spin, 0.6);
      time += TICK;
      const d = Math.hypot(goal.x - top.x, goal.y - top.y);
      if (d < best - 30) {
        best = d;
        stuck = 0;
      } else if ((stuck += TICK) > 1.6) {
        side = side > 0 ? -1.1 : 1.1;
        stuck = 0;
        best = d;
      }
      let aim: Vec = { x: goal.x - top.x, y: goal.y - top.y };
      if (side && stuck < 0.7)
        aim = {
          x: aim.x * Math.cos(side) - aim.y * Math.sin(side),
          y: aim.x * Math.sin(side) + aim.y * Math.cos(side),
        };
      loose = (loose + 1) % 60;
      if (top.mode === 'rail' && loose < 8) return NO_INTENT;
      return keys(aim.x, aim.y);
    },
    (world, es) => {
      for (const event of es) if (event.type === 'part') hits++;
      return world.top.railId?.startsWith(`${hold.id}:`) === true;
    },
  );
  return { ok, time, hits };
}
test('every road can be flown both ways, in good time, with things to hit on the way', () => {
  for (const r of ROADS)
    for (const [landId, b] of [
      [r.a, r.b],
      [r.b, r.a],
    ] as const) {
      const game = start(ALL);
      const world = game.world;
      const loops = world.rails.filter((rail) => rail.land === landId && !rail.spiral);
      let good = 0;
      let slow = 0;
      let hits = 0;
      for (const rail of loops) {
        world.top = makeTop(rail, 1);
        const t = travel(game, b, 22);
        good += Number(t.ok);
        hits += t.hits;
        if (t.ok) slow = Math.max(slow, t.time);
      }
      assert.ok(good >= loops.length * 0.7, `${landId} to ${b}: ${good} of ${loops.length}`);
      assert.ok(hits > loops.length, `${landId} to ${b} is empty`);
    }
  for (const l of LAND_SPECS) assert.ok(ROADS.filter((r) => r.a === l.id || r.b === l.id).length >= 2, l.id);
});
test('closed lands turn you back, gently, from everywhere', () => {
  for (const [freed, shut] of [
    [[], LAND_SPECS.slice(1)],
    [['looker', 'listener'], LAND_SPECS.slice(5)],
  ] as const)
    for (const l of shut)
      for (let n = 0; n < 8; n++) {
        const game = start([...freed]);
        const world = game.world;
        const from = freed.length ? landSpec('gill') : landSpec('suede');
        const a = Math.atan2(l.y - from.y, l.x - from.x) + (n - 3.5) * 0.12;
        free(
          game,
          from.x + Math.cos(a) * 600,
          from.y + Math.sin(a) * 600,
          Math.cos(a) * 850,
          Math.sin(a) * 850,
        );
        let deep = 0;
        let top = 0;
        run(
          game,
          5,
          (q) => ({ ...keys(l.x - q.top.x, l.y - q.top.y), surge: true }),
          (q) => {
            q.top.safeFor = 9;
            q.top.spin = 0.7;
            deep = Math.max(deep, l.r + 10 - Math.hypot(q.top.x - l.x, q.top.y - l.y));
            top = Math.max(top, Math.hypot(q.top.vx, q.top.vy));
            assert.notEqual(q.currentLand, l.id);
          },
        );
        assert.ok(deep <= 0, `${l.id}: ${deep} in`);
        assert.ok(top < 1300, `thrown at ${top}`);
        assert.ok(world.phase === 'play');
      }
});
test('the wilds bend you home', () => {
  for (let n = 0; n < 16; n++) {
    const game = start(ALL);
    const a = (n / 16) * TAU;
    free(game, 0, 700, 0, 0);
    let far = 0;
    run(
      game,
      14,
      () => keys(Math.cos(a), Math.sin(a)),
      (world) => {
        world.top.safeFor = 9;
        world.top.spin = 0.7;
        far = Math.max(far, distanceOutside(world.top.x, world.top.y));
        assert.ok(Number.isFinite(world.top.x));
      },
    );
    assert.ok(far < 330, `went ${far} out`);
  }
});

const letGo = (game: Game, id: string): GameEvent[] => {
  const hold = game.world.holds.find((otherHold) => otherHold.id === id)!;
  markFree(hold);
  hold.freedAt = game.world.time;
  game.world.events.push({ type: 'freed', holdId: id });
  const es: GameEvent[] = [];
  run(
    game,
    FREEING_TIME + 0.1,
    () => NO_INTENT,
    (_world, e) => {
      es.push(...e);
    },
  );
  return es;
};
test('freeing wakes a land, opens the next, and the last one ends it', () => {
  const game = start();
  const world = game.world;
  const open = (): string =>
    world.lands
      .filter((land) => land.open === 1)
      .map((land) => land.id)
      .join();
  const gates = (id: string): boolean =>
    world.parts.filter((part) => part.bank === `land:${id}`).every((part) => part.state === 1);
  assert.equal(open(), 'suede');
  assert.ok(!gates('gill'));
  const es = letGo(game, 'looker');
  assert.equal(open(), 'suede,gill,pith,marrow,tendon');
  assert.ok(gates('gill') && gates('tendon') && !gates('plaster'));
  assert.equal(es.filter((event) => event.type === 'open-land').length, 4);
  assert.equal(world.lands[0]!.moving, 1);
  assert.equal(world.phase, 'play');
  assert.ok(world.score >= 15000);
  for (const id of ['throb', 'listener', 'clutch']) {
    letGo(game, id);
    assert.equal(world.lands[5]!.open, 0);
  }
  assert.ok(letGo(game, 'gulper').some((event) => event.type === 'open-land'));
  assert.equal(open(), LAND_SPECS.map((l) => l.id).join());
  assert.equal(nextHold(world)!.id, 'still');
  assert.ok(letGo(game, 'still').some((event) => event.type === 'ending'));
  assert.equal(world.phase, 'ending');
  run(game, 5, () => NO_INTENT);
  assert.equal(world.phase, 'ending');
});
test('the way there goes only through open country', () => {
  const game = start(['looker']);
  assert.equal(routeTo(game.world, 'gill', 'pith').length, 2);
  const back = routeTo(game.world, 'gill', 'suede');
  assert.deepEqual(back, [~0]);
  const world = start(OUTER).world;
  assert.equal(routeTo(world, 'marrow', 'plaster').length, 2);
});
test('a topple costs a moment: safe rail, spin back, the Hold half recovered', () => {
  for (const id of ALL)
    for (let n = 0; n < 6; n++) {
      const game = start(id === 'looker' ? [] : id === 'still' ? OUTER : ['looker']);
      const world = game.world;
      const hold = world.holds.find((otherHold) => otherHold.id === id)!;
      const lane = world.rails.filter((rail) => rail.holdId === id).at(-1)!;
      world.top = makeTop(lane, n);
      world.top.safeFor = 9;
      run(game, 0.2, () => NO_INTENT);
      hold.organ.hp = 2;
      const home = world.rails.find((rail) => rail.id === world.checkpoint)!;
      assert.equal(home.land, hold.land, 'a topple never costs a journey');
      for (let k = 0; k < 20; k++)
        world.shots.push({
          id: world.nextId++,
          ...pointAt(home, k * 0.3, home.r),
          vx: 0,
          vy: 0,
          r: 9,
          fromPlayer: false,
          hot: false,
          strength: 1,
          age: 0,
          life: 99,
        });
      world.top.spin = 0;
      run(game, TOPPLE_TIME + 0.1, () => NO_INTENT);
      const top = world.top;
      assert.equal(world.phase, 'play');
      assert.ok(Math.abs(top.spin - RESET_SPIN) < 0.05);
      assert.ok(top.safeFor > 1.5);
      assert.equal(top.railId, home.id);
      assert.ok(hold.organ.hp > 2 && hold.organ.hp < hold.organ.maxHp);
      if (id !== 'looker')
        assert.ok(
          Math.hypot(top.x - hold.x, top.y - hold.y) >
            outerRailRadius(HOLD_SPECS.find((spec) => spec.id === id)!),
        );
      for (const shot of world.shots)
        assert.ok(shot.fromPlayer || Math.hypot(shot.x - top.x, shot.y - top.y) > 40, 'inside a shot');
    }
});
test('progress survives a round trip', () => {
  const p = { freed: ['looker', 'gulper'], score: 48210, at: 'pith:north', time: 321 };
  const world = makeWorld(p);
  assert.deepEqual(progressOf(world), p);
  assert.deepEqual(progressOf(makeWorld(JSON.parse(JSON.stringify(progressOf(world))) as typeof p)), p);
  assert.equal(world.currentLand, 'pith');
  assert.equal(world.top.railId, 'pith:north');
  assert.equal(world.lands.find((land) => land.id === 'pith')!.moving, 1);
  assert.equal(world.lands.find((land) => land.id === 'plaster')!.open, 0);
  assert.equal(
    makeWorld({ freed: [], score: 0, at: 'gill:north' }).top.railId,
    'looker:1',
    'a rail in closed land is ignored',
  );
  assert.equal(makeWorld({ freed: ['nobody'], score: 0, at: 'x' }).lands[1]!.open, 0);
});
test('lamps stay lamps, and chase', () => {
  const game = start(['looker']);
  const seen = new Set<number>();
  run(
    game,
    3,
    () => NO_INTENT,
    (world) => {
      world.lamps.forEach((lamp, i) => {
        assert.ok(lamp.on >= 0 && lamp.on <= 1);
        if (lamp.on > 0.6 && 'road' in LAMP_JOBS[i]!) seen.add(i);
      });
    },
  );
  assert.ok(seen.size > 5, `${seen.size} road lamps lit`);
});

test('the camera never loses the top and never lurches', () => {
  for (const [aspect, calm] of [
    [1.6, false],
    [16 / 9, false],
    [390 / 844, false],
    [1.6, true],
  ] as const)
    for (const seed of [1, 2]) {
      const game = start(ALL);
      const world = game.world;
      const camera = makeCamera(world);
      let steer: Intent = keys(0, -1);
      let turn = seed * 40;
      let t = 0;
      let worst = 0;
      let pan = 0;
      let zoom = 0;
      let last = { ...camera };
      run(
        game,
        50,
        (q) => {
          if (--turn <= 0) {
            turn = 60 + q.random() * 200;
            const to =
              Math.hypot(q.top.x, q.top.y) > 2800
                ? { x: -q.top.x, y: -q.top.y }
                : { x: q.random() - 0.5, y: q.random() - 0.5 };
            steer = { ...keys(to.x, to.y), surge: q.random() < 0.6 };
          } else steer = { ...steer, surge: false };
          return steer;
        },
        (q, es) => {
          q.top.safeFor = 9;
          q.top.spin = Math.max(0.6, q.top.spin);
          updateCamera(camera, q, es, TICK, aspect, calm);
          if ((t += TICK) < 1.2) {
            last = { ...camera };
            return;
          }
          const p = onScreen(camera, aspect, q.top, 20);
          worst = Math.max(worst, Math.abs(p.x), Math.abs(p.y));
          pan = Math.max(pan, Math.hypot(camera.x - last.x, camera.y - last.y) / TICK / camera.distance);
          zoom = Math.max(zoom, Math.abs(Math.log(camera.distance / last.distance)) / TICK);
          last = { ...camera };
        },
      );
      assert.ok(worst < 0.88, `${aspect}: top ${worst.toFixed(2)} of the way to the edge`);
      assert.ok(pan < 1.1, `${aspect}: panning ${pan.toFixed(2)}`);
      assert.ok(zoom < 1, `zooming ${zoom.toFixed(2)}`);
    }
});
test('a fight keeps the Hold and the top in frame', () => {
  for (const aspect of [1.6, 390 / 844])
    for (const spec of HOLD_SPECS) {
      const game = start(ALL.filter((q) => q !== spec.id));
      const world = game.world;
      const rail = world.rails.filter((rail) => rail.holdId === spec.id).at(-1)!;
      for (let n = 0; n < 8; n++) {
        world.top = makeTop(rail, (n * TAU) / 8);
        world.holds.find((hold) => hold.id === spec.id)!.awake = true;
        const camera = makeCamera(world);
        for (let k = 0; k < 400; k++) updateCamera(camera, world, [], TICK, aspect, false);
        for (const p of [world.top, spec]) {
          const q = onScreen(camera, aspect, p);
          assert.ok(
            Math.abs(q.x) < 0.9 && Math.abs(q.y) < 0.9,
            `${spec.id} ${aspect}: ${q.x.toFixed(2)}, ${q.y.toFixed(2)}`,
          );
        }
      }
    }
});
