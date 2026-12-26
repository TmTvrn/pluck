// Getting on to a rail and off it.
import { TAU, angleOf, mod } from '../../../math/index.ts';
import type { Rail, Top, World } from '../../model/index.ts';
import type { MotionNotes } from '../top/index.ts';
import { forgetSwing, railRadiusAt, windingAt } from '../top/index.ts';
import { RIDING_TUNING } from './riding-tuning.ts';

/** Seconds a rail just left is let alone. */
const IGNORE_LEFT_RAIL = 0.45;

/** Takes up a rail at the top's own distance from it; the spring draws the top in. */
export function board(
  top: Top,
  motion: MotionNotes,
  rail: Rail,
  speed: number,
  outwardSpeed: number,
  stiffness: number,
): void {
  const dx = top.x - rail.x;
  const dy = top.y - rail.y;
  const distance = Math.hypot(dx, dy);
  top.mode = 'rail';
  top.railId = rail.id;
  top.angle = windingAt(rail, angleOf(dx, dy), distance);
  const radius = railRadiusAt(rail, top.angle);
  top.orbit = speed / radius;
  motion.spring.offset = distance - radius;
  motion.spring.speed = outwardSpeed;
  motion.spring.stiffness = stiffness;
  motion.hopLeft = 0;
  motion.touchingGap = Infinity;
}

/** The slingshot: all of the swing, a little more, and a shove outward (or, off a spiral, inward). */
export function castOff(world: World, motion: MotionNotes, rail: Rail, side: 1 | -1): void {
  const top = world.top;
  const swingSpeed = top.orbit * railRadiusAt(rail, top.angle) * RIDING_TUNING.sling;
  leaveWithSpeeds(world, motion, rail, swingSpeed, RIDING_TUNING.kick * side);
}

/** Runs off the end of a spiral or a ramp, along its line. */
export function runOffEnd(world: World, motion: MotionNotes, rail: Rail): void {
  const top = world.top;
  leaveWithSpeeds(world, motion, rail, top.orbit * railRadiusAt(rail, top.angle), 0);
}

function leaveWithSpeeds(
  world: World,
  motion: MotionNotes,
  rail: Rail,
  along: number,
  outward: number,
): void {
  const top = world.top;
  const outX = Math.sin(top.angle);
  const outY = -Math.cos(top.angle);
  top.vx = -outY * along + outX * outward;
  top.vy = outX * along + outY * outward;
  leaveRail(world, motion, rail);
}

/** Off the rail and into the open at whatever speed the top has, for whatever reason. */
export function leaveRail(world: World, motion: MotionNotes, rail: Rail): void {
  const top = world.top;
  top.mode = 'free';
  top.railId = undefined;
  top.orbit = 0;
  top.angle = mod(top.angle, TAU);
  motion.leftRail.id = rail.id;
  motion.leftRail.waitLeft = IGNORE_LEFT_RAIL;
  motion.airTime = 0;
  motion.nextLane = undefined;
  forgetSwing(motion.swing);
  world.events.push({ type: 'let-go', x: top.x, y: top.y, speed: Math.hypot(top.vx, top.vy) });
}
