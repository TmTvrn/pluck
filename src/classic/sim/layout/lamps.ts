// The lamps set in the ground, and what each is for.
import type { Vec } from '../../../math/index.ts';
import { TAU, angleOf, pointAt } from '../../../math/index.ts';
import type { Lamp, LandId } from '../../model/index.ts';
import { HOLD_SPECS, outerRailRadius } from './hold-specs.ts';
import { landAt, landSpec } from './lands.ts';
import type { PartSpec } from './part-shapes.ts';
import { WELL_DISH, flipperAim, gapBetweenParts } from './part-shapes.ts';
import { PART_SPECS } from './parts.ts';
import { makeRails } from './rails.ts';
import { ROADS, roadLength } from './roads.ts';

export type LampSpec = Omit<Lamp, 'on'>;

/** `road` is an index into ROADS and `along` how far from its `a` end. `ring` is a Hold, `shot` a flipper, `set` a bank. */
export type LampJob =
  | { road: number; along: number }
  | { ring: string; turn: number }
  | { shot: string; step: number }
  | { set: string; index: number; of: number };

export const LAMP_SPECS: LampSpec[] = [];
/** What each lamp is for, in the same order as LAMP_SPECS. */
export const LAMP_JOBS: LampJob[] = [];

/** Rings stand this far outside the outer rail. */
const RING_GAP = 34;
/** Roads begin to be lit this far outside the outer rail, with this much between lamps. */
const ROAD_GAP = 100;
const ROAD_SPACING = 78;
/** Three lamps lead away from each flipper. */
const SHOT_LAMPS = 3;
const SHOT_FROM = 110;
const SHOT_SPACING = 56;
/** A lamp needs this much clear ground. */
const LAMP_RADIUS = 10;
const LAMP_SPACING = 40;
const PART_GAP = 8;
const RAIL_GAP = 26;

/** Everything a lamp must not be set under, as capsules. Membranes are left out: they go when the land opens. */
const obstacles = PART_SPECS.filter((part) => part.kind !== 'gate').map(footprint);
const rails = makeRails().filter((rail) => !rail.spiral);

function footprint(part: PartSpec): PartSpec {
  if (part.kind === 'well') return { ...part, r: part.r * WELL_DISH };
  if (part.kind === 'sling' || part.kind === 'wall' || part.kind === 'flipper') return part;
  return { ...part, x2: part.x, y2: part.y };
}

function isClear(place: Vec): boolean {
  const capsule = { ...place, x2: place.x, y2: place.y, r: LAMP_RADIUS };
  return (
    !LAMP_SPECS.some((lamp) => Math.hypot(lamp.x - place.x, lamp.y - place.y) < LAMP_SPACING) &&
    !obstacles.some((part) => gapBetweenParts(capsule, part) < PART_GAP) &&
    !rails.some((rail) => Math.abs(Math.hypot(place.x - rail.x, place.y - rail.y) - rail.r) < RAIL_GAP)
  );
}

function setLamp({ x, y }: Vec, job: LampJob, bank?: string): void {
  LAMP_SPECS.push({ x, y, land: landAt(x, y), ...(bank ? { bank } : {}) });
  LAMP_JOBS.push(job);
}

function setLampIfClear(place: Vec, job: LampJob, bank?: string): void {
  if (isClear(place)) setLamp(place, job, bank);
}

/** A ring round each Hold, which says how ready it is. */
function layRings(): void {
  for (const spec of HOLD_SPECS) {
    const count = spec.kind === 'still' ? 32 : 24;
    for (let i = 0; i < count; i++)
      setLamp(pointAt(spec, (i * TAU) / count, outerRailRadius(spec) + RING_GAP), {
        ring: spec.id,
        turn: i / count,
      });
  }
}

const litFrom = (landId: LandId): number =>
  outerRailRadius(HOLD_SPECS.find((spec) => spec.land === landId)!) + ROAD_GAP;

/** Along each road, evenly spaced from its `a` end right through its bends. */
function layRoads(): void {
  ROADS.forEach((road, index) => {
    const first = litFrom(road.a);
    const last = roadLength(road) - litFrom(road.b);
    let walked = 0;
    for (let i = 1; i < road.points.length; i++) {
      const from = road.points[i - 1]!;
      const to = road.points[i]!;
      const length = Math.hypot(to.x - from.x, to.y - from.y);
      const firstStep = Math.ceil(walked / ROAD_SPACING) * ROAD_SPACING - walked;
      for (let step = firstStep; step < length; step += ROAD_SPACING) {
        const along = walked + step;
        if (along <= first || along >= last) continue;
        const place = {
          x: from.x + ((to.x - from.x) * step) / length,
          y: from.y + ((to.y - from.y) * step) / length,
        };
        setLampIfClear(place, { road: index, along });
      }
      walked += length;
    }
  });
}

/** Away from each flipper, the way a good hit goes. */
function layShots(): void {
  for (const part of PART_SPECS) {
    if (part.kind !== 'flipper') continue;
    const middle = { x: (part.x + part.x2) / 2, y: (part.y + part.y2) / 2 };
    for (let step = 0; step < SHOT_LAMPS; step++)
      setLampIfClear(pointAt(middle, flipperAim(part), SHOT_FROM + step * SHOT_SPACING), {
        shot: part.id,
        step,
      });
  }
}

/** One for each target or lane of a set, on the side toward the Hold. */
function laySets(): void {
  const targets = PART_SPECS.filter((part) => part.kind === 'drop' || part.kind === 'lane');
  for (const set of new Set(targets.map((part) => part.bank!))) {
    const members = targets.filter((part) => part.bank === set);
    members.forEach((part, index) => {
      const home = landSpec(part.land);
      const inward = angleOf(home.x - part.x, home.y - part.y);
      const gap = part.kind === 'lane' ? 62 : 66;
      setLampIfClear(pointAt(part, inward, gap), { set, index, of: members.length }, set);
    });
  }
}

layRings();
layRoads();
layShots();
laySets();
