// Motes: they dock on a Hold, take a breath, let go and hunt you.
import type { Vec } from '../../../math/index.ts';
import { TAU, angleOf, clamp, mod, pointAt, shortestTurn, stepToward } from '../../../math/index.ts';
import type { Hold, HoldKind, Minion, Top, World } from '../../model/index.ts';
import { privateNotes } from '../../model/index.ts';
import { cellCentre, holdById, pullAt } from '../holds/index.ts';
import { addMinion, announce, crumple } from './minions.ts';

/** How many motes a Hold keeps about it at once, and the seconds between them, by phase. */
const PLANS: Partial<Record<HoldKind, readonly ({ most: number; every: number } | undefined)[]>> = {
  looker: [undefined, undefined, { most: 1, every: 12 }],
  listener: [undefined, undefined, { most: 1, every: 13 }],
  gulper: [
    { most: 1, every: 9 },
    { most: 1, every: 8 },
    { most: 2, every: 8 },
  ],
  throb: [undefined, undefined, { most: 1, every: 14 }],
  still: [undefined, { most: 1, every: 12 }, undefined, undefined],
};
const FIRST_AFTER = 5;
const LOOK_AGAIN_AFTER = 1.5;

/** Seconds docked, the last of them giving warning. If letting go would be unfair it sits a while longer. */
const DOCKED = 1.8;
const WARNING = 0.5;
const DOCKED_AGAIN = 0.95;
/** Not let go within this of you, nor if it would pass within this in the next moment. */
const FAIR_DISTANCE = 150;
const FAIR_MISS = 55;
/** It sits this far off its cell, and leaves at this speed. */
const PERCH_GAP = 12;
const LEAVING_SPEED = 100;

const ACCELERATION = 230;
const SPEED = 185;
const TURN_RATE = 2.1;
const TURN_ACCELERATION = 5.2;
/** Further off than this it arcs round the way you face, turned aside by up to FLANK_TURN if it is within FLANK_CONE. */
const FLANK_FROM = 140;
const FLANK_CONE = 0.87;
const FLANK_TURN = 0.73;
const LIFE = 9;
const LOST_AT = 1300;

interface Mind {
  /** The cell it sits on. */
  cell: number;
  waitLeft: number;
  turnRate: number;
}
const mindOf = privateNotes((_: Minion): Mind => ({ cell: 0, waitLeft: DOCKED, turnRate: 0 }));
const nextMoteOf = privateNotes((_: Hold) => ({ waitLeft: FIRST_AFTER }));

export function sendMotes(world: World, dt: number): void {
  for (const hold of world.holds) {
    const plan = hold.awake ? PLANS[hold.kind]?.[hold.organ.phase] : undefined;
    if (!plan) continue;
    const nextMote = nextMoteOf(hold);
    nextMote.waitLeft -= dt;
    if (nextMote.waitLeft > 0) continue;
    if (countMotes(world, hold) >= plan.most) {
      nextMote.waitLeft = LOOK_AGAIN_AFTER;
      continue;
    }
    nextMote.waitLeft = plan.every;
    dockMote(world, hold);
  }
}

function countMotes(world: World, hold: Hold): number {
  let count = 0;
  for (const minion of world.minions) if (minion.kind === 'mote' && minion.homeId === hold.id) count++;
  return count;
}

function dockMote(world: World, hold: Hold): void {
  const cell = findPerch(world, hold);
  if (cell < 0) return;
  const { x, y, angle } = perchOn(hold, cell);
  const mote = addMinion(world, 'mote', { x, y, facing: angle, mode: 'docked', homeId: hold.id });
  mindOf(mote).cell = cell;
  announce(world, mote);
}

/** A living cell well out and away from you, give or take. */
function findPerch(world: World, hold: Hold): number {
  const awayFromTop = angleOf(hold.x - world.top.x, hold.y - world.top.y);
  let best = -1;
  let least = Infinity;
  hold.cells.forEach((cell, i) => {
    if (cell.hp <= 0) return;
    const centre = cellCentre(cell);
    const dx = centre.x - hold.x;
    const dy = centre.y - hold.y;
    const cost =
      Math.abs(shortestTurn(awayFromTop, angleOf(dx, dy))) + hold.random() * 1.6 - Math.hypot(dx, dy) / 60;
    if (cost < least) {
      least = cost;
      best = i;
    }
  });
  return best;
}

/** Just off the outer face of a cell, and the way that faces. */
function perchOn(hold: Hold, index: number): Vec & { angle: number } {
  const cell = hold.cells[index]!;
  const centre = cellCentre(cell);
  const dx = centre.x - hold.x;
  const dy = centre.y - hold.y;
  const angle = angleOf(dx, dy);
  const distance = Math.hypot(dx, dy) + (cell.kind === 'arc' ? cell.thickness / 2 : cell.r) + PERCH_GAP;
  return { ...pointAt(hold, angle, distance), angle };
}

export function moveMote(world: World, mote: Minion, dt: number): void {
  const mind = mindOf(mote);
  if (mote.mode === 'docked' || mote.mode === 'warning') ride(world, mote, mind, dt);
  else hunt(world, mote, mind, dt);
}

/** Goes where its cell goes, and lets go when its time comes. */
function ride(world: World, mote: Minion, mind: Mind, dt: number): void {
  const hold = mote.homeId === undefined ? undefined : holdById(world, mote.homeId);
  if (!hold || hold.freedAt !== undefined) {
    crumple(world, mote);
    return;
  }
  const { x, y, angle } = perchOn(hold, mind.cell);
  mote.vx = clamp((x - mote.x) / dt, -300, 300);
  mote.vy = clamp((y - mote.y) / dt, -300, 300);
  mote.x = x;
  mote.y = y;
  mote.facing = mod(angle, TAU);
  if (world.phase !== 'play') return;
  // Break the cell under it and it goes too.
  if (hold.cells[mind.cell]!.hp <= 0) {
    crumple(world, mote);
    return;
  }
  mind.waitLeft -= dt;
  if (mote.mode === 'docked') {
    if (mind.waitLeft <= WARNING) mote.mode = 'warning';
    return;
  }
  mote.flash = clamp(1 - mind.waitLeft / WARNING, 0, 1);
  if (mind.waitLeft > 0) return;
  if (isFairToLetGo(world.top, mote)) letGo(mote, angle);
  else {
    mote.mode = 'docked';
    mind.waitLeft = DOCKED_AGAIN;
    mote.flash = 0;
  }
}

function letGo(mote: Minion, angle: number): void {
  mote.mode = 'hunting';
  mote.age = 0;
  mote.vx += Math.sin(angle) * LEAVING_SPEED;
  mote.vy -= Math.cos(angle) * LEAVING_SPEED;
}

/** Would it be on top of you within a moment if it let go now? Then it waits. */
function isFairToLetGo(top: Top, mote: Minion): boolean {
  const dx = mote.x - top.x;
  const dy = mote.y - top.y;
  if (Math.hypot(dx, dy) < FAIR_DISTANCE) return false;
  const vx = mote.vx - top.vx;
  const vy = mote.vy - top.vy;
  const closestIn = clamp(-(dx * vx + dy * vy) / (vx * vx + vy * vy || 1), 0, 0.6);
  return Math.hypot(dx + vx * closestIn, dy + vy * closestIn) > FAIR_MISS;
}

function hunt(world: World, mote: Minion, mind: Mind, dt: number): void {
  const dx = world.top.x - mote.x;
  const dy = world.top.y - mote.y;
  const distance = Math.hypot(dx, dy);
  steer(mote, mind, huntingAngle(world.top, mote, dx, dy, distance), dt);
  const pull = pullAt(world, mote);
  mote.vx += (Math.sin(mote.facing) * ACCELERATION + pull.x * 0.9) * dt;
  mote.vy += (-Math.cos(mote.facing) * ACCELERATION + pull.y * 0.9) * dt;
  const speed = Math.hypot(mote.vx, mote.vy);
  const topSpeed = SPEED + Math.min(260, Math.hypot(pull.x, pull.y) * 0.4);
  if (speed > topSpeed) {
    const kept = 1 - (1 - topSpeed / speed) * Math.min(1, dt * 6);
    mote.vx *= kept;
    mote.vy *= kept;
  }
  mote.x += mote.vx * dt;
  mote.y += mote.vy * dt;
  if (mote.age > LIFE || distance > LOST_AT) crumple(world, mote);
}

/** Straight at you from near by. From further off it arcs around the way you face instead of flying down it. */
function huntingAngle(top: Top, mote: Minion, dx: number, dy: number, distance: number): number {
  const straight = angleOf(dx, dy);
  if (distance <= FLANK_FROM) return straight;
  const inView = Math.max(0, 1 - Math.abs(shortestTurn(top.facing, angleOf(-dx, -dy))) / FLANK_CONE);
  const side = mote.id % 2 ? 1 : -1;
  return straight + side * FLANK_TURN * inView * Math.min(1, (distance - FLANK_FROM) / 60);
}

/** Turns with some weight to it, slowing in time to stop on the heading. */
function steer(mote: Minion, mind: Mind, heading: number, dt: number): void {
  const off = shortestTurn(mote.facing, heading);
  const wanted = Math.sign(off) * Math.min(TURN_RATE, Math.sqrt(2 * TURN_ACCELERATION * Math.abs(off)));
  mind.turnRate = stepToward(mind.turnRate, wanted, TURN_ACCELERATION * dt);
  mote.facing = mod(mote.facing + mind.turnRate * dt, TAU);
}
