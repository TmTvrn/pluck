// A Hold with the top in its grasp.
import type { Hold, World } from '../../../model/index.ts';
import { grabTop, isPiercing, releaseTop } from '../../top/index.ts';
import { memoryOf } from './memory.ts';
import { bearing, range } from './senses.ts';

/** Share of the way to the hand the top is drawn each tick. */
const CARRY_FOLLOW = 0.2;
const DROP_SPEED = 260;

function sendTop(world: World, angle: number, speed: number): void {
  releaseTop(world, Math.sin(angle) * speed, -Math.cos(angle) * speed);
}

/** Off the rail and loose, keeping what speed it had. Only a Hold with its mouth open does this. */
export function pluck(world: World, hold: Hold, inward: number): void {
  const top = world.top;
  if (top.mode !== 'rail') return;
  grabTop(world, 0.01);
  const distance = range(world, hold) || 1;
  releaseTop(world, ((hold.x - top.x) / distance) * inward, ((hold.y - top.y) / distance) * inward);
}

/** The Hold takes the top in hand for `seconds`; mashing shortens it. */
export function seize(world: World, hold: Hold, seconds: number): boolean {
  const { top } = world;
  const memory = memoryOf(hold);
  const canSeize =
    world.phase === 'play' &&
    top.mode !== 'held' &&
    top.mode !== 'down' &&
    top.safeFor <= 0 &&
    !isPiercing(top) &&
    !memory.grip;
  if (!canSeize) return false;
  grabTop(world, seconds);
  memory.grip = 1;
  world.events.push({ type: 'grab', holdId: hold.id, x: top.x, y: top.y });
  return true;
}

/** Keeps the top at x, y. False once it has slipped away. */
export function carry(world: World, hold: Hold, x: number, y: number): boolean {
  const { top } = world;
  const memory = memoryOf(hold);
  if (!memory.grip) return false;
  if (top.mode !== 'held') {
    memory.grip = 0;
    return false;
  }
  top.x += (x - top.x) * CARRY_FOLLOW;
  top.y += (y - top.y) * CARRY_FOLLOW;
  return true;
}

export function fling(world: World, hold: Hold, angle: number, speed: number): void {
  const { top } = world;
  memoryOf(hold).grip = 0;
  if (top.mode !== 'held') return;
  sendTop(world, angle, speed);
  top.facing = angle;
  world.events.push({ type: 'fling', holdId: hold.id, x: top.x, y: top.y });
}

/** Lets go of whatever it has, gently. */
export function drop(world: World, hold: Hold): void {
  const memory = memoryOf(hold);
  if (!memory.grip) return;
  memory.grip = 0;
  sendTop(world, bearing(world, hold), DROP_SPEED);
}
