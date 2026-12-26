// Catching, throwing and wearing crystals: a catch gathers, everything else scatters.
import { TAU, angleOf, pointAt } from '../../../../math/index.ts';
import type { EventOf, Power } from '../../../model/index.ts';
import { POWER_COLOR, ROLE_COLOR } from '../../../theme/index.ts';
import { startRipple } from '../../ground/index.ts';
import { between, chance } from '../pieces/index.ts';
import type { ReactionContext, Reactions } from './context.ts';

const { ivory: IVORY, mint: MINT } = ROLE_COLOR;
const LONGEST_STREAK = 4;
/** How hard each power leaves your hand. */
const RECOIL: Record<Power, number> = { push: 1, split: 1, bore: 1, burst: 1.3, mend: 0.7 };
const HOT_RECOIL = 1.35;
/** Seconds the splinters of a catch take to reach the top. */
const GATHER_TIME = 0.17;

export const CRYSTAL_REACTIONS: Reactions = {
  catch(event, context) {
    const { feel, world, rings } = context;
    const { x, y, power, hot } = event;
    context.hotStreak = hot ? Math.min(LONGEST_STREAK, context.hotStreak + 1) : 0;
    const radius = hot ? 74 + context.hotStreak * 6 : 44;
    gatherSplinters(event, radius, context);
    const towardTop = angleOf(world.top.x - x, world.top.y - y) || 0;
    if (!hot) {
      rings.add({ x, y, height: 12, from: radius, to: 16, thickness: 5, life: 0.18, color: MINT });
      feel.shove(towardTop, 0.8);
      return;
    }
    const color = POWER_COLOR[power];
    rings.add({ x, y, height: 12, from: radius, to: 16, thickness: 9, life: 0.24, color });
    celebrateHotCatch(power, context);
    feel.shove(towardTop, 2.2);
  },

  throw({ x, y, power, hot, angle }, { debris, rings, feel, land, world: { top } }) {
    const recoil = RECOIL[power] * (hot ? HOT_RECOIL : 1);
    const behind = angle + Math.PI;
    debris.shatter(power, x, y, {
      count: 4 * recoil,
      direction: behind,
      speed: [70, 220],
      size: [1.8, 3.6],
      life: [0.35, 0.8],
      carriedBy: top,
    });
    debris.puff(x, y, land, { count: 5 * recoil, speed: 200, startRadius: 8, direction: behind });
    rings.add({
      x,
      y,
      height: 10,
      from: 12,
      to: 34 * recoil,
      thickness: 6 * recoil,
      life: 0.22,
      color: POWER_COLOR[power],
    });
    feel.shove(behind, 1.9 * recoil);
    if (hot) feel.tremble(1.2, 0.14, angle);
  },

  wear({ x, y, power }, { debris, rings, lamps, feel, world: { top } }) {
    const color = POWER_COLOR[power];
    rings.add({ x, y, height: 14, from: 62, to: 26, thickness: 9, life: 0.3, color });
    rings.add({ x, y, height: 0, from: 22, to: 74, thickness: 6, life: 0.36, color: IVORY, delay: 0.2 });
    lamps.runRings(top.x, top.y, { radius: 40, rings: 2, color, isInward: true });
    debris.shatter(power, x, y, {
      count: 7,
      speed: [60, 160],
      lift: [140, 280],
      size: [2, 4],
      life: [0.5, 1],
      delay: 0.16,
      height: 22,
    });
    feel.punchZoom(0.009);
  },

  'worn-out'({ power }, { debris, world: { top } }) {
    debris.shatter(power, top.x, top.y, {
      count: 6,
      speed: [30, 110],
      size: [2, 4.4],
      life: [0.7, 1.3],
      height: 24,
    });
  },

  /** The crystal you wear takes a blow for you. */
  blocked({ x, y }, { debris, rings, feel }) {
    debris.shatter('push', x, y, {
      count: 13,
      speed: [90, 300],
      lift: [120, 330],
      size: [3, 6],
      life: [0.7, 1.4],
      startRadius: 24,
    });
    rings.add({ x, y, height: 4, from: 26, to: 84, thickness: 10, life: 0.34, color: POWER_COLOR.push });
    startRipple(x, y, 20, 240, 32, 8, 0.6);
    feel.freeze(0.05);
    feel.tremble(3.4, 0.24);
  },
};

/** Splinters rush in from all round and reach the top together. */
function gatherSplinters(
  { power, hot }: EventOf<'catch'>,
  radius: number,
  { debris, hotStreak, world: { top } }: ReactionContext,
): void {
  const count = hot ? 11 + hotStreak * 2 : 5;
  const speed = radius / GATHER_TIME;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * TAU + chance();
    const start = pointAt(top, angle, radius * between(0.8, 1.1));
    const size = between(2.2, hot ? 5 : 3.6);
    debris.fragments[power].add(
      start.x,
      between(14, 44),
      start.y,
      -Math.sin(angle) * speed + top.vx,
      60,
      Math.cos(angle) * speed + top.vy,
      size,
      size,
      size,
      GATHER_TIME + 0.02,
      POWER_COLOR[power],
    );
  }
}

/** Lamps and ground close in on the top, and then it all springs out again. */
function celebrateHotCatch(power: Power, context: ReactionContext): void {
  const { debris, lamps, feel, hotStreak, world } = context;
  const { x, y, vx, vy } = world.top;
  lamps.runRings(x, y, {
    radius: 34,
    rings: 2,
    color: POWER_COLOR[power],
    isInward: true,
    spacing: 24,
    life: 0.34,
  });
  startRipple(x, y, 150, 20, 26, -7, 0.3);
  startRipple(x, y, 14, 190, 26, 6, 0.55, 0.12);
  debris.shatter(power, x, y, {
    count: 6,
    speed: [80, 230],
    lift: [160, 330],
    size: [2, 4],
    life: [0.5, 1],
    delay: 0.15,
    height: 26,
    carriedBy: { vx: vx * 0.6, vy: vy * 0.6 },
  });
  feel.freeze(0.045 + hotStreak * 0.006);
  feel.punchZoom(0.011 + hotStreak * 0.003);
}
