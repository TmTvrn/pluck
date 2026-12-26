// The soft membranes across every way into a closed land.
import { angleOf } from '../../../math/index.ts';
import type { LandId } from '../../model/index.ts';
import { DEGREE, atClock } from './lands.ts';
import type { PartSpec } from './part-shapes.ts';

/** Each is an arc of gates, in degrees round its land, at a distance out from its Hold. */
const MEMBRANES: readonly { land: LandId; from: number; to: number; distance: number }[] = [
  { land: 'gill', from: 80, to: 134, distance: 1200 },
  { land: 'pith', from: 219, to: 273, distance: 1200 },
  { land: 'marrow', from: 14, to: 100, distance: 1200 },
  { land: 'tendon', from: 261, to: 341, distance: 1200 },
  { land: 'plaster', from: 167, to: 193, distance: 1565 },
  { land: 'plaster', from: 216, to: 240.6, distance: 1670 },
  { land: 'plaster', from: 115.6, to: 140.2, distance: 1650 },
];
/** About how long one straight piece of membrane is, and half how thick. */
const PIECE = 190;
const HALF_THICKNESS = 13;

export function layMembranes(): PartSpec[] {
  const gates: PartSpec[] = [];
  for (const { land, from, to, distance } of MEMBRANES) {
    const pieces = Math.round(((to - from) * DEGREE * distance) / PIECE);
    for (let i = 0; i < pieces; i++) {
      const start = atClock(land, [from + ((to - from) * i) / pieces, distance]);
      const end = atClock(land, [from + ((to - from) * (i + 1)) / pieces, distance]);
      const number = gates.filter((gate) => gate.land === land).length + 1;
      gates.push({
        id: `${land}:gate${number}`,
        kind: 'gate',
        land,
        x: start.x,
        y: start.y,
        x2: end.x,
        y2: end.y,
        r: HALF_THICKNESS,
        angle: angleOf(end.x - start.x, end.y - start.y),
        bank: `land:${land}`,
      });
    }
  }
  return gates;
}
