// OWNER: Anatomist. The ear. It cannot see you. It can hear everything you do.
import { TAU, angleOf, pointAt, mod, shortestTurn } from '../../types.ts';
import type { Hold, Power, World } from '../../types.ts';
import { HOLDS } from '../places.ts';
import {
  makeArcCell,
  bearing,
  begin,
  ease,
  feed,
  finish,
  glass,
  makeJoint,
  near,
  range,
  run,
  say,
  sendRing,
  swell,
  swelling,
  turnBy,
} from './common.ts';
import type { Kind } from './common.ts';
/** The rail that winds in, as the Guide laid it: it starts at the bottom and ends beside the drum. */
export const SPIRAL = HOLDS.find((h) => h.kind === 'listener')?.spiral ?? {
  r: 330,
  inner: 118,
  turns: 1.5,
  from: Math.PI,
};
const PITCH = (SPIRAL.r - SPIRAL.inner) / SPIRAL.turns;
const WALL = { n: 20, turns: 1.12, thick: 26 };
/** Radius of the wall's middle after `t` turns: always half way between one pass of the rail and the next. */
export const wallAt = (t: number): number => SPIRAL.r - PITCH * (t + 0.5);
const POWERS: (Power | undefined)[] = [
  'push',
  undefined,
  'split',
  'mend',
  undefined,
  'burst',
  undefined,
  'push',
  'bore',
  undefined,
];
const CHARGE_WIND = 0.6;
const MOODS = [
  { turn: 5, shot: 215, prick: 0.55, cells: 2, yank: 0.75, pull: 1300, rest: 2.6 },
  { turn: 6, shot: 225, prick: 0.45, cells: 2, yank: 0.7, pull: 1500, rest: 2.1 },
  { turn: 7, shot: 235, prick: 0.4, cells: 3, yank: 0.6, pull: 1650, rest: 1.6 },
] as const;
function hear(w: World, h: Hold, x: number, y: number, st: string): void {
  const m = h.memory;
  m.earX = x;
  m.earY = y;
  if (st === 'idle') begin(w, h, 'prick', MOODS[Math.min(2, h.organ.phase)]!.prick, { x, y });
}
export const listener: Kind = {
  hp: 8,
  organ: 54,
  reach: 760,
  phases: [5, 2],
  mend: [12, 9, 7],
  words: { wake: 'hush', phases: ['who', 'closer'], free: 'listen', idle: ['hush', 'hush', 'stay'] },
  build(h) {
    for (let i = 0; i < WALL.n; i++) {
      const t = ((i + 0.5) / WALL.n) * WALL.turns;
      const c = makeArcCell(
        h,
        0,
        i,
        wallAt(t),
        WALL.thick,
        (Math.PI * WALL.turns) / WALL.n - 0.035,
        2,
        POWERS[i % POWERS.length],
      );
      c.angle = mod(SPIRAL.from + t * TAU, TAU);
      h.cells.push(c);
    }
    h.joints.push(makeJoint(h, 90));
    Object.assign(h.memory, { earX: h.x, earY: h.y + 330, sure: 0, heard: -9, tug: 0, hush: 0 });
  },
  pose(h) {
    const j = h.joints[0]!;
    const m = h.memory;
    j.x = m.earX!;
    j.y = m.earY!;
    j.value = m.sure!;
    j.angle = h.organ.facing;
  }, // a shell does not move; what moves is what it is listening to
  drift(_w, h, dt) {
    const m = h.memory;
    if (!h.awake || h.organ.stunLeft > 0) {
      m.sure = ease(m.sure!, 0, 2, dt);
      m.tug = 0;
    }
  },
  tug(h, p) {
    const m = h.memory;
    if (!(m.tug! > 0)) return undefined;
    const dx = m.earX! - p.x;
    const dy = m.earY! - p.y;
    const d = Math.hypot(dx, dy);
    if (d > 620 || d < 1) return undefined;
    const a = m.tug! * Math.min(1, d / 60) * (1 - d / 620);
    return { x: (dx / d) * a, y: (dy / d) * a };
  },
  cancel(_w, h) {
    h.memory.tug = 0;
    h.memory.sure = 0;
  },
  think(w, h, dt) {
    const m = h.memory;
    const o = h.organ;
    const q = MOODS[Math.min(2, o.phase)]!;
    h.pull = ease(h.pull, 40, 3, dt);
    swelling(w, h, dt, q.shot);
    const inside = range(w, h) < 235;
    m.hush = w.time - w.noise.at < 1.2 ? 0 : m.hush! + dt;
    const to = angleOf(m.earX! - h.x, m.earY! - h.y);
    o.facing = turnBy(o.facing, to, q.turn * dt);
    const deaf = m.sure! > 0.3 && Math.abs(shortestTurn(to, bearing(w, h))) > 0.75;
    // Shut while it hears you. Open while it listens somewhere else, and while you are close and it has no idea.
    m.want = o.act === 'yank' ? 1 : deaf ? 0.9 : inside && m.hush! > 1.1 ? 0.85 : m.sure! < 0.2 ? 0.5 : 0.18;
    feed(w, h, dt, 3.2, q.shot, near(h, bearing(w, h), 1.1));
    const p = h.joints[0]!;
    const st = run(w, h, dt, p);
    if (
      w.noise.at > m.heard! &&
      w.noise.loud > 0.12 &&
      Math.hypot(w.noise.x - h.x, w.noise.y - h.y) < 900 &&
      (st === 'idle' || o.act === 'prick')
    ) {
      m.heard = w.time;
      hear(w, h, w.noise.x, w.noise.y, st);
      if (h.random() < 0.3) say(w, h, 'hush');
    }
    if (o.act === 'prick') {
      m.sure = ease(m.sure!, 1, 7, dt);
      if (st === 'go') {
        begin(w, h, 'answer', CHARGE_WIND);
        swell(w, h, q.cells, near(h, to, 0.9));
      }
      return;
    }
    if (o.act === 'answer') {
      if (st === 'go') {
        if (o.phase > 0)
          for (const k of o.phase > 1 ? [-0.24, 0, 0.24] : [-0.13, 0.13]) glass(w, h, to + k, undefined, 330);
        begin(w, h, 'yank', q.yank, p);
      }
      return;
    }
    if (o.act === 'yank') {
      if (st === 'going') {
        m.tug = q.pull * Math.sin(Math.min(1, m.t! / 0.9) * Math.PI);
        if (m.t! > 0.9) {
          m.tug = 0;
          m.heard = w.noise.at;
          finish(h, q.rest);
        }
      }
      return;
    }
    if (o.act === 'shriek') {
      if (st === 'winding') m.want = 1;
      if (st === 'go') {
        const a = bearing(w, h) + 0.5;
        sendRing(
          w,
          h,
          h,
          215,
          440,
          [0, 1, 2, 3].map((k) => ({ angle: a + (k * TAU) / 4, halfAngle: 0.3 })),
          80,
        );
      }
      if (st === 'going' && m.t! > 0.5) finish(h, 2);
      return;
    }
    m.sure = ease(m.sure!, 0, 0.7, dt);
    if ((m.rest! -= dt) > 0) return;
    m.step!++;
    if (o.phase > 1 && m.step! % 3 === 0) {
      begin(w, h, 'shriek', 1.1);
      return;
    }
    // Left in peace it imagines things: it strains after some place near you, never quite at you.
    const a = bearing(w, h) + (h.random() < 0.5 ? -1 : 1) * (0.7 + h.random() * 0.7);
    const g = pointAt(h, a, 340);
    hear(w, h, g.x, g.y, 'idle');
  },
  shut(_w, h) {
    h.memory.rest = Math.min(h.memory.rest!, 0.6);
  },
};
