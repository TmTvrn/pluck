// What the surface of each land looks like it does. Relief is felt even where the ground is truly flat;
// how high the ground really is, is in ground-height.ts.
import { TAU, gridRandom, mod, smoothBetween, valueNoise } from '../../../math/index.ts';
import type { LandId } from '../../model/index.ts';
import { HOLD_SPECS, LAND_SPECS, outerRailRadius } from '../../sim/layout/index.ts';
import type { LandSpot } from './land-borders.ts';
import { findPouredLand } from './poured-lands.ts';

/** What the surface does at a point. */
export interface Relief {
  /** About -1..1. */
  height: number;
  /** A field that crosses 0.5 at the edge of this land's pattern of ridges, and how wide that edge is. */
  pattern: number;
  patternEdge: number;
  /** How much of the land's second colour shows, 0..1. */
  vein: number;
  /** Which way the grain runs. In gill, x is how far the folds wander instead, so the ribs can follow. */
  grainX: number;
  grainY: number;
  /** Extra shadow where one thing lies over another. */
  shade: number;
}
export const makeRelief = (): Relief => ({
  height: 0,
  pattern: 0,
  patternEdge: 0.5,
  vein: 0,
  grainX: 1,
  grainY: 0,
  shade: 0,
});

/** Writes a land's relief at x, y, measured from its middle. Fields left alone keep the defaults of shapeRelief. */
type Sculptor = (x: number, y: number, relief: Relief) => void;

/** Wind-combed dunes: a long gentle back and a quick lee. */
const suede: Sculptor = (x, y, relief) => {
  const wander = (valueNoise(x / 620, y / 620, 1) - 0.5) * 7 + (valueNoise(x / 260, y / 260, 2) - 0.5) * 1.5;
  const waves = ((x / 190) * 0.55 + (y / 190) * 0.95 + wander) / 6.2832;
  const along = waves - Math.floor(waves);
  const dune =
    along < 0.72 ? smoothBetween(0, 1, along / 0.72) : 1 - smoothBetween(0, 1, (along - 0.72) / 0.28);
  const size = valueNoise(x / 900 + 7, y / 900, 3);
  relief.height = (dune * 1.5 - 0.7) * (0.45 + size * 0.7);
  relief.pattern = smoothBetween(0.5, 1, dune) * smoothBetween(0.42, 0.72, size);
  relief.patternEdge = 0.5;
};

/** Folds that wind inward, like the inside of something that listens. */
const gill: Sculptor = (x, y, relief) => {
  const wander = (valueNoise(x / 420, y / 420, 11) - 0.5) * 5;
  const phase = Math.hypot(x, y) / 74 + Math.atan2(y, x) * 2 + wander;
  const fold = 0.5 + 0.5 * Math.cos(phase);
  const patches = valueNoise(x / 700 + 3, y / 700, 12);
  const rise = smoothBetween(0.42, 0.72, patches);
  const fromCrest = Math.abs(mod(phase + Math.PI, TAU) - Math.PI);
  relief.height = (fold ** 0.62 * 1.25 - 0.75) * (0.2 + 0.85 * rise);
  relief.pattern = 0.5 + (0.5 * smoothBetween(0.36, 0.62, patches) - 0.08 - fromCrest) * 1.6;
  relief.patternEdge = 0.05;
  relief.vein = smoothBetween(0.55, 0.95, fold) * (0.2 + 0.5 * rise);
  relief.grainX = wander;
};

/** Terraces of foam with round lips, and blisters gathered along them. */
const pith: Sculptor = (x, y, relief) => {
  const climb = (valueNoise(x / 700, y / 700, 21) * 0.7 + valueNoise(x / 250, y / 250, 22) * 0.3) * 6;
  const terrace = Math.floor(climb);
  const along = climb - terrace;
  const lip = smoothBetween(0, 0.3, along);
  const blister = blisterAt(x, y);
  const dome = Math.sqrt(Math.max(0, blister * (2 - blister)));
  relief.height = (terrace + lip - 3) * 0.42 + (blister > 0 ? dome * 0.75 : 0);
  relief.pattern = Math.max(0.5 + (climb - 4.15) * 0.55, 0.5 + blister * 0.8);
  relief.patternEdge = 0.2;
  relief.vein = Math.max(0, 1 - Math.abs(along - 0.05) / 0.2) * 0.8;
  if (blister > -0.5 && blister < 0) relief.shade = 0.35 * (1 + blister * 2);
};
/** 1 in the middle of a blister, 0 at its edge, below that outside. */
function blisterAt(x: number, y: number): number {
  const herd = valueNoise(x / 520 + 4, y / 520, 24);
  let blister = -9;
  if (herd <= 0.5) return blister;
  const gridX = x / 210;
  const gridY = y / 210;
  const column = Math.floor(gridX);
  const row = Math.floor(gridY);
  for (let j = row - 1; j <= row + 1; j++)
    for (let i = column - 1; i <= column + 1; i++) {
      if (gridRandom(i, j, 26) < 0.35) continue;
      const radius = 0.12 + 0.34 * gridRandom(i, j, 25) * smoothBetween(0.5, 0.7, herd);
      const distance = Math.hypot(
        i + 0.15 + 0.7 * gridRandom(i, j, 23) - gridX,
        j + 0.15 + 0.7 * gridRandom(i, j, 27) - gridY,
      );
      blister = Math.max(blister, 1 - distance / radius);
    }
  return blister;
}

/** Lacquered lobes, with a reef of bone in the creases. */
const marrow: Sculptor = (x, y, relief) => {
  const wanderedX = x + (valueNoise(x / 300, y / 300, 31) - 0.5) * 160;
  const wanderedY = y + (valueNoise(x / 300 + 9, y / 300, 32) - 0.5) * 160;
  const toCrease = distanceToCrease(wanderedX / 330, wanderedY / 330, 33);
  const lobe = smoothBetween(0, 0.6, Math.sqrt(toCrease * toCrease + 0.016) - 0.126);
  const reef = smoothBetween(0.58, 0.78, valueNoise(x / 760 + 5, y / 760, 34));
  relief.pattern = 0.5 + (0.17 * reef - 0.03 - toCrease) * 6;
  relief.patternEdge = 0.07;
  const bone = smoothBetween(-0.3, 1.3, relief.pattern);
  relief.height = lobe * 1.15 - 0.75 + bone * 0.8;
  relief.vein = smoothBetween(0.5, 1, lobe) * 0.8;
};
/** For cells grown round scattered points: 0 on the border between two, more toward the middle of one. */
function distanceToCrease(x: number, y: number, seed: number): number {
  const column = Math.floor(x);
  const row = Math.floor(y);
  let nearest = 9;
  let second = 9;
  for (let j = row - 1; j <= row + 1; j++)
    for (let i = column - 1; i <= column + 1; i++) {
      const dx = i + 0.12 + 0.76 * gridRandom(i, j, seed) - x;
      const dy = j + 0.12 + 0.76 * gridRandom(i, j, seed + 9) - y;
      const distance = Math.hypot(dx, dy);
      if (distance < nearest) {
        second = nearest;
        nearest = distance;
      } else if (distance < second) second = distance;
    }
  return second - nearest;
}

/** Straps pulled over slate, passing over and under each other. */
const STRAP_DIRECTIONS = [0.35, 1.5, 2.62].map((angle) => ({ x: Math.cos(angle), y: Math.sin(angle) }));
const STRAP_SPACING = 620;
const tendon: Sculptor = (x, y, relief) => {
  relief.height = -0.55 + 0.16 * valueNoise(x / 150, y / 150, 41);
  relief.patternEdge = 0.05;
  let top = -9;
  let pattern = 0;
  // The shadow a strap throws just past its edge, and how high that strap lies.
  let overhang = -1;
  let overhangHeight = -9;
  for (let i = 0; i < STRAP_DIRECTIONS.length; i++) {
    const direction = STRAP_DIRECTIONS[i]!;
    const along = x * direction.x + y * direction.y;
    const across = -x * direction.y + y * direction.x + (valueNoise(along / 520, i * 7.7, 42) - 0.5) * 260;
    const lane = Math.floor(across / STRAP_SPACING);
    if (gridRandom(lane, i, 44) < 0.42) continue;
    const fromMiddle = (across / STRAP_SPACING - lane - 0.5) * STRAP_SPACING;
    const halfWidth = 34 + 26 * gridRandom(lane, i, 43);
    const inside = halfWidth - Math.abs(fromMiddle);
    if (inside < -40) continue;
    pattern = Math.max(pattern, Math.min(1.3, 0.5 + inside / 34));
    const rise = Math.sin(along / 240 + lane * 2.1 + i * 2.1);
    if (inside <= 0 && inside > -26 && 1 + rise > overhangHeight) {
      overhangHeight = 1 + rise;
      overhang = 1 + inside / 26;
    }
    const height = inside > 0 ? 1 + rise : inside / 40 - 1.2;
    if (height <= top) continue;
    top = height;
    const body = Math.sqrt(Math.max(0, 1 - Math.min(1, Math.abs(fromMiddle) / halfWidth) ** 4));
    relief.height = inside > 0 ? -0.5 + body * (1.15 + rise * 0.28) : -0.55;
    relief.grainX = direction.x;
    relief.grainY = direction.y;
  }
  relief.pattern = pattern;
  if (top > 0 && overhangHeight > top) relief.shade = overhang * 0.62;
};

/** The other five, each in its wedge, flat along the seams. In the order of LAND_IDS. */
const POURED = [suede, gill, pith, marrow, tendon] as const;
const pouredSpot: LandSpot = { land: 0, toSeam: 0 };
const plaster: Sculptor = (x, y, relief) => {
  findPouredLand(x, y, pouredSpot);
  POURED[pouredSpot.land]!(x, y, relief);
  const strength = smoothBetween(15, 110, pouredSpot.toSeam);
  relief.height *= strength;
  relief.pattern *= Math.min(1, strength * 1.4);
  relief.vein *= strength;
  relief.shade *= strength;
};

/** Each land's sculptor, and how high its relief stands in units. */
const RELIEFS: Record<LandId, { sculpt: Sculptor; height: number }> = {
  suede: { sculpt: suede, height: 58 },
  gill: { sculpt: gill, height: 20 },
  pith: { sculpt: pith, height: 24 },
  marrow: { sculpt: marrow, height: 34 },
  tendon: { sculpt: tendon, height: 17 },
  plaster: { sculpt: plaster, height: 38 },
};

/** By index in LAND_IDS: where that land's Holds stand, and the radius of their outermost rail. */
export const HOLD_GROUNDS: readonly (readonly { x: number; y: number; r: number }[])[] = LAND_SPECS.map(
  (land) =>
    HOLD_SPECS.filter((hold) => hold.land === land.id).map((hold) => ({
      x: hold.x,
      y: hold.y,
      r: outerRailRadius(hold),
    })),
);

/** Fills `relief` for a point of a land, and returns its height in units. Quiet round each Hold and across seams. */
export function shapeRelief(x: number, y: number, { land, toSeam }: LandSpot, relief: Relief): number {
  const { id, x: centreX, y: centreY } = LAND_SPECS[land]!;
  const { sculpt, height } = RELIEFS[id];
  relief.vein = 0;
  relief.grainX = 1;
  relief.grainY = 0;
  relief.shade = 0;
  sculpt(x - centreX, y - centreY, relief);
  let strength = smoothBetween(0, 70, toSeam);
  for (const hold of HOLD_GROUNDS[land]!)
    strength *= smoothBetween(hold.r - 20, hold.r + 230, Math.hypot(x - hold.x, y - hold.y));
  relief.pattern *= Math.min(1, strength * 1.4);
  relief.vein *= strength;
  return relief.height * height * strength;
}
