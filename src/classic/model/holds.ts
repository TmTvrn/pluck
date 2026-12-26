import type { Vec } from '../../math/index.ts';
import type { LandId } from './lands.ts';
import type { Power } from './powers.ts';

export type HoldKind = 'looker' | 'listener' | 'gulper' | 'throb' | 'clutch' | 'still';

/** A piece of a Hold that blocks, and may hold a power. 'arc' is a slab of a circle centred on x,y; 'gem' is a lump centred on x,y. Poses are rewritten every tick. */
export interface Cell extends Vec {
  kind: 'arc' | 'gem';
  r: number;
  /** arc: radial thickness. gem: unused. */
  thickness: number;
  /** arc: centre angle and half width. gem: facing. */
  angle: number;
  halfAngle: number;
  /** Ring, finger, jaw or chamber index, and place in it. */
  group: number;
  index: number;
  hp: number;
  maxHp: number;
  power?: Power;
  /** 0..1 as it swells. */
  charge: number;
  reload: number;
  /** Time it last broke or grew. */
  changedAt: number;
}

export interface Joint extends Vec {
  r: number;
  angle: number;
  /** Meaning belongs to the kind: finger curl, tube fill, jaw gape... */
  value: number;
}

export interface Organ {
  r: number;
  hp: number;
  maxHp: number;
  phase: number;
  /** Where it looks, listens, points. */
  facing: number;
  /** 0 shut, 1 open. Damage needs more than 0.35. */
  open: number;
  stunLeft: number;
  hurt: number;
  mood: 'still' | 'aware' | 'angry' | 'winding' | 'afraid' | 'free';
  /** 0..1 through whatever it is winding up to do; 0 when idle. */
  windUp: number;
  act?: string;
  /** Kind-specific cycle: breath, beat... -1..1. */
  beat: number;
}

export interface Aim {
  angle: number;
  elapsed: number;
  lock: number;
  total: number;
  pattern: 'single' | 'burst' | 'spread';
  from: Vec;
}

export interface Hold extends Vec {
  id: string;
  kind: HoldKind;
  land: LandId;
  organ: Organ;
  cells: Cell[];
  joints: Joint[];
  /** Signed: positive draws in. Units/s² at `reach` / 2, fading to 0 at `reach`. */
  pull: number;
  reach: number;
  aim?: Aim;
  awake: boolean;
  freedAt?: number;
  random: () => number;
  /** Private to the Hold's own code. */
  memory: Record<string, number>;
}

export type HoldImpact =
  | { kind: 'cell'; hold: Hold; cell: number; x: number; y: number; nx: number; ny: number; t: number }
  | { kind: 'organ'; hold: Hold; x: number; y: number; nx: number; ny: number; t: number };
