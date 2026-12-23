import type { GameEvent } from './events.ts';
import type { Hold } from './holds.ts';
import type { Shot, Minion } from './hostiles.ts';
import type { LandId, Land } from './lands.ts';
import type { Rail } from './rails.ts';
import type { Part, Lamp } from './table.ts';
import type { Top } from './top.ts';

export type Phase = 'title' | 'play' | 'down' | 'freeing' | 'ending';

export interface World {
  phase: Phase;
  time: number;
  phaseTime: number;
  top: Top;
  holds: Hold[];
  rails: Rail[];
  shots: Shot[];
  minions: Minion[];
  parts: Part[];
  lamps: Lamp[];
  lands: Land[];
  currentLand: LandId;
  checkpoint: string;
  score: number;
  combo: number;
  /** The last loud thing, for the Listener. */
  noise: { x: number; y: number; loud: number; at: number };
  events: GameEvent[];
  nextId: number;
  random: () => number;
}
