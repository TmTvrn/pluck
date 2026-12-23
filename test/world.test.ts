import assert from 'node:assert/strict';
import test from 'node:test';
import { Game, STILL, TICK } from '../src/game.ts';
import { makeCamera, onScreen, updateCamera } from '../src/camera.ts';
import { markFree } from '../src/sim/holds/index.ts';
import {
  BURRS,
  CLEAR,
  DISH,
  FREE_RAILS,
  HOLDS,
  LAMPS,
  LAMP_JOBS,
  LANDS,
  PARTS,
  ROADS,
  SOLID,
  allGrooves,
  flatness,
  gapBetween,
  landAt,
  landOf,
  outerRail,
  outside,
} from '../src/sim/places.ts';
import type { PartSpec } from '../src/sim/places.ts';
import { BODY, makeTop, railRadiusAt } from '../src/sim/top.ts';
import { DOWN, FREEING, RESET_SPIN, makeWorld, nextHold, progressOf, routeTo } from '../src/sim/world.ts';
import { TAU, pointAt } from '../src/types.ts';
import type { GameEvent, Intent, LandId, Vec, World } from '../src/types.ts';

const ALL = HOLDS.map((h) => h.id);
const OUTER = ['looker', 'listener', 'gulper', 'throb', 'clutch'];
const start = (freed: string[] = []): Game => {
  const g = new Game({ freed, score: 0 });
  g.start();
  return g;
};
/** Arrows as fingers hold them: eight ways only. */
const keys = (x: number, y: number): Intent => {
  const a = (Math.round(Math.atan2(y, x) / (Math.PI / 4)) * Math.PI) / 4;
  const q = (v: number): number => (Math.abs(v) < 0.01 ? 0 : v);
  return { ...STILL, x: q(Math.cos(a)), y: q(Math.sin(a)) };
};
const run = (
  g: Game,
  seconds: number,
  i: (w: World) => Intent,
  each?: (w: World, e: GameEvent[]) => boolean | void,
): boolean => {
  for (let t = 0; t < seconds; t += TICK) {
    g.tick(i(g.world));
    if (each?.(g.world, g.drain())) return true;
  }
  return false;
};
const free = (g: Game, x: number, y: number, vx = 0, vy = 0): void => {
  Object.assign(g.world.top, {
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
const shape = (p: PartSpec): PartSpec =>
  p.kind === 'sling' || p.kind === 'wall' || p.kind === 'gate' || p.kind === 'flipper'
    ? p
    : { ...p, x2: p.x, y2: p.y, r: p.kind === 'well' ? p.r * DISH : p.r };
const shapes = PARTS.map(shape);
const linked = (a: PartSpec, b: PartSpec): boolean =>
  [
    [a.x, a.y],
    [a.x2, a.y2],
  ].some(([x, y]) =>
    [
      [b.x, b.y],
      [b.x2, b.y2],
    ].some(([u, v]) => Math.hypot(x! - u!, y! - v!) < 1),
  );

test('nothing on the tables overlaps, and the top fits between any two solid things', () => {
  for (let i = 0; i < shapes.length; i++)
    for (let j = i + 1; j < shapes.length; j++) {
      const a = shapes[i]!;
      const b = shapes[j]!;
      if (linked(a, b) || (a.bank && a.bank === b.bank)) continue;
      const gap = gapBetween(a, b);
      const solid = SOLID.has(a.kind) && SOLID.has(b.kind);
      assert.ok(gap >= (solid ? BODY * 2 - 3 : 4), `${a.id} and ${b.id}: ${gap.toFixed(0)}`);
    }
  assert.equal(new Set(PARTS.map((p) => p.id)).size, PARTS.length);
});
test('no part stands on a rail', () => {
  for (const g of allGrooves())
    for (let k = 0; k < 120; k++) {
      const a = g.spiral ? g.spiral.from + (g.spiral.turns * TAU * k) / 119 : (k * TAU) / 120;
      const p = pointAt(g, a, railRadiusAt(g, a));
      for (const q of shapes)
        assert.ok(
          gapBetween({ ...p, x2: p.x, y2: p.y, r: 0 }, q) >= (q.kind === 'well' ? 10 : BODY),
          `${q.id} on ${g.id}`,
        );
    }
  const rails = allGrooves().filter((g) => !g.holdId && !g.spiral);
  for (const a of rails)
    for (const b of rails)
      if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > a.r + b.r + 60, `${a.id} ${b.id}`);
});
test('every arena is clear, and its table begins just beyond', () => {
  for (const h of HOLDS) {
    const c = { x: h.x, y: h.y, x2: h.x, y2: h.y, r: outerRail(h) + CLEAR };
    let near = 0;
    let flips = 0;
    for (const p of shapes) {
      const gap = gapBetween(c, p);
      if (SOLID.has(p.kind)) assert.ok(gap >= 0, `${p.id} crowds ${h.id}: ${gap}`);
      if (gap < 330) {
        near += Number(p.kind === 'bumper');
        flips += Number(p.kind === 'flipper');
      }
    }
    assert.ok(
      near >= (h.kind === 'listener' ? 1 : 2) && flips >= 3,
      `${h.id}: ${near} bumpers, ${flips} flippers`,
    );
  }
});
test('saucers and flippers have somewhere to send you', () => {
  for (const p of PARTS)
    if (p.kind === 'saucer') {
      for (const q of shapes)
        if (SOLID.has(q.kind) && q.kind !== 'gate')
          assert.ok(
            gapBetween({ x: p.x, y: p.y, x2: p.x2, y2: p.y2, r: 0 }, q) > 4,
            `${p.id} fires into ${q.id}`,
          );
    }
  for (const s of new Set(PARTS.filter((p) => p.bank && p.kind !== 'gate').map((p) => p.bank)))
    assert.ok(PARTS.filter((p) => p.bank === s && (p.kind === 'drop' || p.kind === 'lane')).length >= 3, s);
});
test('play is on flat ground and lamps lie on it', () => {
  for (const p of PARTS) {
    const least = p.kind === 'gate' ? 0.55 : 0.97;
    assert.ok(flatness(p.x, p.y) > least && flatness(p.x2, p.y2) > least, p.id);
  }
  for (const g of FREE_RAILS) assert.ok(outside(g.x, g.y) < 60, g.id);
  assert.equal(LAMPS.length, LAMP_JOBS.length);
  assert.ok(LAMPS.length > 200 && LAMPS.length < 520);
  for (const b of BURRS) {
    assert.equal(landAt(b.x, b.y), b.land);
    for (const q of shapes)
      if (SOLID.has(q.kind))
        assert.ok(gapBetween({ ...b, x2: b.x, y2: b.y, r: 20 }, q) > 0, `burr in ${q.id}`);
  }
});

/** Holds the arrows toward the next thing on the way, stepping aside when stuck. No flippers, no surges: the least a player will do. */
function travel(g: Game, to: LandId, seconds: number): { ok: boolean; time: number; hits: number } {
  let best = Infinity;
  let stuck = 0;
  let side = 0;
  let time = 0;
  let hits = 0;
  const goal = landOf(to);
  const hold = HOLDS.find((h) => h.land === to)!;
  let loose = 0;
  const ok = run(
    g,
    seconds,
    (q) => {
      const s = q.top;
      s.safeFor = 9;
      s.spin = Math.max(s.spin, 0.6);
      time += TICK;
      const d = Math.hypot(goal.x - s.x, goal.y - s.y);
      if (d < best - 30) {
        best = d;
        stuck = 0;
      } else if ((stuck += TICK) > 1.6) {
        side = side > 0 ? -1.1 : 1.1;
        stuck = 0;
        best = d;
      }
      let aim: Vec = { x: goal.x - s.x, y: goal.y - s.y };
      if (side && stuck < 0.7)
        aim = {
          x: aim.x * Math.cos(side) - aim.y * Math.sin(side),
          y: aim.x * Math.sin(side) + aim.y * Math.cos(side),
        };
      loose = (loose + 1) % 60;
      if (s.mode === 'rail' && loose < 8) return STILL;
      return keys(aim.x, aim.y);
    },
    (q, es) => {
      for (const e of es) if (e.type === 'part') hits++;
      return q.top.railId?.startsWith(`${hold.id}:`) === true;
    },
  );
  return { ok, time, hits };
}
test('every road can be flown both ways, in good time, with things to hit on the way', () => {
  for (const r of ROADS)
    for (const [a, b] of [
      [r.a, r.b],
      [r.b, r.a],
    ] as const) {
      const g = start(ALL);
      const w = g.world;
      const loops = w.rails.filter((q) => q.land === a && !q.spiral);
      let good = 0;
      let slow = 0;
      let hits = 0;
      for (const rail of loops) {
        w.top = makeTop(rail, 1);
        const t = travel(g, b, 22);
        good += Number(t.ok);
        hits += t.hits;
        if (t.ok) slow = Math.max(slow, t.time);
      }
      assert.ok(good >= loops.length * 0.7, `${a} to ${b}: ${good} of ${loops.length}`);
      assert.ok(hits > loops.length, `${a} to ${b} is empty`);
    }
  for (const l of LANDS) assert.ok(ROADS.filter((r) => r.a === l.id || r.b === l.id).length >= 2, l.id);
});
test('closed lands turn you back, gently, from everywhere', () => {
  for (const [freed, shut] of [
    [[], LANDS.slice(1)],
    [['looker', 'listener'], LANDS.slice(5)],
  ] as const)
    for (const l of shut)
      for (let n = 0; n < 8; n++) {
        const g = start([...freed]);
        const w = g.world;
        const from = freed.length ? landOf('gill') : landOf('suede');
        const a = Math.atan2(l.y - from.y, l.x - from.x) + (n - 3.5) * 0.12;
        free(g, from.x + Math.cos(a) * 600, from.y + Math.sin(a) * 600, Math.cos(a) * 850, Math.sin(a) * 850);
        let deep = 0;
        let top = 0;
        run(
          g,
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
        assert.ok(w.phase === 'play');
      }
});
test('the wilds bend you home', () => {
  for (let n = 0; n < 16; n++) {
    const g = start(ALL);
    const a = (n / 16) * TAU;
    free(g, 0, 700, 0, 0);
    let far = 0;
    run(
      g,
      14,
      () => keys(Math.cos(a), Math.sin(a)),
      (q) => {
        q.top.safeFor = 9;
        q.top.spin = 0.7;
        far = Math.max(far, outside(q.top.x, q.top.y));
        assert.ok(Number.isFinite(q.top.x));
      },
    );
    assert.ok(far < 330, `went ${far} out`);
  }
});

const letGo = (g: Game, id: string): GameEvent[] => {
  const h = g.world.holds.find((q) => q.id === id)!;
  markFree(h);
  h.freedAt = g.world.time;
  g.world.events.push({ type: 'freed', holdId: id });
  const es: GameEvent[] = [];
  run(
    g,
    FREEING + 0.1,
    () => STILL,
    (_, e) => {
      es.push(...e);
    },
  );
  return es;
};
test('freeing wakes a land, opens the next, and the last one ends it', () => {
  const g = start();
  const w = g.world;
  const open = (): string =>
    w.lands
      .filter((l) => l.open === 1)
      .map((l) => l.id)
      .join();
  const gates = (id: string): boolean =>
    w.parts.filter((p) => p.bank === `land:${id}`).every((p) => p.state === 1);
  assert.equal(open(), 'suede');
  assert.ok(!gates('gill'));
  const es = letGo(g, 'looker');
  assert.equal(open(), 'suede,gill,pith,marrow,tendon');
  assert.ok(gates('gill') && gates('tendon') && !gates('plaster'));
  assert.equal(es.filter((e) => e.type === 'open-land').length, 4);
  assert.equal(w.lands[0]!.moving, 1);
  assert.equal(w.phase, 'play');
  assert.ok(w.score >= 15000);
  for (const id of ['throb', 'listener', 'clutch']) {
    letGo(g, id);
    assert.equal(w.lands[5]!.open, 0);
  }
  assert.ok(letGo(g, 'gulper').some((e) => e.type === 'open-land'));
  assert.equal(open(), LANDS.map((l) => l.id).join());
  assert.equal(nextHold(w)!.id, 'still');
  assert.ok(letGo(g, 'still').some((e) => e.type === 'ending'));
  assert.equal(w.phase, 'ending');
  run(g, 5, () => STILL);
  assert.equal(w.phase, 'ending');
});
test('the way there goes only through open country', () => {
  const g = start(['looker']);
  assert.equal(routeTo(g.world, 'gill', 'pith').length, 2);
  const back = routeTo(g.world, 'gill', 'suede');
  assert.deepEqual(back, [~0]);
  const w2 = start(OUTER).world;
  assert.equal(routeTo(w2, 'marrow', 'plaster').length, 2);
});
test('a topple costs a moment: safe rail, spin back, the Hold half recovered', () => {
  for (const id of ALL)
    for (let n = 0; n < 6; n++) {
      const g = start(id === 'looker' ? [] : id === 'still' ? OUTER : ['looker']);
      const w = g.world;
      const h = w.holds.find((q) => q.id === id)!;
      const lane = w.rails.filter((q) => q.holdId === id).at(-1)!;
      w.top = makeTop(lane, n);
      w.top.safeFor = 9;
      run(g, 0.2, () => STILL);
      h.organ.hp = 2;
      const home = w.rails.find((q) => q.id === w.checkpoint)!;
      assert.equal(home.land, h.land, 'a topple never costs a journey');
      for (let k = 0; k < 20; k++)
        w.shots.push({
          id: w.nextId++,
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
      w.top.spin = 0;
      run(g, DOWN + 0.1, () => STILL);
      const s = w.top;
      assert.equal(w.phase, 'play');
      assert.ok(Math.abs(s.spin - RESET_SPIN) < 0.05);
      assert.ok(s.safeFor > 1.5);
      assert.equal(s.railId, home.id);
      assert.ok(h.organ.hp > 2 && h.organ.hp < h.organ.maxHp);
      if (id !== 'looker')
        assert.ok(Math.hypot(s.x - h.x, s.y - h.y) > outerRail(HOLDS.find((q) => q.id === id)!));
      for (const q of w.shots)
        assert.ok(q.fromPlayer || Math.hypot(q.x - s.x, q.y - s.y) > 40, 'inside a shot');
    }
});
test('progress survives a round trip', () => {
  const p = { freed: ['looker', 'gulper'], score: 48210, at: 'pith:north', time: 321 };
  const w = makeWorld(p);
  assert.deepEqual(progressOf(w), p);
  assert.deepEqual(progressOf(makeWorld(JSON.parse(JSON.stringify(progressOf(w))) as typeof p)), p);
  assert.equal(w.currentLand, 'pith');
  assert.equal(w.top.railId, 'pith:north');
  assert.equal(w.lands.find((l) => l.id === 'pith')!.moving, 1);
  assert.equal(w.lands.find((l) => l.id === 'plaster')!.open, 0);
  assert.equal(
    makeWorld({ freed: [], score: 0, at: 'gill:north' }).top.railId,
    'looker:1',
    'a rail in closed land is ignored',
  );
  assert.equal(makeWorld({ freed: ['nobody'], score: 0, at: 'x' }).lands[1]!.open, 0);
});
test('lamps stay lamps, and chase', () => {
  const g = start(['looker']);
  const seen = new Set<number>();
  run(
    g,
    3,
    () => STILL,
    (w) => {
      w.lamps.forEach((l, i) => {
        assert.ok(l.on >= 0 && l.on <= 1);
        if (l.on > 0.6 && 'road' in LAMP_JOBS[i]!) seen.add(i);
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
      const g = start(ALL);
      const w = g.world;
      const c = makeCamera(w);
      let steer: Intent = keys(0, -1);
      let turn = seed * 40;
      let t = 0;
      let worst = 0;
      let pan = 0;
      let zoom = 0;
      let last = { ...c };
      run(
        g,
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
          updateCamera(c, q, es, TICK, aspect, calm);
          if ((t += TICK) < 1.2) {
            last = { ...c };
            return;
          }
          const p = onScreen(c, aspect, q.top, 20);
          worst = Math.max(worst, Math.abs(p.x), Math.abs(p.y));
          pan = Math.max(pan, Math.hypot(c.x - last.x, c.y - last.y) / TICK / c.distance);
          zoom = Math.max(zoom, Math.abs(Math.log(c.distance / last.distance)) / TICK);
          last = { ...c };
        },
      );
      assert.ok(worst < 0.88, `${aspect}: top ${worst.toFixed(2)} of the way to the edge`);
      assert.ok(pan < 1.1, `${aspect}: panning ${pan.toFixed(2)}`);
      assert.ok(zoom < 1, `zooming ${zoom.toFixed(2)}`);
    }
});
test('a fight keeps the Hold and the top in frame', () => {
  for (const aspect of [1.6, 390 / 844])
    for (const h of HOLDS) {
      const g = start(ALL.filter((q) => q !== h.id));
      const w = g.world;
      const rail = w.rails.filter((q) => q.holdId === h.id).at(-1)!;
      for (let n = 0; n < 8; n++) {
        w.top = makeTop(rail, (n * TAU) / 8);
        w.holds.find((q) => q.id === h.id)!.awake = true;
        const c = makeCamera(w);
        for (let k = 0; k < 400; k++) updateCamera(c, w, [], TICK, aspect, false);
        for (const p of [w.top, h]) {
          const q = onScreen(c, aspect, p);
          assert.ok(
            Math.abs(q.x) < 0.9 && Math.abs(q.y) < 0.9,
            `${h.id} ${aspect}: ${q.x.toFixed(2)}, ${q.y.toFixed(2)}`,
          );
        }
      }
    }
});
