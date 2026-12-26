// Marbles: one for everything worth doing at least once. Each names a trick, so that the tray is also a list of ideas.
// No page and no picture in here. The desktop game can hand the same names to Steam one day.
import type { GameEvent, World } from '../engine/model/index.ts';
import type { Saved } from './save.ts';

/** What you have done in this land so far. */
interface Tale {
  /** When the last thieves burst, newest last. */
  bursts: number[];
  /** Close calls since something last hit you. */
  near: number;
  /** Nothing has hit you since the creature woke. */
  isUnhurt: boolean;
  trails: number;
  /** Clean rounds in a row. */
  clean: number;
  /** On you a moment ago: a hollow won gives them all back at once. */
  blades: number;
}

export interface Deed {
  id: string;
  name: string;
  /** How it is done. */
  line: string;
  /** The glass, the swirl in it, and which way that lies. */
  glass: readonly [string, string, number];
  /** Seen happening. */
  seen?(event: GameEvent, world: World, tale: Tale): boolean;
  /** Or read from what is kept, so that whoever did it before there were marbles has it too. */
  kept?(saved: Saved, whole: { lands: number; charms: number; isGold(saved: Saved): boolean }): boolean;
}

const [RED, AMBER, GREEN, BLUE, VIOLET, MILK, INK] = [
  '#e5263c',
  '#ffb01f',
  '#0fa36b',
  '#1b6fe0',
  '#7b3fd6',
  '#fff6e8',
  '#3a2350',
];
const is =
  (type: GameEvent['type'], isRight: (n: number, size: number) => boolean = () => true) =>
  (event: GameEvent): boolean =>
    event.type === type && isRight(event.n ?? 0, event.size ?? 0);

export const DEEDS: readonly Deed[] = [
  // On the way.
  { id: 'burst', name: 'Pop!', line: 'Burst a thief.', glass: [RED, MILK, 20], seen: is('foe-burst') },
  {
    id: 'three',
    name: 'Popcorn',
    line: 'Burst three thieves in one second.',
    glass: [AMBER, RED, 80],
    seen: ({ type }, { time }, { bursts }) =>
      type === 'foe-burst' && bursts.length >= 3 && time - bursts.at(-3)! <= 1,
  },
  {
    id: 'out',
    name: 'Out You Go',
    line: 'Knock a thief right out of its hollow.',
    glass: [GREEN, MILK, 140],
    seen: is('ring-out'),
  },
  {
    id: 'armful',
    name: 'An Armful',
    line: 'Catch until you can hold no more, and throw it all at once.',
    glass: [BLUE, AMBER, 45],
    seen: is('throw', (_, size) => size >= 1),
  },
  {
    id: 'hair',
    name: 'By a Hair',
    line: 'Ten close calls in a row without a scratch.',
    glass: [INK, AMBER, 100],
    seen: ({ type }, _, { near }) => type === 'near' && near >= 10,
  },
  {
    id: 'last',
    name: 'Hanging On',
    line: 'Win a hollow with a single blade left.',
    glass: [MILK, RED, 160],
    seen: ({ type }, _, { blades }) => type === 'hollow' && blades === 1,
  },
  {
    id: 'trails',
    name: 'Not a Drop Spilled',
    line: 'Follow three trails of drops to their very end in one land.',
    glass: [BLUE, MILK, 10],
    seen: ({ type }, _, { trails }) => type === 'drops-all' && trails >= 3,
  },
  {
    id: 'awake',
    name: 'Every Last Corner',
    line: 'Bring back all the colour of a land.',
    glass: [VIOLET, GREEN, 60],
    seen: is('milestone', (n) => n >= 10),
  },
  // What each land teaches.
  {
    id: 'flowers',
    name: 'Flower to Flower',
    line: 'In the Shy Garden, fly out of one flower straight into another.',
    glass: [RED, AMBER, 125],
    seen: is('toss', (n, size) => n >= 2 && size >= 0.6),
  },
  {
    id: 'splash',
    name: 'Two Under One Top',
    line: 'Come down on two thieves at once.',
    glass: [GREEN, AMBER, 35],
    seen: is('land', (n, size) => n >= 2 && size >= 0.6),
  },
  {
    id: 'unravel',
    name: 'A Loose End',
    line: 'In the Loom, pull a whole coat off the Weaver.',
    glass: [VIOLET, AMBER, 85],
    seen: (event) => event.type === 'unravel' && event.n === 0,
  },
  {
    id: 'wheel',
    name: 'Everybody Off',
    line: 'In the Wheelhouse, spin a floor so fast that a thief flies off it.',
    glass: [AMBER, MILK, 150],
    seen: is('whirl', (n) => n >= 1),
  },
  {
    id: 'drain',
    name: 'Down the Plughole',
    line: 'In the Moon Pool, send a thief down a whirlpool.',
    glass: [BLUE, VIOLET, 5],
    seen: is('sink', (n) => n === 1),
  },
  {
    id: 'moon',
    name: 'Shooting Moon',
    line: 'In the Moon Pool, knock a moon out of its round.',
    glass: [INK, MILK, 145],
    seen: is('moon-off'),
  },
  {
    id: 'chord',
    name: 'All the Right Notes',
    line: 'In the Music Box, roll over a whole row of bars in one go.',
    glass: [RED, VIOLET, 70],
    seen: is('chord'),
  },
  {
    id: 'doll',
    name: 'Nobody Left Inside',
    line: 'Crack nesting dolls until only the smallest is left.',
    glass: [RED, GREEN, 110],
    seen: (event) => event.type === 'doll-crack' && event.n === 1,
  },
  // Creatures and rivals.
  {
    id: 'sender',
    name: 'Return to Sender',
    line: 'Throw a creature its own shot back while it takes aim.',
    glass: [INK, RED, 30],
    seen: is('boss-counter'),
  },
  {
    id: 'unhurt',
    name: 'Not a Scratch',
    line: 'Free a creature without being hit once in the whole fight.',
    glass: [MILK, BLUE, 95],
    seen: ({ type }, _, { isUnhurt }) => type === 'boss-freed' && isUnhurt,
  },
  {
    id: 'rival',
    name: 'A New Neighbour',
    line: 'Send a rival top out of its own dish.',
    glass: [GREEN, INK, 55],
    kept: ({ outdone }) => outdone.length > 0,
  },
  {
    id: 'home',
    name: 'Everybody Home',
    line: 'Free all the creatures.',
    glass: [AMBER, VIOLET, 130],
    kept: ({ freed }, { lands }) => freed.length >= lands,
  },
  {
    id: 'journey',
    name: 'There and Back',
    line: 'Travel through all the lands in one journey, to the very end.',
    glass: [BLUE, GREEN, 25],
    kept: ({ journey }) => !!journey,
  },
  {
    id: 'charms',
    name: 'Full Pockets',
    line: 'Find every charm there is.',
    glass: [VIOLET, MILK, 165],
    kept: ({ found }, { charms }) => found.length >= charms,
  },
  {
    id: 'gold',
    name: 'All That Glitters',
    line: 'Win the best medal of a land.',
    glass: [AMBER, INK, 15],
    kept: (saved, { isGold }) => isGold(saved),
  },
  {
    id: 'restless',
    name: 'Wide Awake',
    line: 'Free a creature in a restless land.',
    glass: [INK, VIOLET, 75],
    kept: ({ bests }) => Object.values(bests).some(({ restless }) => !!restless),
  },
  // The games.
  {
    id: 'cup',
    name: 'The Cup Is Yours',
    line: 'Beat all six rivals in a row.',
    glass: [AMBER, GREEN, 120],
    kept: ({ cup }) => (cup?.round ?? 0) >= 6,
  },
  {
    id: 'ride',
    name: 'Still Not Dizzy',
    line: 'Reach round 20 on the Carousel.',
    glass: [RED, BLUE, 40],
    kept: ({ rink }) => (rink?.round ?? 0) >= 20,
  },
  {
    id: 'spotless',
    name: 'Spotless',
    line: 'Three clean rounds in a row on the Carousel or in the Cup.',
    glass: [MILK, GREEN, 90],
    seen: ({ type }, _, { clean }) => type === 'clean' && clean >= 3,
  },
];

export const DEED_IDS = DEEDS.map(({ id }) => id);

const fresh = (): Tale => ({ bursts: [], near: 0, isUnhurt: false, trails: 0, clean: 0, blades: 6 });

/** What can be read from what is kept. */
export const keptDeeds = (saved: Saved, whole: Parameters<NonNullable<Deed['kept']>>[1]): Deed[] =>
  DEEDS.filter(({ id, kept }) => !saved.deeds.includes(id) && kept?.(saved, whole));

/** Looks on while you play, and says what has just been done for the first time. */
export class Onlooker {
  private tale = fresh();
  private world?: World;

  look(world: World, events: readonly GameEvent[], have: readonly string[]): Deed[] {
    if (world !== this.world) [this.world, this.tale] = [world, fresh()];
    const { tale } = this;
    const done = new Set<Deed>();
    for (const event of events) {
      this.note(event, world);
      for (const deed of DEEDS)
        if (!have.includes(deed.id) && deed.seen?.(event, world, tale)) done.add(deed);
    }
    tale.blades = world.top.blades.filter(Boolean).length;
    return [...done];
  }

  private note({ type }: GameEvent, { time }: World): void {
    const { tale } = this;
    if (type === 'foe-burst') tale.bursts = [...tale.bursts.slice(-5), time];
    else if (type === 'near') tale.near++;
    else if (type === 'hurt' || type === 'topple') [tale.near, tale.isUnhurt, tale.clean] = [0, false, 0];
    else if (type === 'boss-wake') tale.isUnhurt = true;
    else if (type === 'drops-all') tale.trails++;
    else if (type === 'clean') tale.clean++;
  }
}
