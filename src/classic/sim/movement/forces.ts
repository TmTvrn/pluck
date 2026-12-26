// What acts on the top whether it rides or flies.
import type { Vec } from '../../../math/index.ts';
import { TAU, followShare, mod, shortestTurn } from '../../../math/index.ts';
import type { Top, World } from '../../model/index.ts';
import { pullAt } from '../holds/index.ts';
import { addWellPull } from '../table/index.ts';

/** An open field slows you to this share of your speed. */
const FIELD_DRAG = 0.86;

export const fieldDrag = (top: Top): number => (top.fieldUp ? FIELD_DRAG : 1);

const pull: Vec = { x: 0, y: 0 };
/** Every pull there is on the top, as an acceleration. The answer is reused: read it before asking again. */
export function pullOnTop(world: World): Readonly<Vec> {
  pull.x = pull.y = 0;
  addWellPull(world, world.top.x, world.top.y, pull);
  const fromHolds = pullAt(world, world.top);
  pull.x += fromHolds.x;
  pull.y += fromHolds.y;
  return pull;
}

/** Turns the top's face, where a throw would go, toward a heading. `rate` is per second. */
export function turnFace(top: Top, heading: number, rate: number, dt: number): void {
  top.facing = mod(top.facing + shortestTurn(top.facing, heading) * followShare(rate, dt), TAU);
}
