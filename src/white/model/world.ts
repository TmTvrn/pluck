// The whole state of play, as plain data. Only the simulation writes to it.
import type { Vec } from '../../math/index.ts';
import type { BossAct, GameEvent } from './events.ts';

/** What the hands want. */
export interface Intent {
  x: number;
  y: number;
  /** Held. */
  shoot: boolean;
  /** Held: open to catch. Letting go throws. */
  hold: boolean;
  /** One press, one tick. */
  dash: boolean;
}
export const NO_INTENT: Intent = { x: 0, y: 0, shoot: false, hold: false, dash: false };

export interface Top extends Vec {
  vx: number;
  vy: number;
  /** Where bolts go. */
  aim: number;
  /** Turns of the body, for the picture. */
  turn: number;
  /** 0..1. Power: harder hits, wider colour. Never health, and it never runs out by itself. */
  spin: number;
  /** Six. Health: true while the blade is on. */
  blades: boolean[];
  /** Caught shots circling you. */
  held: number;
  isOpen: boolean;
  /** Which groove you are running in, or -1. */
  groove: number;
  /** Seconds left of each. */
  dashing: number;
  dashRest: number;
  safe: number;
  shootRest: number;
  /** Seconds since you toppled, or -1 while up. */
  down: number;
  /** Index into RESTS. */
  rest: number;
}

export interface Shot extends Vec {
  id: number;
  vx: number;
  vy: number;
  r: number;
  /** pellet and mote hurt you and can be caught. bolt and thrown are yours. */
  kind: 'pellet' | 'mote' | 'bolt' | 'thrown';
  age: number;
}

/** A blade knocked off, waiting to be picked up. */
export interface LooseBlade extends Vec {
  id: number;
  vx: number;
  vy: number;
  turn: number;
  age: number;
}

export interface Arc {
  /** 2 whole, 1 cracked, 0 gone. */
  life: number;
  /** How far it has been knocked in, and how fast it is moving. Sprung. */
  push: number;
  pushSpeed: number;
  /** 0..1 while growing. */
  grown: number;
  /** Seconds since it was last struck. */
  sinceHit: number;
}
export interface Ring {
  id: number;
  r: number;
  turn: number;
  speed: number;
  arcs: Arc[];
}

export interface Boss extends Vec {
  r: number;
  mood: 'asleep' | 'awake' | 'warning' | 'blasting' | 'reeling' | 'freed';
  act: BossAct;
  /** Seconds in this mood. */
  since: number;
  /** Where it looks. */
  gaze: number;
  life: number;
  wounds: number;
  /** Seconds it has had a clear line to you. */
  clear: number;
  rest: number;
  rings: Ring[];
  /** Whether it can still grow a new ring to replace a lost one. Once for each wound. */
  hasSpare: boolean;
  /** Heart showing: it takes double. */
  isBare: boolean;
}

export interface Foe extends Vec {
  id: number;
  /** rival: a blank top that duels you. pod: a rooted thing that spits. */
  kind: 'rival' | 'pod';
  home: Vec;
  vx: number;
  vy: number;
  r: number;
  life: number;
  mood: 'idle' | 'warning' | 'charging' | 'dizzy';
  since: number;
  angle: number;
  turn: number;
}

/** A tall springy stem. Lean on it, it bends; let it go, it flings you. */
export interface Stalk extends Vec {
  bendX: number;
  bendY: number;
  speedX: number;
  speedY: number;
  isPressed: boolean;
}

/** How much colour has come back, square by square. */
export interface Paint {
  columns: number;
  rows: number;
  cell: number;
  /** 0 blank to 1 full. */
  amount: Float32Array;
  /** Goes up whenever amount changes. */
  version: number;
  /** 0..1 of all the land. */
  share: number;
}

export interface World {
  time: number;
  phase: 'title' | 'play' | 'won';
  phaseTime: number;
  seed: number;
  nextId: number;
  top: Top;
  boss: Boss;
  foes: Foe[];
  stalks: Stalk[];
  shots: Shot[];
  loose: LooseBlade[];
  paint: Paint;
  /** Hits in a row without being hurt: drives the climbing ding. Falls to 0 after a pause. */
  chain: number;
  chainLeft: number;
  events: GameEvent[];
}
