// Cells cracking, falling, and growing back.
import type { Cell, Hold, World } from '../../../model/index.ts';
import { behaviourOf } from './behaviour.ts';
import { angleFrom, cellCentre } from './body.ts';
import { memoryOf } from './memory.ts';
import { wake } from './waking.ts';

/** A cell must have been broken this long before it can grow back by itself, and once grown waits this long to swell. */
const LEAST_BROKEN = 5;
const RELOAD_WHEN_GROWN = 1.2;

function sayCell(world: World, hold: Hold, index: number, type: 'crack' | 'break' | 'regrow'): void {
  const cell = hold.cells[index]!;
  const centre = cellCentre(cell);
  world.events.push({
    type,
    holdId: hold.id,
    cell: index,
    x: centre.x,
    y: centre.y,
    angle: angleFrom(hold, centre),
    power: cell.power,
  });
}

function breakCell(world: World, cell: Cell): void {
  cell.hp = 0;
  cell.charge = 0;
  cell.reload = 0;
  cell.changedAt = world.time;
}

/** Gone for good, when a Hold has let it go: it will not grow back. */
export const isShed = (cell: Cell): boolean => cell.changedAt === Infinity;

/** `amount` is in hp; most cells have 2. */
export function damageCell(world: World, hold: Hold, index: number, amount: number): void {
  const cell = hold.cells[index];
  if (!cell || cell.hp <= 0 || amount <= 0 || hold.freedAt !== undefined) return;
  const isBroken = cell.hp <= amount;
  if (isBroken) breakCell(world, cell);
  else cell.hp -= amount;
  sayCell(world, hold, index, isBroken ? 'break' : 'crack');
  wake(world, hold);
  if (isBroken) behaviourOf(hold).broke?.(world, hold, index);
}

/** Falls with the cell that held it up; it can grow back. */
export function dropCell(world: World, hold: Hold, index: number): void {
  const cell = hold.cells[index]!;
  if (cell.hp <= 0) return;
  breakCell(world, cell);
  sayCell(world, hold, index, 'break');
}

/** Lets a cell go for good, with the look of breaking but none of the grief. */
export function shedCell(world: World, hold: Hold, index: number): void {
  const cell = hold.cells[index]!;
  dropCell(world, hold, index);
  cell.charge = 0;
  cell.reload = 0;
  cell.changedAt = Infinity;
}

/** Counts reloads down. When a broken cell's runs out, it grows back. */
export function advanceReloads(world: World, hold: Hold, dt: number): void {
  for (let i = 0; i < hold.cells.length; i++) {
    const cell = hold.cells[i]!;
    if (cell.reload <= 0) continue;
    cell.reload = Math.max(0, cell.reload - dt);
    if (cell.reload === 0 && cell.hp <= 0) growBack(world, hold, i);
  }
}

/** Now and then the cell that has been broken longest begins to grow back by itself. */
export function mendCells(world: World, hold: Hold, dt: number): void {
  const { mend } = behaviourOf(hold);
  const memory = memoryOf(hold);
  const every = mend[Math.min(hold.organ.phase, mend.length - 1)]!;
  if (!every) return;
  memory.mend -= dt;
  if (memory.mend > 0) return;
  memory.mend = every;
  let oldest: Cell | undefined;
  let brokenAt = world.time - LEAST_BROKEN;
  for (const cell of hold.cells)
    if (cell.hp <= 0 && cell.reload <= 0 && cell.changedAt < brokenAt) {
      brokenAt = cell.changedAt;
      oldest = cell;
    }
  if (oldest) oldest.reload = 0.01;
}

/** If the cell hangs from others that are broken, the first of those grows back instead. */
function growBack(world: World, hold: Hold, index: number): void {
  const { needs } = behaviourOf(hold);
  for (let root = needs?.(index); root !== undefined && hold.cells[root]!.hp <= 0; root = needs?.(root))
    index = root;
  const cell = hold.cells[index]!;
  if (hold.freedAt !== undefined || isShed(cell)) return;
  cell.hp = cell.maxHp;
  cell.changedAt = world.time;
  cell.charge = 0;
  cell.reload = RELOAD_WHEN_GROWN;
  sayCell(world, hold, index, 'regrow');
}
