// How long the world stands still after a heavy blow, in seconds. Picture and sound run on through it.
import type { GameEvent } from './model/index.ts';

export const STOPS: Partial<Record<GameEvent['type'], number>> = {
  'arc-burst': 0.035,
  'foe-burst': 0.06,
  'comet-burst': 0.05,
  'boss-counter': 0.12,
  hurt: 0.09,
  'boss-wound': 0.16,
  'boss-freed': 0.3,
};

/** After the greatest moments time crawls, then eases back: for how long, in seconds. */
export const SLOWS: Partial<Record<GameEvent['type'], number>> = {
  'boss-counter': 0.35,
  'boss-wound': 0.7,
  'boss-freed': 1.2,
};
/** How slow it goes. */
export const SLOWEST = 0.25;
