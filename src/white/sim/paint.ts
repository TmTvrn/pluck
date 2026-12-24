// Colour coming back. Where you spin it spreads; a thing that bursts splashes it; the boss's blast wipes it away.
import { clamp } from '../../math/index.ts';
import type { Paint, World } from '../model/index.ts';
import { BOUNDS, outside } from '../model/index.ts';
import { tell } from './shared.ts';

const CELL = 32;
/** Colour climbs this far up the banks. */
const BANK = 420;
/** Seconds for the last wave of colour to cross the land. */
const FLOOD = 5;

let floor: Float32Array | undefined;
/** 1 for squares you can stand on, which are the ones that count. */
function floorSquares(columns: number, rows: number): Float32Array {
  floor ??= Float32Array.from({ length: columns * rows }, (_, i) => {
    const x = BOUNDS.x0 + ((i % columns) + 0.5) * CELL;
    const y = BOUNDS.y0 + (Math.floor(i / columns) + 0.5) * CELL;
    return outside(x, y) < -20 ? 1 : 0;
  });
  return floor;
}

export function makePaint(): Paint {
  const columns = Math.round((BOUNDS.x1 - BOUNDS.x0) / CELL);
  const rows = Math.round((BOUNDS.y1 - BOUNDS.y0) / CELL);
  const amount = new Float32Array(columns * rows);
  return { columns, rows, cell: CELL, amount, version: 0, share: 0 };
}

export function paintAt(paint: Paint, x: number, y: number): number {
  const column = clamp(Math.floor((x - BOUNDS.x0) / CELL), 0, paint.columns - 1);
  const row = clamp(Math.floor((y - BOUNDS.y0) / CELL), 0, paint.rows - 1);
  return paint.amount[row * paint.columns + column]!;
}

/** Adds `strength` of colour in a soft circle, or takes it away if below 0. */
export function spread(world: World, x: number, y: number, r: number, strength: number): void {
  const { paint } = world;
  const squares = floorSquares(paint.columns, paint.rows);
  const column0 = Math.max(0, Math.floor((x - r - BOUNDS.x0) / CELL));
  const column1 = Math.min(paint.columns - 1, Math.ceil((x + r - BOUNDS.x0) / CELL));
  const row0 = Math.max(0, Math.floor((y - r - BOUNDS.y0) / CELL));
  const row1 = Math.min(paint.rows - 1, Math.ceil((y + r - BOUNDS.y0) / CELL));
  let gained = 0;
  for (let row = row0; row <= row1; row++)
    for (let column = column0; column <= column1; column++) {
      const dx = BOUNDS.x0 + (column + 0.5) * CELL - x;
      const dy = BOUNDS.y0 + (row + 0.5) * CELL - y;
      const near = 1 - Math.hypot(dx, dy) / r;
      if (near <= 0) continue;
      const i = row * paint.columns + column;
      const before = paint.amount[i]!;
      const after = clamp(before + strength * Math.min(1, near * 2.2), 0, 1);
      paint.amount[i] = after;
      gained += (after - before) * squares[i]!;
    }
  if (!gained) return;
  floorCount ??= squares.reduce((sum, square) => sum + square, 0);
  const tenths = Math.floor(paint.share * 10);
  paint.share += gained / floorCount;
  paint.version++;
  const now = Math.floor(paint.share * 10 + 1e-6);
  if (now > tenths) tell(world, 'milestone', x, y, { n: now });
}
let floorCount: number | undefined;

/** A big splash, and the news of it. */
export function splash(world: World, x: number, y: number, r: number): void {
  spread(world, x, y, r, 1);
  tell(world, 'bloom', x, y, { size: r });
}

export function updatePaint(world: World, dt: number): void {
  const { top, boss } = world;
  if (boss.mood === 'freed') {
    const reach = (boss.since / FLOOD) * 3200;
    if (boss.since < FLOOD) spread(world, boss.x, boss.y, reach + BANK, 1.6 * dt * (1 + reach / 500));
    return;
  }
  if (top.down >= 0) return;
  const speed = Math.hypot(top.vx, top.vy);
  if (speed > 40) spread(world, top.x, top.y, 74 + 62 * top.spin, (2.5 + speed / 90) * dt);
}
