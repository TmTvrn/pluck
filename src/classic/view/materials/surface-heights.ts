// What each surface feels like, as a height for every point of one tile. Everything here repeats without a seam.
import { TAU, gridRandom, mod, smoothBetween, tilingNoise as noise } from '../../../math/index.ts';
import type { Surface } from '../../theme/index.ts';

interface SurfaceShape {
  /** How deep the relief goes, in tile widths. */
  depth: number;
  /** Height at a point of the tile, about 0..1. */
  height: (u: number, v: number) => number;
}

/** Distances from a point to the two nearest of `count` by `count` scattered dots, in dot spacings. */
const dots = { nearest: 0, second: 0 };
function measureDots(u: number, v: number, count: number, seed: number, scatter = 1): typeof dots {
  const x = u * count;
  const y = v * count;
  const column = Math.floor(x);
  const row = Math.floor(y);
  dots.nearest = 9;
  dots.second = 9;
  for (let j = row - 1; j <= row + 1; j++)
    for (let i = column - 1; i <= column + 1; i++) {
      const tiledColumn = mod(i, count);
      const tiledRow = mod(j, count);
      const dx = i + 0.5 + (gridRandom(tiledColumn, tiledRow, seed) - 0.5) * scatter - x;
      const dy = j + 0.5 + (gridRandom(tiledColumn, tiledRow, seed + 7) - 0.5) * scatter - y;
      const distance = Math.sqrt(dx * dx + dy * dy);
      if (distance < dots.nearest) {
        dots.second = dots.nearest;
        dots.nearest = distance;
      } else if (distance < dots.second) dots.second = distance;
    }
  return dots;
}

/** Fine even bumps on a slow swell. */
const rubber = (u: number, v: number): number => {
  const bump = smoothBetween(0.75, 0.15, measureDots(u, v, 40, 3).nearest);
  return 0.62 * bump + 0.38 * noise(u, v, 7, 7, 5);
};

/** Short pile, brushed two ways in patches. */
const flock = (u: number, v: number): number => {
  const sway = 0.05 * Math.sin(TAU * (v + 0.3 * Math.sin(TAU * u)));
  const patch = smoothBetween(0.3, 0.7, noise(u, v, 4, 4, 11));
  const oneWay = noise(u + v + sway, v - u, 38, 84, 12);
  const otherWay = noise(u * 2 + v + sway, v - u, 70, 62, 13);
  const fuzz = noise(u, v, 110, 110, 14);
  const swell = noise(u + sway, v, 4, 4, 15);
  return 0.36 * (oneWay * patch + otherWay * (1 - patch)) + 0.26 * fuzz + 0.38 * swell;
};

/** Seven round ribs. */
const ribbed = (u: number, v: number): number => {
  const rib = Math.abs(Math.sin(Math.PI * (v * 7 + 0.1 * Math.sin(TAU * u))));
  return 0.93 * (1 - (1 - rib) ** 2.4) + 0.07 * noise(u, v, 60, 60, 21);
};

/** Foam: big pits of varying size, with small ones between. */
const pores = (u: number, v: number): number => {
  const wander = 0.012 * (noise(u, v, 12, 12, 33) - 0.5);
  const toBigPit = measureDots(u + wander, v, 9, 31, 0.85).nearest;
  const toSmallPit = measureDots(u, v + wander, 21, 32).nearest;
  const pitSize = 0.3 + 0.14 * noise(u, v, 9, 9, 35);
  return (
    0.7 * smoothBetween(pitSize * 0.35, pitSize + 0.06, toBigPit) +
    0.22 * smoothBetween(0.12, 0.4, toSmallPit) +
    0.08 * noise(u, v, 50, 50, 34)
  );
};

/** Eight by eight threads, over and under. */
const weave = (u: number, v: number): number => {
  const x = u * 8;
  const y = v * 8;
  const isAcrossOnTop = (Math.floor(x) + Math.floor(y)) % 2 === 0;
  const across = Math.sin(Math.PI * (x % 1)) ** 0.55;
  const down = Math.sin(Math.PI * (y % 1)) ** 0.55;
  const thread = isAcrossOnTop ? across * (0.62 + 0.38 * down) : down * (0.62 + 0.38 * across);
  const strands = Math.abs(Math.sin(Math.PI * (isAcrossOnTop ? x : y) * 5));
  return Math.max(0, thread * 0.86 + 0.14 * strands - 0.02);
};

/** Trowelled, with pits where air was caught. */
const plaster = (u: number, v: number): number => {
  const pits = smoothBetween(0.06, 0.2, measureDots(u, v, 13, 41).nearest);
  return (
    0.3 * noise(u, v, 6, 5, 42) +
    0.24 * noise(u + 0.03 * Math.sin(TAU * v), v, 5, 34, 43) +
    0.2 * noise(u, v, 40, 40, 44) +
    0.26 * pits
  );
};

/** Almost smooth, like anything that has been licked. */
const glaze = (u: number, v: number): number => 0.7 * noise(u, v, 5, 5, 51) + 0.3 * noise(u, v, 11, 11, 52);

/** Plates with cracks between, and smaller plates on those. */
const hide = (u: number, v: number): number => {
  const wander = 0.02 * (noise(u, v, 8, 8, 63) - 0.5);
  const plates = measureDots(u + wander, v - wander, 11, 61);
  const cracks = smoothBetween(0.02, 0.26, plates.second - plates.nearest);
  const scales = measureDots(u, v, 34, 62);
  return (
    0.66 * cracks +
    0.16 * (1 - Math.min(1, scales.nearest)) +
    0.18 * smoothBetween(0, 0.3, scales.second - scales.nearest)
  );
};

export const SURFACE_SHAPES: Record<Surface, SurfaceShape> = {
  rubber: { depth: 0.006, height: rubber },
  flock: { depth: 0.013, height: flock },
  ribbed: { depth: 0.03, height: ribbed },
  pores: { depth: 0.034, height: pores },
  weave: { depth: 0.03, height: weave },
  plaster: { depth: 0.016, height: plaster },
  glaze: { depth: 0.004, height: glaze },
  hide: { depth: 0.026, height: hide },
};
