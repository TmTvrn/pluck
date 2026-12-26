// The lands in the order you travel through them, and what each looks like.
import { MUSICBOX } from '../box/sim/index.ts';
import type { Hum } from '../box/sim/index.ts';
import { boxScenery } from '../box/view/index.ts';
import { GARDEN } from '../bud/sim/index.ts';
import type { Bud } from '../bud/sim/index.ts';
import { gardenScenery } from '../bud/view/index.ts';
import { LOOM } from '../loom/sim/index.ts';
import type { Weaver } from '../loom/sim/index.ts';
import { loomScenery } from '../loom/view/index.ts';
import { MOONPOOL } from '../pool/sim/index.ts';
import type { Gulp } from '../pool/sim/index.ts';
import { poolScenery } from '../pool/view/index.ts';
import { WHEELHOUSE } from '../wheel/sim/index.ts';
import type { Lump } from '../wheel/sim/index.ts';
import { wheelScenery } from '../wheel/view/index.ts';
import { CAROUSEL } from '../rink/sim/index.ts';
import { rinkScenery } from '../rink/view/index.ts';
import type { Country, Game } from '../white/sim/index.ts';
import { WHITE } from '../white/sim/index.ts';
import type { Scenery } from '../white/view/index.ts';
import { WHITE_SCENERY } from '../white/view/index.ts';

export interface Place {
  country: Country;
  scenery(game: Game): Scenery;
}

export const PLACES: readonly Place[] = [
  { country: WHITE, scenery: () => WHITE_SCENERY },
  { country: GARDEN, scenery: ({ creature }) => gardenScenery(creature as Bud) },
  { country: LOOM, scenery: ({ creature }) => loomScenery(creature as Weaver) },
  { country: WHEELHOUSE, scenery: ({ creature }) => wheelScenery(creature as Lump) },
  { country: MOONPOOL, scenery: ({ creature }) => poolScenery(creature as Gulp) },
  { country: MUSICBOX, scenery: ({ creature }) => boxScenery(creature as Hum) },
];

/** Not on the way anywhere: round and round it goes, once you have freed somebody. */
export const FAIRGROUND: Place = { country: CAROUSEL, scenery: () => rinkScenery() };
/** Every place there is. */
export const EVERYWHERE: readonly Place[] = [...PLACES, FAIRGROUND];
