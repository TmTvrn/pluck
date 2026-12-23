// Thrown, it goes through one cell after another. Worn, the top is out of phase for a moment and dashes through everything.
import { angleOf, alongHeading } from '../../math/index.ts';
import type { World } from '../../model/index.ts';
import { FLIGHT } from '../movement/index.ts';
import { TOP_RADIUS, leanDirection } from '../top/index.ts';
import { pierceHold, pierceMinion, woundOrgan } from './blows.ts';
import { cutCells, cutMinions, isFreshCut } from './cuts.ts';
import type { PowerBehaviour } from './power-behaviour.ts';

const MINION_CUT = { reach: 34, damage: 3, shove: 200 } as const;
const CELL_CUT = { reach: TOP_RADIUS, damage: 2, rest: 0.5 } as const;
/** An organ this far open can be hurt. */
const ORGAN_OPEN = 0.35;

export const bore: PowerBehaviour = {
  radius: 10,
  strength: { plain: 3, hot: 5 },
  wornFor: 0.42,
  strikeHold: pierceHold,
  strikeMinion: pierceMinion,
  putOn(world) {
    const top = world.top;
    if (top.mode !== 'free') return;
    const arrows = leanDirection(top);
    const velocity = alongHeading(arrows ? angleOf(arrows.x, arrows.y) : top.facing, FLIGHT.dash);
    top.vx = velocity.x;
    top.vy = velocity.y;
  },
  whileWorn(world) {
    cutMinions(world, world.top, MINION_CUT);
    cutCells(world, world.top, CELL_CUT);
    lanceOrgans(world);
  },
};

/** A dash straight through an open organ is a blow like any other. */
function lanceOrgans(world: World): void {
  const top = world.top;
  for (const hold of world.holds) {
    const { organ } = hold;
    const isOpen = organ.open > ORGAN_OPEN || organ.stunLeft > 0;
    if (hold.freedAt !== undefined || !isOpen) continue;
    if (Math.hypot(hold.x - top.x, hold.y - top.y) > organ.r + TOP_RADIUS) continue;
    if (isFreshCut(world, organ, 1)) woundOrgan(world, hold, 2, top.x, top.y);
  }
}
