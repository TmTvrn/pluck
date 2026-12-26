// The map of the Wheelhouse: round workshops on a string, each with a floor that turns. A little wheel by the shore, one
// great wheel, three that turn each other, two inside each other going opposite ways, and at the end the wheel of Lump.
import type { Vec } from '../../../math/index.ts';
import type { Land } from '../../../engine/model/index.ts';

const START = { x: 700, y: 8780 };
export const FIRST = { x: 640, y: 8060 };
export const TURN = { x: -300, y: 7050 };
export const GEARS = { x: 420, y: 4820 };
export const NEST = { x: -450, y: 2640 };

/** A round piece of floor that turns. */
export interface Course extends Vec {
  /** Where it begins and ends, from its middle. */
  r0: number;
  r: number;
  /** How fast it goes when nobody touches it. */
  rest: number;
  /** Running round in this groove drives it. */
  groove?: number;
  /** It is turned by this other wheel, rim to rim, the other way round. */
  gear?: number;
  isLump?: boolean;
}
export const COURSES: readonly Course[] = [
  { ...FIRST, r0: 0, r: 225, rest: 0.55, groove: 7 },
  { ...TURN, r0: 0, r: 400, rest: 0.34, groove: 3 },
  { ...GEARS, r0: 0, r: 300, rest: -0.42, groove: 4 },
  { x: GEARS.x - 500, y: GEARS.y, r0: 0, r: 190, rest: 0, gear: 2 },
  { x: GEARS.x + 500, y: GEARS.y, r0: 0, r: 190, rest: 0, gear: 2 },
  { ...NEST, r0: 262, r: 520, rest: 0.3, groove: 5 },
  { ...NEST, r0: 0, r: 218, rest: -0.6, groove: 6 },
  { x: 0, y: 0, r0: 0, r: 440, rest: 0, groove: 1, isLump: true },
];

export const WHEEL_LAND: Land = {
  id: 'wheel',
  name: 'The Wheelhouse',
  creature: 'Lump',
  floor: [
    { ax: 700, ay: 8780, bx: 700, by: 8780, r: 470 },
    { ax: 700, ay: 8780, bx: 640, by: 8060, r: 330 },
    { ax: 640, ay: 8060, bx: 640, by: 8060, r: 400 },
    { ax: 640, ay: 8060, bx: -300, by: 7050, r: 290 },
    { ax: TURN.x, ay: TURN.y, bx: TURN.x, by: TURN.y, r: 780 },
    // Round the back of it.
    { ax: 640, ay: 8060, bx: 1080, by: 7000, r: 215 },
    { ax: 1080, ay: 7000, bx: 800, by: 5900, r: 225 },
    { ax: -300, ay: 7050, bx: 60, by: 5850, r: 260 },
    { ax: 60, ay: 5850, bx: 420, by: 4820, r: 270 },
    { ax: 800, ay: 5900, bx: 420, by: 4820, r: 250 },
    { ax: GEARS.x, ay: GEARS.y, bx: GEARS.x, by: GEARS.y, r: 800 },
    // The drying yard: quiet, rows of pots.
    { ax: 420, ay: 4820, bx: -820, by: 4060, r: 255 },
    { ax: -900, ay: 3960, bx: -900, by: 3960, r: 400 },
    { ax: -900, ay: 3960, bx: -450, by: 2640, r: 260 },
    { ax: 420, ay: 4820, bx: 1050, by: 3650, r: 220 },
    { ax: 1050, ay: 3650, bx: 200, by: 2640, r: 225 },
    { ax: NEST.x, ay: NEST.y, bx: NEST.x, by: NEST.y, r: 810 },
    // The last rest, the squeeze, and Lump.
    { ax: -450, ay: 2640, bx: 760, by: 1560, r: 290 },
    { ax: 760, ay: 1420, bx: 760, by: 1420, r: 460 },
    { ax: 760, ay: 1420, bx: 80, by: 720, r: 245 },
    { ax: 0, ay: 0, bx: 0, by: 0, r: 850 },
    // The back way.
    { ax: -450, ay: 2640, bx: -1050, by: 1480, r: 225 },
    { ax: -1000, ay: 1380, bx: -1000, by: 1380, r: 415 },
    { ax: -1050, ay: 1380, bx: -420, by: 520, r: 225 },
  ],
  bounds: { x0: -1504, x1: 1504, y0: -1024, y1: 9472 },
  start: START,
  overlook: { x: 120, y: 2260 },
  hollows: [
    {
      name: 'Great Turn',
      colour: '#ed3045',
      entrance: 7830,
      ...TURN,
      groove: 3,
      to: { x: GEARS.x - 330, y: GEARS.y },
      gap: 1.1,
      atOnce: 1,
      charge: 580,
    },
    {
      name: 'Three Gears',
      colour: '#f7a315',
      entrance: 5620,
      ...GEARS,
      groove: 4,
      to: { x: NEST.x + 560, y: NEST.y },
      gap: 0.95,
      atOnce: 2,
      charge: 620,
    },
    {
      name: 'The Nest',
      colour: '#0cb576',
      entrance: 3440,
      ...NEST,
      groove: 5,
      to: { x: 490, y: 1420 },
      gap: 0.85,
      atOnce: 2,
      charge: 680,
    },
  ],
  wilds: 1880,
  rests: [
    START,
    { x: 760, y: 1500 },
    { x: -1050, y: 1420 },
    { x: 90, y: 700 },
    { x: 330, y: 7450 },
    { x: 60, y: 5800 },
    { x: 900, y: 5900 },
    { x: -900, y: 3960 },
    { x: 1050, y: 3650 },
    { x: 250, y: 2320 },
  ],
  grooves: [
    { x: 760, y: 1420, r: 270 },
    { x: 0, y: 0, r: 485 },
    { x: 0, y: 0, r: 670 },
    { ...TURN, r: 442 },
    { ...GEARS, r: 338 },
    { ...NEST, r: 562 },
    { ...NEST, r: 240 },
    { ...FIRST, r: 265 },
  ],
  trails: [
    [400, 7830, -60, 7560, 40],
    [860, 7760, 1080, 7060, 60],
    [1040, 6780, 830, 6000, 50],
    [-170, 6240, 40, 5800, -40],
    [150, 5620, 260, 5320, 30],
    [-160, 4500, -620, 4180, 50],
    [900, 4180, 1040, 3700, 50],
    [900, 3480, 380, 2860, -50],
    [-880, 3520, -700, 3300, 30],
    [340, 2090, 560, 1880, 40],
    [-790, 1960, -1000, 1600, 40],
    [-900, 1150, -500, 640, 50],
  ],
  dish: { x: -1000, y: 1380, r: 275, rival: 'clank' },
  stalks: [
    [1060, 8900],
    [300, 8420],
    [-840, 7520],
    [170, 6560],
    [1170, 6400],
    [560, 5900],
    [-260, 5270],
    [1090, 5230],
    [-1160, 4180],
    [-660, 3760],
    [1160, 3420],
    [-1060, 3060],
    [190, 3080],
    [1060, 1640],
    [-1285, 1575],
    [-640, 480],
    [640, 460],
  ],
  // It goes round like the wheels do: red at the shore, and every workshop begins further along the rainbow.
  tintAt(x, y) {
    if (y > 1100) {
      const along = (8900 - y) / 1950;
      return Math.max(0, Math.min(4, along + 0.35 * Math.sin(x * 0.0021 + y * 0.0009)));
    }
    const round = (Math.atan2(y, x) / Math.PI + 1) * 4;
    return Math.min(4, Math.abs(((round + 5) % 8) - 4));
  },
};
