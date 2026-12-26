// The shape of a rail, and which one the top is on. On a spiral an angle keeps counting past a turn, from spiral.from to
// spiralEnd. A spiral with no Hold, whose inner radius is its outer one, is an open arc: a ramp.
import { TAU, angleOf, clamp, mod } from '../../../math/index.ts';
import type { Rail, World } from '../../model/index.ts';
import { listIndex } from '../../model/index.ts';

const railsById = listIndex((rails: readonly Rail[]) => new Map(rails.map((rail) => [rail.id, rail])));

export const railById = (world: World, id: string | undefined): Rail | undefined =>
  id === undefined ? undefined : railsById(world.rails).get(id);

/** The rail the top is riding, if it is riding one. */
export const riddenRail = (world: World): Rail | undefined =>
  world.top.mode === 'rail' ? railById(world, world.top.railId) : undefined;

export const railRadiusAt = (rail: Rail, angle: number): number =>
  rail.spiral
    ? rail.r +
      (rail.spiral.inner - rail.r) * clamp((angle - rail.spiral.from) / (rail.spiral.turns * TAU), 0, 1)
    : rail.r;

export const spiralEnd = (rail: Rail): number =>
  rail.spiral ? rail.spiral.from + rail.spiral.turns * TAU : Infinity;

/** Units of radius gained for each radian of angle. */
export const railSlope = (rail: Rail): number =>
  rail.spiral ? (rail.spiral.inner - rail.r) / (rail.spiral.turns * TAU) : 0;

/** The angle to use for a point at this bearing and distance from the middle: on a spiral, the winding that lies closest. */
export function windingAt(rail: Rail, bearing: number, distance: number): number {
  if (!rail.spiral) return bearing;
  const { from } = rail.spiral;
  const end = spiralEnd(rail);
  let angle = from + mod(bearing - from, TAU);
  // Past the end of an open arc: whichever end is nearer.
  if (angle > end) return angle - end < from + TAU - angle ? end : from;
  let closest = angle;
  let least = Infinity;
  for (; angle <= end + 1e-9; angle += TAU) {
    const gap = Math.abs(railRadiusAt(rail, angle) - distance);
    if (gap < least) {
      least = gap;
      closest = angle;
    }
  }
  return closest;
}

/** The rail's radius where it passes a point dx, dy from its middle; nothing if it does not pass that way at all. */
export function railRadiusToward(rail: Rail, dx: number, dy: number, distance: number): number | undefined {
  if (!rail.spiral) return rail.r;
  const bearing = angleOf(dx, dy);
  const isPassed = rail.spiral.from + mod(bearing - rail.spiral.from, TAU) <= spiralEnd(rail);
  return isPassed ? railRadiusAt(rail, windingAt(rail, bearing, distance)) : undefined;
}
