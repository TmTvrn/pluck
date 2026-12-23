// OWNER: Anatomist. The whole of it. Everything it ever took hold of you with, and then less and less.
import { TAU, angleOf, pointAt, mod, shortestTurn } from '../../types.ts';
import type { Hold, Power, Vec, World } from '../../types.ts';
import { grabTimeLeft, strikeTop } from '../top.ts';
import {
  HARM,
  aiming,
  makeArcCell,
  bearing,
  begin,
  carry,
  ease,
  feed,
  finish,
  fling,
  free,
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
import type { Kind } from './common.ts';
import { chain, handle, limber, reachFor, relax, want } from './clutch.ts';
import type { Grip, Hand } from './clutch.ts';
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
  facing: (h, f) => h.memory.turn! + ((f + 0.5) * TAU) / 3,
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
const nearby = (w: World, h: Hold, wide: number) => near(h, bearing(w, h), wide);
function lookAndListen(w: World, h: Hold, dt: number, st: string): void {
  const m = h.memory;
  const o = h.organ;
  const ear = h.joints[S.ear]!;
  const to = angleOf(m.earX! - h.x, m.earY! - h.y);
  m.want = 0.22;
  if (o.act === 'prick') {
    m.earV = ease(m.earV!, 1, 6, dt);
    o.facing = turnBy(o.facing, to, 4 * dt);
    if (st === 'go') {
      begin(w, h, 'yank', 0.95, ear);
      swell(w, h, 2, near(h, to, 0.9));
    }
    return;
  }
  if (o.act === 'yank') {
    o.facing = turnBy(o.facing, to, 4 * dt);
    m.want = 1;
    if (st === 'going') {
      m.tug = 1500 * Math.sin(Math.min(1, m.t! / 0.9) * Math.PI);
      if (m.t! > 0.9) {
        m.tug = 0;
        finish(h, 1.3);
      }
    }
    return;
  }
  m.earV = ease(m.earV!, 0, 1.5, dt);
}
function breatheAndBeat(w: World, h: Hold, dt: number, st: string): void {
  const m = h.memory;
  const o = h.organ;
  const s = w.top;
  let pull = 60;
  let beat = 0;
  let gape = 0.35;
  m.want = 0.12;
  if (o.act === 'draw') {
    if (st === 'winding') beat = o.windUp * 0.5;
    else {
      beat = 1;
      pull = 430;
      if (st === 'go') swell(w, h, 2, nearby(w, h, 1));
      if (m.t! > 0.7) finish(h, 0.1);
    }
  } else if (o.act === 'pulse') {
    if (st === 'winding') beat = -o.windUp * 0.5;
    else {
      beat = -1;
      pull = -380;
      if (st === 'go')
        sendRing(
          w,
          h,
          h,
          230,
          640,
          [0, 1, 2].map((i) => ({ angle: mod(m.turn! + ((i + 0.5) * TAU) / 3, TAU), halfAngle: 0.3 })),
          170,
        );
      if (m.t! > 0.7) finish(h, 0.3);
    }
  } else if (o.act === 'skip') {
    m.want = 1;
    gape = 0.9;
    pull = 0;
    if (st === 'going' && m.t! > 1.9) finish(h, 0.4);
  } else if (o.act === 'inhale') {
    gape = st === 'winding' ? 0.35 + 0.65 * o.windUp : 1;
    m.want = 1;
    o.facing = turnBy(o.facing, bearing(w, h), 0.8 * dt);
    if (st !== 'winding') {
      const k = Math.min(1, m.t! / 0.5);
      beat = k;
      pull = 560 * k;
      swallow(w, h);
      if (h.freedAt !== undefined || o.act !== 'inhale') return;
      if (s.mode !== 'held' && range(w, h) < o.r + 34 && seize(w, h, 0.9)) {
        finish(h, 0);
        begin(w, h, 'chew', 0.02);
      } else if (m.t! > 2.8) {
        finish(h, 0);
        begin(w, h, 'blow', 0.8);
      }
    }
  } else if (o.act === 'chew') {
    gape = 0.2;
    const p = pointAt(h, o.facing, o.r);
    if (!carry(w, h, p.x, p.y) || grabTimeLeft(w) <= 0) {
      finish(h, 0.8);
      if (m.grip) {
        strikeTop(w, HARM.swallow, 'still');
        fling(w, h, o.facing, 720);
      }
    }
  } else if (o.act === 'blow') {
    if (st === 'winding') {
      gape = 1 - 0.6 * o.windUp;
      m.want = 0.6;
    } else {
      if (st === 'go') {
        m.blown = 0;
        m.lane = Math.floor(h.random() * 6);
        m.walk = h.random() < 0.5 ? 1 : -1;
      }
      gape = 0.8;
      beat = -1;
      pull = -220;
      if (m.blown! < 3 && m.t! >= m.blown! * 0.55) gale(w, h, m.blown!++);
      if (m.t! > 2) finish(h, 1);
    }
  }
  m.gape = ease(m.gape!, gape, 8, dt);
  h.pull = ease(h.pull, pull, 10, dt);
  o.beat = ease(o.beat, beat, 12, dt);
  for (let i = 0; i < 3; i++)
    h.joints[i]!.value = ease(
      h.joints[i]!.value,
      h.cells[S.chamber + i]!.hp > 0 ? Math.max(0, Math.min(1, Math.abs(o.beat) * 1.6 - i * 0.25)) : 0,
      12,
      dt,
    );
}
/** The last breath. It has nothing left to hold you with, so it holds out what it has. Give it back, touch it, strike it, or only wait: all of them end it. */
function please(w: World, h: Hold, dt: number): void {
  const m = h.memory;
  const o = h.organ;
  m.last! += dt;
  m.want = 1;
  m.gape = ease(m.gape!, 1, 1, dt);
  h.pull = ease(h.pull, 55, 1, dt);
  o.beat = Math.sin(m.last! * 1.6) * 0.4 * Math.max(0.2, 1 - m.last! / HOLDING_OUT);
  o.facing = turnBy(o.facing, bearing(w, h), 0.8 * dt);
  relax(h, HAND, [], w.time);
  if (m.last! > 2.5 && (m.offer! -= dt) <= 0) {
    m.offer = 5;
    const a = bearing(w, h);
    w.events.push({ type: 'act', holdId: h.id, act: 'offer', x: h.x, y: h.y });
    lob(w, h, pointAt(h, a, o.r + 16), 'mend', w.top, 95);
    say(w, h, m.last! > 14 ? 'please' : m.last! > 8 ? 'stay' : 'no');
  }
  const s = w.top;
  if (
    (m.last! > 1.2 && s.mode !== 'down' && Math.hypot(s.x - h.x, s.y - h.y) < o.r + 34) ||
    m.last! > HOLDING_OUT
  )
    free(w, h);
}
export const still: Kind = {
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
  build(h) {
    Object.assign(h.memory, {
      lens: 0,
      shell: 0,
      gape: 0,
      turn: 0,
      earX: h.x,
      earY: h.y,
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
      tx: h.x,
      ty: h.y,
      lane: 0,
      walk: 1,
    });
    for (let i = 0; i < S.lensN; i++)
      h.cells.push(
        makeArcCell(
          h,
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
        h.cells.push(
          makeGemCell(
            h,
            1 + g,
            i,
            25,
            2,
            P(['burst', undefined, 'push', undefined, 'split', undefined, 'bore'], i + g * 2),
          ),
        );
    for (let i = 0; i < S.shellN; i++)
      h.cells.push(
        makeArcCell(
          h,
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
        h.cells.push(
          makeGemCell(
            h,
            4 + f,
            k,
            FSIZE[k]!,
            2,
            P([undefined, 'push', 'burst', undefined, 'split', 'push', undefined, 'bore', 'push'], f * 3 + k),
          ),
        );
    for (let i = 0; i < 3; i++)
      h.cells.push(makeGemCell(h, 7 + i, 0, 32, 3, P(['push', 'burst', 'split'], i)));
    for (let i = 0; i < 3; i++) h.joints.push(makeJoint(h, 296));
    h.joints.push(makeJoint(h, 90), makeJoint(h, 190));
    for (let f = 0; f < 3; f++) {
      h.joints.push(makeJoint(h, 30));
      for (let k = 0; k < 3; k++) h.joints.push(makeJoint(h, FSIZE[k]));
      Object.assign(h.memory, { ['a' + f]: 1.4, ['c' + f]: 0.22, ['s' + f]: 0.8 });
      want(h, f, 1.4, 0.22, 0.8, 4);
    }
  },
  pose(h, dt) {
    const m = h.memory;
    ringPose(h, S.lens, S.lensN, m.lens!);
    const v = m.gape!;
    const open = v * 1.05;
    for (let g = 0; g < 2; g++)
      for (let i = 0; i < S.jawN; i++) {
        const c = h.cells[S.jaw + g * S.jawN + i]!;
        const a = h.organ.facing + (g ? 1 : -1) * (open + ((i + 0.5) / S.jawN) * (Math.PI - open));
        c.x = h.x + Math.sin(a) * 188;
        c.y = h.y - Math.cos(a) * 188;
        c.angle = mod(a, TAU);
      }
    for (let i = 0; i < S.shellN; i++)
      h.cells[S.shell + i]!.angle = mod(m.shell! + ((i + 0.5) / S.shellN) * 0.86 * TAU, TAU);
    for (let i = 0; i < 3; i++) {
      const a = mod(m.turn! + (i * TAU) / 3, TAU);
      const j = h.joints[i]!;
      j.r = 292 + 8 * j.value;
      j.x = h.x + Math.sin(a) * j.r;
      j.y = h.y - Math.cos(a) * j.r;
      j.angle = a;
      const c = h.cells[S.chamber + i]!;
      c.x = j.x;
      c.y = j.y;
      c.angle = a;
    }
    const e = h.joints[S.ear]!;
    e.x = m.earX!;
    e.y = m.earY!;
    e.value = m.earV!;
    const t = h.joints[S.gape]!;
    t.angle = h.organ.facing;
    t.value = v;
    for (let f = 0; f < 3; f++) {
      limber(h, f, dt);
      const a = m.turn! + ((f + 0.5) * TAU) / 3;
      const p = pointAt(h, a, 270);
      chain(
        h,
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
  tug(h, p: Vec) {
    const m = h.memory;
    if (!(m.tug! > 0)) return undefined;
    const dx = m.earX! - p.x;
    const dy = m.earY! - p.y;
    const d = Math.hypot(dx, dy);
    if (d > 620 || d < 1) return undefined;
    const a = m.tug! * Math.min(1, d / 60) * (1 - d / 620);
    return { x: (dx / d) * a, y: (dy / d) * a };
  },
  grip(h, p, d) {
    if (!(h.organ.beat > 0) || h.organ.act !== 'inhale') return 1;
    const off = Math.abs(shortestTurn(h.organ.facing, angleOf(p.x - h.x, p.y - h.y)));
    return d < 60 ? 1 : off < 0.7 ? 1.15 : off < 1.6 ? 0.8 : 0.5;
  },
  drift(_w, h, dt) {
    const m = h.memory;
    const o = h.organ;
    const pace = !h.awake ? 0.2 : o.stunLeft > 0 ? 0.1 : o.phase === LAST ? 0.15 : 1;
    m.lens = mod(m.lens! + 0.2 * pace * dt, TAU);
    m.shell = mod(m.shell! - 0.09 * pace * dt, TAU);
    if (!o.act || o.phase !== 2) m.turn = mod(m.turn! + 0.06 * pace * dt, TAU);
    if (!h.awake || o.stunLeft > 0) {
      m.tug = 0;
      o.beat = ease(o.beat, 0, 4, dt);
      m.gape = ease(m.gape!, o.stunLeft > 0 ? 0.9 : 0.2, 3, dt);
    }
    if (o.phase < 2 || o.stunLeft > 0 || !h.awake) relax(h, HAND, [], m.lens! * 5);
  },
  think(w, h, dt) {
    const m = h.memory;
    const o = h.organ;
    if (o.phase >= LAST) {
      please(w, h, dt);
      return;
    }
    const shot = SHOT[o.phase]!;
    swelling(w, h, dt, shot);
    feed(w, h, dt, 5, shot, nearby(w, h, 1.1));
    if (aiming(w, h, dt, 1.5)) {
      m.rest = 1.1;
      m.quiet = 0.8;
    }
    if (h.aim || m.burst! > 0) {
      m.want = 1;
      return;
    }
    const st = run(w, h, dt, o.act === 'prick' || o.act === 'yank' ? h.joints[S.ear] : h);
    if (o.phase === 0) {
      m.gape = ease(m.gape!, 1, 2, dt);
      h.pull = ease(h.pull, 80, 3, dt);
      lookAndListen(w, h, dt, st);
    } else if (o.phase === 1) breatheAndBeat(w, h, dt, st);
    else {
      h.pull = ease(h.pull, 100, 3, dt);
      o.beat = ease(o.beat, 0, 3, dt);
      m.want = o.act ? 0.2 : 0.5;
      if (o.act) {
        if (handle(w, h, HAND, st, GRIP)) m.rest = 1.2;
      } else relax(h, HAND, [], w.time);
    }
    if (h.freedAt !== undefined) return;
    if (m.quiet! > 0) m.want = Math.max(m.want!, 0.7);
    if (!o.act && o.phase !== 1) o.facing = turnBy(o.facing, bearing(w, h), 1.1 * dt);
    else if (!o.act) o.facing = turnBy(o.facing, bearing(w, h), 0.7 * dt);
    if (o.act || (m.rest! -= dt) > 0) return;
    const list = ACTS[o.phase]!;
    const act = list[m.step!++ % list.length]!;
    if (act === 'aim') {
      takeAim(w, h, 1.15, 0.36, o.phase ? 'burst' : 'single');
      return;
    }
    if (act === 'spread') {
      takeAim(w, h, 1.25, 0.38, 'spread');
      return;
    }
    if (act === 'cells') {
      swell(w, h, 3, nearby(w, h, 1.1));
      m.rest = 1.4;
      m.quiet = 1.5;
      return;
    }
    if (act === 'prick') {
      const loud = w.time - w.noise.at < 3 && Math.hypot(w.noise.x - h.x, w.noise.y - h.y) < 900;
      const p = loud ? w.noise : pointAt(h, bearing(w, h) + (h.random() < 0.5 ? -0.8 : 0.8), 420);
      m.earX = p.x;
      m.earY = p.y;
      begin(w, h, 'prick', 0.6, { x: p.x, y: p.y });
      return;
    }
    if (o.phase === 2) {
      if (!reachFor(w, h, HAND, act, GRIP)) reachFor(w, h, HAND, 'fist', GRIP);
      return;
    }
    begin(w, h, act, act === 'inhale' ? 1 : act === 'skip' ? 0.7 : 0.85);
  },
  soothed: (h) => h.organ.phase === LAST, // given back its own green crystal, it lets go
  needs: (i) => (i >= S.finger && i < S.chamber && (i - S.finger) % S.knuckles ? i - 1 : undefined),
  broke(w, h, i) {
    if (i < S.finger || i >= S.chamber) return;
    for (let k = i + 1; (k - S.finger) % S.knuckles; k++)
      if (h.cells[k]!.hp > 0) {
        const c = h.cells[k]!;
        c.hp = 0;
        c.changedAt = w.time;
        c.charge = 0;
      }
    if (h.memory.grip) finish(h, 0.6);
  },
  /** Each act it lets go of something, for good. */
  phase(w, h, phase) {
    for (let k = 1; k <= phase; k++)
      for (const [from, to] of LET_GO[k]!)
        for (let i = from; i < to; i++) if (h.cells[i]!.changedAt !== Infinity) shedCell(w, h, i);
    if (phase === LAST) {
      h.memory.last = 0;
      h.memory.offer = 0;
      h.organ.stunLeft = 0;
      for (const s of w.shots) if (!s.fromPlayer && s.firedBy === h.id) s.life = 0;
    }
  },
  cancel(_w, h) {
    h.memory.tug = 0;
    h.memory.earV = 0;
  },
};
