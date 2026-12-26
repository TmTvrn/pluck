import type { Vec } from '../../math/index.ts';
import type { Power } from './powers.ts';

export interface Shot extends Vec {
  id: number;
  vx: number;
  vy: number;
  r: number;
  /** No power: black glass, lethal, uncatchable. */
  power?: Power;
  fromPlayer: boolean;
  hot: boolean;
  strength: number;
  age: number;
  life: number;
  firedBy?: string;
  splinter?: boolean;
  /** Slides along the ground as a widening ring instead of flying: x,y is its centre, r its radius, gaps are safe. */
  ring?: {
    speed: number;
    max: number;
    gaps: { angle: number; halfAngle: number }[];
  };
}

export type MinionKind = 'mote' | 'burr' | 'lump';

/** mote: docks on a Hold, detaches, hunts. burr: patrols open land. lump: comes for you if you sit still. */
export interface Minion extends Vec {
  id: number;
  kind: MinionKind;
  vx: number;
  vy: number;
  facing: number;
  hp: number;
  age: number;
  homeId?: string;
  mode: 'docked' | 'warning' | 'hunting' | 'patrol';
  flash: number;
}
