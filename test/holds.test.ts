// OWNER: Anatomist.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TAU, angleOf, pointAt, seededRandom, shortestTurn } from '../src/types.ts';
import type { Cell, GameEvent, Hold, World } from '../src/types.ts';
import { STILL, TICK } from '../src/game.ts';
import {
  damageCell,
  damageOrgan,
  makeHolds,
  mid,
  pullAt,
  recoverHold,
  stunOrgan,
  traceHold,
  traceHolds,
} from '../src/sim/holds/index.ts';
import { HARM, KINDS, sendRing } from '../src/sim/holds/common.ts';
import { MINION_R, damageMinion, traceMinions } from '../src/sim/hostiles.ts';
import { HOLDS } from '../src/sim/places.ts';
import { makeNoise } from '../src/sim/top.ts';
import { Bot, SKILLS, arrive, fight, sit } from './bot.ts';

const IDS = HOLDS.map((h) => h.id);
/** Distance from a point to a solid cell, by plain projection. */
function gap(c: Cell, x: number, y: number): number {
  const px = x - c.x;
  const py = y - c.y;
  const r = Math.hypot(px, py);
  if (c.kind === 'gem') return Math.max(0, r - c.r);
  const inner = c.r - c.thickness / 2;
  const outer = c.r + c.thickness / 2;
  const seg = (q: number): number => {
    const ux = Math.sin(q);
    const uy = -Math.cos(q);
    const l = Math.max(inner, Math.min(outer, px * ux + py * uy));
    return Math.hypot(px - ux * l, py - uy * l);
  };
  return Math.abs(shortestTurn(c.angle, angleOf(px, py))) <= c.halfAngle
    ? Math.max(0, inner - r, r - outer)
    : Math.min(seg(c.angle - c.halfAngle), seg(c.angle + c.halfAngle));
}
/** Any pose at all, not only those a fight would reach. */
function shuffle(h: Hold, random: () => number): void {
  for (const c of h.cells) {
    c.hp = random() < 0.4 ? 2 : 0;
    if (c.kind === 'arc') {
      c.angle = random() * TAU;
      c.halfAngle = 0.1 + random() * 0.5;
      if (random() < 0.3) {
        c.x = h.x + random() * 80 - 40;
        c.y = h.y + random() * 80 - 40;
      }
    } else {
      const p = pointAt(h, random() * TAU, h.organ.r + 40 + random() * 200);
      c.x = p.x;
      c.y = p.y;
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
    const h = holds[n % holds.length]!;
    shuffle(h, random);
    const radius = 3 + random() * 22;
    const p = pointAt(h, random() * TAU, Math.sqrt(random()) * 330);
    const b = random() * TAU;
    const len = random() < 0.5 ? 7 : 240;
    const dx = Math.sin(b) * len;
    const dy = -Math.cos(b) * len;
    const free = (x: number, y: number): number => {
      let d = Math.hypot(x - h.x, y - h.y) - h.organ.r;
      for (const c of h.cells) if (c.hp > 0) d = Math.min(d, gap(c, x, y));
      return d - radius;
    };
    if (free(p.x, p.y) < 1e-3) continue; // starts in contact: covered below
    const hit = traceHold(h, p.x, p.y, p.x + dx, p.y + dy, radius);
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
      if (h.cells[hit.cell]!.kind === 'arc') arcs++;
      else gems++;
    }
    const d =
      hit.kind === 'organ'
        ? Math.hypot(hit.x + hit.nx - h.x, hit.y + hit.ny - h.y) - h.organ.r
        : gap(h.cells[hit.cell]!, hit.x + hit.nx, hit.y + hit.ny);
    assert.ok(d > 0.9, `normal leads out: ${d}`);
  }
  assert.ok(hits > 500 && arcs > 100 && gems > 100, `${hits} hits, ${arcs} arcs, ${gems} lumps`);
});
test('touching while leaving is not a hit, buried always is, and the freed are not solid', () => {
  const h = makeHolds()[0]!;
  const c = h.cells[10]!;
  const p = pointAt(h, c.angle, c.r + 17 + 5 - 0.5);
  const out = pointAt(h, c.angle, 230);
  const m = mid(c);
  assert.equal(traceHold(h, p.x, p.y, out.x, out.y, 5), undefined);
  assert.equal(traceHold(h, p.x, p.y, h.x, h.y, 5)?.t, 0);
  assert.equal(traceHold(h, m.x, m.y, out.x, out.y, 5)?.kind, 'cell');
  h.freedAt = 1;
  assert.equal(traceHold(h, m.x, m.y, h.x, h.y, 5), undefined);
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
        s.game.tick(STILL);
        const e = s.game.drain();
        each?.(e);
        all.push(...e);
      }
      return all;
    },
  };
}
const immortal = (w: World) => (): void => {
  w.top.safeFor = 1;
  w.top.spin = 0.7;
};
/** Brings an organ to its next phase, or frees it. */
const press = (w: World, h: Hold): void => {
  h.organ.stunLeft = 0.1;
  h.organ.windUp = 0;
  damageOrgan(w, h, 99, h.x, h.y);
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
    const { w, h, run } = scene(id);
    assert.deepEqual([h.cells.length, h.joints.length], want[id]);
    run(2, immortal(w));
    assert.deepEqual([h.cells.length, h.joints.length], want[id]);
    if (id === 'listener') {
      const g = w.rails.find((q) => q.holdId === id && q.spiral)!;
      const q = g.spiral!;
      for (let t = 0; t <= 1; t += 0.002) {
        const p = pointAt(g, q.from + t * q.turns * TAU, g.r + (q.inner - g.r) * t);
        for (const c of h.cells)
          assert.ok(gap(c, p.x, p.y) > 40, `wall ${c.index} is ${gap(c, p.x, p.y).toFixed(0)} from the rail`);
      }
    } else if (id !== 'clutch') {
      const inner = Math.min(...w.rails.filter((g) => g.holdId === id).map((g) => g.r));
      for (const c of h.cells) {
        const p = mid(c);
        assert.ok(
          inner - Math.hypot(p.x - h.x, p.y - h.y) - (c.kind === 'arc' ? c.thickness / 2 : c.r) > 14,
          `${id} crowds its rail`,
        );
      }
    }
  }
});
test('a Hold sleeps until you come, wakes once, and settles again if left', () => {
  const { w, h, run } = scene('looker');
  assert.equal(run(0.1).filter((e) => e.type === 'wake').length, 1);
  assert.ok(!w.holds[1]!.awake);
  damageCell(w, h, 1, 3);
  for (let i = 0; i < 9; i++) {
    Object.assign(w.top, { x: 0, y: 1100, vx: 0, vy: 0, mode: 'free' });
    delete w.top.railId;
    run(1, immortal(w));
  }
  assert.equal(h.awake, false);
  assert.equal(h.cells[1]!.hp, 0, 'keeps its wounds');
  assert.equal(h.organ.act, undefined);
  sit(w, 'looker');
  assert.equal(run(1).filter((e) => e.type === 'wake').length, 0);
  assert.ok(h.awake);
});
test('every crystal from a cell swells first, and there is always something to catch', () => {
  for (const id of IDS)
    for (const stripped of [false, true]) {
      const { w, h, run } = scene(id);
      let quiet = 0;
      let since = 0;
      let fired = 0;
      const charged = new Map<number, number>();
      if (stripped)
        for (const c of h.cells)
          if (c.power) {
            c.hp = 0;
            c.changedAt = Infinity;
          }
      run(30, (es) => {
        immortal(w)();
        since += TICK;
        for (const e of es) {
          if (e.type === 'charge' && e.holdId === id) charged.set(e.cell, w.time);
          if (e.type === 'fire' && e.holdId === id && e.power) {
            fired++;
            quiet = Math.max(quiet, since);
            since = 0;
          }
        }
        for (const [i, t] of charged) {
          const c = h.cells[i]!;
          if (c.reload > 0 && c.charge === 0) {
            assert.ok(w.time - t > 0.5, `${id} fired without a swell`);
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
      const { w, h, run } = scene(id, 1.1);
      run(0.2, immortal(w));
      for (let k = 0; k < p; k++) press(w, h);
      assert.equal(h.organ.phase, p);
      const began = new Map<string, number>();
      let fed = 0;
      run(32, (es) => {
        immortal(w)();
        for (const e of es) {
          if (e.type === 'act' && e.holdId === id) {
            if (!e.act.endsWith('!')) began.set(e.act, w.time);
            else {
              const a = e.act.slice(0, -1);
              seen.add(a);
              if (least[a])
                assert.ok(
                  w.time - (began.get(a) ?? w.time) >= least[a]! - 0.02,
                  `${id} ${a} after ${(w.time - (began.get(a) ?? w.time)).toFixed(2)}`,
                );
            }
          }
          if (e.type === 'fire' && e.holdId === id && !e.power) {
            fed++;
            assert.ok(
              ['aim', 'blow', 'answer'].some((a) => w.time - (began.get(a) ?? -9) < 6),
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
  const { w, h, run } = scene('clutch');
  run(0.5, immortal(w));
  h.organ.open = 0.1;
  h.organ.stunLeft = 0;
  w.events = [];
  damageOrgan(w, h, 1, h.x, h.y);
  assert.equal(h.organ.hp, h.organ.maxHp);
  assert.equal(w.events[0]?.type, 'organ-shut');
  let t = 0;
  while (!(h.organ.act === 'fist' && h.organ.windUp > 0.5) && t < 40) {
    run(TICK, immortal(w));
    t += TICK;
  }
  assert.ok(h.organ.open > 0.6, 'the palm opens as it makes a fist');
  w.events = [];
  damageOrgan(w, h, 1, h.x, h.y);
  assert.equal(h.organ.hp, h.organ.maxHp - 2);
  assert.ok(h.organ.stunLeft > 1 && !h.organ.act);
  const hit = w.events.find((e) => e.type === 'organ-hit');
  assert.ok(hit && hit.type === 'organ-hit' && hit.counter);
  press(w, h);
  assert.equal(h.organ.phase, 1);
  assert.ok(h.organ.hp > 0);
  run(3, immortal(w));
  stunOrgan(w, h, 2);
  run(0.4, immortal(w));
  assert.ok(h.organ.open > 0.7, 'green opens anything');
});
test('the top is the best thing to throw: a flipper shot into an open organ is worth three', () => {
  for (const [speed, worth] of [
    [450, 1],
    [700, 2],
    [950, 3],
  ] as const) {
    const q = scene('gulper');
    q.run(1, immortal(q.w));
    for (const c of q.h.cells) c.hp = 0;
    stunOrgan(q.w, q.h, 2);
    q.run(0.3, immortal(q.w));
    delete q.w.top.railId;
    Object.assign(q.w.top, {
      ...pointAt(q.h, 1, 180),
      mode: 'free',
      vx: -Math.sin(1) * speed,
      vy: Math.cos(1) * speed,
    });
    const big = q.run(0.5).find((e) => e.type === 'organ-hit');
    assert.ok(big && big.type === 'organ-hit');
    assert.equal(big.damage, worth);
  }
});
test('freed is free: nothing it made can hurt, and it stays that way', () => {
  for (const id of IDS) {
    const { w, h, run } = scene(id);
    run(9, immortal(w));
    while (h.freedAt === undefined) press(w, h);
    run(TICK);
    assert.ok(!w.shots.some((s) => !s.fromPlayer && s.firedBy === id));
    assert.ok(!w.minions.some((m) => m.homeId === id));
    w.top.safeFor = 0;
    const es = run(8, () => {
      w.top.spin = 0.7;
    });
    assert.ok(
      !es.some((e) => (e.type === 'hit' && e.from !== 'burr') || (e.type === 'act' && e.holdId === id)),
    );
    assert.equal(h.organ.mood, 'free');
    assert.ok(Math.abs(h.pull) < 2);
    assert.ok(h.cells.every((c) => c.charge === 0));
  }
});
test('a topple gives back a little, never a phase, and puts it to sleep', () => {
  const { w, h, run } = scene('gulper');
  run(1, immortal(w));
  press(w, h);
  h.organ.stunLeft = 0.1;
  damageOrgan(w, h, 2, h.x, h.y);
  const hp = h.organ.hp;
  recoverHold(w, h);
  assert.ok(h.organ.hp > hp && h.organ.hp <= KINDS.gulper.phases[0]!);
  assert.equal(h.organ.phase, 1);
  assert.equal(h.awake, false);
  assert.equal(h.organ.act, undefined);
});

// ---- What makes each one itself ---------------------------------------------------------------
test('the Listener turns to the last loud place, fires there and yanks things toward it', () => {
  const { w, h, run } = scene('listener');
  run(1.25, immortal(w));
  const p = pointAt(h, 0.4, 330);
  h.memory.rest = 9;
  makeNoise(w, p.x, p.y, 1);
  const es = run(2, immortal(w));
  assert.deepEqual(es.flatMap((e) => (e.type === 'act' ? [e.act] : [])).slice(0, 5), [
    'prick',
    'prick!',
    'answer',
    'answer!',
    'yank',
  ]);
  assert.ok(Math.abs(shortestTurn(h.organ.facing, angleOf(p.x - h.x, p.y - h.y))) < 0.1);
  assert.ok(h.organ.open > 0.6, 'open while it listens elsewhere');
  let most = 0;
  const near = pointAt(h, 0.9, 330);
  run(1.2, () => {
    immortal(w)();
    const a = pullAt(w, near);
    if (a.x * (p.x - near.x) + a.y * (p.y - near.y) > 0) most = Math.max(most, Math.hypot(a.x, a.y));
  });
  assert.ok(most > 300, `yanks at ${most}`);
});
test('slip in along the spiral, quietly, and the drum lies open in front of you', () => {
  const { game: s, w, h, run } = scene('listener');
  const g = w.rails.find((q) => q.holdId === 'listener' && q.spiral)!;
  const a = Math.PI + 1.42 * TAU;
  Object.assign(w.top, {
    railId: g.id,
    mode: 'rail',
    angle: a,
    orbit: 0,
    ...pointAt(g, a, g.r + ((g.spiral!.inner - g.r) * 1.42) / 1.5),
  });
  run(3.2, immortal(w));
  assert.ok(h.organ.open > 0.45, `open ${h.organ.open}`);
  assert.equal(traceHold(h, w.top.x, w.top.y, h.x, h.y, 9)?.kind, 'organ');
  w.top.held = [{ power: 'push', hot: true }];
  const hp = h.organ.hp;
  const hold = { ...STILL, field: true };
  for (let n = 0; n < 30; n++) {
    immortal(w)();
    game(w, hold);
  }
  run(0.5, immortal(w));
  assert.ok(h.organ.hp < hp, 'the throw lands before it can flinch');
  function game(_: World, i: typeof STILL): void {
    s.tick(i);
  }
});
test('the Gulper eats what you feed it, and chokes on a burst', () => {
  const { w, h, run } = scene('gulper');
  let t = 0;
  while (!(h.organ.act === 'inhale' && h.memory.going && h.memory.t! > 0.6) && t < 20) {
    run(TICK, immortal(w));
    t += TICK;
  }
  assert.ok(h.pull > 350);
  const p = pointAt(h, h.organ.facing, 86);
  const hp = h.organ.hp;
  w.shots.push({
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
  run(0.1, immortal(w));
  assert.ok(h.organ.hp <= hp - 3);
  assert.ok(h.organ.stunLeft > 1);
  assert.ok(!w.shots.some((s) => s.id === 9999));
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
    got = g.run(TICK).some((e) => e.type === 'grab');
  }
  assert.ok(got);
  const es = g.run(2);
  assert.ok(es.some((e) => e.type === 'hit' && e.from === 'gulper') && es.some((e) => e.type === 'fling'));
  assert.ok(Math.hypot(g.w.top.x - g.h.x, g.w.top.y - g.h.y) > 150);
});
test('Throb: pull and push take turns, popping a chamber brings the missed beat, and shelter is real', () => {
  const { w, h, run } = scene('throb');
  const acts = run(9, immortal(w)).flatMap((e) => (e.type === 'act' && !e.act.endsWith('!') ? [e.act] : []));
  assert.deepEqual(acts.slice(0, 4), ['draw', 'pulse', 'draw', 'pulse']);
  damageCell(w, h, 0, 9);
  assert.ok(h.cells[1]!.hp === 0 && h.cells[2]!.hp === 0);
  assert.ok(run(4, immortal(w)).some((e) => e.type === 'act' && e.act === 'skip'));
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
      es.some((e) => e.type === 'hit' && e.from === 'ring'),
      !sheltered,
    );
    if (sheltered) assert.ok(q.w.top.spin > spin - 0.01, 'riding through a gap winds you up');
  }
});
test('Clutch: breaking a knuckle drops the rest of the finger, it grows back from the root, and being caught is a ride', () => {
  const { w, h, run } = scene('clutch');
  run(0.2, immortal(w));
  damageCell(w, h, 1, 9);
  assert.deepEqual(
    h.cells.slice(0, 4).map((c) => c.hp > 0),
    [true, false, false, false],
  );
  h.cells[3]!.reload = 0.01;
  run(0.1, immortal(w));
  assert.deepEqual(
    h.cells.slice(0, 4).map((c) => c.hp > 0),
    [true, true, false, false],
  );
  let grabbed = false;
  let flung = 0;
  for (let k = 0; k < 90 && !flung; k += TICK) {
    w.top.spin = 0.7;
    if (w.top.mode === 'free') sit(w, 'clutch', 2);
    for (const e of run(TICK)) {
      if (e.type === 'grab') grabbed = true;
      if (e.type === 'fling') flung = Math.hypot(w.top.vx, w.top.vy);
    }
  }
  assert.ok(grabbed && flung > 700, `flung at ${flung}`);
});
test('the Still lets go of something in each act, and ends by being touched, answered, struck or waited for', () => {
  for (const how of ['touch', 'green', 'strike', 'wait']) {
    const { w, h, run } = scene('still');
    run(0.3, immortal(w));
    const left: number[] = [];
    for (let k = 0; k < 3; k++) {
      press(w, h);
      run(2, immortal(w));
      left.push(h.cells.filter((c) => c.changedAt !== Infinity).length);
    }
    assert.deepEqual(left, [34, 17, 0]);
    assert.equal(h.organ.phase, 3);
    w.top.safeFor = 0;
    assert.ok(!run(6).some((e) => e.type === 'hit' && e.from !== 'burr' && e.from !== 'mend'));
    assert.equal(h.freedAt, undefined);
    if (how === 'touch') {
      Object.assign(w.top, { ...pointAt(h, 1, 112), mode: 'free' });
      delete w.top.railId;
    } else if (how === 'green') stunOrgan(w, h, 1);
    else if (how === 'strike') damageOrgan(w, h, 1, h.x, h.y);
    run(how === 'wait' ? 40 : 0.2, immortal(w));
    assert.ok(h.freedAt !== undefined, how);
  }
});
test('minions: motes die with their cell, lumps come only if you sit still', () => {
  const { w, run } = scene('gulper');
  let out = 0;
  run(14, (e) => {
    immortal(w)();
    out += e.filter((q) => q.type === 'minion-out' && q.kind === 'lump').length;
  });
  assert.ok(out >= 1);
  const c = scene('gulper');
  let k = 0;
  while (!c.w.minions.some((m) => m.mode === 'docked') && k++ < 4000) c.run(TICK, immortal(c.w));
  const m = c.w.minions.find((q) => q.mode === 'docked');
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
  assert.ok(Math.abs(t.t * 80 - (80 - 5 - MINION_R.lump)) < 0.01);
  damageMinion(d, lump, 5);
  assert.equal(lump.hp, 0);
  let still = 0;
  const q = scene('looker');
  for (let n = 0; n < 14; n += TICK) {
    immortal(q.w)();
    q.game.tick(Math.floor(n * 2) % 4 ? { ...STILL, x: 1, y: 0 } : STILL);
    still += q.game.drain().filter((e) => e.type === 'minion-out' && e.kind === 'lump').length;
    if (q.w.top.mode !== 'rail') sit(q.w, 'looker');
  }
  assert.equal(still, 0);
});
test('no fight can stick: a tireless player frees every Hold', () => {
  for (const id of IDS) {
    const { game, w, h } = arrive(id);
    const bot = new Bot(SKILLS[1]!, 5);
    let t = 0;
    for (; t < 480 && h.freedAt === undefined; t += TICK) {
      w.top.spin = Math.max(w.top.spin, 0.4);
      game.tick(bot.intent(w));
      game.drain();
      if (Math.hypot(w.top.x - h.x, w.top.y - h.y) > 1000) sit(w, id);
    }
    assert.ok(
      h.freedAt !== undefined,
      `${id} still holding after ${t.toFixed(0)} s at ${h.organ.hp} hp, phase ${h.organ.phase}`,
    );
  }
});
test('long clumsy lives leave no NaN and nothing piling up', () => {
  for (const id of IDS) {
    const random = seededRandom(9 + id.length);
    const { game, w, h } = arrive(id);
    let i = { ...STILL };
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
        for (let k = 0; k < 3; k++) damageCell(w, h, Math.floor(random() * h.cells.length), 2);
      if (n % 2400 === 2000) {
        h.organ.stunLeft = 0.2;
        damageOrgan(w, h, 3, h.x, h.y);
      }
      if (w.phase === 'play' && w.top.mode === 'free' && Math.hypot(w.top.x - h.x, w.top.y - h.y) > 900)
        sit(w, id);
      game.tick(i);
      if (n % 60) continue;
      game.drain();
      assert.ok(
        w.shots.length < 90 && w.minions.length < 30,
        `${id}: ${w.shots.length} shots, ${w.minions.length} minions`,
      );
      for (const q of [...w.shots, ...w.minions, w.top])
        assert.ok(Number.isFinite(q.x + q.y + q.vx + q.vy), id);
      for (const q of w.shots) assert.ok(!q.ring || q.ring.gaps.length < 16);
      const o = h.organ;
      assert.ok(Number.isFinite(o.facing + o.open + o.hp + o.beat + o.windUp + h.pull));
      assert.ok(
        o.open >= -0.01 && o.open <= 1.01 && o.windUp >= 0 && o.windUp <= 1 && Math.abs(o.beat) <= 1.01,
        `${id} ${o.open} ${o.windUp} ${o.beat}`,
      );
      for (const c of h.cells) {
        assert.ok(Number.isFinite(c.x + c.y + c.angle));
        assert.ok(c.hp >= 0 && c.hp <= c.maxHp && c.charge >= 0 && c.charge <= 1);
      }
      for (const j of h.joints) assert.ok(Number.isFinite(j.x + j.y + j.angle + j.value + j.r));
      for (const v of Object.values(h.memory)) assert.ok(!Number.isNaN(v));
    }
  }
});
test('the same hands make the same fight, and no blow takes more than a fifth of a full spin', () => {
  assert.deepEqual(fight('looker', SKILLS[2]!, 3, 60), fight('looker', SKILLS[2]!, 3, 60));
  for (const v of Object.values(HARM)) assert.ok(v <= 0.2);
});
test('tracing every Hold finds the nearest', () => {
  const { w, h } = arrive('gulper');
  const a = traceHolds(w, h.x + 400, h.y, h.x, h.y, 9);
  const b = traceHold(h, h.x + 400, h.y, h.x, h.y, 9);
  assert.deepEqual(a && [a.kind, a.t], b && [b.kind, b.t]);
});
