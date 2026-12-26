// Home: a small round garden in the sea. A groove in the middle, a pond to skate over, and round the north the six places
// for the creatures, each with the gate of its land beside it. From left to right they make a rainbow.
import type { Vec } from '../../math/index.ts';
import { TAU } from '../../math/index.ts';
import type { Land } from '../../engine/model/index.ts';

export const ISLE = 740;

export interface Seat extends Vec {
  land: string;
  /** The colour its slice of the island has: 0 red to 4 violet. */
  tint: number;
  /** Where it lies, as an angle from the middle. */
  way: number;
  gate: Vec;
}

const DEGREE = Math.PI / 180;
const at = (angle: number, r: number): Vec => ({ x: Math.cos(angle) * r, y: Math.sin(angle) * r });
/** The first slice's middle and how wide each is, in degrees. */
export const FROM = -200;
export const APART = 44;
/** From the south-west round by the north to the south-east. */
export const SEATS: readonly Seat[] = (
  [
    ['box', 0],
    ['wheel', 0.5],
    ['white', 1],
    ['garden', 2],
    ['pool', 3],
    ['loom', 4],
  ] as const
).map(([land, tint], i) => {
  const way = (FROM + APART * i) * DEGREE;
  return { land, tint, way, ...at(way + 10.5 * DEGREE, 560), gate: at(way - 10.5 * DEGREE, 650) };
});

/** Which slice of the island a place lies in, or -1 for the south, which belongs to everybody. */
export function sliceOf(x: number, y: number): number {
  const angle = (((Math.atan2(y, x) - (FROM - APART / 2) * DEGREE) % TAU) + TAU) % TAU;
  const slice = Math.floor(angle / (APART * DEGREE));
  return slice < SEATS.length ? slice : -1;
}

export const POND = { x: 0, y: 470, r: 128 };
/** Eight bells round the middle, from the low one in the west to the high one in the east. */
export const BELLS: readonly Vec[] = Array.from({ length: 8 }, (_, i) =>
  at((-192 + i * (204 / 7)) * DEGREE, 336),
);
/** Two cushions that throw you to each other, over the pond. */
export const CUSHIONS: readonly Vec[] = [
  { x: -318, y: 372 },
  { x: 318, y: 372 },
];
export const MARBLES: readonly Vec[] = [
  { x: -120, y: 262 },
  { x: 148, y: 250 },
  { x: -262, y: 32 },
  { x: 268, y: -30 },
  { x: 24, y: -262 },
];

export const HOME_LAND: Land = {
  id: 'home',
  name: 'Home',
  creature: 'Everybody',
  floor: [{ ax: 0, ay: 0, bx: 0, by: 0, r: ISLE }],
  bounds: { x0: -1152, x1: 1152, y0: -1152, y1: 1152 },
  isle: true,
  start: { x: 0, y: 290 },
  overlook: { x: 0, y: 290 },
  lake: POND,
  hollows: [],
  wilds: 1e6,
  rests: [{ x: 0, y: 290 }],
  grooves: [{ x: 0, y: 0, r: 176 }],
  trails: [],
  stalks: [
    [-276, 610],
    [276, 610],
  ],
  // The colours go round like a clock, slice by slice, each pure in its middle, and back along the beach in the south.
  tintAt(x, y) {
    const turn = (((Math.atan2(y, x) - FROM * DEGREE) % TAU) + TAU) % TAU;
    const place = turn / (APART * DEGREE);
    if (place > 5.5) return 4 * Math.min(1, Math.max(0, (7.7 - place) / 2.2));
    const low = Math.min(5, Math.floor(place));
    const share = Math.min(1, Math.max(0, (place - low - 0.36) / 0.28));
    const next = SEATS[Math.min(5, low + 1)]!.tint;
    return SEATS[low]!.tint + (next - SEATS[low]!.tint) * share;
  },
};

/** Along the beach, a place for every charm there is. */
export const SHELF: readonly Vec[] = Array.from({ length: 15 }, (_, i) =>
  at((138 - i * (96 / 14)) * DEGREE, 784),
);
