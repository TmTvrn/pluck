// The contract. The simulation is flat: x right, y toward the viewer. Views map it to 3D as (x, height, y).
// Angles: 0 is up the screen (-y), clockwise positive.
export const TAU = Math.PI * 2;
export interface Vec {
  x: number;
  y: number;
}
export const mod = (a: number, n: number): number => ((a % n) + n) % n;
export const shortestTurn = (from: number, to: number): number => mod(to - from + Math.PI, TAU) - Math.PI;
export const angleOf = (x: number, y: number): number => mod(Math.atan2(x, -y), TAU);
export const pointAt = (c: Vec, angle: number, r: number): Vec => ({
  x: c.x + Math.sin(angle) * r,
  y: c.y - Math.cos(angle) * r,
});
export const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
export function seededRandom(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Power = 'push' | 'split' | 'bore' | 'burst' | 'mend';
export const POWERS: readonly Power[] = ['push', 'split', 'bore', 'burst', 'mend'];
export type LandId = 'suede' | 'gill' | 'pith' | 'marrow' | 'tendon' | 'plaster';
export type HoldKind = 'looker' | 'listener' | 'gulper' | 'throb' | 'clutch' | 'still';
export interface Intent {
  x: number;
  y: number;
  field: boolean;
  /** One press, one tick. */ surge: boolean;
  wear: boolean;
}

/** A rail to ride. With `inner`, a spiral: radius goes from r to inner over `turns` turns clockwise from angle `from`. */
export interface Rail extends Vec {
  id: string;
  r: number;
  holdId?: string;
  /** 0 is innermost. */ lane: number;
  land: LandId;
  spiral?: { inner: number; turns: number; from: number };
}
export interface Held {
  power: Power;
  hot: boolean;
}
/** The player. */
export interface Top extends Vec {
  vx: number;
  vy: number;
  /** Where a throw would go. */ facing: number;
  mode: 'rail' | 'free' | 'held' | 'down';
  railId?: string;
  /** Along the rail; on a spiral it keeps counting past a turn. */ angle: number;
  orbit: number;
  /** 0..1: life, power and multiplier. */ spin: number;
  /** Total turns, for drawing. */ totalTurn: number;
  /** 0..1 how badly it wobbles. */ wobble: number;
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
/** A piece of a Hold that blocks, and may hold a power. 'arc' is a slab of a circle centred on x,y; 'gem' is a lump centred on x,y. Poses are rewritten every tick. */
export interface Cell extends Vec {
  kind: 'arc' | 'gem';
  r: number;
  /** arc: radial thickness. gem: unused. */ thickness: number;
  /** arc: centre angle and half width. gem: facing. */ angle: number;
  halfAngle: number;
  /** Ring, finger, jaw or chamber index, and place in it. */ group: number;
  index: number;
  hp: number;
  maxHp: number;
  power?: Power;
  /** 0..1 as it swells. */ charge: number;
  reload: number;
  /** Time it last broke or grew. */ changedAt: number;
}
export interface Joint extends Vec {
  r: number;
  angle: number;
  /** Meaning belongs to the kind: finger curl, tube fill, jaw gape... */ value: number;
}
export interface Organ {
  r: number;
  hp: number;
  maxHp: number;
  phase: number;
  /** Where it looks, listens, points. */ facing: number;
  /** 0 shut, 1 open. Damage needs more than 0.35. */ open: number;
  stunLeft: number;
  hurt: number;
  mood: 'still' | 'aware' | 'angry' | 'winding' | 'afraid' | 'free';
  /** 0..1 through whatever it is winding up to do; 0 when idle. */ windUp: number;
  act?: string;
  /** Kind-specific cycle: breath, beat... -1..1. */ beat: number;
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
  /** Signed: positive draws in. Units/s² at `reach` / 2, fading to 0 at `reach`. */ pull: number;
  reach: number;
  aim?: Aim;
  awake: boolean;
  freedAt?: number;
  random: () => number;
  /** Private to the Hold's own code. */ memory: Record<string, number>;
}
export interface Shot extends Vec {
  id: number;
  vx: number;
  vy: number;
  r: number;
  /** No power: black glass, lethal, uncatchable. */ power?: Power;
  fromPlayer: boolean;
  hot: boolean;
  strength: number;
  age: number;
  life: number;
  firedBy?: string;
  splinter?: boolean;
  /** Slides along the ground as a widening ring instead of flying: x,y is its centre, r its radius, gaps are safe. */ ring?: {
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
  /** 0..1, decays after a hit. */ lit: number;
  /** Time of last hit. */ hitAt: number;
  /** drop: 1 down. gate: 1 open. flipper: 0..1 swing. spinner: spin rate. saucer: seconds left holding. lane: 1 rolled. crystal: 1 taken. */ state: number;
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
export interface Land extends Vec {
  id: LandId;
  r: number;
  holds: string[];
  /** 0 closed off, 1 open to enter. */ open: number;
  /** 0 held still, 1 moving freely. */ moving: number;
  done: boolean;
}

export type GameEvent =
  | { type: 'field-open' | 'field-close' | 'field-full' | 'no-surge' | 'singing' }
  | { type: 'catch'; power: Power; hot: boolean; count: number; x: number; y: number }
  | { type: 'throw'; power: Power; hot: boolean; x: number; y: number; angle: number }
  | { type: 'wear'; power: Power; x: number; y: number }
  | { type: 'worn-out'; power: Power }
  | { type: 'blocked'; x: number; y: number }
  | { type: 'surge'; x: number; y: number; angle: number }
  | { type: 'lane-change'; x: number; y: number; out: boolean }
  | { type: 'let-go'; x: number; y: number; speed: number }
  | { type: 'latch'; x: number; y: number; railId: string; speed: number }
  | { type: 'part'; kind: PartKind; id: string; x: number; y: number; nx: number; ny: number; speed: number }
  | { type: 'bump'; x: number; y: number; nx: number; ny: number; speed: number }
  | { type: 'combo'; count: number; x: number; y: number }
  | { type: 'bank-cleared'; bank: string; x: number; y: number }
  | { type: 'score'; points: number; x: number; y: number }
  | { type: 'hit'; x: number; y: number; spin: number; from: string }
  | { type: 'topple'; x: number; y: number }
  | { type: 'reset'; x: number; y: number }
  | { type: 'wake'; holdId: string }
  | { type: 'charge'; holdId: string; cell: number; power: Power }
  | { type: 'fire'; holdId: string; power?: Power; x: number; y: number; angle: number }
  | { type: 'aim' | 'lock'; holdId: string }
  | { type: 'act'; holdId: string; act: string; x: number; y: number }
  | { type: 'grab' | 'fling'; holdId: string; x: number; y: number }
  | {
      type: 'crack' | 'break' | 'regrow';
      holdId: string;
      cell: number;
      x: number;
      y: number;
      angle: number;
      power?: Power;
    }
  | { type: 'organ-hit'; holdId: string; x: number; y: number; damage: number; hp: number; counter: boolean }
  | { type: 'organ-shut'; holdId: string; x: number; y: number }
  | { type: 'phase'; holdId: string; phase: number }
  | { type: 'freed'; holdId: string }
  | { type: 'blast'; x: number; y: number; r: number }
  | { type: 'ricochet'; x: number; y: number }
  | { type: 'clear-glass'; x: number; y: number; r: number }
  | { type: 'minion-out' | 'minion-hit' | 'minion-die'; kind: MinionKind; x: number; y: number }
  | { type: 'open-land'; land: LandId }
  | { type: 'enter'; land: LandId }
  | { type: 'word'; holdId: string; word: string; x: number; y: number }
  | { type: 'ending' };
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
  /** The last loud thing, for the Listener. */ noise: { x: number; y: number; loud: number; at: number };
  events: GameEvent[];
  nextId: number;
  random: () => number;
}
/** Looks down at (x, y) on the ground from `distance`, tilted `tilt` radians from straight down. */
export interface Camera extends Vec {
  distance: number;
  tilt: number;
  turn: number;
  vx: number;
  vy: number;
}
export type HoldImpact =
  | { kind: 'cell'; hold: Hold; cell: number; x: number; y: number; nx: number; ny: number; t: number }
  | { kind: 'organ'; hold: Hold; x: number; y: number; nx: number; ny: number; t: number };
