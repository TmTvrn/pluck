import type { Scenery } from '../../white/view/index.ts';
import { Foes, Mounds, Plants, Relics, WHITE_SCENERY, Water } from '../../white/view/index.ts';
import type { Bud } from '../sim/index.ts';
import { Heart } from './heart.ts';
import { Petals } from './petals.ts';

/** What the garden looks like, with the Bud in the middle of its bowl. */
export const gardenScenery = ({ flower }: Bud): Scenery => ({
  look: { ...WHITE_SCENERY.look },
  parts: (scene, paint, world) => [
    new Plants(scene, paint, world),
    new Relics(scene, paint),
    new Mounds(scene, paint),
    new Water(scene, paint),
    new Heart(scene, flower),
    new Petals(scene, flower),
    new Foes(scene),
  ],
});
