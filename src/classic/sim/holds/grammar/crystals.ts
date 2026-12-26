// Crystals: cells swell and send theirs, and however a Hold is feeling, something you can catch keeps coming.
import type { Vec } from '../../../../math/index.ts';
import { clamp, pointAt, shortestTurn } from '../../../../math/index.ts';
import type { Cell, Hold, Power, World } from '../../../model/index.ts';
import { angleFrom, cellCentre } from './body.ts';
import { memoryOf } from './memory.ts';
import type { CellCost } from './senses.ts';
import { bearing, nearTop, predictTop } from './senses.ts';
import { lob } from './shots.ts';

/** Seconds a cell swells before it fires. */
const CHARGE_TIME = 0.55;
/** Seconds before a cell that has fired may swell again: fewer once a Hold has hardly any crystals left. */
const RELOAD = 3.2;
const RELOAD_WHEN_FEW = 1.8;
const FEW = 4;
/** Units between crystals that arrive together. */
const ABREAST = 34;
/** What the organ coughs up itself, in turn. */
const COUGHED: readonly Power[] = ['push', 'burst', 'push', 'bore', 'split'];

const isCrystal = (cell: Cell): boolean => cell.hp > 0 && cell.power !== undefined;

/** Asks the `count` best placed cells to swell. Returns how many did. */
export function swell(world: World, hold: Hold, count: number, cost: CellCost): number {
  const candidates: { index: number; cost: number }[] = [];
  hold.cells.forEach((cell, index) => {
    if (!isCrystal(cell) || cell.charge > 0 || cell.reload > 0) return;
    const total = cost(cell, index) + hold.random() * 0.2;
    if (total < 9) candidates.push({ index, cost: total });
  });
  const chosen = candidates.sort((a, b) => a.cost - b.cost).slice(0, count);
  for (const { index } of chosen) {
    const cell = hold.cells[index]!;
    cell.charge = 0.001;
    world.events.push({ type: 'charge', holdId: hold.id, cell: index, power: cell.power! });
  }
  return chosen.length;
}

/** Swelling goes on through anything but a stun. Those that finish together arrive together. */
export function advanceSwelling(world: World, hold: Hold, dt: number, speed: number): void {
  let ripe: Cell[] | undefined;
  for (const cell of hold.cells) {
    if (cell.charge <= 0 || cell.hp <= 0) continue;
    cell.charge = Math.min(1, cell.charge + dt / CHARGE_TIME);
    if (cell.charge >= 1) (ripe ??= []).push(cell);
  }
  if (ripe) sendTogether(world, hold, ripe, speed);
}

function sendTogether(world: World, hold: Hold, cells: readonly Cell[], speed: number): void {
  const { top } = world;
  const reload = hold.cells.filter(isCrystal).length <= FEW ? RELOAD_WHEN_FEW : RELOAD;
  for (const cell of cells) {
    cell.charge = 0;
    cell.reload = reload;
  }
  const starts = cells.map((cell) => ({ ...muzzleOf(hold, cell), power: cell.power! }));
  const distance = starts.reduce((sum, start) => sum + Math.hypot(top.x - start.x, top.y - start.y), 0);
  const flight = Math.max(0.2, distance / starts.length / speed);
  const aim = predictTop(world, flight);
  const outward = angleFrom(hold, aim);
  // They come abreast, in the order they stand in, so that their paths never cross.
  const sideOf = (start: Vec): number => shortestTurn(outward, angleFrom(hold, start));
  starts.sort((a, b) => sideOf(a) - sideOf(b));
  starts.forEach((start, i) => {
    const side = (i - (starts.length - 1) / 2) * ABREAST;
    const target = { x: aim.x + Math.cos(outward) * side, y: aim.y + Math.sin(outward) * side };
    const wanted = Math.hypot(target.x - start.x, target.y - start.y) / flight;
    lob(world, hold, start, start.power, target, clamp(wanted, speed * 0.7, speed * 1.35));
  });
  memoryOf(hold).fed = 0;
}

/** Where a cell's crystal leaves it: part of the way to its outer face. */
function muzzleOf(hold: Hold, cell: Cell): Vec {
  const centre = cellCentre(cell);
  const halfDepth = cell.kind === 'arc' ? cell.thickness / 2 : cell.r;
  return pointAt(centre, angleFrom(hold, centre), halfDepth * 0.6);
}

/** The promise: something you can catch comes within `most` seconds. */
export function keepFed(
  world: World,
  hold: Hold,
  dt: number,
  most: number,
  speed: number,
  cost: CellCost,
): void {
  const memory = memoryOf(hold);
  memory.fed += dt;
  if (memory.fed < most || hold.cells.some((cell) => cell.charge > 0)) return;
  if (!swell(world, hold, 1, cost) && !swell(world, hold, 1, nearTop(world, hold, 1.7))) {
    if (hold.organ.act && !memory.going) return;
    cough(world, hold, speed);
  }
  memory.fed = Math.min(memory.fed, most - CHARGE_TIME - 0.1);
}

/** Nothing left in the walls? The organ coughs one up itself. A Hold you have stripped still feeds you. */
function cough(world: World, hold: Hold, speed: number): void {
  const memory = memoryOf(hold);
  memory.coughs++;
  const from = pointAt(hold, bearing(world, hold), hold.organ.r + 10);
  lob(world, hold, from, COUGHED[memory.coughs % COUGHED.length]!, predictTop(world, 0.9), speed);
  memory.fed = 0;
}
