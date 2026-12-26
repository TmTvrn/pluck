import type { Scenery } from '../../../engine/view/index.ts';
import { Dolls, Critters, Foes, Plants } from '../../../engine/view/index.ts';
import type { Bud } from '../sim/index.ts';
import { Breath } from './breath.ts';
import { Growths } from './growth.ts';
import { Heart } from './heart.ts';
import { Landmarks } from './landmarks.ts';
import { GARDEN_LOOK } from './look.ts';
import { Mist } from './mist.ts';
import { Petals } from './petals.ts';
import { GardenThieves } from './thieves.ts';
import { ToysView } from './toys.ts';

/** What the garden looks like, with the Bud in the middle of its bowl. */
export const gardenScenery = ({ flower }: Bud): Scenery => ({
  look: GARDEN_LOOK,
  parts: (scene, paint, world) => [
    new Plants(scene, paint, world, false),
    new Growths(scene, paint, world),
    new Landmarks(scene),
    new ToysView(scene, world),
    new Mist(scene, paint),
    new Heart(scene, flower),
    new Petals(scene, flower),
    new Breath(scene, flower),
    new Foes(scene),
    new Dolls(scene),
    new GardenThieves(scene),
    new Critters(scene),
  ],
});
// For the Carousel, which borrows them.
export { GardenThieves } from './thieves.ts';
export { ToysView } from './toys.ts';

// At home the creature lives by itself, small.
export { Heart } from './heart.ts';
export { Petals } from './petals.ts';
