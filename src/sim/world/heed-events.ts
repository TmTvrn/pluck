// What the journey makes of what has just happened: points, checkpoints, and a Hold letting go.
import type { GameEvent, World } from '../../model/index.ts';
import { privateNotes } from '../../model/index.ts';
import { holdById } from '../holds/index.ts';
import { awardPoints } from '../table/index.ts';
import { rememberQuietRailNear, rememberRail } from './checkpoints.ts';
import { beginFreeing } from './freeing.ts';

/** What Holds pay. Table furniture pays for itself. */
const PAY = {
  crack: 20,
  break: 150,
  organ: 400,
  counter: 1200,
  phase: 2500,
  freed: 15000,
  minion: 200,
} as const;

/** The member of GameEvent that carries this type, even when it shares its shape with others. */
type EventOf<Type, Event = GameEvent> = Event extends { type: infer Types }
  ? Type extends Types
    ? Event
    : never
  : never;
type Handlers = { [Type in GameEvent['type']]?: (world: World, event: EventOf<Type>) => void };

const handlers: Handlers = {
  latch: (world, event) => rememberRail(world, event.railId),
  wake(world, event) {
    const hold = holdById(world, event.holdId);
    if (hold) rememberQuietRailNear(world, hold);
  },
  crack: (world, event) => awardPoints(world, PAY.crack, event.x, event.y),
  break: (world, event) => awardPoints(world, PAY.break, event.x, event.y),
  'organ-hit': (world, event) =>
    awardPoints(world, (event.counter ? PAY.counter : PAY.organ) * event.damage, event.x, event.y),
  'minion-die': (world, event) => awardPoints(world, PAY.minion, event.x, event.y),
  phase(world, event) {
    const hold = holdById(world, event.holdId)!;
    awardPoints(world, PAY.phase, hold.x, hold.y);
  },
  freed(world, event) {
    const hold = holdById(world, event.holdId)!;
    awardPoints(world, PAY.freed, hold.x, hold.y);
    beginFreeing(world, hold);
  },
};

interface Bookmark {
  list: readonly GameEvent[];
  read: number;
}
const bookmarkOf = privateNotes((world: World): Bookmark => ({ list: world.events, read: 0 }));

/** The events may be carried off between ticks, or left to pile up: either way each is heeded once. */
function openBookmark(world: World): Bookmark {
  const bookmark = bookmarkOf(world);
  if (bookmark.list !== world.events) {
    bookmark.list = world.events;
    bookmark.read = 0;
  }
  return bookmark;
}

/** True if the top was toppled. Events raised here are left for the next tick. */
export function heedEvents(world: World): boolean {
  const bookmark = openBookmark(world);
  const upTo = world.events.length;
  let toppled = false;
  for (; bookmark.read < upTo; bookmark.read++) {
    const event = world.events[bookmark.read]!;
    if (event.type === 'topple') toppled = true;
    const handler = handlers[event.type] as ((world: World, event: GameEvent) => void) | undefined;
    handler?.(world, event);
  }
  return toppled;
}
