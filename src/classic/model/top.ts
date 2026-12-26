import type { Vec } from '../../math/index.ts';
import type { Power } from './powers.ts';

export interface Intent {
  x: number;
  y: number;
  field: boolean;
  /** One press, one tick. */
  surge: boolean;
  wear: boolean;
}

export interface Held {
  power: Power;
  hot: boolean;
}

/** The player. */
export interface Top extends Vec {
  vx: number;
  vy: number;
  /** Where a throw would go. */
  facing: number;
  mode: 'rail' | 'free' | 'held' | 'down';
  railId?: string;
  /** Along the rail; on a spiral it keeps counting past a turn. */
  angle: number;
  orbit: number;
  /** 0..1: life, power and multiplier. */
  spin: number;
  /** Total turns, for drawing. */
  totalTurn: number;
  /** 0..1 how badly it wobbles. */
  wobble: number;
  safeFor: number;
  surgeLeft: number;
  surgeCooldown: number;
  fieldUp: boolean;
  fieldTime: number;
  breath: number;
  held: Held[];
  worn?: { power: Power; left: number };
  recoil: number;
}
