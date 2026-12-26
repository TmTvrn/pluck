// What every framing is made of: a place for the lens, and how eagerly to go there.
import type { Pose } from './lens.ts';

export interface Framing extends Pose {
  /** Spring rates: for the place, and for everything else. */
  moveRate: number;
  turnRate: number;
}

/** Whoever is watching. */
export interface Viewer {
  /** Width of the screen over its height. */
  aspect: number;
  /** They have asked for less motion. */
  isCalm: boolean;
}

/** A phone held upright. */
export const isUpright = ({ aspect }: Viewer): boolean => aspect < 0.8;

/** Part of the way from a to b: t is 0..1. */
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
