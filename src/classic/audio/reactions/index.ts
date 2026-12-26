import type { GameEvent } from '../../model/index.ts';
import { CRYSTALS } from './crystals.ts';
import { HARM } from './harm.ts';
import { HOLDS } from './holds.ts';
import { HOSTILES } from './hostiles.ts';
import { JOURNEY } from './journey.ts';
import { RIDING } from './riding.ts';
import type { Reactions, Scene } from './scene.ts';
import { TABLE } from './table.ts';

export { playNearMiss } from './riding.ts';
export { Scene } from './scene.ts';

const REACTIONS: Reactions = {
  ...RIDING,
  ...CRYSTALS,
  ...TABLE,
  ...HARM,
  ...HOLDS,
  ...HOSTILES,
  ...JOURNEY,
};

/** Plays whatever an event sounds like. */
export function react(event: GameEvent, scene: Scene): void {
  // The table pairs every handler with its own kind of event, which TypeScript cannot follow through a lookup.
  const reaction = REACTIONS[event.type] as ((event: GameEvent, scene: Scene) => void) | undefined;
  reaction?.(event, scene);
}
