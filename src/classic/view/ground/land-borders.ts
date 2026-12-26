// Which land a point belongs to. The borders wander, and the shaders draw the very same ones.
import { LAND_SPECS } from '../../sim/layout/index.ts';
import type { LandId } from '../../model/index.ts';

/** The lands in order. A land's index in here is its number everywhere in the view, shaders included. */
export const LAND_IDS: readonly LandId[] = LAND_SPECS.map((land) => land.id);

/** Where a point lies among the lands. */
export interface LandSpot {
  /** Index in LAND_IDS. */
  land: number;
  /** Distance to the seam with the next land. */
  toSeam: number;
}

/** Fills `spot` with the land at a point. */
export function findLand(x: number, y: number, spot: LandSpot): void {
  const wanderedX = x + 46 * Math.sin(y / 290) + 20 * Math.sin(y / 113);
  const wanderedY = y + 46 * Math.sin(x / 270) + 20 * Math.sin(x / 127);
  let nearest = 1e9;
  let second = 1e9;
  for (let i = 0; i < LAND_SPECS.length; i++) {
    const land = LAND_SPECS[i]!;
    const distance = Math.hypot(wanderedX - land.x, wanderedY - land.y) - land.r;
    if (distance < nearest) {
      second = nearest;
      nearest = distance;
      spot.land = i;
    } else if (distance < second) second = distance;
  }
  spot.toSeam = (second - nearest) / 2;
}

/** The same as findLand, for shaders. Needs `uLand`, whose xyz is each land's centre and radius. */
export const LAND_AT_GLSL = /* glsl */ `
int landAt(vec2 at, out float toSeam) {
  at += 46. * sin(at.yx / vec2(290., 270.)) + 20. * sin(at.yx / vec2(113., 127.));
  float nearest = 1e9, second = 1e9;
  int land = 0;
  for (int i = 0; i < ${LAND_SPECS.length}; i++) {
    float away = distance(at, uLand[i].xy) - uLand[i].z;
    if (away < nearest) {
      second = nearest;
      nearest = away;
      land = i;
    } else if (away < second) second = away;
  }
  toSeam = (second - nearest) * .5;
  return land;
}
`;
