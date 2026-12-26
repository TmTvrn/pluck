// Building a world: a new one, or the one a save remembers.
import { seededRandom } from '../../../math/index.ts';
import type { Hold, Land, LandId, Part, Rail, World } from '../../model/index.ts';
import { makeHolds, markFree } from '../holds/index.ts';
import { HOLD_SPECS, LAMP_SPECS, LAND_SPECS, PART_SPECS, makeRails } from '../layout/index.ts';
import { makeTop } from '../top/index.ts';
import { START_RAIL } from './checkpoints.ts';
import { updateLamps } from './lamps.ts';
import { isFree } from './lookup.ts';
import type { Progress } from './progress.ts';

/** Where on its first rail the top starts, and the seed of everything random. */
const START_ANGLE = 2.4;
const SEED = 1977;

function makeLands(holds: readonly Hold[]): Land[] {
  const isDone = (landId: LandId): boolean => holds.every((hold) => hold.land !== landId || isFree(hold));
  return LAND_SPECS.map(({ id, x, y, r, after }) => ({
    id,
    x,
    y,
    r,
    holds: HOLD_SPECS.filter((spec) => spec.land === id).map((spec) => spec.id),
    open: after.every(isDone) ? 1 : 0,
    moving: isDone(id) ? 1 : 0,
    done: isDone(id),
  }));
}

function makeParts(lands: readonly Land[]): Part[] {
  const startState = (kind: Part['kind'], landId: LandId): number => {
    if (kind === 'well') return 1;
    if (kind === 'gate') return lands.find((land) => land.id === landId)!.open;
    return 0;
  };
  return PART_SPECS.map((spec) => ({
    ...spec,
    lit: 0,
    hitAt: -9,
    state: startState(spec.kind, spec.land),
  }));
}

/** The saved rail if it can still be stood on, or else the first of all. */
function findStart(rails: readonly Rail[], lands: readonly Land[], savedRail: string | undefined): Rail {
  const isOpen = (rail: Rail): boolean => lands.find((land) => land.id === rail.land)!.open === 1;
  const saved = rails.find((rail) => rail.id === savedRail && !rail.spiral && isOpen(rail));
  return saved ?? rails.find((rail) => rail.id === START_RAIL)!;
}

export function makeWorld(progress: Progress = { freed: [], score: 0 }): World {
  const holds = makeHolds();
  for (const hold of holds) if (progress.freed.includes(hold.id)) markFree(hold);
  const lands = makeLands(holds);
  const rails = makeRails();
  const start = findStart(rails, lands, progress.at);
  const world: World = {
    phase: 'title',
    time: progress.time ?? 0,
    phaseTime: 0,
    top: makeTop(start, START_ANGLE),
    holds,
    rails,
    shots: [],
    minions: [],
    parts: makeParts(lands),
    lamps: LAMP_SPECS.map((spec) => ({ ...spec, on: 0 })),
    lands,
    currentLand: start.land,
    checkpoint: start.id,
    score: progress.score,
    combo: 0,
    noise: { x: 0, y: 0, loud: 0, at: -9 },
    events: [],
    nextId: 1,
    random: seededRandom(SEED),
  };
  updateLamps(world);
  return world;
}
