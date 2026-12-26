// The Loom at dusk: a workshop as large as a land. From the selvage in the south, over a crossing of paths, through three
// rooms, down a lantern walk and a squeeze, into the round room where the Weaver sits.
import type { Land } from '../../../engine/model/index.ts';

const START = { x: -700, y: 8760 };

export const YARD = { x: 420, y: 7300 };
export const LOFT = { x: -620, y: 5350 };
export const HALL = { x: 330, y: 3350 };

export const LOOM_LAND: Land = {
  id: 'loom',
  name: 'The Loom',
  creature: 'The Weaver',
  floor: [
    // The selvage, and the first thread across the way out.
    { ax: -700, ay: 8700, bx: -700, by: 8700, r: 500 },
    { ax: -700, ay: 8600, bx: -640, by: 7900, r: 262 },
    { ax: -640, ay: 7900, bx: 420, by: 7300, r: 270 },
    // Bobbin Yard, with a back door in the east that leads round to the crossing.
    { ax: 420, ay: 7300, bx: 420, by: 7300, r: 800 },
    { ax: 1000, ay: 7150, bx: 1180, by: 6350, r: 200 },
    { ax: 1180, ay: 6350, bx: 640, by: 5780, r: 205 },
    { ax: 640, ay: 5780, bx: -620, by: 5350, r: 200 },
    // Warp and weft: one path from the yard to the loft, one from the western gallery to the east. They cross.
    { ax: 250, ay: 6850, bx: -620, by: 5350, r: 235 },
    { ax: -640, ay: 7900, bx: -1190, by: 6950, r: 205 },
    { ax: -1190, ay: 6950, bx: -1040, by: 6500, r: 205 },
    { ax: -1040, ay: 6500, bx: 640, by: 5780, r: 190 },
    { ax: -1040, ay: 6500, bx: -1060, by: 5700, r: 190 },
    // The Pompon Loft.
    { ax: -620, ay: 5350, bx: -620, by: 5350, r: 800 },
    { ax: -500, ay: 4800, bx: 60, by: 3900, r: 245 },
    { ax: -1100, ay: 5000, bx: -1190, by: 4100, r: 200 },
    { ax: -1190, ay: 4100, bx: -560, by: 3380, r: 205 },
    { ax: 640, ay: 5780, bx: 1130, by: 5050, r: 200 },
    { ax: 1130, ay: 5050, bx: 1090, by: 4250, r: 200 },
    { ax: 1090, ay: 4250, bx: 700, by: 3700, r: 215 },
    // The Tailor's Hall: long rather than round.
    { ax: 330, ay: 3350, bx: 330, by: 3350, r: 780 },
    { ax: -420, ay: 3350, bx: 330, by: 3350, r: 560 },
    // The lantern walk, wide and quiet; and the western gallery with its sleeping spools.
    { ax: 560, ay: 2800, bx: 900, by: 2050, r: 255 },
    { ax: 900, ay: 2050, bx: 900, by: 2050, r: 385 },
    { ax: 900, ay: 2050, bx: 640, by: 1380, r: 245 },
    { ax: -640, ay: 3100, bx: -1060, by: 2150, r: 205 },
    { ax: -1060, ay: 2150, bx: -1060, by: 1750, r: 330 },
    { ax: -1020, ay: 1950, bx: -1020, by: 1950, r: 400 },
    { ax: -1060, ay: 1750, bx: -480, by: 640, r: 200 },
    { ax: -860, ay: 2150, bx: 700, by: 1950, r: 170 },
    // The squeeze.
    { ax: 640, ay: 1380, bx: 80, by: 720, r: 232 },
    { ax: 0, ay: 0, bx: 0, by: 0, r: 840 },
  ],
  bounds: { x0: -1504, x1: 1504, y0: -1024, y1: 9472 },
  start: START,
  overlook: { x: 900, y: 2080 },
  hollows: [
    {
      name: 'Bobbin Yard',
      colour: '#8f4bf0',
      entrance: 8050,
      ...YARD,
      groove: 2,
      to: { x: -40, y: 5350 },
      gap: 1.25,
      atOnce: 1,
      charge: 590,
    },
    {
      name: 'Pompon Loft',
      colour: '#0cb576',
      entrance: 6080,
      ...LOFT,
      groove: 3,
      to: { x: -260, y: 3350 },
      gap: 1.1,
      atOnce: 1,
      charge: 640,
    },
    {
      name: 'The Tailor’s Hall',
      colour: '#f7a315',
      entrance: 4120,
      ...HALL,
      groove: 4,
      to: { x: 900, y: 1960 },
      gap: 0.95,
      atOnce: 2,
      charge: 680,
    },
  ],
  wilds: 2560,
  rests: [
    START,
    { x: 640, y: 1400 },
    { x: 60, y: 690 },
    { x: -640, y: 7900 },
    { x: 40, y: 6450 },
    { x: -1100, y: 6600 },
    { x: 640, y: 5780 },
    { x: -220, y: 4350 },
    { x: 900, y: 2050 },
    { x: -1060, y: 1900 },
  ],
  grooves: [
    // The first has a ring of drops: in the middle of the lantern walk.
    { x: 900, y: 2050, r: 250 },
    { x: 0, y: 0, r: 725 },
    { ...YARD, r: 640 },
    { ...LOFT, r: 640 },
    { ...HALL, r: 590 },
  ],
  trails: [
    // Behind the first thread, where its arrow takes you.
    [-690, 8130, -560, 7830, 0],
    [-420, 7790, 60, 7510, 40],
    [-800, 7680, -1170, 7000, 50],
    [180, 6720, -330, 5880, 0],
    [-950, 6460, -300, 6190, -40],
    [1040, 6960, 1160, 6420, 40],
    [1090, 5960, 1130, 5160, 60],
    [-380, 4660, 0, 4030, 0],
    [-1130, 4830, -1180, 4200, 40],
    [-1080, 3960, -700, 3560, 40],
    [1110, 4950, 1080, 4370, -40],
    [620, 2720, 830, 2290, 0],
    [-690, 2960, -1010, 2310, 40],
    [-820, 2150, 480, 1980, 50],
    [-1040, 1500, -620, 850, 50],
  ],
  dish: { x: -1020, y: 1950, r: 270, rival: 'twill' },
  stalks: [],
  /** Violet and blue where the light has gone, green and gold further in, and lamplight red round the Weaver. */
  tintAt(x, y) {
    const wander = 0.26 * Math.sin(x * 0.0034 - y * 0.0011) + 0.14 * Math.sin(y * 0.0052 + x * 0.0037);
    const band = y > 2300 ? 0.9 + (y - 2300) / 1980 : y / 2550;
    return Math.max(0, Math.min(4, band + wander));
  },
};

/** The threads that are always there: from post to post, and their colour. */
export const THREADS: readonly (readonly [number, number, number, number, number])[] = [
  // One across the way out. Run into it; or go round, lean back, and let it shoot you down the road.
  [-905, 8240, -535, 8240, 1],
  // The yard: a pinwheel of three, each with a bobbin on it.
  [200, 7560, 640, 7560, 3],
  [735, 7380, 515, 6999, 0],
  [325, 6985, 105, 7366, 1],
  // The crossing: one to each side.
  [70, 6560, 290, 6330, 0],
  [-600, 6260, -430, 6505, 1],
  [1040, 6540, 1330, 6560, 2],
  // The loft: three spokes to hang things from.
  [-620, 5010, -620, 4660, 1],
  [-915, 5520, -1218, 5695, 4],
  [-325, 5520, -22, 5695, 0],
  // On to the hall.
  [-370, 4330, -30, 4460, 0],
  [-1340, 4480, -1040, 4480, 4],
  [945, 4650, 1260, 4650, 0],
  // The hall: two weft threads to begin with. The rest is up to the tailors.
  [-70, 3090, 330, 3060, 3],
  [330, 3640, 730, 3610, 4],
  // The lantern walk, and the gallery.
  [520, 2470, 830, 2580, 4],
  [-1210, 2320, -910, 2320, 2],
];

/** Posts with nothing on them yet. */
export const BARE_POSTS: readonly (readonly [number, number])[] = [
  [730, 3090],
  [-70, 3610],
  [-500, 3160],
  [-500, 3560],
  [900, 3350],
  // In the squeeze.
  [500, 950],
  [235, 1165],
  [330, 750],
  [80, 965],
];
