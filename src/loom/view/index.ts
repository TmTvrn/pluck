import type { Scenery } from '../../white/view/index.ts';
import { Foes } from '../../white/view/index.ts';
import type { Weaver } from '../sim/index.ts';
import { Lint } from './lint.ts';
import { GreatLoom } from './loom.ts';
import { DUSK } from './look.ts';
import { Marks } from './marks.ts';
import { Silk } from './silk.ts';
import { Thieves } from './thieves.ts';
import { Creature } from './weaver.ts';
import { Workshop } from './workshop.ts';

/** What the Loom looks like, with the Weaver in the middle of its room. */
export const loomScenery = (weaver: Weaver): Scenery => ({
  look: DUSK,
  parts: (scene, paint) => {
    const silk = new Silk(scene);
    // Whoever has yarn to lay comes before it, so that it lies where they are now.
    return [
      new Workshop(scene, paint),
      new GreatLoom(scene, weaver),
      new Creature(scene, silk, weaver),
      new Thieves(scene, silk),
      silk,
      new Foes(scene),
      new Marks(scene, weaver),
      new Lint(scene),
    ];
  },
});

// At home the creature lives by itself, small.
export { Creature as WeaverBody } from './weaver.ts';
export { Silk } from './silk.ts';
