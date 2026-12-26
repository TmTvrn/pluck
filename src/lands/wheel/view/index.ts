import type { Look, Scenery } from '../../../engine/view/index.ts';
import { Critters, Foes, Dolls, Mounds, Plants } from '../../../engine/view/index.ts';
import type { Lump } from '../sim/index.ts';
import { Coils } from './clay.ts';
import { Discs } from './discs.ts';
import { Kilns } from './kilns.ts';
import { LumpBody } from './lump.ts';
import { WheelThieves } from './thieves.ts';

/** Bare buff clay under a wide turquoise sky, late in a hot afternoon. */
const LOOK: Look = {
  clay: '#e6b394',
  sunFrom: [-560, 520, -420],
  sun: '#ffe0b0',
  sunStrength: 2.3,
  sky: '#bfe9ee',
  skyStrength: 0.5,
  bounce: ['#b98a86', '#d9a98c'],
  air: ['#bfe3e2', '#d5efe6'],
  horizon: '#ffe3b8',
  rose: '#8fd8d8',
  high: '#2c9fc4',
};

export const wheelScenery = (lump: Lump): Scenery => ({
  look: LOOK,
  parts: (scene, paint, world) => [
    new Plants(scene, paint, world),
    new Mounds(scene, paint),
    new Kilns(scene, paint),
    new Discs(scene, paint, lump.works, LOOK.clay),
    new Coils(scene, lump.works),
    new LumpBody(scene, lump),
    new Foes(scene),
    new Dolls(scene),
    new WheelThieves(scene, lump.works),
    new Critters(scene),
  ],
});
// For the Carousel, which borrows them.
export { Discs } from './discs.ts';
export { WheelThieves } from './thieves.ts';

// At home the creature lives by itself, small.
export { LumpBody } from './lump.ts';
