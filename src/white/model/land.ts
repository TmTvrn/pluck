// The shape of the first land and which colour sleeps where. Pure data and questions about it: no state.
// x runs right, y runs down the screen (toward the player), one unit is about a pixel at 1080p.
import type { Vec } from '../../math/index.ts';

/** A rounded stretch of floor from a to b. */
interface Stretch {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  r: number;
}

export const LAND: readonly Stretch[] = [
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
];
/** The water in the middle of Fern Lake. You skate across it. */
export const LAKE = { x: -370, y: 3540, r: 350 };
/**
 * The three hollows on the way to the Still: their middle, the groove round it, and where the spring in the middle throws
 * you once the hollow is yours: into the next groove, already whirling.
 */
export const HOLLOWS: readonly { x: number; y: number; groove: number; to: Vec }[] = [
  { x: -320, y: 7410, groove: 3, to: { x: -49, y: 5430 } },
  { x: 465, y: 5430, groove: 4, to: { x: 110, y: 3540 } },
  { x: -370, y: 3540, groove: 5, to: { x: 490, y: 1290 } },
];
export const START: Vec = { x: 180, y: 8800 };
/** You come back at the last of these you touched. */
export const RESTS: readonly Vec[] = [
  START,
  { x: 520, y: 1480 },
  { x: -960, y: 1180 },
  { x: 60, y: 690 },
  { x: 180, y: 7410 },
  { x: 180, y: 5430 },
  { x: 180, y: 3540 },
  { x: -740, y: 5550 },
  { x: -200, y: 2250 },
];
export const BOUNDS = { x0: -1504, x1: 1504, y0: -1024, y1: 9472 };

/** How far outside the land a point is. Below 0 it is inside. */
export function outside(x: number, y: number): number {
  let nearest = 1e9;
  for (const { ax, ay, bx, by, r } of LAND) {
    if (y < Math.min(ay, by) - r - nearest || y > Math.max(ay, by) + r + nearest) continue;
    const dx = bx - ax;
    const dy = by - ay;
    const long = dx * dx + dy * dy;
    const t = long ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / long)) : 0;
    nearest = Math.min(nearest, Math.sqrt((x - ax - dx * t) ** 2 + (y - ay - dy * t) ** 2) - r);
  }
  return nearest;
}

/** A shallow circular dip you can whirl round in. It helps you round and never holds you. */
export interface Groove extends Vec {
  r: number;
}
export const GROOVES: readonly Groove[] = [
  { x: 760, y: 1290, r: 270 },
  { x: 0, y: 0, r: 500 },
  { x: 0, y: 0, r: 670 },
  { x: -320, y: 7410, r: 440 },
  { x: 465, y: 5430, r: 514 },
  { x: -370, y: 3540, r: 480 },
];
/** Half the width of the dip. */
export const GROOVE_HALF = 40;

export type Tint = 'red' | 'gold' | 'green' | 'blue' | 'violet';
export const TINTS: readonly Tint[] = ['red', 'gold', 'green', 'blue', 'violet'];
/** Which colour sleeps under a point: 0 red at the shore, through to 4 violet behind the Still. Fractions lie between. */
export function tintAt(x: number, y: number): number {
  const wander = 0.22 * Math.sin(x * 0.0031 + y * 0.0012) + 0.12 * Math.sin(y * 0.0058 - x * 0.0043);
  // A second rainbow winds back down to the old red fork before the blue and violet bowl.
  const band = y < 2350 ? (2350 - y) / 700 : Math.min((y - 2350) / 595, (7410 - y) / 1935);
  return Math.max(0, Math.min(4, band + wander));
}

/** Height of the floor, for the picture only: play is flat. */
export function heightAt(x: number, y: number): number {
  const out = outside(x, y);
  let height = 5 * Math.sin(x * 0.004) * Math.cos(y * 0.0035);
  if (out > -70) height += 190 * (1 - Math.exp(-(((out + 70) / 230) ** 2)));
  for (const groove of GROOVES) {
    const off = Math.abs(Math.hypot(x - groove.x, y - groove.y) - groove.r) / GROOVE_HALF;
    if (off < 1.6) height -= 11 * Math.exp(-off * off * 2.2) - 3 * Math.exp(-((off - 1.15) ** 2) * 9);
  }
  return height;
}
