// A Hold speaks one word at a time, and not too often.
import type { Hold, World } from '../../../model/index.ts';
import { memoryOf } from './memory.ts';

const SILENCE_BETWEEN = 1.2;

export function say(world: World, hold: Hold, word: string): void {
  const memory = memoryOf(hold);
  if (world.time - memory.said < SILENCE_BETWEEN) return;
  memory.said = world.time;
  world.events.push({ type: 'word', holdId: hold.id, word, x: hold.x, y: hold.y });
}

/** Says it whatever was said just before. */
export function sayNow(world: World, hold: Hold, word: string): void {
  memoryOf(hold).said = -9;
  say(world, hold, word);
}
