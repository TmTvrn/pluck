// The island of the Cup: one great dish in the sea, benches round the north of it, and the spring you come in over.
import type { Vec } from '../../math/index.ts';
import type { Land } from '../../engine/model/index.ts';

export const CUP_ISLE = 610;
export const DISH_R = 330;

const at = (angle: number, r: number): Vec => ({ x: Math.cos(angle) * r, y: Math.sin(angle) * r });
/** Where those you have beaten sit down to watch, from left to right. */
export const SEATS: readonly Vec[] = Array.from({ length: 6 }, (_, i) =>
  at((-170 + i * 32) * (Math.PI / 180), 482),
);
/** Everybody else sits behind them, in two rows. */
export const BENCHES: readonly (Vec & { row: number })[] = [
  ...Array.from({ length: 19 }, (_, i) => ({ ...at((-176 + i * 9.55) * (Math.PI / 180), 585), row: 0 })),
  ...Array.from({ length: 21 }, (_, i) => ({ ...at((-177 + i * 8.7) * (Math.PI / 180), 652), row: 1 })),
];

export const CUP_LAND: Land = {
  id: 'cup',
  name: 'The Cup',
  creature: 'The Cup',
  floor: [{ ax: 0, ay: 0, bx: 0, by: 0, r: CUP_ISLE }],
  bounds: { x0: -1024, x1: 1024, y0: -1024, y1: 1024 },
  isle: true,
  start: { x: 0, y: 470 },
  overlook: { x: 0, y: 470 },
  hollows: [],
  wilds: 1e6,
  rests: [{ x: 0, y: 470 }],
  grooves: [],
  trails: [],
  stalks: [],
  dish: {
    x: 0,
    y: 0,
    r: DISH_R,
    rival: 'pip',
    guests: ['posy', 'twill', 'clank', 'drip', 'tick'],
    colours: ['#5b2fc4', '#fff0d2'],
  },
  // A meadow that goes from gold in the west to the blue of the sea in the east.
  tintAt: (x, y) => Math.max(1, Math.min(3, 2 + x / 760 + 0.25 * Math.sin(y * 0.006 + x * 0.002))),
};
