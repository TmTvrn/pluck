// The map of the Carousel: six round floors in a ring, each with the toy of one land on it, and the seventh in the middle.
// Nobody walks from one to the next: a spring throws you.
import { TAU } from '../../../math/index.ts';
import type { Vec } from '../../../math/index.ts';
import type { Hollow, Land } from '../../../engine/model/index.ts';

const RING = 2176;
/** The first lies in the south, where you come in; then with the clock. */
const at = (i: number): Vec => {
  const angle = TAU / 4 + (i * TAU) / 6;
  return { x: Math.round(Math.cos(angle) * RING), y: Math.round(Math.sin(angle) * RING) };
};
export const FLOOR_R = 760;

export type Toy = 'rings' | 'flowers' | 'wheel' | 'silk' | 'water' | 'chimes' | 'crown';
const FLOORS: readonly (Vec & { toy: Toy; name: string; colour: string; groove: number })[] = [
  { ...at(0), toy: 'rings', name: 'The Rings', colour: '#ed3045', groove: 0 },
  { ...at(1), toy: 'flowers', name: 'The Flowers', colour: '#ff7a2e', groove: 2 },
  { ...at(2), toy: 'wheel', name: 'The Wheel', colour: '#eda200', groove: 3 },
  { ...at(3), toy: 'silk', name: 'The Silk', colour: '#0cb576', groove: 4 },
  { ...at(4), toy: 'water', name: 'The Whirlpools', colour: '#1496f5', groove: 5 },
  { ...at(5), toy: 'chimes', name: 'The Chimes', colour: '#7a49f0', groove: 6 },
  { x: 0, y: 0, toy: 'crown', name: 'The Crown', colour: '#e23b9a', groove: 7 },
];
export const TOYS: readonly Toy[] = FLOORS.map(({ toy }) => toy);
/** Where you come down on a floor, from its middle. */
const LANDING = 330;
export const floorOf = (toy: Toy): Vec => FLOORS.find((floor) => floor.toy === toy)!;

const START = { x: 0, y: RING + 1050 };
const hollows: readonly Hollow[] = FLOORS.map(({ x, y, name, colour, groove }, i) => {
  const next = FLOORS[(i + 1) % FLOORS.length]!;
  return {
    x,
    y,
    name,
    colour,
    groove,
    entrance: 1e9,
    to: { x: next.x, y: next.y + LANDING },
    gap: 0.9,
    atOnce: 1,
    charge: 620,
  };
});

/** The whirlpools: two pairs, crosswise. */
export const WELLS: readonly (Vec & { twin: number; tint: number })[] = [
  { x: -350, y: -40, twin: 1, tint: 3 },
  { x: 350, y: 40, twin: 0, tint: 3 },
  { x: 60, y: -380, twin: 3, tint: 1 },
  { x: -60, y: 380, twin: 2, tint: 1 },
];
export const WHEEL_R = 400;
const water = floorOf('water');
const FIRST_WELL = 9;
export const wellGroove = (i: number): number => FIRST_WELL + i;
export const WHEEL_GROOVE = 3;

export const RINK_LAND: Land = {
  id: 'rink',
  name: 'The Carousel',
  creature: 'The Carousel',
  floor: [
    { ax: START.x, ay: START.y, bx: START.x, by: START.y, r: 330 },
    { ax: START.x, ay: START.y, bx: 0, by: RING + 500, r: 250 },
    ...FLOORS.map(({ x, y }) => ({ ax: x, ay: y, bx: x, by: y, r: FLOOR_R })),
  ],
  bounds: { x0: -3072, x1: 3072, y0: -3200, y1: 3840 },
  start: START,
  overlook: { x: 0, y: 380 },
  hollows,
  // Names and colours here are not told by how far up you are.
  wilds: 1e9,
  rests: [START, ...FLOORS.map(({ x, y }) => ({ x, y: y + 420 }))],
  grooves: [
    { ...floorOf('rings'), r: 560 },
    { ...floorOf('rings'), r: 320 },
    { ...floorOf('flowers'), r: 230 },
    { ...floorOf('wheel'), r: WHEEL_R + 42 },
    { ...floorOf('silk'), r: 620 },
    { ...water, r: 600 },
    { ...floorOf('chimes'), r: 600 },
    { x: 0, y: 0, r: 560 },
    { x: 0, y: 0, r: 320 },
    ...WELLS.map(({ x, y }) => ({ x: water.x + x, y: water.y + y, r: 122 })),
  ],
  trails: [[-130, RING + 1000, 130, RING + 720, 60]],
  stalks: [
    [-230, START.y - 60],
    [230, START.y - 60],
    ...FLOORS.flatMap(({ x, y }) =>
      [0.62, 2.52, 3.9, 5.5].map(
        (angle) => [Math.round(x + Math.cos(angle) * 690), Math.round(y + Math.sin(angle) * 690)] as const,
      ),
    ),
  ],
  // Once round is once through the rainbow, there and back, so that no two floors next to each other are alike. Each has a
  // breath of its neighbours.
  tintAt(x, y) {
    if (Math.hypot(x, y) < 1050) return fold((Math.atan2(y, x) / TAU) * 8);
    const i = FLOORS.reduce(
      (best, floor, k) =>
        Math.hypot(floor.x - x, floor.y - y) < Math.hypot(FLOORS[best]!.x - x, FLOORS[best]!.y - y)
          ? k
          : best,
      0,
    );
    const { x: fx, y: fy } = FLOORS[i]!;
    const own = [0, 0.9, 1.6, 2.2, 3, 4][i] ?? 0;
    return Math.max(0, Math.min(4, own + 0.75 * Math.sin((x - fx) * 0.0042 + (y - fy) * 0.0031)));
  },
};
/** Up to violet and back again. */
const fold = (t: number): number => {
  const u = ((t % 8) + 8) % 8;
  return Math.min(4, Math.abs(u > 4 ? 8 - u : u));
};
