// How long the world stands still after a heavy blow, in seconds. Picture and sound run on through it.
import type { GameEvent } from './model/index.ts';

export const STOPS: Partial<Record<GameEvent['type'], number>> = {
  'arc-burst': 0.035,
  'foe-burst': 0.06,
  hurt: 0.09,
  'boss-wound': 0.16,
  'boss-freed': 0.3,
};
