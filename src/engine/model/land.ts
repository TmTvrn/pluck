// The land you are on: its shape, and which colour sleeps where. Each land is one plain description of this kind; `visit`
// makes it the one that everybody asks about. Only one land exists at a time.
// x runs right, y runs down the screen (toward the player), one unit is about a pixel at 1080p. The creature of a land
// always lives at 0, 0, and you always arrive from the south.
import type { Vec } from '../../math/index.ts';
import { WHITE_LAND } from './white.ts';

/** A rounded stretch of floor from a to b. */
export interface Stretch {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  r: number;
}

/** A shallow circular dip you can whirl round in. It helps you round and never holds you. */
export interface Groove extends Vec {
  r: number;
}

/** A small arena on the way. Its middle, the groove round it, and where its spring throws you once it is yours. */
export interface Hollow extends Vec {
  name: string;
  colour: string;
  /** You are in it from this y on, going up. */
  entrance: number;
  /** Which of the grooves is its own. */
  groove: number;
  /** Into the next groove, already whirling. */
  to: Vec;
  /** Or not in a groove: which way it leaves you rolling, 1 long. */
  rolls?: Vec;
  /** Seconds between two attacks here, how many may be at it at once, and how fast they charge. */
  gap: number;
  atOnce: number;
  charge: number;
}

export type RivalName = 'pip' | 'posy' | 'twill' | 'clank' | 'drip' | 'tick';
/** What a dish may do by itself. */
export type DishFloor = 'still' | 'turns' | 'ice' | 'melts';
/** A round floor with a rim in a side room, and whose it is. */
export interface Dish extends Groove {
  rival: RivalName;
  /** Everybody else who comes here, and colours of its own for the rim and the plate. */
  guests?: readonly RivalName[];
  colours?: readonly [string, string];
}

export interface Land {
  id: string;
  name: string;
  /** What its creature is called. */
  creature: string;
  floor: readonly Stretch[];
  /** Whole numbers of 32. */
  bounds: { x0: number; x1: number; y0: number; y1: number };
  start: Vec;
  /** Where you sit while the title shows. */
  overlook: Vec;
  /** Water you skate across. */
  lake?: Groove;
  hollows: readonly Hollow[];
  /** Above this y no hollow's name counts any more. */
  wilds: number;
  /** You come back at the last of these you touched. The first is the start. */
  rests: readonly Vec[];
  /** The first is the one with a ring of drops. */
  grooves: readonly Groove[];
  /** Strings of drops: from where to where, and how far they swing out to the side. */
  trails: readonly (readonly [number, number, number, number, number])[];
  /** Where its rival top comes down once the room is quiet. */
  dish?: Dish;
  stalks: readonly (readonly [number, number])[];
  /** A place on the way that has kept its colour. */
  old?: Groove;
  /** How much more, or less, than the first land its medals ask for. Without it, a land without hollows asks for less. */
  medals?: number;
  /** Its edge falls away to the sea instead of rising to a bank. */
  isle?: boolean;
  /** Which colour sleeps under a point: 0 to 4 along TINTS. Fractions lie between. */
  tintAt(x: number, y: number): number;
}

export let PLACE: Land;
export let LAND: Land['floor'];
export let LAKE: Groove;
export let HOLLOWS: Land['hollows'];
export let START: Vec;
export let RESTS: Land['rests'];
export let BOUNDS: Land['bounds'];
export let GROOVES: Land['grooves'];

/** From now on every question about the land is about this one. */
export function visit(land: Land): void {
  if (PLACE === land) return;
  PLACE = land;
  LAND = land.floor;
  // A land without water has it far away.
  LAKE = land.lake ?? { x: 1e6, y: 1e6, r: 0 };
  HOLLOWS = land.hollows;
  START = land.start;
  RESTS = land.rests;
  BOUNDS = land.bounds;
  GROOVES = land.grooves;
}
visit(WHITE_LAND);

/** Something worked out from the land once, and again only when you are in another. */
export function perLand<T>(work: () => T): () => T {
  let made: T;
  let of: Land | undefined;
  return () => {
    if (of !== PLACE) {
      of = PLACE;
      made = work();
    }
    return made;
  };
}

/** On the plate of a duel, or its rim. Nothing grows there. */
export const isDish = (x: number, y: number): boolean =>
  !!PLACE.dish && Math.hypot(x - PLACE.dish.x, y - PLACE.dish.y) < PLACE.dish.r + 40;

/** How far outside the land a point is. Below 0 it is inside. */
export function outside(x: number, y: number): number {
  let nearest = 1e9;
  for (const { ax, ay, bx, by, r } of LAND) {
    if (y < Math.min(ay, by) - r - nearest || y > Math.max(ay, by) + r + nearest) continue;
    const dx = bx - ax;
    const dy = by - ay;
    const long = dx * dx + dy * dy;
    const t = long ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / long)) : 0;
    nearest = Math.min(nearest, Math.sqrt((x - ax - dx * t) ** 2 + (y - ay - dy * t) ** 2) - r);
  }
  return nearest;
}

/** Half the width of the dip. */
export const GROOVE_HALF = 40;

export type Tint = 'red' | 'gold' | 'green' | 'blue' | 'violet';
export const TINTS: readonly Tint[] = ['red', 'gold', 'green', 'blue', 'violet'];
/** Which colour sleeps under a point: 0 red to 4 violet. Fractions lie between. */
export const tintAt = (x: number, y: number): number => PLACE.tintAt(x, y);

/** An island's shore is no circle: how much further out it lies in this direction. */
export const shoreAt = (angle: number): number =>
  26 * Math.sin(3 * angle + 0.6) + 14 * Math.sin(5 * angle + 2);

const clampShare = (t: number): number => {
  const share = Math.max(0, Math.min(1, t));
  return share * share * (3 - 2 * share);
};

/** Height of the floor, for the picture only: play is flat. */
export function heightAt(x: number, y: number): number {
  const out = outside(x, y);
  let height = 5 * Math.sin(x * 0.004) * Math.cos(y * 0.0035);
  if (PLACE.isle) {
    // A raised bed all round, and then down.
    const rise = clampShare((out + 22) / 46);
    height = height * (1 - clampShare((out + 90) / 90)) + 24 * rise;
    const beach = out - 78 - shoreAt(Math.atan2(y, x));
    if (beach > 0) height -= 330 * (1 - Math.exp(-((beach / 105) ** 2)));
  } else if (out > -70) height += 190 * (1 - Math.exp(-(((out + 70) / 230) ** 2)));
  for (const groove of GROOVES) {
    const off = Math.abs(Math.hypot(x - groove.x, y - groove.y) - groove.r) / GROOVE_HALF;
    if (off < 1.6) height -= 11 * Math.exp(-off * off * 2.2) - 3 * Math.exp(-((off - 1.15) ** 2) * 9);
  }
  const { dish } = PLACE;
  // Hollowed out for the plate that lies in it.
  if (dish) height -= (height + 9) * clampShare((dish.r + 24 - Math.hypot(x - dish.x, y - dish.y)) / 22);
  return height;
}
