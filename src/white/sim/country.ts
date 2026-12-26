// A land with everybody in it. The white world is one; each of the others brings its own creature and thieves.
import type { Vec } from '../../math/index.ts';
import type { Foe, Intent, Land, Shot, World } from '../model/index.ts';
import { visit } from '../model/index.ts';

/** A thief as it is born. */
export interface Born extends Vec {
  /** Never the same twice, not even in two lands. The view knows some of them by it. */
  id: number;
  kind: Foe['kind'];
  does?: Foe['does'];
  /** Where a runner runs: always the way you are going, so that the chase takes you on. */
  way?: readonly Vec[];
  life?: number;
}

/** A kind of thief that lives in one land only. Moods, turns, bowling over and bursting work as for the others. */
export interface Kind {
  /** Its radius before it has drunk anything, and what it takes to burst it. */
  r: number;
  life: number;
  /** It never leaves its spot, whatever hits it. */
  isRooted?: boolean;
  /** One tick, except while it is rising. It has to move itself on: see `roll`. */
  update(world: World, foe: Foe, dt: number): void;
  /** One of your shots meets it. True: that was all, the shot is spent. False: it flies on. Undefined: a plain hit. */
  struck?(world: World, foe: Foe, shot: Shot, damage: number): boolean | undefined;
  /** Whether your bolts may find it by themselves now. Without this they always may. */
  canAim?(world: World, foe: Foe): boolean;
  /** You and it meet, on the ground or in the air. True: it has been dealt with. */
  touched?(world: World, foe: Foe): boolean;
}

/** What lives at 0, 0. world.boss is its body, so that camera, sound, aim and warnings understand it. */
export interface Creature {
  update(world: World, intent: Intent, dt: number): void;
}

export interface Country {
  land: Land;
  /** Who is there from the start, and who waits under the ground of each hollow. */
  first: readonly Born[];
  second: readonly (readonly Born[])[];
  kinds?: Readonly<Record<string, Kind>>;
  /** Makes it ready, right after the world is made. */
  creature(world: World): Creature;
  /** Whatever else goes on in this land, once a tick after you have moved. */
  update?(world: World, intent: Intent, dt: number): void;
}

/** The country everybody is in. */
export let HERE: Country;
export function enter(country: Country): void {
  HERE = country;
  visit(country.land);
}
