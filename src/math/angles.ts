import { mod } from './scalars.ts';
import type { Vec } from './vectors.ts';

// Every angle in the game: 0 points up the screen (-y), clockwise is positive.
export const TAU = Math.PI * 2;

/** Signed turn from one heading to another by the shorter way round, -PI..PI. */
export const shortestTurn = (from: number, to: number): number => mod(to - from + Math.PI, TAU) - Math.PI;

/** Heading of the direction (x, y), 0..TAU. */
export const angleOf = (x: number, y: number): number => mod(Math.atan2(x, -y), TAU);

/** The point at `radius` from `centre` on heading `angle`. */
export const pointAt = (centre: Vec, angle: number, radius: number): Vec => ({
  x: centre.x + Math.sin(angle) * radius,
  y: centre.y - Math.cos(angle) * radius,
});
