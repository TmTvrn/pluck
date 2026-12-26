// The top on a rail.
import { TAU, angleOf, approach, clamp, mod, pointAt } from '../../../math/index.ts';
import type { Intent, Rail, World } from '../../model/index.ts';
import { rollOver } from '../table/index.ts';
import type { MotionNotes } from '../top/index.ts';
import { holdInReach, isPiercing, railRadiusAt, railSlope, spiralEnd } from '../top/index.ts';
import { runOffEnd } from './boarding.ts';
import { fieldDrag, pullOnTop, turnFace } from './forces.ts';
import { crossOver, touchingRail } from './lanes.ts';
import { meetObstacle } from './rail-obstacles.ts';
import { RIDING_TUNING } from './riding-tuning.ts';
import { SURGE, canSurge, noteSurge } from './surging.ts';

export function ride(world: World, motion: MotionNotes, rail: Rail, dt: number, intent: Intent): void {
  const top = world.top;
  const { spring } = motion;
  const fromX = top.x;
  const fromY = top.y;
  const radius = railRadiusAt(rail, top.angle);
  let speed = speedAlongRail(world, motion, rail, radius, dt);
  settleSpring(spring, dt);

  let angle = top.angle + (speed / Math.max(20, radius + spring.offset)) * dt;
  if (!rail.spiral) angle = mod(angle, TAU);
  else {
    const start = rail.spiral.from;
    const end = spiralEnd(rail);
    const isPastEnd = angle > end && speed > 0;
    if (isPastEnd && rail.holdId !== undefined) {
      // The inner end of a Hold's spiral is a safe place to stand.
      angle = end;
      speed = 0;
    } else if (isPastEnd || (angle < start && speed < 0)) {
      top.angle = isPastEnd ? end : start;
      top.orbit = speed / radius;
      runOffEnd(world, motion, rail);
      return;
    }
  }
  placeOnRail(world, motion, rail, angle, speed);

  if (!isPiercing(top) && meetObstacle(world, motion, rail, fromX, fromY)) return;
  rollOver(world, fromX, fromY, top.x, top.y);
  if (crossWhereRailsTouch(world, motion, rail, speed, intent)) return;
  faceAhead(world, motion, rail, speed, dt);
}

/** This tick's speed along the rail: positive is clockwise. */
function speedAlongRail(world: World, motion: MotionNotes, rail: Rail, radius: number, dt: number): number {
  const top = world.top;
  const { swing } = motion;
  let speed = top.orbit * radius;
  if (canSurge(world, motion)) speed = surgeAlongRail(world, motion, speed);
  if (swing.way) {
    const cruise = Math.min(RIDING_TUNING.cruise, RIDING_TUNING.turn * radius) * fieldDrag(top);
    const along = speed * swing.way;
    speed = approach(speed, swing.way * cruise, swingRate(along, cruise, top.surgeLeft > 0), dt);
    // Turning back, it stops for a tick before it goes the other way.
    if (along < 0 && speed * swing.way > 0) speed = 0;
  } else speed *= Math.exp(-dt / coastTime(motion, rail));

  if (Math.abs(speed) > 30) {
    const pull = pullOnTop(world);
    speed += (pull.x * Math.cos(top.angle) + pull.y * Math.sin(top.angle)) * RIDING_TUNING.pull * dt;
  }
  if (isPiercing(top)) return Math.sign(speed || swing.last) * Math.max(Math.abs(speed), RIDING_TUNING.dash);
  return clamp(speed, -RIDING_TUNING.max - 40, RIDING_TUNING.max + 40);
}

/** How fast the hands bring the speed to a cruise, given the speed the way they ask. */
function swingRate(along: number, cruise: number, isSurging: boolean): number {
  if (along < 0) return RIDING_TUNING.reverse;
  if (along < cruise) return RIDING_TUNING.gather;
  return isSurging ? RIDING_TUNING.bleedInSurge : RIDING_TUNING.bleed;
}

function coastTime(motion: MotionNotes, rail: Rail): number {
  // An open arc is a ramp: it carries you through whether you push or not.
  if (rail.spiral && rail.holdId === undefined) return RIDING_TUNING.ramp;
  return motion.glideLeft > 0 ? RIDING_TUNING.glide : RIDING_TUNING.coast;
}

function surgeAlongRail(world: World, motion: MotionNotes, speed: number): number {
  const { swing } = motion;
  const angle = world.top.angle;
  const way = swing.way || (Math.abs(speed) > 40 ? Math.sign(speed) : swing.last);
  const kept = speed * way < 0 ? 0 : Math.abs(speed);
  motion.glideLeft = Math.max(motion.glideLeft, 0.4);
  noteSurge(world, motion, angleOf(Math.cos(angle) * way, Math.sin(angle) * way));
  return way * Math.min(SURGE.cap, kept + SURGE.impulse);
}

/** An exact critically damped spring: the same hop at any tick length. */
function settleSpring(spring: MotionNotes['spring'], dt: number): void {
  const { stiffness, offset } = spring;
  const c = spring.speed + stiffness * offset;
  const decay = Math.exp(-stiffness * dt);
  spring.speed = (c - stiffness * (offset + c * dt)) * decay;
  spring.offset = (offset + c * dt) * decay;
}

function placeOnRail(world: World, motion: MotionNotes, rail: Rail, angle: number, speed: number): void {
  const top = world.top;
  const radius = railRadiusAt(rail, angle);
  top.angle = angle;
  top.orbit = speed / radius;
  const place = pointAt(rail, angle, radius + motion.spring.offset);
  top.x = place.x;
  top.y = place.y;
  const alongX = Math.cos(angle);
  const alongY = Math.sin(angle);
  const outward = motion.spring.speed + railSlope(rail) * top.orbit;
  top.vx = alongX * speed + alongY * outward;
  top.vy = alongY * speed - alongX * outward;
}

/** Riding on through where two rails touch, an arrow that points at the other one carries you over. */
function crossWhereRailsTouch(
  world: World,
  motion: MotionNotes,
  rail: Rail,
  speed: number,
  intent: Intent,
): boolean {
  const isAsking = (intent.x || intent.y) && Math.abs(speed) > 60;
  if (motion.crossedLeft || motion.hopLeft > 0 || !isAsking) {
    motion.touchingGap = Infinity;
    return false;
  }
  const size = Math.hypot(intent.x, intent.y);
  const push = { x: intent.x / size, y: intent.y / size };
  const touching = touchingRail(world, rail, push, RIDING_TUNING.touch, 0.62);
  if (touching && (touching.gap < 3 || touching.gap > motion.touchingGap)) {
    crossOver(world, motion, rail, touching.rail);
    return true;
  }
  motion.touchingGap = touching ? touching.gap : Infinity;
  return false;
}

/** It faces the Hold it rides round, or would throw at; otherwise the way it goes. */
function faceAhead(world: World, motion: MotionNotes, rail: Rail, speed: number, dt: number): void {
  const top = world.top;
  const hold = holdInReach(world);
  if (hold && (hold.id === rail.holdId || top.held.length)) {
    turnFace(top, angleOf(hold.x - top.x, hold.y - top.y), 26, dt);
    return;
  }
  const way = Math.abs(speed) > 12 ? Math.sign(speed) : motion.swing.last;
  turnFace(top, top.angle + (Math.PI / 2) * way, 20, dt);
}
