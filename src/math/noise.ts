import { mod } from './scalars.ts';

/** A repeatable random number, 0..1, for a point of a grid. */
export function gridRandom(column: number, row: number, seed: number): number {
  let hash = Math.imul(column, 374761393) ^ Math.imul(row, 668265263) ^ Math.imul(seed, 1274126177);
  hash = Math.imul(hash ^ (hash >>> 13), 1103515245);
  return ((hash ^ (hash >>> 16)) >>> 0) / 4294967296;
}

/** Softly blends the corners of a grid square: a b along the top, c d along the bottom. */
function blendCorners(a: number, b: number, c: number, d: number, across: number, down: number): number {
  const u = across * across * (3 - 2 * across);
  const v = down * down * (3 - 2 * down);
  return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
}

/** Smooth noise, 0..1, with a new value at every whole number. */
export function valueNoise(x: number, y: number, seed: number): number {
  const column = Math.floor(x);
  const row = Math.floor(y);
  return blendCorners(
    gridRandom(column, row, seed),
    gridRandom(column + 1, row, seed),
    gridRandom(column, row + 1, seed),
    gridRandom(column + 1, row + 1, seed),
    x - column,
    y - row,
  );
}

/** Smooth noise over the unit square that repeats without a seam, `columns` by `rows` values to a square. */
export function tilingNoise(u: number, v: number, columns: number, rows: number, seed: number): number {
  const x = u * columns;
  const y = v * rows;
  const column = Math.floor(x);
  const row = Math.floor(y);
  const left = mod(column, columns);
  const right = mod(column + 1, columns);
  const top = mod(row, rows);
  const bottom = mod(row + 1, rows);
  return blendCorners(
    gridRandom(left, top, seed),
    gridRandom(right, top, seed),
    gridRandom(left, bottom, seed),
    gridRandom(right, bottom, seed),
    x - column,
    y - row,
  );
}
