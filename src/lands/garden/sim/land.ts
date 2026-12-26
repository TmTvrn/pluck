// The map of the garden. It winds: a cove in the south-west, a long glade that curves east, terraces that climb back west,
// a round-about, and a last wide lawn in the east before the quiet pool, the squeeze and the Bud's bowl.
import type { Vec } from '../../../math/index.ts';
import type { Land } from '../../../engine/model/index.ts';

const START = { x: -950, y: 8360 };
/** Three hollows, each asking for the new thing in its own way. */
export const BELLS = { x: 880, y: 6250 };
export const ROUND = { x: -820, y: 4350 };
export const LAWN = { x: 760, y: 2650 };

/** The round-about: floor all the way round a hill, with an islet on top of it and one path up. */
const AROUND = 12;
const RING = 560;
const ring = Array.from({ length: AROUND }, (_, i) => {
  const [a, b] = [i, i + 1].map((k) => (k / AROUND) * Math.PI * 2) as [number, number];
  return {
    ax: ROUND.x + Math.cos(a) * RING,
    ay: ROUND.y + Math.sin(a) * RING,
    bx: ROUND.x + Math.cos(b) * RING,
    by: ROUND.y + Math.sin(b) * RING,
    r: 222,
  };
});

const round = ({ x, y }: Vec, r: number) => ({ ax: x, ay: y, bx: x, by: y, r });
const path = (ax: number, ay: number, bx: number, by: number, r: number) => ({ ax, ay, bx, by, r });

export const GARDEN_LAND: Land = {
  id: 'garden',
  name: 'The Shy Garden',
  creature: 'The Bud',
  floor: [
    // The cove, and the way round its hedge for those who do not trust the flower.
    round({ x: -950, y: 8260 }, 440),
    path(-950, 8260, -400, 7960, 205),
    path(-400, 7960, -260, 7480, 205),
    // Where the flower lands you: a small round lawn with a groove. Then the long glade, curving east.
    round({ x: -640, y: 7250 }, 345),
    path(-640, 7300, -60, 7490, 235),
    path(-60, 7490, 480, 7530, 245),
    path(480, 7530, 950, 7270, 245),
    path(950, 7270, 900, 6700, 240),
    // Behind the glade, a pocket.
    path(480, 7580, 1240, 7930, 165),
    round({ x: 1330, y: 7960 }, 420),
    // The way out of it, by air.
    round({ x: 1550, y: 8265 }, 160),
    round(BELLS, 795),
    // Two terraces with a hedge between them, and a pocket at the far end of the upper one.
    path(BELLS.x, BELLS.y, 380, 5790, 225),
    path(380, 5770, -240, 5770, 185),
    path(-240, 5770, -640, 5330, 170),
    path(300, 5290, -640, 5290, 185),
    path(-640, 5290, -820, 4980, 235),
    round({ x: 430, y: 5250 }, 235),
    // The round-about.
    ...ring,
    round(ROUND, 125),
    path(ROUND.x, ROUND.y, ROUND.x + 280, ROUND.y + 485, 92),
    // North-east along the wind, or the back way through the pocket.
    path(-440, 3960, 90, 3660, 225),
    path(90, 3660, 480, 3230, 235),
    path(-1210, 3950, -1350, 3400, 185),
    round({ x: -1340, y: 3330 }, 235),
    path(-1340, 3330, -640, 3060, 175),
    path(-640, 3060, 60, 2860, 185),
    round(LAWN, 800),
    // Quiet: the pool of colour that nobody has found, and its pocket.
    path(460, 2050, -240, 1620, 215),
    round({ x: -280, y: 1590 }, 400),
    path(-280, 1590, -1010, 1790, 160),
    round({ x: -1130, y: 1810 }, 240),
    // The squeeze, bending round to the bowl.
    path(-420, 1420, -640, 1060, 165),
    path(-640, 1060, -330, 620, 150),
    round({ x: 0, y: 0 }, 840),
  ],
  bounds: { x0: -1824, x1: 1824, y0: -1024, y1: 8960 },
  start: START,
  overlook: { x: -330, y: 700 },
  hollows: [
    {
      name: 'Tumble Bells',
      colour: '#2f7df0',
      entrance: 7120,
      ...BELLS,
      groove: 3,
      // Onto the lower terrace, rolling at its flower: nobody misses the first gardener and the first kite.
      to: { x: 205, y: 5776 },
      rolls: { x: -1, y: 0 },
      gap: 1.15,
      atOnce: 1,
      charge: 560,
    },
    {
      name: 'Whisper Round',
      colour: '#f0a30f',
      entrance: 5180,
      ...ROUND,
      groove: 4,
      to: { x: LAWN.x + 480, y: LAWN.y },
      gap: 1,
      atOnce: 2,
      charge: 600,
    },
    {
      name: 'Pinwheel Lawn',
      colour: '#ee3350',
      entrance: 3480,
      ...LAWN,
      groove: 5,
      to: { x: -280, y: 1620 },
      gap: 1.1,
      atOnce: 2,
      charge: 650,
    },
  ],
  wilds: 1850,
  rests: [
    START,
    { x: -640, y: 7250 },
    { x: 900, y: 6900 },
    { x: -240, y: 5770 },
    { x: -820, y: 4950 },
    { x: 480, y: 3230 },
    { x: -280, y: 1590 },
    { x: -480, y: 830 },
  ],
  grooves: [
    { x: -640, y: 7250, r: 200 },
    { x: 0, y: 0, r: 500 },
    { x: 0, y: 0, r: 670 },
    { ...BELLS, r: 450 },
    { ...ROUND, r: 665 },
    { ...LAWN, r: 480 },
  ],
  trails: [
    // Into the first flower, over the hedge and down on the other side: the land's new thing, said in drops.
    [-950, 8170, -835, 7230, 0],
    // Along the wind through the glade, then up into the bells.
    [-420, 7255, 565, 7365, 26],
    [700, 7360, 955, 7090, -30],
    [560, 7640, 1330, 7960, 40], // the pocket
    [330, 5790, -200, 5770, 50],
    [-60, 5310, 430, 5240, -30], // against the wind, to the pocket on the terrace
    [-1290, 3750, -1340, 3330, 30],
    [-1150, 3240, -120, 2920, 50], // the back way
    [-260, 3890, 380, 3360, 40],
    [330, 1990, -120, 1690, 40],
    [-560, 1660, -1130, 1810, 40],
    [-460, 1330, -600, 1120, 20],
  ],
  dish: { x: 1330, y: 7960, r: 270, rival: 'posy' },
  stalks: [
    [-1220, 8180],
    [-660, 8330],
    [-420, 7820],
    [-640, 7250],
    [90, 7640],
    [860, 7480],
    [1005, 8120],
    [1560, 6330],
    [340, 6540],
    [430, 5250],
    [-380, 5620],
    [-1420, 4680],
    [-220, 4680],
    [-1380, 3560],
    [-360, 2970],
    [1290, 2380],
    [230, 2950],
    [-1130, 1810],
    [-90, 1770],
  ],
  old: { x: -280, y: 1590, r: 470 },
  tintAt(x, y) {
    const wander = 0.2 * Math.sin(x * 0.0029 + y * 0.0014) + 0.12 * Math.sin(y * 0.0056 - x * 0.0041);
    // From violet dawn at the cove through blue and gold to red on the lawn; green round the pool; all of it in the bowl.
    const stops: readonly (readonly [number, number])[] = [
      [900, 2.2],
      [1600, 1.9],
      [2650, 0.1],
      [4350, 1.05],
      [6250, 3],
      [7300, 3.6],
      [8300, 4],
    ];
    if (y < 900) return Math.max(0, Math.min(4, 2 + 2 * Math.sin(x * 0.0021) + 0.6 * Math.cos(y * 0.003)));
    let band = stops.at(-1)![1];
    for (let i = 1; i < stops.length; i++) {
      const [[from, a], [to, b]] = [stops[i - 1]!, stops[i]!];
      if (y > to) continue;
      band = a + ((b - a) * Math.max(0, y - from)) / (to - from);
      break;
    }
    return Math.max(0, Math.min(4, band + wander));
  },
};

/** The flowers that throw you: where they stand, and where they would most like to throw you. */
export const CUPS: readonly (Vec & { to?: Vec; isRim?: boolean })[] = [
  // Over the hedge into the first groove, already on your way round.
  { x: -935, y: 7950, to: { x: -838, y: 7230 } },
  // In the middle of the first wind: it carries you in, and the flower throws you onto the first puffball.
  { x: 565, y: 7352, to: { x: 930, y: 6960 } },
  { x: 1560, y: 8275, to: { x: 960, y: 7330 } },
  // Tumble Bells.
  { x: BELLS.x + 545, y: BELLS.y + 290 },
  { x: BELLS.x - 480, y: BELLS.y + 385 },
  { x: BELLS.x + 60, y: BELLS.y - 610 },
  // Up from the lower terrace to the upper one.
  { x: 40, y: 5780, to: { x: -40, y: 5290 } },
  // Out of the back pocket, over the bank to the way on.
  { x: -1240, y: 3270, to: { x: -760, y: 3790 } },
  // Pinwheel Lawn: one in the eye of each half.
  { x: LAWN.x - 250, y: LAWN.y - 250 },
  { x: LAWN.x + 250, y: LAWN.y + 250 },
  // Round the rim of the bowl. They open when the Bud wakes.
  ...[0.62, 2.52, 3.77, 5.65].map((at) => ({ x: Math.cos(at) * 765, y: Math.sin(at) * 765, isRim: true })),
];

/** The winds: where they run, half as wide as they are, and whether they go round for ever. */
export interface Course {
  through: readonly (readonly [number, number])[];
  half: number;
  isLoop?: boolean;
  /** Blows only while the Bud breathes. */
  isBud?: boolean;
}
const circle = ({ x, y }: Vec, r: number, count: number): [number, number][] =>
  Array.from({ length: count }, (_, i) => {
    const at = (i / count) * Math.PI * 2;
    return [x + Math.cos(at) * r, y + Math.sin(at) * r];
  });
export const COURSES: readonly Course[] = [
  // Through the glade and up into the bells.
  {
    half: 92,
    through: [
      [-450, 7245],
      [-60, 7325],
      [420, 7372],
      [790, 7335],
      [955, 7090],
      [905, 6780],
    ],
  },
  // Along the upper terrace, from the pocket to the round-about.
  {
    half: 82,
    through: [
      [330, 5270],
      [0, 5310],
      [-420, 5290],
      [-720, 5130],
      [-800, 4920],
    ],
  },
  // Round and round the hill.
  { half: 88, isLoop: true, through: circle(ROUND, 470, 12) },
  // On to the lawn.
  {
    half: 84,
    through: [
      [-370, 3950],
      [80, 3690],
      [350, 3420],
      [560, 3170],
    ],
  },
  // The pinwheel: one long S from the top of the lawn to the bottom.
  {
    half: 86,
    through: [
      [LAWN.x - 40, LAWN.y - 640],
      [LAWN.x + 270, LAWN.y - 440],
      [LAWN.x + 210, LAWN.y - 130],
      [LAWN.x, LAWN.y],
      [LAWN.x - 210, LAWN.y + 130],
      [LAWN.x - 270, LAWN.y + 440],
      [LAWN.x + 40, LAWN.y + 640],
    ],
  },
  // Between the two grooves of the bowl.
  { half: 62, isLoop: true, isBud: true, through: circle({ x: 0, y: 0 }, 585, 16) },
];
