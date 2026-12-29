// The lands in the order you travel through them, and what each looks like.
import { MUSICBOX } from '../lands/box/sim/index.ts';
import type { Hum } from '../lands/box/sim/index.ts';
import { boxScenery } from '../lands/box/view/index.ts';
import { GARDEN } from '../lands/garden/sim/index.ts';
import type { Bud } from '../lands/garden/sim/index.ts';
import { gardenScenery } from '../lands/garden/view/index.ts';
import { LOOM } from '../lands/loom/sim/index.ts';
import type { Weaver } from '../lands/loom/sim/index.ts';
import { loomScenery } from '../lands/loom/view/index.ts';
import { MOONPOOL } from '../lands/pool/sim/index.ts';
import type { Gulp } from '../lands/pool/sim/index.ts';
import { poolScenery } from '../lands/pool/view/index.ts';
import { WHEELHOUSE } from '../lands/wheel/sim/index.ts';
import type { Lump } from '../lands/wheel/sim/index.ts';
import { wheelScenery } from '../lands/wheel/view/index.ts';
import { FOR_TWO, THE_CUP } from './cup/index.ts';
import { whiteScenery } from '../lands/white/view/index.ts';
import { CUP_SCENERY } from './cup/view.ts';
import { CAROUSEL } from '../games/carousel/sim/index.ts';
import { rinkScenery } from '../games/carousel/view/index.ts';
import type { Land } from '../engine/model/index.ts';
import type { Country, Game } from '../engine/sim/index.ts';
import { WHITE } from '../lands/white/sim/index.ts';
import type { Scenery } from '../engine/view/index.ts';

export interface Place {
  country: Country;
  scenery(game: Game): Scenery;
}

export const PLACES: readonly Place[] = [
  { country: WHITE, scenery: () => whiteScenery() },
  { country: GARDEN, scenery: ({ creature }) => gardenScenery(creature as Bud) },
  { country: LOOM, scenery: ({ creature }) => loomScenery(creature as Weaver) },
  { country: WHEELHOUSE, scenery: ({ creature }) => wheelScenery(creature as Lump) },
  { country: MOONPOOL, scenery: ({ creature }) => poolScenery(creature as Gulp) },
  { country: MUSICBOX, scenery: ({ creature }) => boxScenery(creature as Hum) },
];

/** Not on the way anywhere: round and round it goes, once you have freed somebody. */
export const FAIRGROUND: Place = { country: CAROUSEL, scenery: () => rinkScenery() };
/** One great dish in the sea: against all six rivals, or against whoever sits beside you. */
export const CUP: Place = { country: THE_CUP, scenery: ({ world }) => CUP_SCENERY(world) };
export const TWO: Place = { country: FOR_TWO, scenery: ({ world }) => CUP_SCENERY(world) };
/** Every place there is. */
export const EVERYWHERE: readonly Place[] = [...PLACES, FAIRGROUND, CUP, TWO];

export const landOf = (id: string): Land =>
  EVERYWHERE.find(({ country }) => country.land.id === id)!.country.land;
