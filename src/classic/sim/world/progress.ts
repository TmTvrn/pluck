// What a saved game keeps.
import type { World } from '../../model/index.ts';
import { isFree } from './lookup.ts';

/** `at` is the checkpoint. It and `time` are optional so an older save still loads. */
export interface Progress {
  freed: string[];
  score: number;
  at?: string;
  time?: number;
}

export const progressOf = (world: World): Progress => ({
  freed: world.holds.filter(isFree).map((hold) => hold.id),
  score: world.score,
  at: world.checkpoint,
  time: Math.round(world.time),
});
