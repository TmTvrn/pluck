// The mouth. Breathing in, it takes everything. So give it something.
import type { Vec } from '../../math/index.ts';
import { TAU, angleOf, pointAt, mod, shortestTurn } from '../../math/index.ts';
import type { Hold, Power, World } from '../../model/index.ts';
import { grabTimeLeft, strikeTop } from '../top/index.ts';
import type { HoldBehaviour } from './common.ts';
import {
  DAMAGE,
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
function aside(world: World, hold: Hold): number {
  let best = hold.organ.facing;
  let low = 1.1;
  for (const part of world.parts) {
    if (part.kind !== 'bumper') continue;
    const v: Vec = part;
    const d = Math.hypot(v.x - hold.x, v.y - hold.y);
    if (d > 900) continue;
    const a = angleOf(v.x - hold.x, v.y - hold.y);
    const off = Math.abs(shortestTurn(hold.organ.facing, a));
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
export function swallow(world: World, hold: Hold): void {
  const m = hold.memory;
  const organ = hold.organ;
  for (const shot of world.shots) {
    if (shot.ring || shot.life <= 0 || shot.age >= shot.life || (!shot.fromPlayer && shot.age < 0.7))
      continue;
    const d = Math.hypot(shot.x - hold.x, shot.y - hold.y);
    if (d > organ.r + shot.r + 16) continue;
    shot.life = 0;
    m.full = Math.min(1, m.full! + 0.2);
    if (shot.fromPlayer) {
      if (shot.power === 'mend') {
        stunOrgan(world, hold, shot.hot ? 2.8 : 2);
        return;
      }
      const nasty = shot.power === 'burst';
      damageOrgan(world, hold, (nasty ? 3 : 1) + (shot.hot ? 1 : 0), shot.x, shot.y);
      if (nasty) {
        world.events.push({ type: 'blast', x: shot.x, y: shot.y, r: 90 });
        if (hold.freedAt === undefined) stunOrgan(world, hold, 1.4);
      }
      if (hold.freedAt !== undefined || !organ.act) return;
    }
  }
  for (const minion of world.minions)
    if (
      minion.hp > 0 &&
      minion.mode !== 'docked' &&
      Math.hypot(minion.x - hold.x, minion.y - hold.y) < organ.r + 26
    ) {
      minion.hp = 0;
      world.events.push({ type: 'minion-die', kind: minion.kind, x: minion.x, y: minion.y });
      m.full = Math.min(1, m.full! + 0.3);
      if (minion.kind !== 'mote') {
        damageOrgan(world, hold, 1, minion.x, minion.y);
        if (hold.freedAt !== undefined) return;
      }
    }
}
/** Six lanes across the fan. One carries a crystal, the two beside it are empty, the rest are glass. The crystal's lane walks. */
export function gale(world: World, hold: Hold, n: number): void {
  const m = hold.memory;
  const gift = mod(Math.round(m.lane! + n * m.walk!), SLOTS);
  for (let i = 0; i < SLOTS; i++) {
    const near = Math.abs(i - gift);
    if (near === 1) continue;
    const a = hold.organ.facing + ((i - (SLOTS - 1) / 2) * SPAN) / (SLOTS - 1);
    const p = pointAt(hold, a, hold.organ.r + 14);
    const power: Power | undefined = near
      ? undefined
      : (['push', 'burst', 'push', 'bore'] as const)[(m.step! + n) % 4];
    shoot(world, hold, p.x, p.y, a, near ? GALE : GALE * 0.85, power);
    world.events.push({
      type: 'fire',
      holdId: hold.id,
      x: p.x,
      y: p.y,
      angle: a,
      ...(power ? { power } : {}),
    });
  }
}
export const gulper: HoldBehaviour = {
  hp: 12,
  organ: 66,
  reach: 760,
  phases: [8, 4],
  mend: [11, 8, 6.5],
  words: { wake: 'mine', phases: ['more', 'more'], free: 'full', idle: ['more', 'mine'] },
  build(hold) {
    hold.memory.gape = 0;
    hold.memory.full = 0;
    hold.memory.slip = 0;
    hold.memory.nibble = 1;
    hold.memory.lane = 0;
    hold.memory.walk = 1;
    for (let g = 0; g < 2; g++) {
      for (let i = 0; i < FANGS; i++)
        hold.cells.push(makeGemCell(hold, g, i, i === 0 ? 30 : 27, 2, POWERS[(i + g * 2) % 7]));
      for (let i = 0; i < MOLARS; i++)
        hold.cells.push(makeGemCell(hold, g, FANGS + i, 21, 2, i === 1 ? 'push' : undefined));
    }
    hold.joints.push(makeJoint(hold, FANG_R), makeJoint(hold, FANG_R), makeJoint(hold, 40));
  },
  pose(hold) {
    const v = hold.memory.gape!;
    const open = v * GAPE;
    const row = FANGS + MOLARS;
    for (let g = 0; g < 2; g++) {
      const s = g ? 1 : -1;
      for (let i = 0; i < row; i++) {
        const cell = hold.cells[g * row + i]!;
        const fang = i < FANGS;
        const u = fang ? (i + 0.5) / FANGS : (i - FANGS + 0.5) / MOLARS;
        const a = hold.organ.facing + s * (open + u * (Math.PI - open));
        const r = fang ? FANG_R + 10 * v * (1 - u) : MOLAR_R;
        cell.x = hold.x + Math.sin(a) * r;
        cell.y = hold.y - Math.cos(a) * r;
        cell.angle = mod(a, TAU);
      }
      const joint = hold.joints[g]!;
      Object.assign(joint, pointAt(hold, hold.organ.facing + Math.PI, FANG_R));
      joint.angle = mod(hold.organ.facing + s * open, TAU);
      joint.value = v;
    }
    const t = hold.joints[2]!;
    Object.assign(t, pointAt(hold, hold.organ.facing, 20));
    t.angle = hold.organ.facing;
    t.value = hold.memory.full!;
  },
  grip(hold, p, d) {
    if (!(hold.organ.beat > 0)) return 1;
    const off = Math.abs(shortestTurn(hold.organ.facing, angleOf(p.x - hold.x, p.y - hold.y)));
    return d < 60 ? 1 : off < 0.7 ? 1.15 : off < 1.6 ? 0.75 : 0.45;
  },
  drift(_world, hold, dt) {
    const m = hold.memory;
    const organ = hold.organ;
    if (!hold.awake || organ.stunLeft > 0) {
      m.gape = ease(
        m.gape!,
        organ.stunLeft > 0 ? 1 : 0.12 + 0.05 * Math.sin((m.sleep = (m.sleep ?? 0) + dt * 0.8)),
        organ.stunLeft > 0 ? 9 : 2,
        dt,
      );
      organ.beat = ease(organ.beat, 0, 4, dt);
    }
    if (organ.beat <= 0) m.full = Math.max(0, m.full! - dt * 0.4);
  },
  think(world, hold, dt) {
    const m = hold.memory;
    const organ = hold.organ;
    const q = MOODS[Math.min(2, organ.phase)]!;
    const top = world.top;
    const st = run(world, hold, dt, hold.joints[2]);
    swelling(world, hold, dt, q.shot);
    let gape = 0.05;
    let pull = 40;
    let beat = 0;
    const face = (rate: number): void => {
      organ.facing = turnBy(organ.facing, bearing(world, hold), rate * dt);
    };
    if (organ.act === 'inhale') {
      gape = st === 'winding' ? 0.35 + 0.65 * organ.windUp : 1;
      m.want = st === 'winding' ? 0.6 : 1;
      face(st === 'winding' ? 1.6 : q.turn);
      if (st !== 'winding') {
        const k = Math.min(1, m.t! / 0.5);
        beat = k;
        pull = q.inhale * k;
        swallow(world, hold);
        if (hold.freedAt !== undefined || !organ.act) return;
        const off = Math.abs(shortestTurn(organ.facing, bearing(world, hold)));
        const d = range(world, hold);
        // On a rail right in front of it you are being dragged off: you have most of a second to be somewhere else.
        if (top.mode === 'rail' && off < 0.42 && d < 300 && k >= 1 && top.surgeLeft <= 0) {
          m.slip! += dt;
          if (m.slip! > 0.85) {
            m.slip = 0;
            pluck(world, hold, 170);
          }
        } else m.slip = Math.max(0, m.slip! - dt * 2);
        if (top.mode !== 'held' && d < organ.r + 34 && off < 1.3 && seize(world, hold, 1.1)) {
          finish(hold, 0);
          begin(world, hold, 'chew', 0.02);
          say(world, hold, 'mine');
          return;
        }
        if (m.t! > q.breath) {
          const again = organ.phase > 1 && !m.gasp;
          m.gasp = again ? 1 : 0;
          finish(hold, 0);
          m.slip = 0;
          if (again) begin(world, hold, 'inhale', 0.55);
          else begin(world, hold, 'blow', 0.75);
        }
      }
    } else if (organ.act === 'chew') {
      gape = 0.1 + 0.2 * Math.abs(Math.sin(m.t! * 13));
      m.want = 0.1;
      const p = pointAt(hold, organ.facing, organ.r - 6);
      if (!carry(world, hold, p.x, p.y) || grabTimeLeft(world) <= 0) {
        finish(hold, 0);
        if (m.grip) {
          strikeTop(world, DAMAGE.swallow, 'gulper');
          fling(world, hold, aside(world, hold), 780);
        }
        begin(world, hold, 'spit', 0.02);
      }
    } else if (organ.act === 'spit') {
      gape = 0.9;
      m.want = 0.6;
      if (m.t! > 0.5) finish(hold, q.rest);
    } else if (organ.act === 'blow') {
      if (st === 'winding') {
        gape = 1 - 0.75 * organ.windUp;
        m.want = 0.7;
        pull = 0;
      } else {
        if (st === 'go') {
          m.blown = 0;
          m.lane = Math.floor(hold.random() * SLOTS);
          m.walk = hold.random() < 0.5 ? 1 : -1;
          if (organ.phase > 1) {
            const a = organ.facing;
            sendRing(
              world,
              hold,
              hold,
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
        if (m.blown! < q.waves && m.t! >= m.blown! * WAVE) gale(world, hold, m.blown!++);
        organ.facing = mod(organ.facing + q.sway * m.walk! * dt, TAU);
        if (m.t! > q.waves * WAVE + 0.35) {
          m.step!++;
          m.fed = 0;
          finish(hold, q.rest);
        }
      }
    } else {
      // jaws shut, chewing on nothing, and a little careless with its crystals
      face(q.turn);
      m.want = 0.1;
      m.nibble! -= dt;
      if (m.nibble! <= 0) {
        m.nibble = 1.4;
        swell(world, hold, 1 + (organ.phase > 0 ? 1 : 0), near(hold, bearing(world, hold), 0.8));
      }
      if ((m.rest! -= dt) <= 0) begin(world, hold, 'inhale', 0.9);
    }
    feed(world, hold, dt, 5.5, q.shot, near(hold, bearing(world, hold), 1));
    m.gape = ease(m.gape!, gape, 8, dt);
    hold.pull = ease(hold.pull, pull, 9, dt);
    organ.beat = ease(organ.beat, beat, 10, dt);
  },
  cancel(_world, hold) {
    hold.memory.gasp = 0;
    hold.memory.slip = 0;
  },
};
