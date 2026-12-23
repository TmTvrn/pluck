// The heart. Everything it does, it does on the beat, and you can see the beat coming down the tubes.
import { TAU, mod } from '../../math/index.ts';
import type { Hold, Power, World } from '../../model/index.ts';
import type { HoldBehaviour } from './common.ts';
import {
  makeArcCell,
  bearing,
  begin,
  ease,
  feed,
  finish,
  makeGemCell,
  makeJoint,
  near,
  run,
  say,
  sendRing,
  fall,
  swell,
  swelling,
  turnBy,
} from './common.ts';
export const CHAMBERS = 5;
export const ORBIT = 206;
const VALVES = 8;
const BIG: Power[] = ['push', 'burst', 'split', 'bore', 'push'];
export const chamberAt = (hold: Hold, i: number): number =>
  mod(hold.memory.turn! + (i * TAU) / CHAMBERS, TAU);
export const alive = (hold: Hold, i: number): boolean => hold.cells[i * 3]!.hp > 0;
/** `beat` seconds a beat, `ring` how fast its rings run, `skip` how long the missed beat stays open. */
const MOODS = [
  { beat: 1.6, ring: 200, skip: 2.3, shot: 205, turn: 0.13 },
  { beat: 1.32, ring: 240, skip: 2.1, shot: 215, turn: -0.17 },
  { beat: 1.15, ring: 262, skip: 1.9, shot: 225, turn: 0.22 },
] as const;
const count = (hold: Hold): number => {
  let n = 0;
  for (let i = 0; i < CHAMBERS; i++) if (alive(hold, i)) n++;
  return n;
};
/** A living chamber cuts the ring as it passes. A popped one never sent its share, so there the gap is wide. */
function pulse(world: World, hold: Hold, speed: number, turned: boolean): void {
  const gaps: { angle: number; halfAngle: number }[] = [];
  for (let i = 0; i < CHAMBERS; i++)
    if (!alive(hold, i) || turned)
      gaps.push({
        angle: mod(chamberAt(hold, i) + (turned ? Math.PI / CHAMBERS : 0), TAU),
        halfAngle: turned ? 0.27 : 0.42,
      });
  sendRing(world, hold, hold, speed, 520, gaps, 130);
}
export const throb: HoldBehaviour = {
  hp: 8,
  organ: 58,
  reach: 700,
  phases: [5, 2],
  mend: [16, 13, 11],
  words: { wake: 'keep', phases: ['stay', 'no'], free: 'rest', idle: ['keep', 'keep'] },
  build(hold) {
    hold.memory.turn = 0.3;
    hold.memory.n = 0;
    hold.memory.missed = 0;
    hold.memory.valve = 0;
    for (let i = 0; i < CHAMBERS; i++) {
      hold.cells.push(
        makeGemCell(hold, i, 0, 36, 2, BIG[i]),
        makeGemCell(hold, i, 1, 21, 2, i % 2 ? 'mend' : undefined),
        makeGemCell(hold, i, 2, 21, 2, i % 2 ? undefined : 'push'),
      );
      hold.joints.push(makeJoint(hold, ORBIT));
    }
    for (let i = 0; i < VALVES; i++)
      hold.cells.push(
        makeArcCell(
          hold,
          CHAMBERS,
          i,
          104,
          24,
          (Math.PI / VALVES) * 0.5,
          2,
          i % 4 === 0 ? 'mend' : undefined,
        ),
      );
  },
  pose(hold) {
    for (let i = 0; i < CHAMBERS; i++) {
      const a = chamberAt(hold, i);
      const joint = hold.joints[i]!;
      const r = ORBIT + 8 * joint.value;
      joint.x = hold.x + Math.sin(a) * r;
      joint.y = hold.y - Math.cos(a) * r;
      joint.angle = a;
      joint.r = r;
      for (let k = 0; k < 3; k++) {
        const cell = hold.cells[i * 3 + k]!;
        const b = a + (k === 0 ? 0 : k === 1 ? -0.27 : 0.27);
        const q = k ? r - 6 : r;
        cell.x = hold.x + Math.sin(b) * q;
        cell.y = hold.y - Math.cos(b) * q;
        cell.angle = mod(b, TAU);
      }
    }
    for (let i = 0; i < VALVES; i++)
      hold.cells[CHAMBERS * 3 + i]!.angle = mod(hold.memory.valve! + (i * TAU) / VALVES, TAU);
  },
  drift(_world, hold, dt) {
    const m = hold.memory;
    const organ = hold.organ;
    const q = MOODS[Math.min(2, organ.phase)]!;
    const pace = !hold.awake ? 0.25 : organ.stunLeft > 0 ? 0.1 : 1;
    m.turn = mod(m.turn! + q.turn * pace * dt, TAU);
    m.valve = mod(m.valve! - q.turn * 2.2 * pace * dt, TAU);
    // The beat runs out along the tubes one after another, so you see it coming.
    const w0 =
      organ.act === 'draw' || organ.act === 'pulse' ? organ.windUp || (m.going ? 1 - m.t! * 3 : 0) : 0;
    for (let i = 0; i < CHAMBERS; i++) {
      const v = Math.max(0, Math.min(1, w0 * 1.8 - i * 0.2));
      hold.joints[i]!.value = ease(hold.joints[i]!.value, alive(hold, i) ? v : 0, 14, dt);
    }
    if (!hold.awake || organ.stunLeft > 0)
      organ.beat = ease(
        organ.beat,
        hold.awake ? 0 : Math.sin((m.doze = (m.doze ?? 0) + dt * 1.2)) * 0.15,
        4,
        dt,
      );
  },
  think(world, hold, dt) {
    const m = hold.memory;
    const organ = hold.organ;
    const q = MOODS[Math.min(2, organ.phase)]!;
    const st = run(world, hold, dt);
    swelling(world, hold, dt, q.shot);
    organ.facing = turnBy(organ.facing, bearing(world, hold), dt);
    feed(world, hold, dt, 5, q.shot, near(hold, bearing(world, hold), 1.2));
    let beat = 0;
    let pull = 60;
    m.want = 0.1;
    const up = q.beat * 0.58;
    if (!organ.act) {
      if ((m.rest! -= dt) <= 0) {
        m.n!++;
        const skip = m.missed! > 0 || m.n! > Math.max(2, count(hold) - (organ.phase ? 2 : 1));
        m.missed = 0;
        if (skip) {
          m.n = 0;
          begin(world, hold, 'skip', 0.6);
        } else begin(world, hold, m.n! % 2 ? 'draw' : 'pulse', up);
      }
    } else if (organ.act === 'draw') {
      if (st === 'winding') beat = organ.windUp * 0.5;
      else {
        beat = 1;
        pull = 470;
        if (st === 'go') swell(world, hold, organ.phase > 0 ? 3 : 2, near(hold, bearing(world, hold), 1));
        if (m.t! > q.beat * 0.42) finish(hold, 0.02);
      }
    } else if (organ.act === 'pulse' || organ.act === 'race') {
      if (st === 'winding') beat = -organ.windUp * 0.5;
      else {
        beat = -1;
        pull = -420;
        if (st === 'go') pulse(world, hold, q.ring, organ.act === 'race');
        if (m.t! > q.beat * 0.42) {
          const twice = organ.phase > 1 && organ.act === 'pulse';
          finish(hold, 0.02);
          if (twice) begin(world, hold, 'race', 0.5);
        }
      }
    } else if (organ.act === 'skip') {
      m.want = 1;
      pull = 0;
      if (st === 'go' && hold.random() < 0.5) say(world, hold, 'no');
      if (st === 'going' && m.t! > q.skip) finish(hold, 0.2);
    }
    organ.beat = ease(organ.beat, beat, 13, dt);
    hold.pull = ease(hold.pull, pull, 12, dt);
  },
  needs: (i) => (i < CHAMBERS * 3 && i % 3 ? i - (i % 3) : undefined),
  broke(world, hold, i) {
    const cell = hold.cells[i]!;
    if (cell.group >= CHAMBERS || cell.index) return;
    for (const k of [1, 2]) fall(world, hold, i + k);
    hold.memory.missed = 1;
  }, // it misses its next beat
  phase(_world, hold) {
    hold.memory.n = 0;
  },
};
