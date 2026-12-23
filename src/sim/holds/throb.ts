// OWNER: Anatomist. The heart. Everything it does, it does on the beat, and you can see the beat coming down the tubes.
import { TAU, mod } from '../../types.ts';
import type { Hold, Power, World } from '../../types.ts';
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
import type { Kind } from './common.ts';
export const CHAMBERS = 5;
export const ORBIT = 206;
const VALVES = 8;
const BIG: Power[] = ['push', 'burst', 'split', 'bore', 'push'];
export const chamberAt = (h: Hold, i: number): number => mod(h.memory.turn! + (i * TAU) / CHAMBERS, TAU);
export const alive = (h: Hold, i: number): boolean => h.cells[i * 3]!.hp > 0;
/** `beat` seconds a beat, `ring` how fast its rings run, `skip` how long the missed beat stays open. */
const MOODS = [
  { beat: 1.6, ring: 200, skip: 2.3, shot: 205, turn: 0.13 },
  { beat: 1.32, ring: 240, skip: 2.1, shot: 215, turn: -0.17 },
  { beat: 1.15, ring: 262, skip: 1.9, shot: 225, turn: 0.22 },
] as const;
const count = (h: Hold): number => {
  let n = 0;
  for (let i = 0; i < CHAMBERS; i++) if (alive(h, i)) n++;
  return n;
};
/** A living chamber cuts the ring as it passes. A popped one never sent its share, so there the gap is wide. */
function pulse(w: World, h: Hold, speed: number, turned: boolean): void {
  const gaps: { angle: number; halfAngle: number }[] = [];
  for (let i = 0; i < CHAMBERS; i++)
    if (!alive(h, i) || turned)
      gaps.push({
        angle: mod(chamberAt(h, i) + (turned ? Math.PI / CHAMBERS : 0), TAU),
        halfAngle: turned ? 0.27 : 0.42,
      });
  sendRing(w, h, h, speed, 520, gaps, 130);
}
export const throb: Kind = {
  hp: 8,
  organ: 58,
  reach: 700,
  phases: [5, 2],
  mend: [16, 13, 11],
  words: { wake: 'keep', phases: ['stay', 'no'], free: 'rest', idle: ['keep', 'keep'] },
  build(h) {
    h.memory.turn = 0.3;
    h.memory.n = 0;
    h.memory.missed = 0;
    h.memory.valve = 0;
    for (let i = 0; i < CHAMBERS; i++) {
      h.cells.push(
        makeGemCell(h, i, 0, 36, 2, BIG[i]),
        makeGemCell(h, i, 1, 21, 2, i % 2 ? 'mend' : undefined),
        makeGemCell(h, i, 2, 21, 2, i % 2 ? undefined : 'push'),
      );
      h.joints.push(makeJoint(h, ORBIT));
    }
    for (let i = 0; i < VALVES; i++)
      h.cells.push(
        makeArcCell(h, CHAMBERS, i, 104, 24, (Math.PI / VALVES) * 0.5, 2, i % 4 === 0 ? 'mend' : undefined),
      );
  },
  pose(h) {
    for (let i = 0; i < CHAMBERS; i++) {
      const a = chamberAt(h, i);
      const j = h.joints[i]!;
      const r = ORBIT + 8 * j.value;
      j.x = h.x + Math.sin(a) * r;
      j.y = h.y - Math.cos(a) * r;
      j.angle = a;
      j.r = r;
      for (let k = 0; k < 3; k++) {
        const c = h.cells[i * 3 + k]!;
        const b = a + (k === 0 ? 0 : k === 1 ? -0.27 : 0.27);
        const q = k ? r - 6 : r;
        c.x = h.x + Math.sin(b) * q;
        c.y = h.y - Math.cos(b) * q;
        c.angle = mod(b, TAU);
      }
    }
    for (let i = 0; i < VALVES; i++)
      h.cells[CHAMBERS * 3 + i]!.angle = mod(h.memory.valve! + (i * TAU) / VALVES, TAU);
  },
  drift(_w, h, dt) {
    const m = h.memory;
    const o = h.organ;
    const q = MOODS[Math.min(2, o.phase)]!;
    const pace = !h.awake ? 0.25 : o.stunLeft > 0 ? 0.1 : 1;
    m.turn = mod(m.turn! + q.turn * pace * dt, TAU);
    m.valve = mod(m.valve! - q.turn * 2.2 * pace * dt, TAU);
    // The beat runs out along the tubes one after another, so you see it coming.
    const w0 = o.act === 'draw' || o.act === 'pulse' ? o.windUp || (m.going ? 1 - m.t! * 3 : 0) : 0;
    for (let i = 0; i < CHAMBERS; i++) {
      const v = Math.max(0, Math.min(1, w0 * 1.8 - i * 0.2));
      h.joints[i]!.value = ease(h.joints[i]!.value, alive(h, i) ? v : 0, 14, dt);
    }
    if (!h.awake || o.stunLeft > 0)
      o.beat = ease(o.beat, h.awake ? 0 : Math.sin((m.doze = (m.doze ?? 0) + dt * 1.2)) * 0.15, 4, dt);
  },
  think(w, h, dt) {
    const m = h.memory;
    const o = h.organ;
    const q = MOODS[Math.min(2, o.phase)]!;
    const st = run(w, h, dt);
    swelling(w, h, dt, q.shot);
    o.facing = turnBy(o.facing, bearing(w, h), dt);
    feed(w, h, dt, 5, q.shot, near(h, bearing(w, h), 1.2));
    let beat = 0;
    let pull = 60;
    m.want = 0.1;
    const up = q.beat * 0.58;
    if (!o.act) {
      if ((m.rest! -= dt) <= 0) {
        m.n!++;
        const skip = m.missed! > 0 || m.n! > Math.max(2, count(h) - (o.phase ? 2 : 1));
        m.missed = 0;
        if (skip) {
          m.n = 0;
          begin(w, h, 'skip', 0.6);
        } else begin(w, h, m.n! % 2 ? 'draw' : 'pulse', up);
      }
    } else if (o.act === 'draw') {
      if (st === 'winding') beat = o.windUp * 0.5;
      else {
        beat = 1;
        pull = 470;
        if (st === 'go') swell(w, h, o.phase > 0 ? 3 : 2, near(h, bearing(w, h), 1));
        if (m.t! > q.beat * 0.42) finish(h, 0.02);
      }
    } else if (o.act === 'pulse' || o.act === 'race') {
      if (st === 'winding') beat = -o.windUp * 0.5;
      else {
        beat = -1;
        pull = -420;
        if (st === 'go') pulse(w, h, q.ring, o.act === 'race');
        if (m.t! > q.beat * 0.42) {
          const twice = o.phase > 1 && o.act === 'pulse';
          finish(h, 0.02);
          if (twice) begin(w, h, 'race', 0.5);
        }
      }
    } else if (o.act === 'skip') {
      m.want = 1;
      pull = 0;
      if (st === 'go' && h.random() < 0.5) say(w, h, 'no');
      if (st === 'going' && m.t! > q.skip) finish(h, 0.2);
    }
    o.beat = ease(o.beat, beat, 13, dt);
    h.pull = ease(h.pull, pull, 12, dt);
  },
  needs: (i) => (i < CHAMBERS * 3 && i % 3 ? i - (i % 3) : undefined),
  broke(w, h, i) {
    const c = h.cells[i]!;
    if (c.group >= CHAMBERS || c.index) return;
    for (const k of [1, 2]) fall(w, h, i + k);
    h.memory.missed = 1;
  }, // it misses its next beat
  phase(_w, h) {
    h.memory.n = 0;
  },
};
