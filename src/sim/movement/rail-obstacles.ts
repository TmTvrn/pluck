// Something solid stands across the rail, or has swung on to it. End on, the top springs back along the rail; struck
// from the side, it is knocked off.
import type { Part, Rail, World } from '../../model/index.ts';
import { traceHolds } from '../holds/index.ts';
import type { Contact } from '../table/index.ts';
import { pushOutOfParts, strikeByTop, traceParts } from '../table/index.ts';
import type { MotionNotes } from '../top/index.ts';
import { RAIL_SPRING, forgetSwing } from '../top/index.ts';
import { board, leaveRail } from './boarding.ts';
import { bounceOffHold } from './hold-collisions.ts';

/** A riding top is held up on its point and slips past what it would otherwise brush. */
const RIDING_RADIUS = 14;
/** How squarely, 0..1, the rail must run into a thing for that to count as end on. */
const END_ON = 0.55;
/** A flipper that sends the top away faster than this throws it off the rail even when it struck end on. */
const FLIPPER_THROW = 500;

/** Meets whatever the top ran into on its way here from fromX, fromY. True if that ended its tick on the rail. */
export function meetObstacle(
  world: World,
  motion: MotionNotes,
  rail: Rail,
  fromX: number,
  fromY: number,
): boolean {
  const top = world.top;
  const alongX = Math.cos(top.angle);
  const alongY = Math.sin(top.angle);
  const touch = traceParts(world, fromX, fromY, top.x, top.y, RIDING_RADIUS);
  const impact =
    motion.slipLeft > 0 ? undefined : traceHolds(world, fromX, fromY, top.x, top.y, RIDING_RADIUS);
  if (touch && (!impact || touch.t <= impact.t)) {
    top.x = fromX + (top.x - fromX) * touch.t + touch.nx * 0.05;
    top.y = fromY + (top.y - fromY) * touch.t + touch.ny * 0.05;
    const closing = strikeByTop(world, touch.part, touch);
    const along = touch.nx * alongX + touch.ny * alongY;
    if (Math.abs(along) > END_ON && !throwsOffRail(world, touch.part)) {
      springBack(world, motion, rail, along, closing);
      return true;
    }
  } else if (impact) {
    top.x = fromX + impact.nx * 0.6;
    top.y = fromY + impact.ny * 0.6;
    bounceOffHold(world, motion, impact);
    const along = impact.nx * alongX + impact.ny * alongY;
    if (Math.abs(along) > END_ON) {
      springBack(world, motion, rail, along, 0);
      return true;
    }
  } else if (!isLiftedByFlipper(world)) return false;
  leaveRail(world, motion, rail);
  motion.sinceBounce = 0;
  return true;
}

const throwsOffRail = (world: World, part: Part): boolean =>
  part.kind === 'bumper' ||
  part.kind === 'sling' ||
  (part.kind === 'flipper' && Math.hypot(world.top.vx, world.top.vy) > FLIPPER_THROW);

function springBack(world: World, motion: MotionNotes, rail: Rail, along: number, closing: number): void {
  const speed = Math.sign(along) * Math.max(190, closing * 0.6);
  board(world.top, motion, rail, speed, 0, RAIL_SPRING.hop);
  motion.glideLeft = 0.5;
  forgetSwing(motion.swing);
  motion.swing.last = Math.sign(speed);
}

/** A flipper coming round under a rail lifts the top off it. */
function isLiftedByFlipper(world: World): boolean {
  let isLifted = false;
  const strike = (part: Part, contact: Contact): void => {
    strikeByTop(world, part, contact);
    isLifted = true;
  };
  pushOutOfParts(world, world.top, RIDING_RADIUS, strike, 'flipper');
  return isLifted;
}
