// The pieces a Hold is made of, and where they are.
import type { Vec } from '../../../../math/index.ts';
import { TAU, angleOf, mod, pointAt } from '../../../../math/index.ts';
import type { Cell, Hold, Joint, Power } from '../../../model/index.ts';

/** Moves a thing to `radius` from `centre` on heading `angle`. */
export function placeAt(thing: Vec, centre: Vec, angle: number, radius: number): void {
  thing.x = centre.x + Math.sin(angle) * radius;
  thing.y = centre.y - Math.cos(angle) * radius;
}

type CellShape = Pick<Cell, 'group' | 'index' | 'r' | 'hp' | 'power'>;

const makeCell = (hold: Hold, kind: Cell['kind'], shape: CellShape): Cell => ({
  kind,
  x: hold.x,
  y: hold.y,
  r: shape.r,
  thickness: 0,
  angle: 0,
  halfAngle: 0,
  group: shape.group,
  index: shape.index,
  hp: shape.hp,
  maxHp: shape.hp,
  power: shape.power,
  charge: 0,
  reload: 0,
  changedAt: -9,
});

/** A slab of a circle about the Hold. */
export const makeArcCell = (hold: Hold, shape: CellShape & Pick<Cell, 'thickness' | 'halfAngle'>): Cell => ({
  ...makeCell(hold, 'arc', shape),
  thickness: shape.thickness,
  halfAngle: shape.halfAngle,
});

/** A lump that is placed by its own x and y. */
export const makeGemCell = (hold: Hold, shape: CellShape): Cell => makeCell(hold, 'gem', shape);

export const makeJoint = (hold: Hold, r: number): Joint => ({ x: hold.x, y: hold.y, r, angle: 0, value: 0 });

/** Which crystal cell `i` carries, from a list that repeats. */
export const powerFrom = (list: readonly (Power | undefined)[], i: number): Power | undefined =>
  list[i % list.length];

/** Spaces `count` cells evenly round their circle, the first of them at `angle`. */
export function poseRing(hold: Hold, first: number, count: number, angle: number): void {
  for (let i = 0; i < count; i++) hold.cells[first + i]!.angle = mod(angle + (i * TAU) / count, TAU);
}

export const cellCentre = (cell: Cell): Vec =>
  cell.kind === 'arc' ? pointAt(cell, cell.angle, cell.r) : { x: cell.x, y: cell.y };

/** Which way a place lies, seen from the organ. */
export const angleFrom = (hold: Hold, place: Vec): number => angleOf(place.x - hold.x, place.y - hold.y);

/** How far from its centre a Hold's solid parts reach in their present pose. */
export function extentOf(hold: Hold): number {
  let furthest = hold.organ.r;
  for (const cell of hold.cells) {
    if (cell.hp <= 0) continue;
    const outward =
      Math.hypot(cell.x - hold.x, cell.y - hold.y) + cell.r + (cell.kind === 'arc' ? cell.thickness / 2 : 0);
    if (outward > furthest) furthest = outward;
  }
  return furthest;
}
