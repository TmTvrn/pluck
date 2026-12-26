// The Holds' pull on whatever is loose near them.
import type { Vec } from '../../../../math/index.ts';
import type { World } from '../../../model/index.ts';
import { behaviourOf } from './behaviour.ts';

/** Acceleration on something at `point` from every Hold. `hold.pull` at half reach, nothing at reach, never a singularity. */
export function pullAt(world: World, point: Vec): Vec {
  const total = { x: 0, y: 0 };
  for (const hold of world.holds) {
    const isPulling = Math.abs(hold.pull) >= 1;
    if (hold.freedAt !== undefined && !isPulling) continue;
    const dx = hold.x - point.x;
    const dy = hold.y - point.y;
    const distance = Math.hypot(dx, dy);
    if (distance >= hold.reach || distance < 1) continue;
    const behaviour = behaviourOf(hold);
    if (isPulling) {
      const strength =
        hold.pull *
        Math.min(1.5, 2 * (1 - distance / hold.reach)) *
        Math.min(1, distance / hold.organ.r) *
        (behaviour.grip?.(hold, point, distance) ?? 1);
      total.x += (dx / distance) * strength;
      total.y += (dy / distance) * strength;
    }
    const tug = hold.awake ? behaviour.tug?.(hold, point) : undefined;
    if (tug) {
      total.x += tug.x;
      total.y += tug.y;
    }
  }
  return total;
}
