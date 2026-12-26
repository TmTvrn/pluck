// Where everything grows: thickets in the wilds, soft things and crystal panes on open ground.
import * as THREE from 'three';
import { TAU, clamp, seededRandom, valueNoise } from '../../../../math/index.ts';
import type { LandId } from '../../../model/index.ts';
import {
  LAND_SPECS,
  PART_SPECS,
  WELL_DISH,
  distanceOutside,
  landAt,
  landSpec,
  makeRails,
} from '../../../sim/layout/index.ts';
import { LAND_LOOK } from '../../../theme/index.ts';
import type { LandSpot } from '../../ground/index.ts';
import { LAND_IDS, findLand, findPouredLand, groundAt } from '../../ground/index.ts';
import type { FloraLand } from './flora/index.ts';
import type { GrowthBed } from './growth-bed.ts';

/** One bed for every kind of thing that grows. */
export interface Beds {
  lands: Record<FloraLand, { tall: readonly [GrowthBed, GrowthBed]; low: GrowthBed; crystal: GrowthBed }>;
  splinters: GrowthBed;
  panes: GrowthBed;
}

const SEED = 77;
/** How many spots are tried. Most of them turn out to be unfit. */
const WILD_TRIES = 9000;
const OPEN_GROUND_TRIES = 15000;
const PANE_TRIES = 400;
const PANE_GROUPS_PER_LAND = 26;

const UNTINTED = new THREE.Color(1, 1, 1);
const CRYSTAL_TINT = Object.fromEntries(
  LAND_IDS.map((land) => [land, new THREE.Color(LAND_LOOK[land].accent)]),
) as Record<LandId, THREE.Color>;

/** Plants the whole world. The same every time, as long as the calls to `random` keep their order. */
export function plantEverything(beds: Beds): void {
  const random = seededRandom(SEED);
  plantWilds(beds, random);
  plantOpenGround(beds, random);
  layPanes(beds, random);
}

/** Thickets with bare ground between, biggest just past the edge, where they frame the table. */
function plantWilds(beds: Beds, random: () => number): void {
  for (let i = 0; i < WILD_TRIES; i++) {
    const x = -4600 + random() * 9200;
    const y = -5300 + random() * 9700;
    const outside = distanceOutside(x, y);
    if (outside < 46 || outside > 1050) continue;
    if (valueNoise(x / 330, y / 330, 81) < 0.52 + outside / 4200) continue;
    if (distanceToSeam(x, y) < 60) continue;
    const land = floraLandAt(x, y);
    const { tall, crystal } = beds.lands[land];
    const size = (0.75 + random() * 0.75) * (outside < 180 ? 0.62 : 1) * (1 + Math.min(outside, 700) / 800);
    const kind = random();
    if (kind < 0.34) plant(tall[0], random, { x, y, size, sink: 6 });
    else if (kind < 0.66) plant(tall[1], random, { x, y, size, sink: 5 });
    else if (kind < 0.88) {
      const tint = crystalTint(land, random);
      plant(crystal, random, { x, y, size: size * 0.95, sink: 8, tint, lean: 0.3 });
    } else if (outside < 500) {
      const splinterSize = 0.8 + random() * 0.9;
      const tint = crystalTint(land, random);
      plant(beds.splinters, random, { x, y, size: splinterSize, sink: -26, tint, lean: 0.6 });
    }
  }
}

/** Small soft things in drifts, never where anything rolls, rides or stands. */
function plantOpenGround(beds: Beds, random: () => number): void {
  for (let i = 0; i < OPEN_GROUND_TRIES; i++) {
    const x = -3600 + random() * 7100;
    const y = -4200 + random() * 7200;
    if (distanceOutside(x, y) > 30) continue;
    if (valueNoise(x / 210, y / 210, 91) < 0.66 || !isClear(x, y, 34)) continue;
    if (distanceToSeam(x, y) < 40) continue;
    plant(beds.lands[floraLandAt(x, y)].low, random, { x, y, size: 0.75 + random() * 0.7 });
  }
}

/** Panes of crystal in the floor, one big one with up to two smaller ones beside it. */
function layPanes(beds: Beds, random: () => number): void {
  for (const land of LAND_SPECS) {
    let groups = 0;
    for (let i = 0; i < PANE_TRIES && groups < PANE_GROUPS_PER_LAND; i++) {
      const angle = random() * TAU;
      const radius = Math.sqrt(random()) * land.r;
      const x = land.x + Math.sin(angle) * radius;
      const y = land.y + Math.cos(angle) * radius;
      if (distanceOutside(x, y) > -30 || !isClear(x, y, 70) || landAt(x, y) !== land.id) continue;
      groups++;
      const count = 1 + Math.floor(random() * 3);
      for (let k = 0; k < count; k++) {
        const size = (0.45 + random() * 0.75) * (k ? 0.5 : 1);
        const tint = crystalTint(land.id === 'plaster' ? floraLandAt(x, y) : land.id, random);
        const beside = k ? { x: (k * 2 - 3) * 46, y: 20 - k * 17 } : { x: 0, y: 0 };
        plant(beds.panes, random, { x: x + beside.x, y: y + beside.y, size, tint });
      }
    }
  }
}

interface Spot {
  x: number;
  y: number;
  size: number;
  /** How far its root goes into the ground. */
  sink?: number;
  tint?: THREE.Color;
  /** The most it may lean over, in radians, counting both ways. */
  lean?: number;
}
function plant(bed: GrowthBed, random: () => number, spot: Spot): void {
  const { x, y, size, sink = 0, tint = UNTINTED, lean = 0 } = spot;
  bed.plant({
    x,
    y,
    height: groundAt(x, y) - sink,
    size,
    tint,
    turn: random() * TAU,
    pitch: (random() - 0.5) * lean,
    roll: (random() - 0.5) * lean,
  });
}

/** The colour of a land's crystal, never quite the same twice. */
const crystalTint = (land: LandId, random: () => number): THREE.Color =>
  CRYSTAL_TINT[land].clone().offsetHSL((random() - 0.5) * 0.05, 0, (random() - 0.5) * 0.14);

const spot: LandSpot = { land: 0, toSeam: 0 };
function distanceToSeam(x: number, y: number): number {
  findLand(x, y, spot);
  return spot.toSeam;
}
/** The land whose flora grows here. In the last land that is the one it was poured from. */
function floraLandAt(x: number, y: number): FloraLand {
  findLand(x, y, spot);
  const land = LAND_IDS[spot.land]!;
  if (land !== 'plaster') return land;
  const lastLand = landSpec('plaster');
  findPouredLand(x - lastLand.x, y - lastLand.y, spot);
  return LAND_IDS[spot.land] as FloraLand;
}

const RAILS = makeRails();
/** Whether nothing rolls, rides or stands within `margin` of a point. */
function isClear(x: number, y: number, margin: number): boolean {
  for (const rail of RAILS) {
    const distance = Math.hypot(x - rail.x, y - rail.y);
    const isOnRail = rail.spiral ? distance < rail.r + margin : Math.abs(distance - rail.r) < margin;
    const isInHold = rail.holdId !== undefined && distance < rail.r + margin;
    if (isOnRail || isInHold) return false;
  }
  for (const part of PART_SPECS) {
    const radius = part.kind === 'well' ? part.r * WELL_DISH : part.r;
    const dx = part.x2 - part.x;
    const dy = part.y2 - part.y;
    const along = clamp(((x - part.x) * dx + (y - part.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    if (Math.hypot(x - part.x - dx * along, y - part.y - dy * along) < radius + margin) return false;
  }
  return true;
}
