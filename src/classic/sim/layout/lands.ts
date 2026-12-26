// The six lands: where each lies, and what must be free before it opens.
import type { Vec } from '../../../math/index.ts';
import { pointAt } from '../../../math/index.ts';
import type { LandId } from '../../model/index.ts';

export interface LandSpec extends Vec {
  id: LandId;
  r: number;
  /** Lands whose Holds must all be freed before this one opens. */
  after: readonly LandId[];
}

export const LAND_SPECS: readonly LandSpec[] = [
  { id: 'suede', x: 0, y: 0, r: 1150, after: [] },
  { id: 'gill', x: -2300, y: -700, r: 1150, after: ['suede'] },
  { id: 'pith', x: 2250, y: -1000, r: 1150, after: ['suede'] },
  { id: 'marrow', x: -1550, y: 1800, r: 1150, after: ['suede'] },
  { id: 'tendon', x: 1700, y: 1680, r: 1150, after: ['suede'] },
  { id: 'plaster', x: 0, y: -2750, r: 1400, after: ['gill', 'pith', 'marrow', 'tendon'] },
];

export const landSpec = (landId: LandId): LandSpec => LAND_SPECS.find((land) => land.id === landId)!;

/** The land a place belongs to: the one whose edge is nearest, or that it lies deepest within. */
export function landAt(x: number, y: number): LandId {
  let nearest: LandId = 'suede';
  let least = Infinity;
  for (const land of LAND_SPECS) {
    const outside = Math.hypot(x - land.x, y - land.y) - land.r;
    if (outside < least) {
      least = outside;
      nearest = land.id;
    }
  }
  return nearest;
}

export const DEGREE = Math.PI / 180;

/** A place in a land in clock terms: degrees clockwise from up, and distance out from the Hold in the middle. */
export type ClockPosition = readonly [degrees: number, distance: number];

export const atClock = (landId: LandId, [degrees, distance]: ClockPosition): Vec =>
  pointAt(landSpec(landId), degrees * DEGREE, distance);
