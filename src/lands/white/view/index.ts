import type { Scenery } from '../../../engine/view/index.ts';
import { Critters, Foes, Mounds, Plants, Water } from '../../../engine/view/index.ts';
import { crests } from './crests.ts';
import { Far } from './far.ts';
import { WHITE_LOOK } from './look.ts';
import { Relics } from './relics.ts';
import { Shield } from './shield.ts';
import { Still } from './still/still.ts';

/** What the white world looks like, with the Still in the middle of its bowl. */
export const whiteScenery = (): Scenery => ({
  look: WHITE_LOOK,
  parts: (scene, paint, world) => [
    new Plants(scene, paint, world),
    new Relics(scene, paint),
    new Mounds(scene, paint),
    new Water(scene, paint),
    new Still(scene),
    new Shield(scene),
    new Foes(scene, crests),
    new Critters(scene),
    new Far(scene),
  ],
});
// At home the creature lives by itself, small.
export { Still } from './still/still.ts';
