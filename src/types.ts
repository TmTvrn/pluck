// The contract. Every module speaks in these terms and nothing else.
// World units; y grows downward. Angles: 0 is up, clockwise positive.
export const TAU = Math.PI * 2;
export interface Vec { x: number; y: number; }
export const mod = (a: number, n: number): number => ((a % n) + n) % n;
export const turnTo = (from: number, to: number): number => mod(to - from + Math.PI, TAU) - Math.PI;
export const angleOf = (x: number, y: number): number => mod(Math.atan2(x, -y), TAU);
export const at = (c: Vec, angle: number, r: number): Vec => ({ x: c.x + Math.sin(angle) * r, y: c.y - Math.cos(angle) * r });
export const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
export function rng(seed: number): () => number { return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export type Power = 'slug' | 'split' | 'drill' | 'bomb' | 'mend';
export const POWERS: readonly Power[] = ['slug', 'split', 'drill', 'bomb', 'mend'];
export type RegionId = 'harbor' | 'twins' | 'belt' | 'loom' | 'center';

/** One press lasts one tick. x, y are the arrows as a screen direction, length <= 1. */
export interface Intent { x: number; y: number; net: boolean; boost: boolean; wear: boolean; }

export interface Groove extends Vec { id: string; r: number; castle?: string; /** 0 is innermost of its castle. */ lane: number; }

export interface Held { power: Power; hot: boolean; }
export interface Ship extends Vec {
  vx: number; vy: number; /** Where the nose points: at the castle on its grooves, else along flight. */ face: number;
  mode: 'groove' | 'flight'; groove?: string; angle: number; /** rad/s on a groove. */ spin: number;
  lights: number; maxLights: number; hurt: number; /** Seconds of boost left, and until the next. */ boost: number; boostWait: number;
  net: boolean; netFor: number; breath: number; held: Held[];
  worn?: { power: Power; left: number }; recoil: number;
}
export interface Cell { hp: number; maxHp: number; power?: Power; /** 0..1 as it swells to fire; 0 at rest. */ charge: number; /** Seconds until it can fire again. */ reload: number; /** World time it broke or grew back. */ at: number; }
export interface Ring { r: number; thick: number; cells: Cell[]; /** Current turn in radians: cell i is centred on angle + i * TAU / n. */ angle: number; speed: number; /** Seconds of warning left before it reverses, 0 if none. */ warn: number; }
export interface Eye { r: number; hp: number; maxHp: number; phase: number; gaze: number; /** 0 open, 1 shut. */ lid: number; stun: number; hurt: number; mood: 'asleep' | 'watching' | 'angry' | 'aiming' | 'shut'; /** Aimed shot: a locked line of fire. */ aim?: { angle: number; t: number; lock: number; total: number; pattern: 'single' | 'burst' | 'spread' }; }
export interface Castle extends Vec { id: string; region: RegionId; name: string; rings: Ring[]; eye: Eye; grooves: number[]; awake: boolean; shutAt?: number; random: () => number; }
export interface Shot extends Vec { id: number; vx: number; vy: number; r: number; /** undefined power means red: lethal and uncatchable. */ power?: Power; mine: boolean; hot: boolean; strength: number; age: number; life: number; from?: string; splinter?: boolean; }
export interface Drone extends Vec { id: number; kind: 'spark' | 'kite' | 'blob'; vx: number; vy: number; face: number; hp: number; age: number; home?: string; mode: 'docked' | 'warning' | 'hunting' | 'patrol'; flash: number; }
export interface Scrap extends Vec { id: string; region: RegionId; got: boolean; }
export interface Region extends Vec { id: RegionId; name: string; r: number; castles: string[]; /** 0 folded shut, 1 open. */ open: number; done: boolean; }
export interface Debris extends Vec { id: number; r: number; angle: number; spin: number; vx: number; vy: number; region: RegionId; }

export type GameEvent =
  | { type: 'net-open' | 'net-close' | 'net-full' | 'no-boost' }
  | { type: 'catch'; power: Power; hot: boolean; count: number; x: number; y: number }
  | { type: 'throw'; power: Power; hot: boolean; x: number; y: number; angle: number }
  | { type: 'wear'; power: Power; x: number; y: number } | { type: 'worn-out'; power: Power }
  | { type: 'boost'; x: number; y: number; angle: number }
  | { type: 'lane'; x: number; y: number; out: boolean } | { type: 'castoff'; x: number; y: number; speed: number } | { type: 'latch'; x: number; y: number; groove: string; speed: number }
  | { type: 'hit'; x: number; y: number; lights: number } | { type: 'blocked'; x: number; y: number } | { type: 'bump'; x: number; y: number; speed: number } | { type: 'fall'; x: number; y: number } | { type: 'respawn'; x: number; y: number }
  | { type: 'wake'; castle: string } | { type: 'charge'; castle: string; ring: number; cell: number; power: Power } | { type: 'fire'; castle: string; power?: Power; x: number; y: number; angle: number }
  | { type: 'aim'; castle: string } | { type: 'lock'; castle: string } | { type: 'snipe'; castle: string; x: number; y: number; angle: number }
  | { type: 'crack' | 'break' | 'regrow'; castle: string; ring: number; cell: number; x: number; y: number; angle: number; power?: Power }
  | { type: 'reverse-soon' | 'reverse'; castle: string }
  | { type: 'eye-hit'; castle: string; x: number; y: number; damage: number; hp: number; counter: boolean } | { type: 'phase'; castle: string; phase: number } | { type: 'shut'; castle: string }
  | { type: 'blast'; x: number; y: number; r: number } | { type: 'ricochet'; x: number; y: number } | { type: 'clear-shots'; x: number; y: number; r: number }
  | { type: 'drone-out' | 'drone-hit' | 'drone-die'; kind: Drone['kind']; x: number; y: number }
  | { type: 'scrap'; id: string; count: number; x: number; y: number }
  | { type: 'unfold'; region: RegionId } | { type: 'enter'; region: RegionId }
  | { type: 'say'; who: string; line: string } | { type: 'ending' };

export type Phase = 'title' | 'play' | 'fallen' | 'unfolding' | 'ending';
/** The whole world. Modules under src/sim change it; modules under src/view only read it. */
export interface World {
  phase: Phase; time: number; /** seconds in this phase */ since: number;
  ship: Ship; castles: Castle[]; grooves: Groove[]; shots: Shot[]; drones: Drone[]; debris: Debris[]; scraps: Scrap[]; regions: Region[];
  here: RegionId; /** Last safe groove. */ checkpoint: string; events: GameEvent[]; nextId: number; random: () => number;
}
export interface Camera extends Vec { zoom: number; /** Smoothed velocity, for parallax lean. */ vx: number; vy: number; }
/** Something solid was met. */
export type Struck = { kind: 'cell'; castle: Castle; ring: number; cell: number; x: number; y: number; nx: number; ny: number; t: number } | { kind: 'eye'; castle: Castle; x: number; y: number; nx: number; ny: number; t: number };
