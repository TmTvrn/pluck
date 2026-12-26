// What home is furnished with: who lives there by now, which gates are open, your medals and your charms.
import { charms, rankFor } from '../engine/sim/index.ts';
import type { Guests } from './home/index.ts';
import type { Belongings } from './home/view/index.ts';
import type { Journey } from './journey.ts';
import { PLACES } from './places.ts';
import type { Best } from './save.ts';

export type HomeSetup = Guests & Belongings;
export const CHARMS = charms().map(({ id }) => id);

/** Nobody has begun anything yet: the title shows how it was before. */
export function isNew({ book: { saved } }: Journey): boolean {
  return !saved.opened && !saved.freed.length && !saved.trip;
}

/** `isLongAgo`: before anything was stolen. Everybody is there, and nobody has won anything. */
export function furnish(journey: Journey, isLongAgo = isNew(journey)): HomeSetup {
  if (isLongAgo) return { freed: journey.lands, open: journey.lands, honours: {}, found: [] };
  const { bests, found, outdone } = journey.book.saved;
  const rank = (best?: Best): number | undefined => (best ? rankFor(best.points) : undefined);
  const honours = Object.fromEntries(
    journey.lands.map((land) => [
      land,
      { plain: rank(bests[land]?.plain), restless: rank(bests[land]?.restless) },
    ]),
  );
  const lodgers = PLACES.flatMap(({ country: { land } }) =>
    land.dish && outdone.includes(land.id) ? [{ land: land.id, who: land.dish.rival }] : [],
  );
  return { ...journey.guests(), lodgers, honours, found: CHARMS.filter((id) => found.includes(id)) };
}
