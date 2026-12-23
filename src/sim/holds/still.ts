// The whole of it. Everything it ever took hold of you with, and then less and less.
import type { Vec } from '../../math/index.ts';
import { TAU, angleOf, pointAt, mod, shortestTurn } from '../../math/index.ts';
import type { Hold, Power, World } from '../../model/index.ts';
import { grabTimeLeft, strikeTop } from '../top/index.ts';
import type { Grip, Hand } from './clutch.ts';
import { chain, handle, limber, reachFor, relax, want } from './clutch.ts';
import type { HoldBehaviour } from './common.ts';
import {
  DAMAGE,
  aiming,
  makeArcCell,
  bearing,
  begin,
  carry,
  ease,
  feed,
  finish,
  fling,
  freeHold,
  makeGemCell,
  makeJoint,
  lob,
  near,
  range,
  run,
  say,
  seize,
  sendRing,
  shedCell,
  swell,
  swelling,
  takeAim,
  turnBy,
} from './common.ts';
import { gale, swallow } from './gulper.ts';
import { ringPose } from './looker.ts';
/** Where each part starts in `cells` and `joints`. */
export const S = {
  lens: 0,
  lensN: 8,
  jaw: 8,
  jawN: 7,
  shell: 22,
  shellN: 14,
  finger: 36,
  knuckles: 3,
  chamber: 45,
  ear: 3,
  gape: 4,
  fjoint: 5,
} as const;
const P = (list: (Power | undefined)[], i: number): Power | undefined => list[i % list.length];
export const FSEG = [44, 50, 48];
const FSIZE = [28, 25, 22];
const GRIP: Grip = { tap: 0.9, sweep: 0.9, fence: 0.9, reach: 0.95, fist: 1.5, twice: false, pinch: false };
const HAND: Hand = {
  fingers: 3,
  knuckles: 3,
  cells: S.finger,
  joints: S.fjoint,
  seg: FSEG,
  lean: 1.4,
  curl: 0.22,
  stretch: 0.8,
  facing: (hold, f) => hold.memory.turn! + ((f + 0.5) * TAU) / 3,
};
/** The three acts. Never more than two of its habits at once, and always one it taught you before. */
const ACTS: readonly (readonly string[])[] = [
  ['aim', 'cells', 'prick', 'cells', 'spread', 'prick'],
  ['draw', 'pulse', 'inhale', 'draw', 'pulse', 'skip'],
  ['reach', 'aim', 'fist', 'sweep', 'cells', 'fist'],
  [],
];
const SHOT = [215, 215, 210, 90];
const LET_GO: readonly (readonly [number, number])[][] = [
  [],
  [[S.shell, S.finger]],
  [
    [S.jaw, S.shell],
    [S.chamber, S.chamber + 3],
  ],
  [
    [S.lens, S.jaw],
    [S.finger, S.chamber],
  ],
];
const LAST = 3;
const HOLDING_OUT = 40;
const nearby = (world: World, hold: Hold, wide: number) => near(hold, bearing(world, hold), wide);
function lookAndListen(world: World, hold: Hold, dt: number, st: string): void {
  const m = hold.memory;
  const organ = hold.organ;
  const ear = hold.joints[S.ear]!;
  const to = angleOf(m.earX! - hold.x, m.earY! - hold.y);
  m.want = 0.22;
  if (organ.act === 'prick') {
    m.earV = ease(m.earV!, 1, 6, dt);
    organ.facing = turnBy(organ.facing, to, 4 * dt);
    if (st === 'go') {
      begin(world, hold, 'yank', 0.95, ear);
      swell(world, hold, 2, near(hold, to, 0.9));
    }
    return;
  }
  if (organ.act === 'yank') {
    organ.facing = turnBy(organ.facing, to, 4 * dt);
    m.want = 1;
    if (st === 'going') {
      m.tug = 1500 * Math.sin(Math.min(1, m.t! / 0.9) * Math.PI);
      if (m.t! > 0.9) {
        m.tug = 0;
        finish(hold, 1.3);
      }
    }
    return;
  }
  m.earV = ease(m.earV!, 0, 1.5, dt);
}
function breatheAndBeat(world: World, hold: Hold, dt: number, st: string): void {
  const m = hold.memory;
  const organ = hold.organ;
  const top = world.top;
  let pull = 60;
  let beat = 0;
  let gape = 0.35;
  m.want = 0.12;
  if (organ.act === 'draw') {
    if (st === 'winding') beat = organ.windUp * 0.5;
    else {
      beat = 1;
      pull = 430;
      if (st === 'go') swell(world, hold, 2, nearby(world, hold, 1));
      if (m.t! > 0.7) finish(hold, 0.1);
    }
  } else if (organ.act === 'pulse') {
    if (st === 'winding') beat = -organ.windUp * 0.5;
    else {
      beat = -1;
      pull = -380;
      if (st === 'go')
        sendRing(
          world,
          hold,
          hold,
          230,
          640,
          [0, 1, 2].map((i) => ({ angle: mod(m.turn! + ((i + 0.5) * TAU) / 3, TAU), halfAngle: 0.3 })),
          170,
        );
      if (m.t! > 0.7) finish(hold, 0.3);
    }
  } else if (organ.act === 'skip') {
    m.want = 1;
    gape = 0.9;
    pull = 0;
    if (st === 'going' && m.t! > 1.9) finish(hold, 0.4);
  } else if (organ.act === 'inhale') {
    gape = st === 'winding' ? 0.35 + 0.65 * organ.windUp : 1;
    m.want = 1;
    organ.facing = turnBy(organ.facing, bearing(world, hold), 0.8 * dt);
    if (st !== 'winding') {
      const k = Math.min(1, m.t! / 0.5);
      beat = k;
      pull = 560 * k;
      swallow(world, hold);
      if (hold.freedAt !== undefined || organ.act !== 'inhale') return;
      if (top.mode !== 'held' && range(world, hold) < organ.r + 34 && seize(world, hold, 0.9)) {
        finish(hold, 0);
        begin(world, hold, 'chew', 0.02);
      } else if (m.t! > 2.8) {
        finish(hold, 0);
        begin(world, hold, 'blow', 0.8);
      }
    }
  } else if (organ.act === 'chew') {
    gape = 0.2;
    const p = pointAt(hold, organ.facing, organ.r);
    if (!carry(world, hold, p.x, p.y) || grabTimeLeft(world) <= 0) {
      finish(hold, 0.8);
      if (m.grip) {
        strikeTop(world, DAMAGE.swallow, 'still');
        fling(world, hold, organ.facing, 720);
      }
    }
  } else if (organ.act === 'blow') {
    if (st === 'winding') {
      gape = 1 - 0.6 * organ.windUp;
      m.want = 0.6;
    } else {
      if (st === 'go') {
        m.blown = 0;
        m.lane = Math.floor(hold.random() * 6);
        m.walk = hold.random() < 0.5 ? 1 : -1;
      }
      gape = 0.8;
      beat = -1;
      pull = -220;
      if (m.blown! < 3 && m.t! >= m.blown! * 0.55) gale(world, hold, m.blown!++);
      if (m.t! > 2) finish(hold, 1);
    }
  }
  m.gape = ease(m.gape!, gape, 8, dt);
  hold.pull = ease(hold.pull, pull, 10, dt);
  organ.beat = ease(organ.beat, beat, 12, dt);
  for (let i = 0; i < 3; i++)
    hold.joints[i]!.value = ease(
      hold.joints[i]!.value,
      hold.cells[S.chamber + i]!.hp > 0 ? Math.max(0, Math.min(1, Math.abs(organ.beat) * 1.6 - i * 0.25)) : 0,
      12,
      dt,
    );
}
/** The last breath. It has nothing left to hold you with, so it holds out what it has. Give it back, touch it, strike it, or only wait: all of them end it. */
function please(world: World, hold: Hold, dt: number): void {
  const m = hold.memory;
  const organ = hold.organ;
  m.last! += dt;
  m.want = 1;
  m.gape = ease(m.gape!, 1, 1, dt);
  hold.pull = ease(hold.pull, 55, 1, dt);
  organ.beat = Math.sin(m.last! * 1.6) * 0.4 * Math.max(0.2, 1 - m.last! / HOLDING_OUT);
  organ.facing = turnBy(organ.facing, bearing(world, hold), 0.8 * dt);
  relax(hold, HAND, [], world.time);
  if (m.last! > 2.5 && (m.offer! -= dt) <= 0) {
    m.offer = 5;
    const a = bearing(world, hold);
    world.events.push({ type: 'act', holdId: hold.id, act: 'offer', x: hold.x, y: hold.y });
    lob(world, hold, pointAt(hold, a, organ.r + 16), 'mend', world.top, 95);
    say(world, hold, m.last! > 14 ? 'please' : m.last! > 8 ? 'stay' : 'no');
  }
  const top = world.top;
  if (
    (m.last! > 1.2 && top.mode !== 'down' && Math.hypot(top.x - hold.x, top.y - hold.y) < organ.r + 34) ||
    m.last! > HOLDING_OUT
  )
    freeHold(world, hold);
}
export const still: HoldBehaviour = {
  hp: 22,
  organ: 84,
  reach: 900,
  phases: [16, 7, 1],
  mend: [12, 10, 0, 0],
  words: {
    wake: 'stay',
    phases: ['keep', 'mine', 'please'],
    free: 'go',
    idle: ['stay', 'keep', 'closer', 'hush', 'no'],
  },
  build(hold) {
    Object.assign(hold.memory, {
      lens: 0,
      shell: 0,
      gape: 0,
      turn: 0,
      earX: hold.x,
      earY: hold.y,
      earV: 0,
      tug: 0,
      full: 0,
      last: 0,
      offer: 0,
      f: 0,
      g: -1,
      b: 0,
      dir: 1,
      did: 0,
      tx: hold.x,
      ty: hold.y,
      lane: 0,
      walk: 1,
    });
    for (let i = 0; i < S.lensN; i++)
      hold.cells.push(
        makeArcCell(
          hold,
          0,
          i,
          136,
          30,
          Math.PI / S.lensN - 0.04,
          2,
          P(['push', undefined, 'mend', undefined], i),
        ),
      );
    for (let g = 0; g < 2; g++)
      for (let i = 0; i < S.jawN; i++)
        hold.cells.push(
          makeGemCell(
            hold,
            1 + g,
            i,
            25,
            2,
            P(['burst', undefined, 'push', undefined, 'split', undefined, 'bore'], i + g * 2),
          ),
        );
    for (let i = 0; i < S.shellN; i++)
      hold.cells.push(
        makeArcCell(
          hold,
          3,
          i,
          252 - (22 * (i + 0.5)) / S.shellN,
          28,
          (0.86 * Math.PI) / S.shellN - 0.03,
          2,
          P(['push', undefined, 'split', undefined, 'push', 'mend', undefined], i),
        ),
      );
    for (let f = 0; f < 3; f++)
      for (let k = 0; k < S.knuckles; k++)
        hold.cells.push(
          makeGemCell(
            hold,
            4 + f,
            k,
            FSIZE[k]!,
            2,
            P([undefined, 'push', 'burst', undefined, 'split', 'push', undefined, 'bore', 'push'], f * 3 + k),
          ),
        );
    for (let i = 0; i < 3; i++)
      hold.cells.push(makeGemCell(hold, 7 + i, 0, 32, 3, P(['push', 'burst', 'split'], i)));
    for (let i = 0; i < 3; i++) hold.joints.push(makeJoint(hold, 296));
    hold.joints.push(makeJoint(hold, 90), makeJoint(hold, 190));
    for (let f = 0; f < 3; f++) {
      hold.joints.push(makeJoint(hold, 30));
      for (let k = 0; k < 3; k++) hold.joints.push(makeJoint(hold, FSIZE[k]));
      Object.assign(hold.memory, { ['a' + f]: 1.4, ['c' + f]: 0.22, ['s' + f]: 0.8 });
      want(hold, f, 1.4, 0.22, 0.8, 4);
    }
  },
  pose(hold, dt) {
    const m = hold.memory;
    ringPose(hold, S.lens, S.lensN, m.lens!);
    const v = m.gape!;
    const open = v * 1.05;
    for (let g = 0; g < 2; g++)
      for (let i = 0; i < S.jawN; i++) {
        const cell = hold.cells[S.jaw + g * S.jawN + i]!;
        const a = hold.organ.facing + (g ? 1 : -1) * (open + ((i + 0.5) / S.jawN) * (Math.PI - open));
        cell.x = hold.x + Math.sin(a) * 188;
        cell.y = hold.y - Math.cos(a) * 188;
        cell.angle = mod(a, TAU);
      }
    for (let i = 0; i < S.shellN; i++)
      hold.cells[S.shell + i]!.angle = mod(m.shell! + ((i + 0.5) / S.shellN) * 0.86 * TAU, TAU);
    for (let i = 0; i < 3; i++) {
      const a = mod(m.turn! + (i * TAU) / 3, TAU);
      const joint = hold.joints[i]!;
      joint.r = 292 + 8 * joint.value;
      joint.x = hold.x + Math.sin(a) * joint.r;
      joint.y = hold.y - Math.cos(a) * joint.r;
      joint.angle = a;
      const cell = hold.cells[S.chamber + i]!;
      cell.x = joint.x;
      cell.y = joint.y;
      cell.angle = a;
    }
    const e = hold.joints[S.ear]!;
    e.x = m.earX!;
    e.y = m.earY!;
    e.value = m.earV!;
    const t = hold.joints[S.gape]!;
    t.angle = hold.organ.facing;
    t.value = v;
    for (let f = 0; f < 3; f++) {
      limber(hold, f, dt);
      const a = m.turn! + ((f + 0.5) * TAU) / 3;
      const p = pointAt(hold, a, 270);
      chain(
        hold,
        S.finger + f * S.knuckles,
        S.fjoint + f * 4,
        S.knuckles,
        p.x,
        p.y,
        a + m['a' + f]!,
        m['c' + f]!,
        m['s' + f]!,
        FSEG,
      );
    }
  },
  tug(hold, p: Vec) {
    const m = hold.memory;
    if (!(m.tug! > 0)) return undefined;
    const dx = m.earX! - p.x;
    const dy = m.earY! - p.y;
    const d = Math.hypot(dx, dy);
    if (d > 620 || d < 1) return undefined;
    const a = m.tug! * Math.min(1, d / 60) * (1 - d / 620);
    return { x: (dx / d) * a, y: (dy / d) * a };
  },
  grip(hold, p, d) {
    if (!(hold.organ.beat > 0) || hold.organ.act !== 'inhale') return 1;
    const off = Math.abs(shortestTurn(hold.organ.facing, angleOf(p.x - hold.x, p.y - hold.y)));
    return d < 60 ? 1 : off < 0.7 ? 1.15 : off < 1.6 ? 0.8 : 0.5;
  },
  drift(_world, hold, dt) {
    const m = hold.memory;
    const organ = hold.organ;
    const pace = !hold.awake ? 0.2 : organ.stunLeft > 0 ? 0.1 : organ.phase === LAST ? 0.15 : 1;
    m.lens = mod(m.lens! + 0.2 * pace * dt, TAU);
    m.shell = mod(m.shell! - 0.09 * pace * dt, TAU);
    if (!organ.act || organ.phase !== 2) m.turn = mod(m.turn! + 0.06 * pace * dt, TAU);
    if (!hold.awake || organ.stunLeft > 0) {
      m.tug = 0;
      organ.beat = ease(organ.beat, 0, 4, dt);
      m.gape = ease(m.gape!, organ.stunLeft > 0 ? 0.9 : 0.2, 3, dt);
    }
    if (organ.phase < 2 || organ.stunLeft > 0 || !hold.awake) relax(hold, HAND, [], m.lens! * 5);
  },
  think(world, hold, dt) {
    const m = hold.memory;
    const organ = hold.organ;
    if (organ.phase >= LAST) {
      please(world, hold, dt);
      return;
    }
    const shot = SHOT[organ.phase]!;
    swelling(world, hold, dt, shot);
    feed(world, hold, dt, 5, shot, nearby(world, hold, 1.1));
    if (aiming(world, hold, dt, 1.5)) {
      m.rest = 1.1;
      m.quiet = 0.8;
    }
    if (hold.aim || m.burst! > 0) {
      m.want = 1;
      return;
    }
    const st = run(
      world,
      hold,
      dt,
      organ.act === 'prick' || organ.act === 'yank' ? hold.joints[S.ear] : hold,
    );
    if (organ.phase === 0) {
      m.gape = ease(m.gape!, 1, 2, dt);
      hold.pull = ease(hold.pull, 80, 3, dt);
      lookAndListen(world, hold, dt, st);
    } else if (organ.phase === 1) breatheAndBeat(world, hold, dt, st);
    else {
      hold.pull = ease(hold.pull, 100, 3, dt);
      organ.beat = ease(organ.beat, 0, 3, dt);
      m.want = organ.act ? 0.2 : 0.5;
      if (organ.act) {
        if (handle(world, hold, HAND, st, GRIP)) m.rest = 1.2;
      } else relax(hold, HAND, [], world.time);
    }
    if (hold.freedAt !== undefined) return;
    if (m.quiet! > 0) m.want = Math.max(m.want!, 0.7);
    if (!organ.act && organ.phase !== 1) organ.facing = turnBy(organ.facing, bearing(world, hold), 1.1 * dt);
    else if (!organ.act) organ.facing = turnBy(organ.facing, bearing(world, hold), 0.7 * dt);
    if (organ.act || (m.rest! -= dt) > 0) return;
    const list = ACTS[organ.phase]!;
    const act = list[m.step!++ % list.length]!;
    if (act === 'aim') {
      takeAim(world, hold, 1.15, 0.36, organ.phase ? 'burst' : 'single');
      return;
    }
    if (act === 'spread') {
      takeAim(world, hold, 1.25, 0.38, 'spread');
      return;
    }
    if (act === 'cells') {
      swell(world, hold, 3, nearby(world, hold, 1.1));
      m.rest = 1.4;
      m.quiet = 1.5;
      return;
    }
    if (act === 'prick') {
      const loud =
        world.time - world.noise.at < 3 && Math.hypot(world.noise.x - hold.x, world.noise.y - hold.y) < 900;
      const p = loud
        ? world.noise
        : pointAt(hold, bearing(world, hold) + (hold.random() < 0.5 ? -0.8 : 0.8), 420);
      m.earX = p.x;
      m.earY = p.y;
      begin(world, hold, 'prick', 0.6, { x: p.x, y: p.y });
      return;
    }
    if (organ.phase === 2) {
      if (!reachFor(world, hold, HAND, act, GRIP)) reachFor(world, hold, HAND, 'fist', GRIP);
      return;
    }
    begin(world, hold, act, act === 'inhale' ? 1 : act === 'skip' ? 0.7 : 0.85);
  },
  soothed: (hold) => hold.organ.phase === LAST, // given back its own green crystal, it lets go
  needs: (i) => (i >= S.finger && i < S.chamber && (i - S.finger) % S.knuckles ? i - 1 : undefined),
  broke(world, hold, i) {
    if (i < S.finger || i >= S.chamber) return;
    for (let k = i + 1; (k - S.finger) % S.knuckles; k++)
      if (hold.cells[k]!.hp > 0) {
        const cell = hold.cells[k]!;
        cell.hp = 0;
        cell.changedAt = world.time;
        cell.charge = 0;
      }
    if (hold.memory.grip) finish(hold, 0.6);
  },
  /** Each act it lets go of something, for good. */
  phase(world, hold, phase) {
    for (let k = 1; k <= phase; k++)
      for (const [from, to] of LET_GO[k]!)
        for (let i = from; i < to; i++) if (hold.cells[i]!.changedAt !== Infinity) shedCell(world, hold, i);
    if (phase === LAST) {
      hold.memory.last = 0;
      hold.memory.offer = 0;
      hold.organ.stunLeft = 0;
      for (const shot of world.shots) if (!shot.fromPlayer && shot.firedBy === hold.id) shot.life = 0;
    }
  },
  cancel(_world, hold) {
    hold.memory.tug = 0;
    hold.memory.earV = 0;
  },
};
