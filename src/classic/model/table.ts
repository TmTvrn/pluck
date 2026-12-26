import type { Vec } from '../../math/index.ts';
import type { LandId } from './lands.ts';
import type { Power } from './powers.ts';

export type PartKind =
  | 'bumper'
  | 'sling'
  | 'flipper'
  | 'spinner'
  | 'drop'
  | 'saucer'
  | 'post'
  | 'wall'
  | 'lane'
  | 'well'
  | 'crystal'
  | 'gate';

/** Table furniture. Segments (sling, rail, gate, flipper at rest) run x,y to x2,y2; the rest are round. */
export interface Part extends Vec {
  id: string;
  kind: PartKind;
  land: LandId;
  r: number;
  x2: number;
  y2: number;
  angle: number;
  /** 0..1, decays after a hit. */
  lit: number;
  /** Time of last hit. */
  hitAt: number;
  /** drop: 1 down. gate: 1 open. flipper: 0..1 swing. spinner: spin rate. saucer: seconds left holding. lane: 1 rolled. crystal: 1 taken. */
  state: number;
  bank?: string;
  power?: Power;
  side?: 1 | -1;
}

/** A lamp set in the ground. */
export interface Lamp extends Vec {
  land: LandId;
  on: number;
  bank?: string;
}
