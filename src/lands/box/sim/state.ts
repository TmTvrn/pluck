// What the Music Box has besides thieves: its rows of chimes, the rings that run out over its floor, and how Old Hum
// stands. Plain data, made fresh with every game and kept beside its world.
import type { Vec } from '../../../math/index.ts';
import type { World } from '../../../engine/model/index.ts';
import type { Course } from './land.ts';
import { COURSES } from './land.ts';
import { HUM } from './tuning.ts';

export interface Row extends Course {
  /** world.time at which each bar was last struck, or -9. */
  struck: number[];
  /** The bar before, how many in a row by now, and which way. */
  last: number;
  count: number;
  way: number;
  /** Seconds before it can be played again. */
  rest: number;
}

/** Runs out over the floor: yours from a chord, or a drummer's. */
export interface Ripple extends Vec {
  r: number;
  to: number;
  speed: number;
  isYours: boolean;
  /** Whom it has met already. You are -1. */
  met: number[];
  tint: number;
}

/** A note on its way down to the floor. */
export interface Note extends Vec {
  in: number;
  tint: number;
  gives: boolean;
}

export interface Blade {
  holds: number;
  /** Struck just now, 1 to 0. */
  jolt: number;
  /** 0..1 while it is folded out again. */
  grown: number;
  /** On its own way out and back. */
  isOut: boolean;
}
export interface Thrown extends Vec {
  blade: number;
  since: number;
  angle: number;
  way: number;
  hasHit: boolean;
}

export interface Box {
  rows: Row[];
  ripples: Ripple[];
  notes: Note[];
  blades: Blade[];
  thrown: Thrown[];
  /** How far its blades have turned; where its low side is, and how far it leans, 0..1. */
  turn: number;
  low: number;
  lean: number;
  /** The scraping edge: where it started, which way, 0..1 how far it has got. While it is coming `at` is 0. */
  scrape?: { from: number; way: number; at: number; hasHit: boolean };
  /** The blades about to fly, and where. */
  aims: { angle: number; way: number }[];
  /** 0..1 of the spin you have given back. */
  spun: number;
}

const all = new WeakMap<World, Box>();
export function boxOf(world: World): Box {
  let box = all.get(world);
  if (!box) {
    box = {
      rows: COURSES.map((course) => ({
        ...course,
        struck: course.bars.map(() => -9),
        last: -1,
        count: 0,
        way: 0,
        rest: 0,
      })),
      ripples: [],
      notes: [],
      blades: Array.from({ length: HUM.blades }, () => ({
        holds: HUM.holds,
        jolt: 0,
        grown: 1,
        isOut: false,
      })),
      thrown: [],
      turn: 0,
      low: Math.PI / 2,
      lean: 0.15,
      aims: [],
      spun: 0,
    };
    all.set(world, box);
  }
  return box;
}
