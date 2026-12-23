// Which event sets off what. A new reaction is one more entry in the file its theme belongs to.
import type { GameEvent } from '../../../model/index.ts';
import type { ReactionContext, Reactions } from './context.ts';
import { CRYSTAL_REACTIONS } from './crystals.ts';
import { HOLD_ACT_REACTIONS } from './hold-acts.ts';
import { HOLD_REACTIONS } from './holds.ts';
import { HOLD_WALL_REACTIONS } from './hold-walls.ts';
import { HOSTILE_REACTIONS } from './hostiles.ts';
import { JOURNEY_REACTIONS } from './journey.ts';
import { TABLE_REACTIONS } from './table.ts';
import { TOP_REACTIONS } from './top.ts';

const REACTIONS: Reactions = {
  ...TOP_REACTIONS,
  ...TABLE_REACTIONS,
  ...CRYSTAL_REACTIONS,
  ...HOLD_REACTIONS,
  ...HOLD_WALL_REACTIONS,
  ...HOLD_ACT_REACTIONS,
  ...HOSTILE_REACTIONS,
  ...JOURNEY_REACTIONS,
};

export function react(event: GameEvent, context: ReactionContext): void {
  const reaction = REACTIONS[event.type] as
    ((event: GameEvent, context: ReactionContext) => void) | undefined;
  reaction?.(event, context);
}
