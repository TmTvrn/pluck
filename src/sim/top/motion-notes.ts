// What the picture never needs to know about the top's motion: how the arrows were understood, springs, and short waits.
// sim/top keeps these notes because strikes and grabs disturb them. sim/movement is the only other reader.
import type { Rail, Top } from '../../model/index.ts';
import { privateNotes } from '../../model/index.ts';

/** Stiffness of the critically damped spring that draws the top to a rail's line: hopping lanes, crossing over, landing. */
export const RAIL_SPRING = { hop: 31, cross: 22, latch: 16 } as const;

/** One pair of opposite arrows. */
export interface ArrowAxis {
  /** Which of the two is held: -1, 0 or 1. */
  held: number;
  /** An arrow still held under its opposite. When the opposite lifts, its old meaning comes back. */
  covered: number;
  coveredSwing: number;
}

/** Which way round a rail the hands are asking for: 1 clockwise, -1 counter-clockwise, 0 nothing. */
export interface Swing {
  way: number;
  /** The way before every arrow was let go. */
  before: number;
  /** The last way that was not 0. */
  last: number;
  /** Seconds since it last changed. */
  age: number;
  /** The arrow that began it. */
  arrowX: number;
  arrowY: number;
}

/** A change of lane asked for in the middle of another. */
export interface LaneRequest {
  isOutward: boolean;
  x: number;
  y: number;
  secondsLeft: number;
}

export interface MotionNotes {
  arrows: {
    x: ArrowAxis;
    y: ArrowAxis;
    /** Seconds since every arrow was let go. */
    looseFor: number;
  };
  swing: Swing;
  /** Distance from the rail's line, outward, and how it is closing. */
  spring: { offset: number; speed: number; stiffness: number };

  // On a rail. Waits count down in seconds.
  hopLeft: number;
  nextLane: LaneRequest | undefined;
  /** It has just crossed to a touching rail, and does not cross back at once. */
  crossedLeft: number;
  /** Distance to the touching rail last tick: it crosses where that is least. */
  touchingGap: number;
  /** It coasts more freely after a surge or a landing. */
  glideLeft: number;

  // In the open.
  airTime: number;
  sinceBounce: number;
  /** The rail it last left is let alone until the top is clear of it. */
  leftRail: { id: Rail['id'] | undefined; waitLeft: number };
  /** Just touched steel: it slides free. */
  slideLeft: number;
  bumpQuietLeft: number;
  ramRestLeft: number;
  /** Hemmed in for too long, it slips through cells for a moment. */
  slipLeft: number;
  crowding: number;

  /** A press of the surge that has yet to be answered. */
  surgeAskedLeft: number;
  /** Seconds a hold on the top still has, and how long past that it has been kept. */
  grip: { left: number; overdue: number };
  /** 1 when struck, and fading: it wobbles. */
  jolt: number;
  /** Where the last tick left it. Found anywhere else, it was put there by someone. */
  lastSeen: { railId: string | undefined; x: number; y: number };
}

/** Long enough ago that it no longer matters. */
const LONG_AGO = 9;

const restingAxis = (): ArrowAxis => ({ held: 0, covered: 0, coveredSwing: 0 });

export const motionOf = privateNotes((top: Top): MotionNotes => ({
  arrows: { x: restingAxis(), y: restingAxis(), looseFor: LONG_AGO },
  swing: { way: 0, before: 0, last: 1, age: 0, arrowX: 0, arrowY: 0 },
  spring: { offset: 0, speed: 0, stiffness: RAIL_SPRING.hop },
  hopLeft: 0,
  nextLane: undefined,
  crossedLeft: 0,
  touchingGap: Infinity,
  glideLeft: 0,
  airTime: 0,
  sinceBounce: LONG_AGO,
  leftRail: { id: undefined, waitLeft: 0 },
  slideLeft: 0,
  bumpQuietLeft: 0,
  ramRestLeft: 0,
  slipLeft: 0,
  crowding: 0,
  surgeAskedLeft: 0,
  grip: { left: 0, overdue: 0 },
  jolt: 0,
  lastSeen: { railId: top.railId, x: top.x, y: top.y },
}));

export function forgetSwing(swing: Swing): void {
  swing.way = swing.before = 0;
}
