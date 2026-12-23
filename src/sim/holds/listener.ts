// The ear. It cannot see you. It can hear everything you do.
import { TAU, angleOf, pointAt, mod, shortestTurn } from '../../math/index.ts';
import type { Hold, Power, World } from '../../model/index.ts';
import { HOLD_SPECS } from '../layout/index.ts';
import type { HoldBehaviour } from './common.ts';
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
/** The rail that winds in, as the Guide laid it: it starts at the bottom and ends beside the drum. */
export const SPIRAL = HOLD_SPECS.find((spec) => spec.kind === 'listener')?.spiral ?? {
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
function hear(world: World, hold: Hold, x: number, y: number, st: string): void {
  const m = hold.memory;
  m.earX = x;
  m.earY = y;
  if (st === 'idle') begin(world, hold, 'prick', MOODS[Math.min(2, hold.organ.phase)]!.prick, { x, y });
}
export const listener: HoldBehaviour = {
  hp: 8,
  organ: 54,
  reach: 760,
  phases: [5, 2],
  mend: [12, 9, 7],
  words: { wake: 'hush', phases: ['who', 'closer'], free: 'listen', idle: ['hush', 'hush', 'stay'] },
  build(hold) {
    for (let i = 0; i < WALL.n; i++) {
      const t = ((i + 0.5) / WALL.n) * WALL.turns;
      const cell = makeArcCell(
        hold,
        0,
        i,
        wallAt(t),
        WALL.thick,
        (Math.PI * WALL.turns) / WALL.n - 0.035,
        2,
        POWERS[i % POWERS.length],
      );
      cell.angle = mod(SPIRAL.from + t * TAU, TAU);
      hold.cells.push(cell);
    }
    hold.joints.push(makeJoint(hold, 90));
    Object.assign(hold.memory, { earX: hold.x, earY: hold.y + 330, sure: 0, heard: -9, tug: 0, hush: 0 });
  },
  pose(hold) {
    const joint = hold.joints[0]!;
    const m = hold.memory;
    joint.x = m.earX!;
    joint.y = m.earY!;
    joint.value = m.sure!;
    joint.angle = hold.organ.facing;
  }, // a shell does not move; what moves is what it is listening to
  drift(_world, hold, dt) {
    const m = hold.memory;
    if (!hold.awake || hold.organ.stunLeft > 0) {
      m.sure = ease(m.sure!, 0, 2, dt);
      m.tug = 0;
    }
  },
  tug(hold, p) {
    const m = hold.memory;
    if (!(m.tug! > 0)) return undefined;
    const dx = m.earX! - p.x;
    const dy = m.earY! - p.y;
    const d = Math.hypot(dx, dy);
    if (d > 620 || d < 1) return undefined;
    const a = m.tug! * Math.min(1, d / 60) * (1 - d / 620);
    return { x: (dx / d) * a, y: (dy / d) * a };
  },
  cancel(_world, hold) {
    hold.memory.tug = 0;
    hold.memory.sure = 0;
  },
  think(world, hold, dt) {
    const m = hold.memory;
    const organ = hold.organ;
    const q = MOODS[Math.min(2, organ.phase)]!;
    hold.pull = ease(hold.pull, 40, 3, dt);
    swelling(world, hold, dt, q.shot);
    const inside = range(world, hold) < 235;
    m.hush = world.time - world.noise.at < 1.2 ? 0 : m.hush! + dt;
    const to = angleOf(m.earX! - hold.x, m.earY! - hold.y);
    organ.facing = turnBy(organ.facing, to, q.turn * dt);
    const deaf = m.sure! > 0.3 && Math.abs(shortestTurn(to, bearing(world, hold))) > 0.75;
    // Shut while it hears you. Open while it listens somewhere else, and while you are close and it has no idea.
    m.want =
      organ.act === 'yank' ? 1 : deaf ? 0.9 : inside && m.hush! > 1.1 ? 0.85 : m.sure! < 0.2 ? 0.5 : 0.18;
    feed(world, hold, dt, 3.2, q.shot, near(hold, bearing(world, hold), 1.1));
    const joint = hold.joints[0]!;
    const st = run(world, hold, dt, joint);
    if (
      world.noise.at > m.heard! &&
      world.noise.loud > 0.12 &&
      Math.hypot(world.noise.x - hold.x, world.noise.y - hold.y) < 900 &&
      (st === 'idle' || organ.act === 'prick')
    ) {
      m.heard = world.time;
      hear(world, hold, world.noise.x, world.noise.y, st);
      if (hold.random() < 0.3) say(world, hold, 'hush');
    }
    if (organ.act === 'prick') {
      m.sure = ease(m.sure!, 1, 7, dt);
      if (st === 'go') {
        begin(world, hold, 'answer', CHARGE_WIND);
        swell(world, hold, q.cells, near(hold, to, 0.9));
      }
      return;
    }
    if (organ.act === 'answer') {
      if (st === 'go') {
        if (organ.phase > 0)
          for (const k of organ.phase > 1 ? [-0.24, 0, 0.24] : [-0.13, 0.13])
            glass(world, hold, to + k, undefined, 330);
        begin(world, hold, 'yank', q.yank, joint);
      }
      return;
    }
    if (organ.act === 'yank') {
      if (st === 'going') {
        m.tug = q.pull * Math.sin(Math.min(1, m.t! / 0.9) * Math.PI);
        if (m.t! > 0.9) {
          m.tug = 0;
          m.heard = world.noise.at;
          finish(hold, q.rest);
        }
      }
      return;
    }
    if (organ.act === 'shriek') {
      if (st === 'winding') m.want = 1;
      if (st === 'go') {
        const a = bearing(world, hold) + 0.5;
        sendRing(
          world,
          hold,
          hold,
          215,
          440,
          [0, 1, 2, 3].map((k) => ({ angle: a + (k * TAU) / 4, halfAngle: 0.3 })),
          80,
        );
      }
      if (st === 'going' && m.t! > 0.5) finish(hold, 2);
      return;
    }
    m.sure = ease(m.sure!, 0, 0.7, dt);
    if ((m.rest! -= dt) > 0) return;
    m.step!++;
    if (organ.phase > 1 && m.step! % 3 === 0) {
      begin(world, hold, 'shriek', 1.1);
      return;
    }
    // Left in peace it imagines things: it strains after some place near you, never quite at you.
    const a = bearing(world, hold) + (hold.random() < 0.5 ? -1 : 1) * (0.7 + hold.random() * 0.7);
    const g = pointAt(hold, a, 340);
    hear(world, hold, g.x, g.y, 'idle');
  },
  shut(_world, hold) {
    hold.memory.rest = Math.min(hold.memory.rest!, 0.6);
  },
};
