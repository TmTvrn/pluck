// The map of the Moon Pool: black rock and shallow glowing water, at night. Two eyes on the way in to try, then three
// pools, each with its whirlpools laid out another way, an islet that only the water leads to, and the deep one at the end.
import type { Vec } from '../../../math/index.ts';
import type { Land } from '../../../engine/model/index.ts';

const START = { x: -600, y: 8950 };
export const EYES = { x: 260, y: 6880 };
export const DANCE = { x: -480, y: 4700 };
export const CROSS = { x: 440, y: 2620 };
export const ISLET = { x: 1190, y: 5080 };

/** Whirlpools come in pairs: down one, up the other. The groove round each is its own. */
export interface Spring extends Vec {
  twin: number;
  tint: number;
  groove: number;
}
const FIRST_GROOVE = 6;
const pairs: readonly (readonly [Vec, Vec, tint: number])[] = [
  [{ x: -470, y: 8060 }, { x: 330, y: 7760 }, 3],
  [{ x: EYES.x - 270, y: EYES.y }, { x: EYES.x + 270, y: EYES.y }, 1],
  [{ x: DANCE.x, y: DANCE.y }, { x: DANCE.x + 40, y: DANCE.y + 560 }, 4],
  // The way to the islet.
  [{ x: 640, y: 5710 }, ISLET, 2],
  [{ x: CROSS.x, y: CROSS.y - 330 }, { x: CROSS.x, y: CROSS.y + 330 }, 0],
  [{ x: CROSS.x - 350, y: CROSS.y }, { x: CROSS.x + 350, y: CROSS.y }, 3],
  // On either side of Gulp.
  [{ x: -640, y: 330 }, { x: 640, y: 330 }, 1],
];
export const SPRINGS: readonly Spring[] = pairs.flatMap(([a, b, tint], i) => [
  { ...a, twin: i * 2 + 1, tint, groove: FIRST_GROOVE + i * 2 },
  { ...b, twin: i * 2, tint, groove: FIRST_GROOVE + i * 2 + 1 },
]);
const ROUND = 122;

export const POOL_LAND: Land = {
  id: 'pool',
  name: 'The Moon Pool',
  creature: 'Gulp',
  floor: [
    { ax: -600, ay: 8950, bx: -600, by: 8950, r: 450 },
    { ax: -600, ay: 8950, bx: -470, by: 8060, r: 330 },
    { ax: -470, ay: 8060, bx: 330, by: 7760, r: 350 },
    { ax: 330, ay: 7760, bx: 260, by: 6880, r: 290 },
    { ax: EYES.x, ay: EYES.y, bx: EYES.x, by: EYES.y, r: 780 },
    // Two ways up: the long bank with the nook, and straight on.
    { ax: 260, ay: 6880, bx: -620, by: 5820, r: 260 },
    { ax: -620, ay: 5820, bx: -480, by: 4700, r: 265 },
    { ax: 260, ay: 6880, bx: 640, by: 5710, r: 250 },
    { ax: 640, ay: 5710, bx: 640, by: 5710, r: 330 },
    { ax: 640, ay: 5710, bx: -480, by: 4900, r: 215 },
    { ax: DANCE.x, ay: DANCE.y, bx: DANCE.x, by: DANCE.y, r: 810 },
    // Nobody walks here.
    { ax: ISLET.x, ay: ISLET.y, bx: ISLET.x, by: ISLET.y, r: 300 },
    // The quiet shallows.
    { ax: -480, ay: 4700, bx: -900, by: 3480, r: 250 },
    { ax: -900, ay: 3420, bx: -900, by: 3420, r: 390 },
    { ax: -900, ay: 3420, bx: 440, by: 2620, r: 250 },
    { ax: -480, ay: 4700, bx: 560, by: 3850, r: 225 },
    { ax: 560, ay: 3850, bx: 440, by: 2620, r: 250 },
    { ax: CROSS.x, ay: CROSS.y, bx: CROSS.x, by: CROSS.y, r: 820 },
    // The last rest, the squeeze, and the deep one.
    { ax: 440, ay: 2620, bx: -620, by: 1650, r: 280 },
    { ax: -660, ay: 1500, bx: -660, by: 1500, r: 440 },
    { ax: -660, ay: 1500, bx: -60, by: 760, r: 240 },
    { ax: 0, ay: 0, bx: 0, by: 0, r: 880 },
    { ax: 440, ay: 2620, bx: 1010, by: 1480, r: 225 },
    { ax: 1010, ay: 1400, bx: 1010, by: 1400, r: 420 },
    { ax: 1010, ay: 1400, bx: 440, by: 560, r: 220 },
  ],
  bounds: { x0: -1536, x1: 1600, y0: -1056, y1: 9632 },
  start: START,
  overlook: { x: 60, y: 2300 },
  hollows: [
    {
      name: 'Two Eyes',
      colour: '#ed3045',
      entrance: 7620,
      ...EYES,
      groove: 3,
      to: { x: DANCE.x, y: DANCE.y + 330 },
      gap: 1,
      atOnce: 1,
      charge: 600,
    },
    {
      name: 'The Round Dance',
      colour: '#7a49f0',
      entrance: 5480,
      ...DANCE,
      groove: 4,
      to: { x: CROSS.x - 520, y: CROSS.y },
      gap: 0.9,
      atOnce: 2,
      charge: 640,
    },
    {
      name: 'Four Moons',
      colour: '#0cb576',
      entrance: 3420,
      ...CROSS,
      groove: 5,
      to: { x: -390, y: 1500 },
      gap: 0.8,
      atOnce: 2,
      charge: 700,
    },
  ],
  wilds: 1850,
  rests: [
    START,
    { x: -660, y: 1560 },
    { x: 1010, y: 1420 },
    { x: -60, y: 720 },
    { x: 330, y: 7480 },
    { x: -620, y: 5820 },
    { x: 640, y: 5500 },
    { x: -900, y: 3420 },
    { x: 560, y: 3850 },
    { x: -280, y: 1980 },
  ],
  grooves: [
    { x: -660, y: 1500, r: 270 },
    { x: 0, y: 0, r: 520 },
    { x: 0, y: 0, r: 735 },
    { ...EYES, r: 560 },
    { ...DANCE, r: 330 },
    { ...CROSS, r: 560 },
    ...SPRINGS.map(({ x, y }) => ({ x, y, r: ROUND })),
  ],
  trails: [
    [-560, 8640, -480, 8290, 30],
    [470, 7560, 330, 7180, -40],
    [-60, 6520, -540, 5960, -50],
    [-640, 5640, -580, 5330, 40],
    [480, 6300, 620, 5960, 40],
    [420, 5560, -40, 5230, 50],
    [ISLET.x - 180, ISLET.y - 170, ISLET.x + 200, ISLET.y - 120, 90],
    [ISLET.x + 200, ISLET.y + 150, ISLET.x - 190, ISLET.y + 170, 90],
    [-600, 4130, -860, 3680, -40],
    [0, 4310, 460, 3940, 50],
    [600, 3660, 520, 3300, 40],
    [-140, 2090, -440, 1800, 40],
    [820, 1960, 980, 1660, 40],
    [860, 1160, 560, 760, -50],
  ],
  dish: { x: 1010, y: 1400, r: 275, rival: 'drip' },
  stalks: [
    [-960, 9080],
    [-240, 8560],
    [560, 8060],
    [960, 7280],
    [-440, 7160],
    [-880, 5900],
    [900, 5860],
    [-1180, 5080],
    [230, 4500],
    [-1200, 3560],
    [-560, 3420],
    [800, 3860],
    [1130, 2300],
    [-300, 2740],
    [-960, 1620],
    [1335, 1505],
    [-660, -300],
    [660, -300],
  ],
  // Violet at the shore, back through the whole rainbow to red, as if you were walking up out of the deep.
  tintAt(x, y) {
    if (y > 1100) {
      const along = 4 - (8900 - y) / 1950;
      return Math.max(0, Math.min(4, along + 0.4 * Math.sin(x * 0.0024 - y * 0.0011)));
    }
    const round = (Math.atan2(y, x) / Math.PI + 1) * 4;
    return Math.min(4, Math.abs(((round + 1) % 8) - 4));
  },
};
