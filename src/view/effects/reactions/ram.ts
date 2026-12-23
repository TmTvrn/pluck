import { rammed } from '../../../sim/top/index.ts';
import type { LandLook } from '../../../theme/index.ts';
import { ROLE_COLOR } from '../../../theme/index.ts';
import { startRipple } from '../../ground/index.ts';
import type { ReactionContext } from './context.ts';

const { ivory: IVORY } = ROLE_COLOR;

/** Did you do that with your own body? Then steel flies, the ground jumps, lamps run out, and it hangs there a moment. */
export function celebrateRam(x: number, y: number, holdLand: LandLook, context: ReactionContext): void {
  if (!rammed(context.world, x, y)) return;
  const { debris, lamps, feel } = context;
  debris.strikeSparks(x, y, { count: 22, speed: 640 });
  lamps.runRings(x, y, { radius: 44, rings: 4, color: IVORY, gap: 34, life: 0.6, size: 7 });
  debris.spray(debris.glints, x, y, {
    count: 12,
    speed: [120, 380],
    lift: [240, 480],
    size: [3, 6],
    life: [0.9, 1.7],
    colors: [holdLand.accent, IVORY, holdLand.holdGlow],
    height: 26,
  });
  startRipple(x, y, 12, 460, 50, 16, 0.9);
  feel.freeze(0.08);
  feel.slowDown(0.24, 0.5);
  feel.tremble(5, 0.36);
  feel.punchZoom(0.026);
}
