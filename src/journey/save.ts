// What is kept between visits: how far the journey has come, the charms you carry, and your best in every land.
// It must never stand in the way of playing: without storage it lasts for the session, and whatever is broken in it is
// left out piece by piece rather than thrown away whole.
import type { Memento } from '../engine/sim/index.ts';
import { DEED_IDS } from './deeds.ts';

const VERSION = 1;
const KEY = 'pluck.journey';
/** The save before the last one, in case the last was cut short. */
const SPARE = 'pluck.journey.spare';
const OLD = 'pluck.white.';

export interface Best {
  points: number;
  time: number;
}
export type Kind = 'plain' | 'restless';

/** One land of the journey behind you. */
export interface Stage extends Best {
  land: string;
}

export interface Trip {
  /** Decides which charms are offered on the way. */
  luck: number;
  land: string;
  charms: string[];
  /** The charms you had when you came into this land, for starting it over. */
  brought: string[];
  done: Stage[];
  /** Where in the land you left off. */
  from?: Memento;
}

export interface Saved {
  version: number;
  /** The journey you are on, if any. */
  trip?: Trip;
  /** The lands you have set foot in, and those whose creature is free. */
  reached: string[];
  freed: string[];
  bests: Record<string, Partial<Record<Kind, Best>>>;
  /** The creatures one after the other, and the whole journey from end to end. */
  creatures?: Best;
  journey?: Best;
  /** The Carousel: your most points, and how many rounds. */
  rink?: Best & { round: number };
  /** The Cup: the same, with how many rivals you beat. */
  cup?: Best & { round: number };
  /** Every charm you have ever carried. */
  found: string[];
  /** The creatures you have met, by their land: each shows itself once. */
  met: string[];
  /** The lands whose creature you have seen move in at home. */
  housed: string[];
  /** The lands whose rival you have sent out of its own dish: they come to live with you. */
  outdone: string[];
  /** Your marbles: what you have done at least once. */
  deeds: string[];
  /** You have seen how it all began. */
  opened: boolean;
}

export type Store = Pick<Storage, 'getItem' | 'setItem'>;

/** Storage that may not be there at all: private tabs, files opened from the disk. */
export function anyStore(): Store {
  const kept = new Map<string, string>();
  const here = (): Storage | undefined => {
    try {
      return globalThis.localStorage;
    } catch {
      return undefined;
    }
  };
  return {
    getItem(key) {
      try {
        return here()?.getItem(key) ?? kept.get(key) ?? null;
      } catch {
        return kept.get(key) ?? null;
      }
    },
    setItem(key, value) {
      kept.set(key, value);
      try {
        here()?.setItem(key, value);
      } catch {
        /* Session only. */
      }
    },
  };
}

export const nothing = (): Saved => ({
  version: VERSION,
  reached: [],
  freed: [],
  bests: {},
  found: [],
  met: [],
  housed: [],
  outdone: [],
  deeds: [],
  opened: false,
});

type Loose = Record<string, unknown>;
const isThing = (it: unknown): it is Loose => typeof it === 'object' && it !== null && !Array.isArray(it);
const amount = (it: unknown): number =>
  typeof it === 'number' && Number.isFinite(it) && it >= 0 ? Math.min(it, 1e9) : 0;
const whole = (it: unknown): number[] =>
  Array.isArray(it) ? it.filter((each) => Number.isInteger(each)) : [];
const names = (it: unknown, known: readonly string[]): string[] =>
  Array.isArray(it) ? known.filter((each) => it.includes(each)) : [];
const inOrder = (it: unknown, known: readonly string[]): string[] =>
  Array.isArray(it) ? [...new Set(it.filter((each): each is string => known.includes(each as string)))] : [];

function best(it: unknown): Best | undefined {
  if (!isThing(it) || !amount(it.points)) return undefined;
  return { points: amount(it.points), time: amount(it.time) };
}

function memento(it: unknown): Memento | undefined {
  if (!isThing(it) || !Array.isArray(it.hollows)) return undefined;
  return {
    hollows: it.hollows.slice(0, 12).map((each) => each === true),
    rest: Math.floor(Math.min(99, amount(it.rest))),
    points: amount(it.points),
    time: amount(it.time),
    falls: amount(it.falls),
    trails: whole(it.trails),
    waiting: whole(it.waiting),
    ...(it.duel === true && { duel: true }),
  };
}

function trip(it: unknown, lands: readonly string[], charms: readonly string[]): Trip | undefined {
  if (!isThing(it) || typeof it.land !== 'string' || !lands.includes(it.land)) return undefined;
  const from = memento(it.from);
  const done = Array.isArray(it.done) ? it.done : [];
  return {
    luck: Math.floor(amount(it.luck)),
    land: it.land,
    charms: inOrder(it.charms, charms),
    brought: inOrder(it.brought, charms),
    done: done.flatMap((each: unknown) => {
      const found = best(each);
      const land = isThing(each) ? each.land : undefined;
      return found && typeof land === 'string' && lands.includes(land) ? [{ land, ...found }] : [];
    }),
    ...(from && { from }),
  };
}

/** Whatever of it can be understood. */
export function mend(it: unknown, lands: readonly string[], charms: readonly string[]): Saved {
  if (!isThing(it)) return nothing();
  const bests: Saved['bests'] = {};
  if (isThing(it.bests))
    for (const land of lands) {
      const theirs = it.bests[land];
      if (!isThing(theirs)) continue;
      const [plain, restless] = [best(theirs.plain), best(theirs.restless)];
      if (plain || restless) bests[land] = { ...(plain && { plain }), ...(restless && { restless }) };
    }
  const ongoing = trip(it.trip, lands, charms);
  const endless = (what: 'rink' | 'cup'): Partial<Saved> => {
    const kept = it[what];
    const its = isThing(kept) && best(kept);
    return its ? { [what]: { ...its, round: Math.floor(amount(kept.round)) } } : {};
  };
  const [creatures, journey] = [best(it.creatures), best(it.journey)];
  return {
    version: VERSION,
    reached: names(it.reached, lands),
    freed: names(it.freed, lands),
    bests,
    found: names(it.found, charms),
    // Whoever is free has been met, also in a save from before there were meetings.
    met: names([...names(it.met, lands), ...names(it.freed, lands)], lands),
    housed: names(it.housed, lands).filter((land) => names(it.freed, lands).includes(land)),
    outdone: names(it.outdone, lands),
    deeds: names(it.deeds, DEED_IDS),
    opened: it.opened === true,
    ...(ongoing && { trip: ongoing }),
    ...(creatures && { creatures }),
    ...(journey && { journey }),
    ...endless('rink'),
    ...endless('cup'),
  };
}

export class Book {
  readonly saved: Saved;
  private readonly store: Store;

  constructor(store: Store, lands: readonly string[], charms: readonly string[]) {
    this.store = store;
    const found = [KEY, SPARE].map((key) => read(store, key)).find(isThing);
    this.saved = found ? mend(found, lands, charms) : fromBefore(store, lands);
  }

  write(): void {
    const last = this.store.getItem(KEY);
    if (last && read(this.store, KEY)) this.store.setItem(SPARE, last);
    this.store.setItem(KEY, JSON.stringify(this.saved));
  }

  /** You set foot in a land. */
  reach(land: string): void {
    if (!this.saved.reached.includes(land)) this.saved.reached.push(land);
  }

  /** Its creature is free. Says what was your best before, if there was one. */
  free(land: string, kind: Kind, { points, time }: Best): Best | undefined {
    const { freed, met, bests } = this.saved;
    if (!freed.includes(land)) freed.push(land);
    if (!met.includes(land)) met.push(land);
    const theirs = (bests[land] ??= {});
    const before = theirs[kind];
    theirs[kind] = better(before, { points, time });
    return before;
  }

  /** All of them: the creatures one after the other, or the whole journey. */
  finish(what: 'creatures' | 'journey', result: Best): Best | undefined {
    const before = this.saved[what];
    this.saved[what] = better(before, result);
    return before;
  }

  /** A ride on the Carousel, or a go at the Cup, is over. Most rounds and most points, even from two rides. */
  ride({ points, time }: Best, round: number, what: 'rink' | 'cup' = 'rink'): Best | undefined {
    const before = this.saved[what];
    this.saved[what] = {
      points: Math.max(points, before?.points ?? 0),
      time: Math.max(time, before?.time ?? 0),
      round: Math.max(round, before?.round ?? 0),
    };
    return before;
  }

  find(charms: readonly string[]): void {
    for (const each of charms) if (!this.saved.found.includes(each)) this.saved.found.push(each);
  }
}

/** The most points and the least time, even if they come from two different goes. */
const better = (before: Best | undefined, now: Best): Best =>
  before
    ? {
        points: Math.max(before.points, now.points),
        time: before.time && now.time ? Math.min(before.time, now.time) : before.time || now.time,
      }
    : { points: now.points, time: now.time };

function read(store: Store, key: string): unknown {
  try {
    return JSON.parse(store.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

/** The first version kept only a land and two numbers. */
function fromBefore(store: Store, lands: readonly string[]): Saved {
  const saved = nothing();
  const far = lands.indexOf(store.getItem(OLD + 'reached') ?? '');
  saved.reached = lands.slice(0, far + 1);
  saved.freed = lands.slice(0, Math.max(0, far));
  lands.forEach((land, i) => {
    const own = i ? '.' + land : '';
    const points = amount(Number(store.getItem(OLD + 'score' + own)));
    if (!points) return;
    saved.bests[land] = { plain: { points, time: amount(Number(store.getItem(OLD + 'fastest' + own))) } };
    if (!saved.reached.includes(land)) saved.reached.push(land);
    if (!saved.freed.includes(land)) saved.freed.push(land);
  });
  saved.met = [...saved.freed];
  return saved;
}
