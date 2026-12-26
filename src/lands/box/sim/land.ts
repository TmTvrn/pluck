// The map of the Music Box: rose lacquer and gold at daybreak. One row of chimes on the way in to try, then three rooms,
// each with its rows laid out another way, and at the end the round floor where the figure on top would stand and turn.
import { TAU } from '../../../math/index.ts';
import type { Vec } from '../../../math/index.ts';
import type { Land } from '../../../engine/model/index.ts';

const START = { x: 520, y: 8980 };
export const KEYS = { x: -260, y: 6820 };
export const ROUND = { x: 460, y: 4640 };
export const CROSS = { x: -420, y: 2560 };
const [KEYS_R, ROUND_R, CROSS_R] = [600, 400, 600];
export const HUM_R = 520;

/** One bar: where it lies and which way you roll over it. */
export interface Bar extends Vec {
  angle: number;
}
export interface Course {
  bars: readonly Bar[];
  /** Round Old Hum's own floor. */
  isLast?: boolean;
}

const line = (ax: number, ay: number, bx: number, by: number, count: number): Course => ({
  bars: Array.from({ length: count }, (_, i) => ({
    x: ax + ((bx - ax) * i) / (count - 1),
    y: ay + ((by - ay) * i) / (count - 1),
    angle: Math.atan2(by - ay, bx - ax),
  })),
});
const arc = (at: Vec, r: number, middle: number, wide: number, count: number): Course => ({
  bars: Array.from({ length: count }, (_, i) => {
    const angle = middle + wide * (i / (count - 1) - 0.5);
    return { x: at.x + Math.cos(angle) * r, y: at.y + Math.sin(angle) * r, angle: angle + TAU / 4 };
  }),
});

export const COURSES: readonly Course[] = [
  line(520, 8420, 380, 7920, 6),
  // The Keys: three rows side by side, like the inside of a piano.
  ...[-300, 0, 300].map((x) => line(KEYS.x + x, KEYS.y + 300, KEYS.x + x, KEYS.y - 300, 8)),
  // On the way: one round a bend, and one along the gallery.
  line(-560, 5880, -560, 5420, 6),
  // The Round.
  ...[0, 1, 2].map((i) => arc(ROUND, ROUND_R, -TAU / 4 + (i * TAU) / 3, 1.35, 7)),
  line(760, 3560, 420, 3230, 6),
  // The Crossing: two long ones, corner to corner, that miss each other in the middle.
  line(CROSS.x - 400, CROSS.y + 330, CROSS.x - 70, CROSS.y + 30, 6),
  line(CROSS.x + 70, CROSS.y - 30, CROSS.x + 400, CROSS.y - 330, 6),
  line(CROSS.x + 400, CROSS.y + 330, CROSS.x + 90, CROSS.y + 60, 6),
  line(CROSS.x - 90, CROSS.y - 60, CROSS.x - 400, CROSS.y - 330, 6),
  // Round Old Hum.
  ...[0, 1, 2, 3].map((i) => ({ ...arc({ x: 0, y: 0 }, HUM_R, (i * TAU) / 4, 0.95, 6), isLast: true })),
];

export const BOX_LAND: Land = {
  id: 'box',
  name: 'The Music Box',
  creature: 'Old Hum',
  floor: [
    { ax: 520, ay: 8980, bx: 520, by: 8980, r: 440 },
    { ax: 520, ay: 8980, bx: 380, by: 7900, r: 300 },
    { ax: 380, ay: 7900, bx: KEYS.x, by: KEYS.y, r: 310 },
    { ax: KEYS.x, ay: KEYS.y, bx: KEYS.x, by: KEYS.y, r: 800 },
    // The gallery on the left, and the short way on the right.
    { ax: KEYS.x, ay: KEYS.y, bx: -560, by: 5900, r: 260 },
    { ax: -560, ay: 5900, bx: -560, by: 5350, r: 265 },
    { ax: -560, ay: 5350, bx: ROUND.x, by: ROUND.y, r: 260 },
    { ax: KEYS.x, ay: KEYS.y, bx: 860, by: 5780, r: 235 },
    { ax: 860, ay: 5780, bx: 860, by: 5780, r: 350 },
    { ax: 860, ay: 5780, bx: ROUND.x, by: ROUND.y, r: 250 },
    { ax: ROUND.x, ay: ROUND.y, bx: ROUND.x, by: ROUND.y, r: 800 },
    // The quiet landing.
    { ax: ROUND.x, ay: ROUND.y, bx: 840, by: 3560, r: 250 },
    { ax: 860, ay: 3480, bx: 860, by: 3480, r: 390 },
    { ax: 860, ay: 3480, bx: CROSS.x, by: CROSS.y, r: 260 },
    { ax: ROUND.x, ay: ROUND.y, bx: -600, by: 3780, r: 225 },
    { ax: -600, ay: 3780, bx: CROSS.x, by: CROSS.y, r: 250 },
    { ax: CROSS.x, ay: CROSS.y, bx: CROSS.x, by: CROSS.y, r: 810 },
    // The last rest, the squeeze, and the round floor.
    { ax: CROSS.x, ay: CROSS.y, bx: 660, by: 1620, r: 275 },
    { ax: 680, ay: 1480, bx: 680, by: 1480, r: 430 },
    { ax: 680, ay: 1480, bx: 60, by: 760, r: 240 },
    { ax: 0, ay: 0, bx: 0, by: 0, r: 880 },
    { ax: CROSS.x, ay: CROSS.y, bx: -1080, by: 1500, r: 225 },
    { ax: -1040, ay: 1420, bx: -1040, by: 1420, r: 405 },
    { ax: -1080, ay: 1420, bx: -460, by: 560, r: 220 },
  ],
  bounds: { x0: -1536, x1: 1536, y0: -1056, y1: 9632 },
  start: START,
  overlook: { x: -60, y: 2300 },
  hollows: [
    {
      name: 'The Keys',
      colour: '#f58a07',
      entrance: 7560,
      ...KEYS,
      groove: 3,
      to: { x: ROUND.x, y: ROUND.y + 480 },
      gap: 1,
      atOnce: 1,
      charge: 620,
    },
    {
      name: 'The Round',
      colour: '#2f7df6',
      entrance: 5420,
      ...ROUND,
      groove: 4,
      to: { x: CROSS.x + 500, y: CROSS.y },
      gap: 0.85,
      atOnce: 2,
      charge: 660,
    },
    {
      name: 'The Crossing',
      colour: '#ed3045',
      entrance: 3360,
      ...CROSS,
      groove: 5,
      to: { x: 420, y: 1500 },
      gap: 0.75,
      atOnce: 2,
      charge: 720,
    },
  ],
  wilds: 1850,
  rests: [
    START,
    { x: 680, y: 1540 },
    { x: -1080, y: 1440 },
    { x: 60, y: 720 },
    { x: 380, y: 7700 },
    { x: -560, y: 5650 },
    { x: 860, y: 5780 },
    { x: 860, y: 3480 },
    { x: -600, y: 3780 },
    { x: 280, y: 2000 },
  ],
  grooves: [
    { x: 680, y: 1480, r: 270 },
    { x: 0, y: 0, r: HUM_R },
    { x: 0, y: 0, r: 735 },
    { ...KEYS, r: KEYS_R },
    { ...ROUND, r: ROUND_R },
    { ...CROSS, r: CROSS_R },
  ],
  trails: [
    [520, 8820, 520, 8480, 0],
    [340, 7760, 60, 7340, 40],
    [420, 6420, 760, 5980, 40],
    [-480, 6280, -560, 5960, -20],
    [-460, 5220, -20, 4980, -40],
    [820, 5480, 640, 5180, 40],
    [700, 4120, 840, 3780, 40],
    [-100, 4200, -520, 3860, -40],
    [-620, 3560, -520, 3220, 40],
    [180, 2160, 520, 1840, -40],
    [-820, 1980, -1020, 1680, -40],
    [-920, 1120, -600, 720, 50],
  ],
  dish: { x: -1040, y: 1420, r: 270, rival: 'tick' },
  stalks: [
    [860, 9120],
    [200, 8560],
    [80, 7980],
    [-960, 7340],
    [420, 7180],
    [-780, 5980],
    [1120, 5900],
    [-300, 5000],
    [1180, 4840],
    [1160, 3560],
    [560, 3520],
    [-780, 3800],
    [-1140, 2300],
    [300, 2820],
    [980, 1600],
    [-1345, 1500],
    [-680, -300],
    [680, -300],
  ],
  // Gold at the shore, once through everything and back to where the sun comes up.
  tintAt(x, y) {
    if (y > 1100) {
      const along = 2 + 2 * Math.sin((8900 - y) / 1300 + 0.2 * Math.sin(x * 0.0021) - 0.6);
      return Math.max(0, Math.min(4, along + 0.35 * Math.sin(x * 0.0022 + y * 0.0012)));
    }
    const round = (Math.atan2(y, x) / Math.PI + 1) * 4;
    return Math.min(4, Math.abs(((round + 3) % 8) - 4));
  },
};
