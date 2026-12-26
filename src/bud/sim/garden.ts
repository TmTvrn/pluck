// The garden, where the Bud lives. So far only its bowl.
import type { Land } from '../../white/model/index.ts';
import type { Country } from '../../white/sim/index.ts';
import { Bud } from './bud.ts';

const GARDEN_LAND: Land = {
  id: 'garden',
  name: 'The Shy Garden',
  creature: 'The Bud',
  floor: [
    { ax: 0, ay: 0, bx: 0, by: 0, r: 840 },
    { ax: 0, ay: 700, bx: 0, by: 1200, r: 260 },
  ],
  bounds: { x0: -1504, x1: 1504, y0: -1024, y1: 2048 },
  start: { x: 0, y: 1100 },
  overlook: { x: 0, y: 700 },
  hollows: [],
  wilds: 2048,
  rests: [
    { x: 0, y: 1100 },
    { x: 0, y: 700 },
  ],
  grooves: [
    { x: 0, y: 0, r: 500 },
    { x: 0, y: 0, r: 670 },
  ],
  trails: [],
  stalks: [],
  tintAt: (x, y) => Math.max(0, Math.min(4, 2 + 2 * Math.sin(x * 0.0021) + 0.6 * Math.cos(y * 0.003))),
};

export const GARDEN: Country = {
  land: GARDEN_LAND,
  first: [],
  second: [],
  creature: (world) => new Bud(world),
};
