// The playable ground: the lands and the roads between them. Everything else is the wilds.
import { smoothstep } from '../../math/index.ts';
import { LAND_SPECS } from './lands.ts';
import { distanceToSegment } from './part-shapes.ts';
import { ROADS } from './roads.ts';

/** The ground begins to rise this far into the wilds, and has risen fully this much further on. */
const RISE_FROM = 20;
const RISE_OVER = 260;

/** How far outside the playable ground a point is: negative within, positive in the wilds. */
export function distanceOutside(x: number, y: number): number {
  const point = { x, y };
  let least = Infinity;
  for (const land of LAND_SPECS) least = Math.min(least, Math.hypot(x - land.x, y - land.y) - land.r);
  for (const { points, halfWidth } of ROADS)
    for (let i = 1; i < points.length; i++)
      least = Math.min(least, distanceToSegment(point, points[i - 1]!, points[i]!) - halfWidth);
  return least;
}

/** 1 where play happens, 0 deep in the wilds. The ground may rise as this falls. */
export const flatness = (x: number, y: number): number =>
  1 - smoothstep((distanceOutside(x, y) - RISE_FROM) / RISE_OVER);
