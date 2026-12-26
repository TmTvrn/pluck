import type { LandId } from '../../../../model/index.ts';
import type { Flora } from './flora.ts';
import { gill } from './gill.ts';
import { marrow } from './marrow.ts';
import { pith } from './pith.ts';
import { suede } from './suede.ts';
import { tendon } from './tendon.ts';

export { pane, splinter } from './crystals.ts';
export type { PlantShape } from './flora.ts';
export { Mould } from './mould.ts';

/** The last land grows nothing of its own, only what the other five pour back into it. */
export type FloraLand = Exclude<LandId, 'plaster'>;
export const FLORA: Record<FloraLand, Flora> = { suede, gill, pith, marrow, tendon };
