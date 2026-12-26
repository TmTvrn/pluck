// Changing from one rail to another without leaving the steel.
import type { Vec } from '../../../math/index.ts';
import { TAU, mod } from '../../../math/index.ts';
import type { Rail, World } from '../../model/index.ts';
import type { MotionNotes } from '../top/index.ts';
import { RAIL_SPRING, railRadiusAt, windingAt } from '../top/index.ts';
import { board, castOff } from './boarding.ts';
import { RIDING_TUNING } from './riding-tuning.ts';

/** Lanes further apart than this are not next to each other here, whatever their numbers say. */
const WIDEST_HOP = 170;
/** Seconds before the top may cross again to a touching rail. */
const CROSS_REST = 0.35;

/** The next rail of the same Hold, in (-1) or out (1). From a spiral, only at its outermost turn. */
export function neighbourRail(world: World, rail: Rail, step: 1 | -1): Rail | undefined {
  if (rail.holdId === undefined) return undefined;
  if (rail.spiral && (step < 0 || world.top.angle - rail.spiral.from > TAU)) return undefined;
  return world.rails.find((other) => other.holdId === rail.holdId && other.lane === rail.lane + step);
}

/** Another ring that runs alongside this one here, no further off than `reach`, in the direction the arrows push. */
export function touchingRail(
  world: World,
  rail: Rail,
  push: Vec,
  reach: number,
  leastAgreement = 0.5,
): { rail: Rail; gap: number } | undefined {
  if (rail.spiral) return undefined;
  const top = world.top;
  for (const other of world.rails) {
    if (other === rail || other.spiral || (rail.holdId !== undefined && other.holdId === rail.holdId))
      continue;
    const dx = other.x - top.x;
    const dy = other.y - top.y;
    const distance = Math.hypot(dx, dy) || 1;
    const gap = Math.abs(distance - other.r);
    if (gap > reach || (dx * push.x + dy * push.y) / distance < leastAgreement) continue;
    const isAlongside = Math.abs((dx * Math.sin(top.angle) - dy * Math.cos(top.angle)) / distance) > 0.8;
    if (isAlongside) return { rail: other, gap };
  }
  return undefined;
}

/** Moves in or out one lane: across to a touching rail, on to the Hold's next one, or off the steel altogether. */
export function changeLane(
  world: World,
  motion: MotionNotes,
  rail: Rail,
  isOutward: boolean,
  push: Vec,
): void {
  if (motion.hopLeft > 0) {
    motion.nextLane = { isOutward, x: push.x, y: push.y, secondsLeft: RIDING_TUNING.buffer };
    return;
  }
  const touching = isOutward ? touchingRail(world, rail, push, RIDING_TUNING.touchAsk) : undefined;
  if (touching) {
    crossOver(world, motion, rail, touching.rail);
    return;
  }
  const neighbour = neighbourRail(world, rail, isOutward ? 1 : -1);
  if (neighbour && hop(world, motion, rail, neighbour, isOutward)) return;
  if (isOutward || rail.spiral) castOff(world, motion, rail, isOutward ? 1 : -1);
}

/** Jumps to a neighbouring lane at the same speed. False if it is too far off just here. */
function hop(world: World, motion: MotionNotes, from: Rail, to: Rail, isOutward: boolean): boolean {
  const top = world.top;
  const radius = railRadiusAt(from, top.angle);
  const speed = top.orbit * radius;
  const angle = windingAt(to, top.angle, radius);
  const newRadius = railRadiusAt(to, angle);
  if (Math.abs(newRadius - radius) >= WIDEST_HOP) return false;
  motion.spring.offset += radius - newRadius;
  motion.spring.speed = 0;
  motion.spring.stiffness = RAIL_SPRING.hop;
  motion.hopLeft = RIDING_TUNING.hop;
  top.railId = to.id;
  top.angle = to.spiral ? angle : mod(angle, TAU);
  top.orbit = speed / newRadius;
  world.events.push({ type: 'lane-change', x: top.x, y: top.y, out: isOutward });
  return true;
}

/** Steps across to a touching rail. It usually runs the other way round, so every way of swinging is turned about with it. */
export function crossOver(world: World, motion: MotionNotes, from: Rail, to: Rail): void {
  const top = world.top;
  const { swing, arrows } = motion;
  const speed = top.orbit * from.r;
  const vx = Math.cos(top.angle) * speed;
  const vy = Math.sin(top.angle) * speed;
  const angleBefore = top.angle;
  board(top, motion, to, 0, 0, RAIL_SPRING.cross);
  const speedAlong = vx * Math.cos(top.angle) + vy * Math.sin(top.angle);
  top.orbit = (Math.sign(speedAlong) * Math.abs(speed)) / to.r;
  motion.crossedLeft = CROSS_REST;

  const turn = Math.sign(Math.cos(top.angle - angleBefore));
  swing.way *= turn;
  if (swing.way) swing.last = swing.way;
  swing.before *= turn;
  arrows.x.coveredSwing *= turn;
  arrows.y.coveredSwing *= turn;
  world.events.push({ type: 'lane-change', x: top.x, y: top.y, out: true });
}
