// Where charms may have a say. The rules of the game ask here; what each charm answers is in charms.ts. With none, every
// question answers itself and the game is exactly as it was without them.
import type { EventType, Foe, GameEvent, Shot, World } from '../model/index.ts';
import { HERE } from './country.ts';
import { CHARM, RESTLESS } from './tuning.ts';

export interface Charm {
  id: string;
  name: string;
  /** What it does, in one short line. */
  line: string;
  /** Its colour, for words and light. */
  colour: string;
  /** Once a tick, after everything has moved. */
  tick?(world: World, dt: number): void;
  /** After something has happened. */
  heard?: Partial<Record<EventType, (world: World, event: GameEvent) => void>>;
  /** One of your shots has just met something. */
  struck?(world: World, shot: Shot, foe?: Foe): void;
  /** Takes a blow for you: true if it did. */
  takesBlow?(world: World): boolean;
  /** You go right through this thief instead of bouncing off, or, without one, through a piece of shield. */
  goesThrough?(world: World, foe?: Foe): boolean;
  /** Your hands catch, although you hold them shut. */
  scoops?(world: World): boolean;
  /** Seconds of whirling that a second is worth here, outside a groove. */
  winds?(world: World): number;
}

const ALL = new Map<string, Charm>();
/** Every charm there is, in a fixed order. */
export const charms = (): readonly Charm[] => [...ALL.values()];
export const charmOf = (id: string): Charm | undefined => ALL.get(id);
export function register(each: readonly Charm[]): void {
  for (const charm of each) ALL.set(charm.id, charm);
}

export const carries = ({ charms }: World, id: string): boolean => charms.includes(id);

export function tickCharms(world: World, before: number, dt: number): void {
  if (!world.charms.length) return;
  for (const id of world.charms) ALL.get(id)?.tick?.(world, dt);
  // What a charm sets off, others may hear in turn.
  for (let i = before; i < world.events.length; i++) {
    const event = world.events[i]!;
    for (const id of world.charms) ALL.get(id)?.heard?.[event.type]?.(world, event);
  }
}

export function struck(world: World, shot: Shot, foe?: Foe): void {
  for (const id of world.charms) ALL.get(id)?.struck?.(world, shot, foe);
}
export const takesBlow = (world: World): boolean =>
  world.charms.some((id) => ALL.get(id)?.takesBlow?.(world));
export const goesThrough = (world: World, foe?: Foe): boolean =>
  world.charms.some((id) => ALL.get(id)?.goesThrough?.(world, foe));
export const scoops = (world: World): boolean => world.charms.some((id) => ALL.get(id)?.scoops?.(world));
export const winds = (world: World): number =>
  world.charms.reduce((most, id) => Math.max(most, ALL.get(id)?.winds?.(world) ?? 0), 0);

/** How fast time runs for everybody but you: thieves, the creature, and what they throw. */
export const paceOf = (world: World): number =>
  (world.toys.breath > 0 ? CHARM.hourglass.pace : 1) *
  (world.way === 'restless' ? RESTLESS.pace : 1) *
  (HERE.heat?.(world)?.pace ?? 1);
/** And for the creature alone. */
export const creaturePace = (world: World): number =>
  paceOf(world) * (world.toys.chill > 0 ? CHARM.globe.pace : 1);
