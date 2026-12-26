// A flying top and the rails: how they lean it in, and when one takes hold.
import type { Vec } from '../../../math/index.ts';
import { angleOf, clamp, pointAt } from '../../../math/index.ts';
import type { Rail, World } from '../../model/index.ts';
import type { MotionNotes } from '../top/index.ts';
import {
  ACROSS_RAIL_LIMIT,
  RAIL_SPRING,
  railById,
  railRadiusAt,
  railRadiusToward,
  windingAt,
} from '../top/index.ts';
import { board } from './boarding.ts';
import { RIDING_TUNING } from './riding-tuning.ts';

/** A rail within `reach` draws in a top that is headed for it, hardest up close. */
const LEAN = { reach: 95, pull: 360, headed: 40, pushed: 0.3 } as const;
/** A rail takes hold this close, or when crossed, or closed on. */
const LATCH = { gap: 18, reach: 40, leaving: 40 } as const;
/** The rail it last left is let alone until the top is this far from it. */
const CLEAR_OF_LEFT_RAIL = 26;
/** How much head-on speed becomes swing. */
const KEEP = 0.62;
/** Slower than this, a rail takes you whatever the angle. */
const SETTLES = 600;
/** After a bounce, a top faster than `speed` is let by for this many seconds unless it leans along the rail. */
const PROUD_BOUNCE = { speed: 380, time: 0.55 } as const;
/** Seconds of true flight that wind the surge again on landing. */
const WINDS_SURGE = 0.4;

/** A rail leans the top in, if the top is already headed for it and would be welcome. */
export function leanTowardRail(world: World, motion: MotionNotes, dt: number, push: Vec): void {
  const top = world.top;
  for (const rail of world.rails) {
    const dx = top.x - rail.x;
    const dy = top.y - rail.y;
    const farthest = rail.r + LEAN.reach;
    if (dx > farthest || dx < -farthest || dy > farthest || dy < -farthest) continue;
    const distance = Math.hypot(dx, dy) || 1;
    const radius = railRadiusToward(rail, dx, dy, distance);
    if (radius === undefined) continue;
    const gap = distance - radius;
    if (Math.abs(gap) > LEAN.reach || isStillLeaving(motion, rail, Math.abs(gap))) continue;

    const side = -Math.sign(gap);
    const inX = (dx / distance) * side;
    const inY = (dy / distance) * side;
    const closing = top.vx * inX + top.vy * inY;
    if (closing < LEAN.headed && push.x * inX + push.y * inY < LEAN.pushed) continue;
    const alongX = -dy / distance;
    const alongY = dx / distance;
    const swing = top.vx * alongX + top.vy * alongY;
    if (!isWelcome(motion, swing, closing, push.x * alongX + push.y * alongY)) continue;
    const gain = LEAN.pull * (1 - Math.abs(gap) / LEAN.reach) * dt;
    top.vx += inX * gain;
    top.vy += inY * gain;
    return;
  }
}

/** Takes up the nearest rail that would have the top, after it has flown here from fromX, fromY. */
export function latchOn(world: World, motion: MotionNotes, fromX: number, fromY: number): void {
  forgetLeftRailWhenClear(world, motion);
  const rail = railToTake(world, motion, fromX, fromY);
  if (rail) land(world, motion, rail);
}

/** Would a rail be welcome now? Always when you lean along it. Never in the middle of a good bounce, or when you are going through at speed. */
function isWelcome(motion: MotionNotes, swing: number, across: number, leanAlong: number): boolean {
  const speed = Math.hypot(swing, across);
  if (Math.abs(leanAlong) > 0.6 && (Math.abs(swing) < 120 || leanAlong * swing > 0 || speed < SETTLES))
    return true;
  if (motion.sinceBounce < PROUD_BOUNCE.time && speed > PROUD_BOUNCE.speed) return false;
  return speed < SETTLES || (Math.abs(swing) > 0.88 * speed && speed < 900);
}

const isStillLeaving = ({ leftRail }: MotionNotes, rail: Rail, gap: number): boolean =>
  rail.id === leftRail.id && (leftRail.waitLeft > 0 || gap < CLEAR_OF_LEFT_RAIL);

function forgetLeftRailWhenClear(world: World, { leftRail }: MotionNotes): void {
  if (leftRail.id === undefined || leftRail.waitLeft > 0) return;
  const top = world.top;
  const rail = railById(world, leftRail.id);
  if (rail) {
    const dx = top.x - rail.x;
    const dy = top.y - rail.y;
    const angle = windingAt(rail, angleOf(dx, dy), Math.hypot(dx, dy));
    const nearest = pointAt(rail, angle, railRadiusAt(rail, angle));
    if (Math.hypot(nearest.x - top.x, nearest.y - top.y) <= CLEAR_OF_LEFT_RAIL) return;
  }
  leftRail.id = undefined;
}

function railToTake(world: World, motion: MotionNotes, fromX: number, fromY: number): Rail | undefined {
  const top = world.top;
  const arrowX = motion.arrows.x.held;
  const arrowY = motion.arrows.y.held;
  const arrowScale = arrowX && arrowY ? Math.SQRT1_2 : 1;
  let nearest: Rail | undefined;
  let least = Infinity;
  for (const rail of world.rails) {
    const dx = top.x - rail.x;
    const dy = top.y - rail.y;
    const farthest = rail.r + LATCH.reach;
    if (dx > farthest || dx < -farthest || dy > farthest || dy < -farthest) continue;
    const distance = Math.hypot(dx, dy) || 1;
    const radius = railRadiusToward(rail, dx, dy, distance);
    if (radius === undefined) continue;
    const gap = distance - radius;
    const gapBefore = Math.hypot(fromX - rail.x, fromY - rail.y) - radius;
    const outwardSpeed = (top.vx * dx + top.vy * dy) / distance;
    const isLeaving = outwardSpeed * Math.sign(gap) > LATCH.leaving;
    // On a spiral the other side of the gap may belong to another winding, so only a small step counts as crossing.
    const hasCrossed = gap * gapBefore <= 0 && !(rail.spiral && Math.abs(gapBefore) > 40);
    if (!hasCrossed && (Math.abs(gap) > LATCH.gap || isLeaving)) continue;

    if (Math.abs(gap) >= least || isStillLeaving(motion, rail, Math.abs(gap))) continue;
    const alongX = -dy / distance;
    const alongY = dx / distance;
    const swing = top.vx * alongX + top.vy * alongY;
    const leanAlong = (arrowX * alongX + arrowY * alongY) * arrowScale;
    if (!isWelcome(motion, swing, outwardSpeed, leanAlong)) continue;
    nearest = rail;
    least = Math.abs(gap);
  }
  return nearest;
}

function land(world: World, motion: MotionNotes, rail: Rail): void {
  const top = world.top;
  const { swing } = motion;
  const arrowX = motion.arrows.x.held;
  const arrowY = motion.arrows.y.held;
  const bearing = angleOf(top.x - rail.x, top.y - rail.y);
  const alongX = Math.cos(bearing);
  const alongY = Math.sin(bearing);
  const swingSpeed = top.vx * alongX + top.vy * alongY;
  const outwardSpeed = top.vx * alongY - top.vy * alongX;
  const leanAlong = arrowX * alongX + arrowY * alongY;
  // Mostly head on: the arrows choose the way round. Otherwise the top's own path has already chosen.
  const arrowsChoose = Math.abs(swingSpeed) < 90 && Math.abs(leanAlong) > 0.25;
  const way = arrowsChoose ? Math.sign(leanAlong) : Math.sign(swingSpeed) || swing.last;
  const rideSpeed = Math.min(RIDING_TUNING.max, Math.hypot(swingSpeed, outwardSpeed * KEEP));
  const landingSpeed = Math.hypot(top.vx, top.vy);
  const bob = clamp(outwardSpeed, -ACROSS_RAIL_LIMIT, ACROSS_RAIL_LIMIT);
  board(top, motion, rail, rideSpeed * way, bob, RAIL_SPRING.latch);
  motion.glideLeft = 0.6;
  swing.last = way;
  swing.before = 0;
  // The arrow that flew you here now keeps you going round. Two at once say nothing about which would turn you back.
  if (arrowX || arrowY) {
    swing.way = way;
    swing.arrowX = arrowX && arrowY ? 0 : arrowX;
    swing.arrowY = arrowX && arrowY ? 0 : arrowY;
  }
  if (motion.airTime > WINDS_SURGE) top.surgeCooldown = 0;
  motion.leftRail.id = undefined;
  world.combo = 0;
  world.events.push({ type: 'latch', x: top.x, y: top.y, railId: rail.id, speed: landingSpeed });
}
