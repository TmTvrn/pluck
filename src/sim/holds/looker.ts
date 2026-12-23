// OWNER: Anatomist. The eye. The gentle first lesson: it looks, what it looks at fires, you throw it back.
import { TAU, mod } from '../../types.ts';
import type { Hold, Power } from '../../types.ts';
import { aiming, makeArcCell, bearing, feed, near, swell, swelling, takeAim, turnBy } from './common.ts';
import type { Kind } from './common.ts';
const RINGS: readonly { r: number; n: number; speed: number; powers: readonly (Power | undefined)[] }[] = [
  { r: 118, n: 10, speed: 0.2, powers: ['push', undefined, 'mend', undefined, 'bore'] },
  {
    r: 168,
    n: 14,
    speed: -0.14,
    powers: ['push', undefined, 'split', undefined, 'push', undefined, 'burst'],
  },
];
export const ringPose = (h: Hold, from: number, n: number, angle: number): void => {
  for (let i = 0; i < n; i++) h.cells[from + i]!.angle = mod(angle + (i * TAU) / n, TAU);
};
/** `phrase`: a digit is that many cells at once, o b w one, two in line, or three spread of black glass, . a rest. */
interface Mood {
  phrase: string;
  beat: number;
  shot: number;
  gaze: number;
  aim: number;
  /** Lid at rest. */ lid: number;
  hide?: boolean;
  /** Seconds between the rings turning about. */ turn: number;
}
const MOODS: readonly Mood[] = [
  { phrase: '1112', beat: 1.3, shot: 200, gaze: 1.1, aim: 1.2, lid: 0.85, turn: 0 },
  { phrase: '1o2.12', beat: 1.2, shot: 210, gaze: 1.3, aim: 1.15, lid: 0.8, turn: 8 },
  { phrase: 'b1.w2.', beat: 1.1, shot: 215, gaze: 1.5, aim: 1.2, lid: 0.12, hide: true, turn: 6 },
];
const w0 = (h: Hold): number => {
  h.memory.idleA = (h.memory.idleA ?? 0) + 0.004;
  return h.memory.idleA;
};
export const looker: Kind = {
  hp: 5,
  organ: 62,
  reach: 640,
  phases: [3, 1],
  mend: [0, 18, 14],
  words: { wake: 'look', phases: ['closer', 'stay'], free: 'oh', idle: ['look', 'stay'] },
  build(h) {
    h.memory.a0 = 0;
    h.memory.a1 = 0;
    h.memory.dir = 1;
    h.memory.way = 1;
    h.memory.flip = 8;
    h.memory.blink = 3;
    RINGS.forEach((q, g) => {
      for (let i = 0; i < q.n; i++)
        h.cells.push(makeArcCell(h, g, i, q.r, 34, Math.PI / q.n - 0.03, 2, q.powers[i % q.powers.length]));
    });
  },
  pose(h) {
    ringPose(h, 0, 10, h.memory.a0!);
    ringPose(h, 10, 14, h.memory.a1!);
  },
  drift(_w, h, dt) {
    const m = h.memory;
    const pace = (h.awake ? 1 + h.organ.phase * 0.18 : 0.35) * (h.organ.stunLeft > 0 ? 0.1 : 1);
    m.dir! += (m.way! - m.dir!) * Math.min(1, dt * 3);
    m.a0 = mod(m.a0! + RINGS[0]!.speed * m.dir! * pace * dt, TAU);
    m.a1 = mod(m.a1! + RINGS[1]!.speed * m.dir! * pace * dt, TAU);
    if (!h.awake) h.organ.facing = mod(h.organ.facing + Math.sin(w0(h)) * 0.2 * dt, TAU);
  },
  think(w, h, dt) {
    const m = h.memory;
    const o = h.organ;
    const q = MOODS[Math.min(2, o.phase)]!;
    h.pull = 70;
    swelling(w, h, dt, q.shot);
    if (!h.aim && !m.burst) o.facing = turnBy(o.facing, bearing(w, h), q.gaze * dt);
    // The lid: wide while it does something, a blink now and then, and in its last mood shut unless it means it.
    m.blink! -= dt;
    if (m.blink! < 0) m.blink = 2.5 + h.random() * 3;
    const busy = o.windUp > 0 || m.burst! > 0 || m.quiet! > 0;
    m.want = busy ? 1 : q.lid * (m.blink! < 0.13 && !q.hide ? 0 : 1);
    feed(w, h, dt, 5, q.shot, near(h, o.facing, 1));
    if (aiming(w, h, dt, q.gaze * 1.35)) {
      m.quiet = 0.9;
      m.rest = q.beat;
    }
    if (h.aim || m.burst! > 0) return;
    if (q.turn && (m.flip! -= dt) <= 0) {
      m.flip = q.turn;
      m.way = -m.way!;
    }
    if ((m.rest! -= dt) > 0) return;
    const mark = q.phrase[m.step! % q.phrase.length]!;
    m.step!++;
    m.rest = q.beat;
    if (mark === 'o' || mark === 'b' || mark === 'w')
      takeAim(w, h, q.aim, 0.36, mark === 'o' ? 'single' : mark === 'b' ? 'burst' : 'spread');
    else if (mark !== '.') {
      const n = Number(mark);
      if (n > 1) {
        w.events.push({ type: 'act', holdId: h.id, act: 'glare', x: h.x, y: h.y });
        m.quiet = 1.2;
      }
      if (!swell(w, h, n, near(h, o.facing, 0.55 + n * 0.15))) {
        m.rest = 0.08;
        m.step!--;
      }
    }
  },
  shut(_w, h) {
    if (!h.aim) {
      h.memory.rest = Math.min(h.memory.rest!, 0.35);
      const p = MOODS[Math.min(2, h.organ.phase)]!.phrase;
      for (let i = 0; i < p.length; i++)
        if ('obw'.includes(p[(h.memory.step! + i) % p.length]!)) {
          h.memory.step! += i;
          break;
        }
    }
  }, // knock, and it looks sooner
};
