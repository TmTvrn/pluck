// Moves a flying top through one tick, bouncing as often as it must. It never ends inside anything.
import { alongHeading, angleOf } from '../../../math/index.ts';
import type { Hold, Part, World } from '../../model/index.ts';
import { traceHolds } from '../holds/index.ts';
import type { Contact } from '../table/index.ts';
import { pushOutOfParts, rollOver, strikeByTop, traceParts } from '../table/index.ts';
import type { MotionNotes } from '../top/index.ts';
import { TOP_RADIUS, limitSpeed } from '../top/index.ts';
import { bounceOffHold, sidestep } from './hold-collisions.ts';

const MOST_BOUNCES = 12;
/** Left between the top and what it has just touched, so the next trace starts clear of it. */
const CLEARANCE = 0.02;
/** A Hold this near may have cells round the top. */
const HEMMING_REACH = 330;
/** Hemmed in for about this long, the top slips out between the cells for `time` seconds at `speed` or more. */
const SLIP = { after: 0.9, time: 0.45, speed: 480 } as const;

export function bounceAlong(world: World, motion: MotionNotes, dt: number): void {
  const top = world.top;
  let knocks = 0;
  if (motion.slipLeft <= 0 && easeOutOfCells(world, motion)) knocks++;
  let timeLeft = dt;
  for (let i = 0; i < MOST_BOUNCES && timeLeft > 1e-7; i++) {
    const fromX = top.x;
    const fromY = top.y;
    const toX = fromX + top.vx * timeLeft;
    const toY = fromY + top.vy * timeLeft;
    const touch = traceParts(world, fromX, fromY, toX, toY, TOP_RADIUS);
    const impact = motion.slipLeft > 0 ? undefined : traceHolds(world, fromX, fromY, toX, toY, TOP_RADIUS);
    const t = Math.min(touch ? touch.t : 2, impact ? impact.t : 2);
    if (t > 1) {
      top.x = toX;
      top.y = toY;
      rollOver(world, fromX, fromY, toX, toY);
      break;
    }
    top.x = fromX + (toX - fromX) * t;
    top.y = fromY + (toY - fromY) * t;
    timeLeft *= 1 - t;
    knocks++;
    rollOver(world, fromX, fromY, top.x, top.y);
    if (top.mode !== 'free') return;
    if (touch && touch.t <= t) {
      top.x += touch.nx * CLEARANCE;
      top.y += touch.ny * CLEARANCE;
      bounceOffPart(world, motion, touch.part, touch);
    } else if (impact) {
      top.x += impact.nx * CLEARANCE;
      top.y += impact.ny * CLEARANCE;
      bounceOffHold(world, motion, impact);
    }
    limitSpeed(top);
  }
  if (escapeMovingParts(world, motion)) knocks++;
  limitSpeed(top);
  slipOutIfHemmedIn(world, motion, knocks, dt);
}

function bounceOffPart(world: World, motion: MotionNotes, part: Part, contact: Contact): void {
  const { nx, ny } = contact;
  const closing = strikeByTop(world, part, contact);
  if (part.kind === 'wall') {
    motion.slideLeft = 0.06;
    if (closing > 250) motion.sinceBounce = 0;
    return;
  }
  sidestep(world.top, nx, ny);
  if (closing > 40 || part.kind === 'bumper') motion.sinceBounce = 0;
}

/** Parts that have moved into the top (a flipper swung, a target stood up) push it out, and strike it if they meant to. */
function escapeMovingParts(world: World, motion: MotionNotes): boolean {
  const top = world.top;
  return pushOutOfParts(world, top, TOP_RADIUS, (part, contact) => {
    const isLeaving = top.vx * contact.nx + top.vy * contact.ny >= 0;
    if (isLeaving && part.kind !== 'flipper') return;
    strikeByTop(world, part, contact);
    if (part.kind !== 'wall') motion.sinceBounce = 0;
  });
}

/** Hemmed in by things that moved, it slips out between them rather than rattle for ever. */
function slipOutIfHemmedIn(world: World, motion: MotionNotes, knocks: number, dt: number): void {
  motion.crowding = Math.max(0, motion.crowding + (knocks > 0 ? knocks * dt * 2 : -dt * 1.5));
  if (motion.crowding < SLIP.after) return;
  motion.crowding = 0;
  const hold = hemmingHold(world);
  if (!hold) return;
  const top = world.top;
  motion.slipLeft = SLIP.time;
  const away = angleOf(top.x - hold.x, top.y - hold.y);
  const velocity = alongHeading(away, Math.max(SLIP.speed, Math.hypot(top.vx, top.vy)));
  top.vx = velocity.x;
  top.vy = velocity.y;
  motion.sinceBounce = 0;
}

/** The Hold whose cells are close enough to be hemming the top in. */
const hemmingHold = (world: World): Hold | undefined =>
  world.holds.find(
    (hold) =>
      hold.freedAt === undefined && Math.hypot(hold.x - world.top.x, hold.y - world.top.y) < HEMMING_REACH,
  );

/** The least move there is in each of the four directions. A trace of one that stops at once has found an overlap. */
const PROBES = [
  [0.01, 0],
  [-0.01, 0],
  [0, 0.01],
  [0, -0.01],
] as const;

/** A cell has turned, or grown, into the top: eases it out along the face that touches it. True if one had. */
function easeOutOfCells(world: World, motion: MotionNotes): boolean {
  if (!hemmingHold(world)) return false;
  const top = world.top;
  let wasInside = false;
  for (let i = 0; i < 6; i++) {
    let outX = 0;
    let outY = 0;
    for (const [dx, dy] of PROBES) {
      const impact = traceHolds(world, top.x, top.y, top.x + dx, top.y + dy, TOP_RADIUS - 0.3);
      if (impact && impact.t <= 0) {
        outX += impact.nx;
        outY += impact.ny;
      }
    }
    const size = Math.hypot(outX, outY);
    if (size < 1e-6) break;
    const nx = outX / size;
    const ny = outY / size;
    top.x += nx * 1.2;
    top.y += ny * 1.2;
    wasInside = true;
    const closing = -(top.vx * nx + top.vy * ny);
    if (closing > -120) {
      top.vx += nx * (closing + 120);
      top.vy += ny * (closing + 120);
      motion.sinceBounce = Math.min(motion.sinceBounce, 0.1);
    }
  }
  return wasInside;
}
