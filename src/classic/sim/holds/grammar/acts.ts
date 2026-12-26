// Acts: a wind-up everyone can see, then the thing itself.
import type { Vec } from '../../../../math/index.ts';
import { clamp } from '../../../../math/index.ts';
import type { Hold, World } from '../../../model/index.ts';
import { behaviourOf } from './behaviour.ts';
import { drop } from './grabbing.ts';
import { memoryOf } from './memory.ts';

/** 'go' is said once, on the tick the wind-up ends. */
export type Stage = 'idle' | 'winding' | 'go' | 'going';

/** The wind-up is never quite 0 or 1 while it lasts, so that others can tell it from none at all. */
export const windUpShare = (elapsed: number, total: number): number => clamp(elapsed / total, 0.001, 0.999);

export function sayAct(world: World, hold: Hold, act: string, { x, y }: Vec): void {
  world.events.push({ type: 'act', holdId: hold.id, act, x, y });
}

/** Starts winding up. 'act' is said now with the plain name, and again with a '!' when it lets rip. */
export function begin(world: World, hold: Hold, act: string, seconds: number, place: Vec = hold): void {
  const memory = memoryOf(hold);
  hold.organ.act = act;
  hold.organ.windUp = 0.001;
  memory.windFor = seconds;
  memory.actTime = 0;
  memory.going = 0;
  sayAct(world, hold, act, place);
}

/** Moves the act on. */
export function advance(world: World, hold: Hold, dt: number, place: Vec = hold): Stage {
  const memory = memoryOf(hold);
  const { organ } = hold;
  if (!organ.act) return 'idle';
  memory.actTime += dt;
  if (memory.going) return 'going';
  if (memory.actTime < memory.windFor) {
    organ.windUp = windUpShare(memory.actTime, memory.windFor);
    return 'winding';
  }
  memory.actTime = 0;
  memory.going = 1;
  organ.windUp = 0;
  sayAct(world, hold, `${organ.act}!`, place);
  return 'go';
}

function clearAct(hold: Hold): void {
  const memory = memoryOf(hold);
  hold.organ.act = undefined;
  hold.organ.windUp = 0;
  memory.going = 0;
  memory.actTime = 0;
}

export function finish(hold: Hold, rest: number): void {
  clearAct(hold);
  memoryOf(hold).rest = rest;
}

/** Drops whatever it was doing, and whatever it was holding. */
export function cancel(world: World, hold: Hold): void {
  clearAct(hold);
  hold.aim = undefined;
  memoryOf(hold).burst = 0;
  drop(world, hold);
  for (const cell of hold.cells) cell.charge = 0;
  behaviourOf(hold).cancel?.(world, hold);
}
