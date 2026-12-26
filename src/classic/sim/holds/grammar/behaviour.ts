// What one kind of Hold adds to the grammar they all share.
import type { Vec } from '../../../../math/index.ts';
import type { Hold, World } from '../../../model/index.ts';

export interface HoldBehaviour {
  hp: number;
  /** Radius of the organ. */
  organ: number;
  /** Pull is felt within this far. */
  reach: number;
  /** hp at which each later phase begins, descending. */
  phases: readonly number[];
  /** Seconds between one broken cell growing back by itself, per phase. 0: never. */
  mend: readonly number[];
  words: {
    wake: string;
    phases: readonly string[];
    free: string;
    /** Said now and then while awake. */
    idle: readonly string[];
  };
  /** Makes its cells, joints and memory, once. */
  build(hold: Hold): void;
  /** Puts every cell and joint where its memory says it is. */
  pose(hold: Hold, dt: number): void;
  /** Awake, playing, not stunned. */
  think(world: World, hold: Hold, dt: number): void;
  /** Always, before pose: easing toward what is wanted, idling while asleep. */
  drift?(world: World, hold: Hold, dt: number): void;
  /** Every dropped attack goes through here: stuns, phases, sleep, freedom. */
  cancel?(world: World, hold: Hold): void;
  /** The cell this one hangs from: it cannot grow back before that has. */
  needs?(cell: number): number | undefined;
  broke?(world: World, hold: Hold, cell: number): void;
  phase?(world: World, hold: Hold, phase: number): void;
  /** Struck while its organ was shut. */
  shut?(world: World, hold: Hold): void;
  /** How the pull at a point differs from plain radial fading: 1 is no different. */
  grip?(hold: Hold, point: Vec, distance: number): number;
  /** A second pull, toward somewhere other than the organ. */
  tug?(hold: Hold, point: Vec): Vec | undefined;
  /** Green, given to it. True if that is all it needed. */
  soothed?(hold: Hold): boolean;
}

const behaviours = new WeakMap<Hold, HoldBehaviour>();

export const behaviourOf = (hold: Hold): HoldBehaviour => behaviours.get(hold)!;

export function setBehaviour(hold: Hold, behaviour: HoldBehaviour): void {
  behaviours.set(hold, behaviour);
}
