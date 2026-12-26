// What the Moon Pool has besides thieves: its whirlpools, and the moons round Gulp. Plain data, made fresh with every game
// and kept beside its world.
import type { World } from '../../../engine/model/index.ts';
import type { Spring } from './land.ts';
import { SPRINGS } from './land.ts';

export interface Well extends Spring {
  /** Seconds before it takes anybody again. */
  rest: number;
  /** 1 when something has just gone down or come up, then less. For the picture. */
  gulped: number;
}

/** On your way from one eye to the other. */
export interface Dive {
  from: number;
  to: number;
  since: number;
  /** Which way you come out. */
  angle: number;
}

export interface Moon {
  id: number;
  /** Which round it belongs to. */
  place: number;
  angle: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** An index into TINTS. */
  tint: number;
  isLoose: boolean;
  /** Knocks it still takes. */
  holds: number;
  /** Seconds in which it would hurt you. */
  hot: number;
  /** 0..1 while it comes up. */
  grown: number;
  /** Struck just now, 1 to 0. */
  jolt: number;
}

/** A ring of water running out from Gulp, with ways through. */
export interface Tide {
  r: number;
  gaps: readonly number[];
  hasHit: boolean;
}

export interface Pool {
  wells: Well[];
  dive?: Dive;
  moons: Moon[];
  tides: Tide[];
  /** Where the next tide leaves its gaps, while it is coming. */
  gaps: number[];
  /** The moon that is about to be thrown, and which way. */
  fall?: { moon: Moon; angle: number };
  /** 0..1: how hard Gulp is breathing in. */
  breath: number;
}

const all = new WeakMap<World, Pool>();
export function poolOf(world: World): Pool {
  let pool = all.get(world);
  if (!pool) {
    pool = {
      wells: SPRINGS.map((spring) => ({ ...spring, rest: 0, gulped: 0 })),
      moons: [],
      tides: [],
      gaps: [],
      breath: 0,
    };
    all.set(world, pool);
  }
  return pool;
}
