// x,y is the pivot and x2,y2 the tip at rest. `state` runs 0 to 1 through a swing of FLIPPER_SHAPE.swing radians, clockwise
// when side is 1. To draw one, use flipperTip.
import type { Vec } from '../../../math/index.ts';
import { angleOf, clamp, shortestTurn } from '../../../math/index.ts';
import type { Part, World } from '../../model/index.ts';
import { privateNotes } from '../../model/index.ts';
import { FLIPPER_SHAPE } from '../layout/index.ts';
import { TOP_RADIUS } from '../top/index.ts';
import type { PartBehaviour } from './part-behaviour.ts';
import { always, sendOff } from './part-behaviour.ts';
import { flippersOf } from './part-index.ts';
import { halfThickness } from './shapes.ts';

export const FLIPPER = {
  /** How fast the end of any flipper travels: a longer one swings slower. */
  tip: 900,
  /** Seconds it stays up, and seconds it takes to fall. */
  stay: 0.1,
  down: 0.24,
  /** Bounce of a swinging and a resting flipper. */
  live: 0.22,
  rest: 0.35,
  /** It throws between these speeds. */
  least: 430,
  most: 1100,
} as const;

interface Stroke {
  /** Turning speed now, rad/s, clockwise. */
  omega: number;
  /** This swing has already thrown the top: one stroke, one blow. */
  isSpent: boolean;
  stayLeft: number;
}
const strokeOf = privateNotes((): Stroke => ({ omega: 0, isSpent: false, stayLeft: 0 }));

const sideOf = (part: Part): number => part.side ?? 1;
const lengthOf = (part: Part): number => Math.hypot(part.x2 - part.x, part.y2 - part.y);
const secondsToRise = (part: Part): number => (FLIPPER_SHAPE.swing * lengthOf(part)) / FLIPPER.tip;
const isRising = (part: Part): boolean => strokeOf(part).omega * sideOf(part) > 0;

/** Where the far end of a flipper is now. */
export function flipperTip(part: Part): Vec {
  const angle = sideOf(part) * FLIPPER_SHAPE.swing * part.state;
  const dx = part.x2 - part.x;
  const dy = part.y2 - part.y;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return { x: part.x + dx * cos - dy * sin, y: part.y + dx * sin + dy * cos };
}

/** A flipper that has thrown the top lets it by for the rest of the stroke. */
export const isDoneWithTop = (part: Part): boolean =>
  part.state !== 0 && strokeOf(part).isSpent && isRising(part);

export const flipper: PartBehaviour = {
  isSolid: always,
  isHitBy: (part) => strokeOf(part).omega !== 0,
  bounce(part, bounce) {
    const stroke = strokeOf(part);
    const { x, y, nx, ny } = bounce.contact;
    const surfaceX = -(y - part.y) * stroke.omega;
    const surfaceY = (x - part.x) * stroke.omega;
    const lift = surfaceX * nx + surfaceY * ny;
    const closing = bounce.closing + lift;
    if (closing <= 0 || (bounce.isTop && stroke.isSpent && lift > 0)) return;
    if (lift <= 60) {
      sendOff(bounce, bounce.closing * FLIPPER.rest);
      return;
    }
    sendOff(bounce, clamp(lift + closing * FLIPPER.live, FLIPPER.least, FLIPPER.most));
    if (bounce.isTop) stroke.isSpent = true;
  },
  update(_, part, dt) {
    const stroke = strokeOf(part);
    if (isRising(part)) {
      part.state = Math.min(1, part.state + dt / secondsToRise(part));
      if (part.state >= 1) {
        stroke.omega = 0;
        stroke.stayLeft = FLIPPER.stay;
      }
    } else if (stroke.stayLeft > 0) stroke.stayLeft -= dt;
    else if (part.state > 0) {
      part.state = Math.max(0, part.state - dt / FLIPPER.down);
      stroke.omega = part.state > 0 ? (-sideOf(part) * FLIPPER_SHAPE.swing) / FLIPPER.down : 0;
    } else stroke.omega = 0;
  },
};

/** Would the surge key swing a flipper just now? For prompts, bots and lamps. */
export function flipperInReach(world: World): Part | undefined {
  const top = world.top;
  if (top.mode !== 'free' && top.mode !== 'rail') return undefined;
  return flippersOf(world).find(
    (part) =>
      Math.abs(part.x - top.x) < 260 &&
      Math.abs(part.y - top.y) < 260 &&
      isReady(part) &&
      (wouldStrike(part, top.x, top.y) || wouldStrike(part, top.x + top.vx * 0.07, top.y + top.vy * 0.07)),
  );
}

/** Swings whatever flippers have the top in reach. False if none do. */
export function swingFlipper(world: World): boolean {
  const first = flipperInReach(world);
  if (!first) return false;
  const top = world.top;
  for (const part of flippersOf(world)) {
    const isAlsoInReach =
      isReady(part) && Math.hypot(part.x - top.x, part.y - top.y) < 320 && wouldStrike(part, top.x, top.y);
    if (part === first || isAlsoInReach) swing(world, part);
  }
  return true;
}

function swing(world: World, part: Part): void {
  const stroke = strokeOf(part);
  stroke.omega = (sideOf(part) * FLIPPER_SHAPE.swing) / secondsToRise(part);
  stroke.isSpent = false;
  part.lit = 1;
  const { x, y } = flipperTip(part);
  world.events.push({ type: 'part', kind: 'flipper', id: part.id, x, y, nx: 0, ny: 0, speed: 0 });
}

/** Down, or nearly, and not already on its way up. */
const isReady = (part: Part): boolean => part.state < 0.3 && !isRising(part);

/** If the top were at x,y, would swinging now send it somewhere? */
function wouldStrike(part: Part, x: number, y: number): boolean {
  const distance = Math.hypot(x - part.x, y - part.y);
  if (distance > lengthOf(part) + TOP_RADIUS + 8 || distance < 14) return false;
  const restAngle = angleOf(part.x2 - part.x, part.y2 - part.y);
  const ahead = shortestTurn(restAngle, angleOf(x - part.x, y - part.y)) * sideOf(part);
  const topWidth = Math.asin(Math.min(1, (TOP_RADIUS + halfThickness(part)) / distance));
  return ahead > -0.12 && ahead < FLIPPER_SHAPE.swing + topWidth * 0.85;
}
