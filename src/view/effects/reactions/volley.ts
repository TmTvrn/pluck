// Three crystals leaving at once, and the third of them landing.
import type { GameEvent } from '../../../model/index.ts';
import { ROLE_COLOR } from '../../../theme/index.ts';
import { startRipple } from '../../ground/index.ts';
import type { ReactionContext } from './context.ts';

const { ivory: IVORY } = ROLE_COLOR;
const VOLLEY_SIZE = 3;
/** Seconds in which all three must land to count. */
const VOLLEY_TIME = 1.4;

/** Three throws within one frame are a volley. */
export function noticeVolley(events: readonly GameEvent[], context: ReactionContext): void {
  let thrown = 0;
  for (const event of events) if (event.type === 'throw') thrown++;
  if (thrown >= VOLLEY_SIZE) launchVolley(context);
}

function launchVolley(context: ReactionContext): void {
  const { debris, lamps, feel, land, world } = context;
  const { x, y, facing } = world.top;
  const behind = facing + Math.PI;
  context.volleyLeft = VOLLEY_TIME;
  context.volleyHits = 0;
  startRipple(x, y, 14, 260, 36, 9, 0.6);
  debris.puff(x, y, land, { count: 14, speed: 300, startRadius: 16, direction: behind });
  lamps.runRings(x, y, { radius: 36, rings: 3, color: IVORY, spacing: 26 });
  feel.shove(behind, 3);
  feel.punchZoom(-0.016);
  feel.freeze(0.045);
}

/** Counts a blow against the volley in the air, if there is one. */
export function countVolleyHit(x: number, y: number, context: ReactionContext): void {
  if (context.volleyLeft <= 0 || ++context.volleyHits !== VOLLEY_SIZE) return;
  context.volleyLeft = 0;
  const { debris, lamps, feel } = context;
  feel.freeze(0.09);
  feel.slowDown(0.34, 0.42);
  feel.tremble(5.5, 0.42);
  feel.punchZoom(0.03);
  startRipple(x, y, 10, 620, 60, 17, 1.1);
  lamps.runRings(x, y, { radius: 50, rings: 4, color: IVORY, gap: 32, life: 0.6 });
  for (const power of ['push', 'split', 'bore'] as const)
    debris.shatter(power, x, y, {
      count: 7,
      speed: [100, 380],
      lift: [240, 480],
      size: [3, 6],
      life: [1, 1.9],
      height: 30,
    });
}
