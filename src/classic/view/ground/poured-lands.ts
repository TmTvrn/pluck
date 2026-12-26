// The last land is made of the other five: each freed land pours back into it, in wedges that wind toward the middle.
import { TAU } from '../../../math/index.ts';
import type { LandSpot } from './land-borders.ts';

/** Clockwise from up: where each wedge starts, in turns, and the index of the land that fills it. They stand the way the lands really lie. */
const WEDGES: readonly (readonly [start: number, land: number])[] = [
  [0, 2],
  [0.32, 4],
  [0.444, 0],
  [0.556, 3],
  [0.68, 1],
];

/** Fills `spot` with the land that was poured here. x, y are measured from the middle of the last land. */
export function findPouredLand(x: number, y: number, spot: LandSpot): void {
  const radius = Math.hypot(x, y);
  let turn =
    Math.atan2(x, -y) / TAU +
    (1400 - radius) / 6500 +
    0.012 * Math.sin(radius / 150 + 1) +
    0.006 * Math.sin(radius / 61);
  turn -= Math.floor(turn);
  let toSeam = 1;
  for (const [start, land] of WEDGES) {
    if (turn >= start) spot.land = land;
    const away = Math.abs(turn - start);
    toSeam = Math.min(toSeam, away, 1 - away);
  }
  spot.toSeam = toSeam * TAU * radius;
}

const wedgeGlsl = ([start, land]: readonly [number, number]): string => /* glsl */ `
  away = abs(turn - ${start.toFixed(4)});
  if (turn >= ${start.toFixed(4)}) land = ${land};
  toSeam = min(toSeam, min(away, 1. - away));`;

/** The same as findPouredLand, for shaders. */
export const POURED_LAND_GLSL = /* glsl */ `
int pouredLandAt(vec2 at, out float toSeam) {
  float radius = length(at);
  float turn = fract(
    atan(at.x, -at.y) / 6.28318 + (1400. - radius) / 6500.
    + .012 * sin(radius / 150. + 1.) + .006 * sin(radius / 61.)
  );
  int land = ${WEDGES.at(-1)![1]};
  float away;
  toSeam = 1.;
  ${WEDGES.map(wedgeGlsl).join('')}
  toSeam = toSeam * 6.28318 * radius;
  return land;
}
`;
