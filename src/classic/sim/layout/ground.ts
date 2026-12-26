// The playable ground: the lands and the roads between them. Everything else is the wilds.
import { clamp, smoothstep } from '../../../math/index.ts';
import { LAND_SPECS } from './lands.ts';
import { ROADS } from './roads.ts';

/** The ground begins to rise this far into the wilds, and has risen fully this much further on. */
const RISE_FROM = 20;
const RISE_OVER = 260;

/** Every straight stretch of road. */
const STRETCHES = ROADS.flatMap(({ points, halfWidth }) =>
  points.slice(1).map((end, i) => {
    const { x, y } = points[i]!;
    const dx = end.x - x;
    const dy = end.y - y;
    return { x, y, dx, dy, lengthSquared: dx * dx + dy * dy, halfWidth };
  }),
);

/** Whether (dx, dy) may be shorter than `reach`. Quicker than its length, and never wrong to say no. */
const mayBeWithin = (dx: number, dy: number, reach: number): boolean =>
  reach > 0 && dx * dx + dy * dy < reach * reach * (1 + 1e-9);

/** How far outside the playable ground a point is: negative within, positive in the wilds.
 * Building the view asks this many thousands of times, so only what may be nearest is measured exactly. */
export function distanceOutside(x: number, y: number): number {
  let least = Infinity;
  for (const land of LAND_SPECS) {
    const dx = x - land.x;
    const dy = y - land.y;
    if (mayBeWithin(dx, dy, least + land.r)) least = Math.min(least, Math.hypot(dx, dy) - land.r);
  }
  for (const road of STRETCHES) {
    const fromX = x - road.x;
    const fromY = y - road.y;
    const t = clamp((fromX * road.dx + fromY * road.dy) / road.lengthSquared, 0, 1);
    const dx = fromX - road.dx * t;
    const dy = fromY - road.dy * t;
    if (mayBeWithin(dx, dy, least + road.halfWidth))
      least = Math.min(least, Math.hypot(dx, dy) - road.halfWidth);
  }
  return least;
}

/** 1 where play happens, 0 deep in the wilds. The ground may rise as this falls. */
export const flatness = (x: number, y: number): number =>
  1 - smoothstep((distanceOutside(x, y) - RISE_FROM) / RISE_OVER);
