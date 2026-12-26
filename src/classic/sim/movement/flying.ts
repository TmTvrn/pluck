// The top in the open.
import { angleOf, shortestTurn, clamp } from '../../../math/index.ts';
import type { Intent, World } from '../../model/index.ts';
import { rollOver, strikeByTop, traceParts } from '../table/index.ts';
import type { MotionNotes } from '../top/index.ts';
import { TOP_RADIUS, TOP_SPEED_LIMIT, holdInReach, isPiercing, limitSpeed } from '../top/index.ts';
import { bounceAlong } from './bouncing.ts';
import { fieldDrag, pullOnTop, turnFace } from './forces.ts';
import { latchOn, leanTowardRail } from './latching.ts';
import { SURGE, canSurge, noteSurge } from './surging.ts';

/** Speeds are units a second, rates are per second. */
export const FLIGHT = {
  thrust: 860,
  brake: 1.35,
  /** Bends the path a little toward the arrow, rad/s. More would be a car. */
  grip: 0.9,
  cap: 540,
  hard: TOP_SPEED_LIMIT,
  /** The bore's dash. */
  dash: 940,
  /** Speed above the cap is only lost gently. */
  bleed: 0.6,
  drag: 0.15,
  /** Arrows are soft for this many seconds after a bounce, so a bounce stays a bounce. */
  loose: 0.22,
  looseness: 0.35,
} as const;

/** The arrows as a direction and how hard they are pushed. All 0 when they are not. */
interface Push {
  x: number;
  y: number;
  force: number;
}
const NO_PUSH: Push = { x: 0, y: 0, force: 0 };

function readPush(intent: Intent): Push {
  const size = Math.hypot(intent.x, intent.y);
  return size > 0.15 ? { x: intent.x / size, y: intent.y / size, force: Math.min(1, size) } : NO_PUSH;
}

export function fly(world: World, motion: MotionNotes, dt: number, intent: Intent): void {
  const top = world.top;
  const push = readPush(intent);
  const isDashing = isPiercing(top);
  motion.airTime += dt;
  if (canSurge(world, motion)) surgeThroughAir(world, motion, push);

  const speedBefore = Math.hypot(top.vx, top.vy);
  if (push.force && !isDashing) thrust(world, motion, push, dt);
  const speed = settleSpeed(world, motion, speedBefore, isDashing, dt);
  top.orbit = 0;
  if (isDashing) dashThrough(world, motion, dt);
  else {
    leanTowardRail(world, motion, dt, push);
    const pull = pullOnTop(world);
    top.vx += pull.x * dt;
    top.vy += pull.y * dt;
    limitSpeed(top);
    const fromX = top.x;
    const fromY = top.y;
    bounceAlong(world, motion, dt);
    if (top.mode === 'free') latchOn(world, motion, fromX, fromY);
  }
  if (top.mode === 'free') faceAhead(world, push, speed, dt);
}

/** A surge is a decision: whatever was carrying you the other way is spent, and most of the sideways drift. */
function surgeThroughAir(world: World, motion: MotionNotes, push: Push): void {
  const top = world.top;
  const speed = Math.hypot(top.vx, top.vy);
  const isMoving = speed > 60;
  const x = push.force ? push.x : isMoving ? top.vx / speed : Math.sin(top.facing);
  const y = push.force ? push.y : isMoving ? top.vy / speed : -Math.cos(top.facing);
  const along = top.vx * x + top.vy * y;
  const driftX = (top.vx - x * along) * 0.6;
  const driftY = (top.vy - y * along) * 0.6;
  const surged = Math.min(SURGE.cap, Math.max(0, along) + SURGE.impulse + (along < 200 ? 110 : 0));
  const newAlong = Math.max(along, surged);
  top.vx = driftX + x * newAlong;
  top.vy = driftY + y * newAlong;
  noteSurge(world, motion, angleOf(x, y));
}

function thrust(world: World, motion: MotionNotes, push: Push, dt: number): void {
  const top = world.top;
  const speed = Math.hypot(top.vx, top.vy);
  const isLoose = motion.sinceBounce < FLIGHT.loose;
  const agreement = speed > 1 ? (top.vx * push.x + top.vy * push.y) / speed : 1;
  const gain =
    FLIGHT.thrust *
    (isLoose ? FLIGHT.looseness : 1) *
    fieldDrag(top) *
    push.force *
    (agreement < 0 ? FLIGHT.brake : 1) *
    dt;
  if (speed > 60 && agreement > -0.2 && !isLoose) {
    const heading = angleOf(top.vx, top.vy);
    const turn = shortestTurn(heading, angleOf(push.x, push.y));
    const bent = heading + clamp(turn, -FLIGHT.grip * dt, FLIGHT.grip * dt);
    top.vx = Math.sin(bent) * speed;
    top.vy = -Math.cos(bent) * speed;
  }
  top.vx += push.x * gain;
  top.vy += push.y * gain;
}

/** Drag, and the cap: thrust never lifts the top past it, but speed won some other way is only lost gently. */
function settleSpeed(
  world: World,
  motion: MotionNotes,
  speedBefore: number,
  isDashing: boolean,
  dt: number,
): number {
  const top = world.top;
  const isSliding = motion.slideLeft > 0;
  const speed = Math.hypot(top.vx, top.vy);
  const surgeCap = ((SURGE.cap - FLIGHT.cap) * top.surgeLeft) / SURGE.time;
  const cap = isDashing ? FLIGHT.dash : (FLIGHT.cap + surgeCap) * fieldDrag(top);
  let settled = Math.min(speed, Math.max(cap, speedBefore));
  if (!isSliding) {
    settled *= Math.exp(-FLIGHT.drag * dt);
    if (settled > cap) settled = cap + (settled - cap) * Math.exp(-FLIGHT.bleed * dt);
  }
  if (speed > 0) {
    top.vx *= settled / speed;
    top.vy *= settled / speed;
  }
  return settled;
}

/** A dash goes through everything but the skin of a closed land. */
function dashThrough(world: World, motion: MotionNotes, dt: number): void {
  const top = world.top;
  const fromX = top.x;
  const fromY = top.y;
  const gate = traceParts(world, fromX, fromY, fromX + top.vx * dt, fromY + top.vy * dt, TOP_RADIUS, 'gate');
  const share = gate ? gate.t : 1;
  top.x += top.vx * dt * share;
  top.y += top.vy * dt * share;
  if (gate) {
    top.x += gate.nx * 0.02;
    top.y += gate.ny * 0.02;
    strikeByTop(world, gate.part, gate);
    motion.sinceBounce = 0;
  }
  rollOver(world, fromX, fromY, top.x, top.y);
}

/** Hands off and carrying something, it faces the Hold it would throw at; otherwise the way it is pushed or drifts. */
function faceAhead(world: World, push: Push, speed: number, dt: number): void {
  const top = world.top;
  const hold = !push.force && top.held.length ? holdInReach(world) : undefined;
  if (hold) turnFace(top, angleOf(hold.x - top.x, hold.y - top.y), 12, dt);
  else if (push.force) turnFace(top, angleOf(push.x, push.y), 13, dt);
  else if (speed > 30) turnFace(top, angleOf(top.vx, top.vy), 7, dt);
}
