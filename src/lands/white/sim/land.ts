// The white world: a blank porcelain land from the shore, through three hollows, up to the bowl of the Still.
import type { Land } from '../../../engine/model/index.ts';

const START = { x: 180, y: 8800 };

export const WHITE_LAND: Land = {
  id: 'white',
  name: 'The White World',
  creature: 'The Still',
  floor: [
    // The central passage bends with the contours. Each hollow offers a second route round a bank.
    { ax: 180, ay: 8700, bx: 180, by: 8700, r: 530 },
    { ax: 180, ay: 8700, bx: 180, by: 7400, r: 292 },
    // Poppy cup: a round hollow and a hook curling round its eastern lip.
    { ax: -320, ay: 7410, bx: -320, by: 7410, r: 795 },
    { ax: 180, ay: 8180, bx: 1010, by: 7530, r: 225 },
    { ax: 1010, ay: 7530, bx: 570, by: 6030, r: 235 },
    { ax: 180, ay: 7470, bx: -398, by: 6500, r: 245 },
    { ax: -398, ay: 6500, bx: 465, by: 5430, r: 260 },
    { ax: 100, ay: 5550, bx: 590, by: 4530, r: 225 },
    { ax: 590, ay: 4530, bx: -370, by: 3540, r: 240 },
    { ax: 240, ay: 3870, bx: -310, by: 2860, r: 242 },
    { ax: -310, ay: 2860, bx: 180, by: 2280, r: 310 },
    // Honeycomb: twin lobes joined across the middle and a western bypass.
    { ax: 465, ay: 5430, bx: 465, by: 5430, r: 798 },
    { ax: -740, ay: 5650, bx: -740, by: 5370, r: 518 },
    { ax: -740, ay: 5470, bx: 465, by: 5430, r: 274 },
    { ax: -540, ay: 6920, bx: -740, by: 5650, r: 208 },
    { ax: -740, ay: 5370, bx: -240, by: 4050, r: 245 },
    // Fern lake: long flanks, a small eastern eye and a shortcut into the orchard.
    { ax: -370, ay: 3540, bx: -370, by: 3540, r: 824 },
    { ax: 720, ay: 4890, bx: 1030, by: 3610, r: 201 },
    { ax: 1030, ay: 3610, bx: 475, by: 2480, r: 210 },
    { ax: -710, ay: 3290, bx: -1080, by: 1940, r: 204 },
    { ax: -200, ay: 2250, bx: -200, by: 2250, r: 430 }, // old shore at the fork
    { ax: -200, ay: 2250, bx: 520, by: 1560, r: 300 }, // the long slope
    { ax: 760, ay: 1290, bx: 760, by: 1290, r: 480 }, // the bowl, with the first groove
    { ax: 760, ay: 1290, bx: 60, by: 720, r: 250 }, // the squeeze
    { ax: 0, ay: 0, bx: 0, by: 0, r: 840 }, // the Still
    { ax: -200, ay: 2250, bx: -960, by: 1180, r: 230 }, // the back way
    { ax: -960, ay: 1080, bx: -960, by: 1080, r: 430 }, // the quiet meadow
    // Follow the twin arches west from the shore. A narrow orchard curls back into the meadow.
    { ax: -470, ay: 2260, bx: -1080, by: 1940, r: 155 },
    { ax: -1080, ay: 1940, bx: -1080, by: 1940, r: 264 },
    { ax: -1080, ay: 1940, bx: -1030, by: 1240, r: 160 },
    { ax: -960, ay: 1080, bx: -420, by: 520, r: 230 },
  ],
  bounds: { x0: -1504, x1: 1504, y0: -1024, y1: 9472 },
  start: START,
  // Before the game begins you sit at the edge of the Still's hollow, so that you see where you are going.
  overlook: { x: -200, y: 2330 },
  // The water in the middle of Fern Lake. You skate across it.
  lake: { x: -370, y: 3540, r: 350 },
  hollows: [
    {
      name: 'Poppy Cup',
      colour: '#ed3045',
      entrance: 8205,
      x: -320,
      y: 7410,
      groove: 3,
      to: { x: -49, y: 5430 },
      gap: 1.1,
      atOnce: 1,
      charge: 560,
    },
    {
      name: 'Honeycomb',
      colour: '#f7a315',
      entrance: 6228,
      x: 465,
      y: 5430,
      groove: 4,
      to: { x: 110, y: 3540 },
      gap: 1.05,
      atOnce: 1,
      charge: 620,
    },
    {
      name: 'Fern Lake',
      colour: '#0cb576',
      entrance: 4364,
      x: -370,
      y: 3540,
      groove: 5,
      to: { x: 490, y: 1290 },
      gap: 0.85,
      atOnce: 2,
      charge: 690,
    },
  ],
  wilds: 2680,
  rests: [
    START,
    { x: 520, y: 1480 },
    { x: -960, y: 1180 },
    { x: 60, y: 690 },
    { x: 180, y: 7410 },
    { x: 180, y: 5430 },
    { x: 180, y: 3540 },
    { x: -740, y: 5550 },
    { x: -200, y: 2250 },
  ],
  grooves: [
    { x: 760, y: 1290, r: 270 },
    { x: 0, y: 0, r: 500 },
    { x: 0, y: 0, r: 670 },
    { x: -320, y: 7410, r: 440 },
    { x: 465, y: 5430, r: 514 },
    { x: -370, y: 3540, r: 480 },
  ],
  trails: [
    [180, 8440, 180, 7990, 60], // off the shore
    [1030, 7370, 640, 6300, 70], // the hook round Poppy Cup
    [-40, 6990, -360, 6560, -50], // the way north
    [-555, 6820, -720, 6060, 60], // the western bypass
    [640, 5020, 640, 4600, 60],
    [-710, 5180, -330, 4310, -70], // west of the comb
    [830, 4540, 1030, 3880, 60], // the small eastern eye
    [990, 3420, 560, 2620, -60],
    [-760, 3080, -1050, 2230, 50], // the shortcut into the orchard
    [50, 2250, 500, 1700, 40], // the long slope
    [-500, 1880, -860, 1360, 40], // the back way
    [-860, 960, -450, 550, 50],
  ],
  dish: { x: -960, y: 1080, r: 280, rival: 'pip' },
  stalks: [
    [-510, 7910],
    [-930, 7490],
    [930, 7450],
    [-420, 6900],
    [1090, 5510],
    [660, 5250],
    [-1020, 5450],
    [-570, 5960],
    [-1000, 3510],
    [-490, 3060],
    [1040, 3570],
    [-890, 2790],
    [-420, 2020],
    [60, 2010],
    [250, 1640],
    [760, 1290],
    [1010, 1020],
    [470, 1040],
    // Approach from above for a running start after the orchard courier.
    [-1060, 2110],
    [-1190, 1790],
    [-960, 735],
    [-1250, 1265],
    [-655, 1255],
    [-560, -480],
    [560, -480],
    [-640, 380],
    [650, 370],
  ],
  old: { x: -200, y: 2280, r: 400 },
  tintAt(x, y) {
    const wander = 0.22 * Math.sin(x * 0.0031 + y * 0.0012) + 0.12 * Math.sin(y * 0.0058 - x * 0.0043);
    // A second rainbow winds back down to the old red fork before the blue and violet bowl.
    const band = y < 2350 ? (2350 - y) / 700 : Math.min((y - 2350) / 595, (7410 - y) / 1935);
    return Math.max(0, Math.min(4, band + wander));
  },
};
