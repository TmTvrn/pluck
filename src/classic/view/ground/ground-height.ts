// The true height of the ground: 0 wherever play happens, except in the dish of a well, rising into the wilds.
import { smoothBetween, valueNoise } from '../../../math/index.ts';
import type { LandId } from '../../model/index.ts';
import { LAND_SPECS, PART_SPECS, WELL_DISH, distanceOutside } from '../../sim/layout/index.ts';
import type { LandSpot } from './land-borders.ts';
import { LAND_IDS, findLand } from './land-borders.ts';
import type { Relief } from './land-relief.ts';
import { makeRelief, shapeRelief } from './land-relief.ts';

/** How many times higher than on the table each land's relief really stands out in the wilds. */
const WILD_RELIEF: Record<LandId, number> = {
  suede: 2.1,
  gill: 3.6,
  pith: 3.2,
  marrow: 2.6,
  tendon: 2.8,
  plaster: 2.6,
};
/** Depth of a well's dish as a share of its radius. */
const DISH_DEPTH = 0.72;

const WELLS = PART_SPECS.filter((part) => part.kind === 'well').map((part) => ({
  x: part.x,
  y: part.y,
  r: part.r * WELL_DISH,
}));

/** Everything there is to know about one spot of ground. */
export interface GroundSample extends LandSpot {
  /** Distance to the playable ground, 0 or less within it. */
  outside: number;
  /** 0 where play happens, 1 deep in the wilds. */
  wildness: number;
  relief: Relief;
  /** The relief's height in units: how the surface looks, not how high it is. */
  reliefHeight: number;
  /** The true height. */
  height: number;
}
export const makeGroundSample = (): GroundSample => ({
  land: 0,
  toSeam: 0,
  outside: 0,
  wildness: 0,
  relief: makeRelief(),
  reliefHeight: 0,
  height: 0,
});

/** Works out everything about a spot at once. */
export function sampleGround(x: number, y: number, sample: GroundSample): void {
  findLand(x, y, sample);
  sample.outside = distanceIntoWilds(x, y);
  sample.wildness = wildnessAt(sample.outside);
  sample.reliefHeight = shapeRelief(x, y, sample, sample.relief);
  sample.height = wellDepthAt(x, y) || (sample.wildness > 0 ? wildHeight(x, y, sample) : 0);
}

const scratch = makeGroundSample();
/** Just the height, which is quick to answer where play happens. */
export function groundAt(x: number, y: number): number {
  const depth = wellDepthAt(x, y);
  if (depth) return depth;
  scratch.outside = distanceIntoWilds(x, y);
  scratch.wildness = wildnessAt(scratch.outside);
  if (scratch.wildness <= 0) return 0;
  findLand(x, y, scratch);
  scratch.reliefHeight = shapeRelief(x, y, scratch, scratch.relief);
  return wildHeight(x, y, scratch);
}

/** Distance to the playable ground, 0 or less within it. */
function distanceIntoWilds(x: number, y: number): number {
  // Most points anybody asks about lie inside a land. That is quick to see, without measuring every road.
  for (const land of LAND_SPECS) {
    const dx = x - land.x;
    const dy = y - land.y;
    if (dx * dx + dy * dy < land.r * land.r) return 0;
  }
  return distanceOutside(x, y);
}

const wildnessAt = (outside: number): number => smoothBetween(20, 280, outside);

/** The ground out here rises in its land's own manner, in lumps, higher the further out. */
function wildHeight(x: number, y: number, { land, outside, wildness, reliefHeight }: GroundSample): number {
  const rise = smoothBetween(0, 420, outside) * 95 + smoothBetween(300, 1300, outside) * 190;
  const lump = valueNoise(x / 430, y / 430, 61);
  return wildness * (reliefHeight * WILD_RELIEF[LAND_IDS[land]!] + rise * (0.35 + 1.1 * lump) + 12);
}

/** How far below the table a point is: negative within the dish of a well, 0 elsewhere. */
export function wellDepthAt(x: number, y: number): number {
  for (const well of WELLS) {
    const dx = x - well.x;
    const dy = y - well.y;
    const distance = dx * dx + dy * dy;
    if (distance < well.r * well.r) return dishDepthAt(Math.sqrt(distance) / well.r) * well.r;
  }
  return 0;
}

/** How deep a dish is, `share` of the way from its middle (0) to its rim (1), as a share of its radius. */
export const dishDepthAt = (share: number): number => {
  const inward = 1 - Math.min(1, share);
  return -DISH_DEPTH * inward * inward * (1.6 - 0.6 * inward);
};
