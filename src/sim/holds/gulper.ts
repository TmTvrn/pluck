// OWNER: Anatomist. The mouth. Breathing in, it takes everything. So give it something.
import { TAU, angleOf, pointAt, mod, shortestTurn } from '../../types.ts';
import type { Hold, Power, Vec, World } from '../../types.ts';
import { grabTimeLeft, strikeTop } from '../top.ts';
import {
  HARM,
  bearing,
  begin,
  carry,
  damageOrgan,
  ease,
  feed,
  finish,
  fling,
  makeGemCell,
  makeJoint,
  near,
  pluck,
  range,
  run,
  say,
  seize,
  sendRing,
  shoot,
  stunOrgan,
  swell,
  swelling,
  turnBy,
} from './common.ts';
import type { Kind } from './common.ts';
const FANGS = 7;
const FANG_R = 162;
const MOLARS = 3;
const MOLAR_R = 112;
const POWERS: (Power | undefined)[] = ['burst', undefined, 'push', undefined, 'bore', 'mend', undefined];
export const GAPE = 1.05;
/** `inhale` how hard, `breath` how long it lasts, `waves` of the blow. */
const MOODS = [
  { inhale: 520, breath: 3.1, waves: 3, shot: 205, rest: 2.2, turn: 0.7, sway: 0 },
  { inhale: 610, breath: 3, waves: 4, shot: 215, rest: 1.8, turn: 0.9, sway: 0.5 },
  { inhale: 700, breath: 2.7, waves: 4, shot: 225, rest: 1.5, turn: 1.1, sway: 0.7 },
] as const;
/** Spat out toward something springy if there is anything in front of it. */
function aside(w: World, h: Hold): number {
  let best = h.organ.facing;
  let low = 1.1;
  for (const p of w.parts) {
    if (p.kind !== 'bumper') continue;
    const v: Vec = p;
    const d = Math.hypot(v.x - h.x, v.y - h.y);
    if (d > 900) continue;
    const a = angleOf(v.x - h.x, v.y - h.y);
    const off = Math.abs(shortestTurn(h.organ.facing, a));
    if (off < low) {
      low = off;
      best = a;
    }
  }
  return best;
}
const SLOTS = 6;
const SPAN = 1.7;
const GALE = 290;
const WAVE = 0.5;
/** Anything small that reaches the open throat goes down. What it was decides how that feels. */
export function swallow(w: World, h: Hold): void {
  const m = h.memory;
  const o = h.organ;
  for (const s of w.shots) {
    if (s.ring || s.life <= 0 || s.age >= s.life || (!s.fromPlayer && s.age < 0.7)) continue;
    const d = Math.hypot(s.x - h.x, s.y - h.y);
    if (d > o.r + s.r + 16) continue;
    s.life = 0;
    m.full = Math.min(1, m.full! + 0.2);
    if (s.fromPlayer) {
      if (s.power === 'mend') {
        stunOrgan(w, h, s.hot ? 2.8 : 2);
        return;
      }
      const nasty = s.power === 'burst';
      damageOrgan(w, h, (nasty ? 3 : 1) + (s.hot ? 1 : 0), s.x, s.y);
      if (nasty) {
        w.events.push({ type: 'blast', x: s.x, y: s.y, r: 90 });
        if (h.freedAt === undefined) stunOrgan(w, h, 1.4);
      }
      if (h.freedAt !== undefined || !o.act) return;
    }
  }
  for (const q of w.minions)
    if (q.hp > 0 && q.mode !== 'docked' && Math.hypot(q.x - h.x, q.y - h.y) < o.r + 26) {
      q.hp = 0;
      w.events.push({ type: 'minion-die', kind: q.kind, x: q.x, y: q.y });
      m.full = Math.min(1, m.full! + 0.3);
      if (q.kind !== 'mote') {
        damageOrgan(w, h, 1, q.x, q.y);
        if (h.freedAt !== undefined) return;
      }
    }
}
/** Six lanes across the fan. One carries a crystal, the two beside it are empty, the rest are glass. The crystal's lane walks. */
export function gale(w: World, h: Hold, n: number): void {
  const m = h.memory;
  const gift = mod(Math.round(m.lane! + n * m.walk!), SLOTS);
  for (let i = 0; i < SLOTS; i++) {
    const near = Math.abs(i - gift);
    if (near === 1) continue;
    const a = h.organ.facing + ((i - (SLOTS - 1) / 2) * SPAN) / (SLOTS - 1);
    const p = pointAt(h, a, h.organ.r + 14);
    const power: Power | undefined = near
      ? undefined
      : (['push', 'burst', 'push', 'bore'] as const)[(m.step! + n) % 4];
    shoot(w, h, p.x, p.y, a, near ? GALE : GALE * 0.85, power);
    w.events.push({ type: 'fire', holdId: h.id, x: p.x, y: p.y, angle: a, ...(power ? { power } : {}) });
  }
}
export const gulper: Kind = {
  hp: 12,
  organ: 66,
  reach: 760,
  phases: [8, 4],
  mend: [11, 8, 6.5],
  words: { wake: 'mine', phases: ['more', 'more'], free: 'full', idle: ['more', 'mine'] },
  build(h) {
    h.memory.gape = 0;
    h.memory.full = 0;
    h.memory.slip = 0;
    h.memory.nibble = 1;
    h.memory.lane = 0;
    h.memory.walk = 1;
    for (let g = 0; g < 2; g++) {
      for (let i = 0; i < FANGS; i++)
        h.cells.push(makeGemCell(h, g, i, i === 0 ? 30 : 27, 2, POWERS[(i + g * 2) % 7]));
      for (let i = 0; i < MOLARS; i++)
        h.cells.push(makeGemCell(h, g, FANGS + i, 21, 2, i === 1 ? 'push' : undefined));
    }
    h.joints.push(makeJoint(h, FANG_R), makeJoint(h, FANG_R), makeJoint(h, 40));
  },
  pose(h) {
    const v = h.memory.gape!;
    const open = v * GAPE;
    const row = FANGS + MOLARS;
    for (let g = 0; g < 2; g++) {
      const s = g ? 1 : -1;
      for (let i = 0; i < row; i++) {
        const c = h.cells[g * row + i]!;
        const fang = i < FANGS;
        const u = fang ? (i + 0.5) / FANGS : (i - FANGS + 0.5) / MOLARS;
        const a = h.organ.facing + s * (open + u * (Math.PI - open));
        const r = fang ? FANG_R + 10 * v * (1 - u) : MOLAR_R;
        c.x = h.x + Math.sin(a) * r;
        c.y = h.y - Math.cos(a) * r;
        c.angle = mod(a, TAU);
      }
      const j = h.joints[g]!;
      Object.assign(j, pointAt(h, h.organ.facing + Math.PI, FANG_R));
      j.angle = mod(h.organ.facing + s * open, TAU);
      j.value = v;
    }
    const t = h.joints[2]!;
    Object.assign(t, pointAt(h, h.organ.facing, 20));
    t.angle = h.organ.facing;
    t.value = h.memory.full!;
  },
  grip(h, p, d) {
    if (!(h.organ.beat > 0)) return 1;
    const off = Math.abs(shortestTurn(h.organ.facing, angleOf(p.x - h.x, p.y - h.y)));
    return d < 60 ? 1 : off < 0.7 ? 1.15 : off < 1.6 ? 0.75 : 0.45;
  },
  drift(_w, h, dt) {
    const m = h.memory;
    const o = h.organ;
    if (!h.awake || o.stunLeft > 0) {
      m.gape = ease(
        m.gape!,
        o.stunLeft > 0 ? 1 : 0.12 + 0.05 * Math.sin((m.sleep = (m.sleep ?? 0) + dt * 0.8)),
        o.stunLeft > 0 ? 9 : 2,
        dt,
      );
      o.beat = ease(o.beat, 0, 4, dt);
    }
    if (o.beat <= 0) m.full = Math.max(0, m.full! - dt * 0.4);
  },
  think(w, h, dt) {
    const m = h.memory;
    const o = h.organ;
    const q = MOODS[Math.min(2, o.phase)]!;
    const s = w.top;
    const st = run(w, h, dt, h.joints[2]);
    swelling(w, h, dt, q.shot);
    let gape = 0.05;
    let pull = 40;
    let beat = 0;
    const face = (rate: number): void => {
      o.facing = turnBy(o.facing, bearing(w, h), rate * dt);
    };
    if (o.act === 'inhale') {
      gape = st === 'winding' ? 0.35 + 0.65 * o.windUp : 1;
      m.want = st === 'winding' ? 0.6 : 1;
      face(st === 'winding' ? 1.6 : q.turn);
      if (st !== 'winding') {
        const k = Math.min(1, m.t! / 0.5);
        beat = k;
        pull = q.inhale * k;
        swallow(w, h);
        if (h.freedAt !== undefined || !o.act) return;
        const off = Math.abs(shortestTurn(o.facing, bearing(w, h)));
        const d = range(w, h);
        // On a rail right in front of it you are being dragged off: you have most of a second to be somewhere else.
        if (s.mode === 'rail' && off < 0.42 && d < 300 && k >= 1 && s.surgeLeft <= 0) {
          m.slip! += dt;
          if (m.slip! > 0.85) {
            m.slip = 0;
            pluck(w, h, 170);
          }
        } else m.slip = Math.max(0, m.slip! - dt * 2);
        if (s.mode !== 'held' && d < o.r + 34 && off < 1.3 && seize(w, h, 1.1)) {
          finish(h, 0);
          begin(w, h, 'chew', 0.02);
          say(w, h, 'mine');
          return;
        }
        if (m.t! > q.breath) {
          const again = o.phase > 1 && !m.gasp;
          m.gasp = again ? 1 : 0;
          finish(h, 0);
          m.slip = 0;
          if (again) begin(w, h, 'inhale', 0.55);
          else begin(w, h, 'blow', 0.75);
        }
      }
    } else if (o.act === 'chew') {
      gape = 0.1 + 0.2 * Math.abs(Math.sin(m.t! * 13));
      m.want = 0.1;
      const p = pointAt(h, o.facing, o.r - 6);
      if (!carry(w, h, p.x, p.y) || grabTimeLeft(w) <= 0) {
        finish(h, 0);
        if (m.grip) {
          strikeTop(w, HARM.swallow, 'gulper');
          fling(w, h, aside(w, h), 780);
        }
        begin(w, h, 'spit', 0.02);
      }
    } else if (o.act === 'spit') {
      gape = 0.9;
      m.want = 0.6;
      if (m.t! > 0.5) finish(h, q.rest);
    } else if (o.act === 'blow') {
      if (st === 'winding') {
        gape = 1 - 0.75 * o.windUp;
        m.want = 0.7;
        pull = 0;
      } else {
        if (st === 'go') {
          m.blown = 0;
          m.lane = Math.floor(h.random() * SLOTS);
          m.walk = h.random() < 0.5 ? 1 : -1;
          if (o.phase > 1) {
            const a = o.facing;
            sendRing(
              w,
              h,
              h,
              210,
              460,
              [0, 1, 2, 3, 4].map((k) => ({ angle: mod(a + 0.63 + (k * TAU) / 5, TAU), halfAngle: 0.27 })),
              90,
            );
          }
        }
        gape = 0.8;
        beat = -Math.min(1, m.t! * 4);
        pull = -260;
        m.want = 0.25;
        if (m.blown! < q.waves && m.t! >= m.blown! * WAVE) gale(w, h, m.blown!++);
        o.facing = mod(o.facing + q.sway * m.walk! * dt, TAU);
        if (m.t! > q.waves * WAVE + 0.35) {
          m.step!++;
          m.fed = 0;
          finish(h, q.rest);
        }
      }
    } else {
      // jaws shut, chewing on nothing, and a little careless with its crystals
      face(q.turn);
      m.want = 0.1;
      m.nibble! -= dt;
      if (m.nibble! <= 0) {
        m.nibble = 1.4;
        swell(w, h, 1 + (o.phase > 0 ? 1 : 0), near(h, bearing(w, h), 0.8));
      }
      if ((m.rest! -= dt) <= 0) begin(w, h, 'inhale', 0.9);
    }
    feed(w, h, dt, 5.5, q.shot, near(h, bearing(w, h), 1));
    m.gape = ease(m.gape!, gape, 8, dt);
    h.pull = ease(h.pull, pull, 9, dt);
    o.beat = ease(o.beat, beat, 10, dt);
  },
  cancel(_w, h) {
    h.memory.gasp = 0;
    h.memory.slip = 0;
  },
};
