// The top itself: surging, riding, letting go, bumping into things, getting hurt and getting away with it.
import { angleOf, clamp } from '../../../../math/index.ts';
import { ROLE_COLOR } from '../../../theme/index.ts';
import { startRipple } from '../../ground/index.ts';
import { BRIGHT_STEEL, DARK_GLASS } from '../pieces/index.ts';
import type { ReactionContext, Reactions } from './context.ts';

const { ivory: IVORY, mint: MINT, heat: HEAT } = ROLE_COLOR;
/** An ordinary speed, in units per second. Blows are measured against it. */
const USUAL_SPEED = 420;

export const TOP_REACTIONS: Reactions = {
  bump({ x, y, nx, ny, speed }, { debris, feel, land }) {
    const force = clamp(speed / USUAL_SPEED, 0.15, 1.2);
    const direction = angleOf(nx, ny);
    debris.spray(debris.crumbs, x, y, {
      count: 1 + 4 * force,
      direction,
      fan: 1,
      speed: [40, 70 + 150 * force],
      size: [2, 3.6],
      life: [0.5, 1],
      colors: [IVORY, land.ridge],
    });
    if (force > 0.4) debris.puff(x, y, land, { count: 4 * force, speed: 110, startRadius: 4, direction });
    feel.shove(direction, 0.9 * force);
    if (force > 0.7) startRipple(x, y, 6, 110, 18, 2.4 * force, 0.4);
  },

  surge({ x, y, angle }, { debris, feel, land }) {
    const behind = angle + Math.PI;
    debris.puff(x, y, land, { count: 9, speed: 240, startRadius: 12, direction: behind });
    debris.strikeSparks(x, y, { count: 5, speed: 420, direction: behind, fan: 0.35 });
    startRipple(x, y, 8, 130, 20, 4, 0.45);
    feel.shove(angle, -2.2);
    feel.punchZoom(-0.009);
  },

  'no-surge'(_event, { debris, land, world: { top } }) {
    debris.puff(top.x, top.y, land, { count: 3, speed: 70 });
  },

  latch({ x, y, speed }, { debris, rings, feel, topHeading }) {
    const force = clamp(speed / USUAL_SPEED, 0.3, 1.3);
    debris.strikeSparks(x, y, { count: 9 * force, speed: 380, direction: topHeading, fan: 0.3 });
    debris.strikeSparks(x, y, { count: 5 * force, speed: 220, direction: topHeading + Math.PI });
    rings.add({ x, y, height: 2, from: 46 * force, to: 14, thickness: 6, life: 0.2, color: IVORY });
    feel.shove(topHeading, 2.3 * force);
    feel.tremble(1.3 * force, 0.16, topHeading);
  },

  'lane-change'({ x, y }, { debris, topHeading }) {
    debris.strikeSparks(x, y, { count: 4, speed: 260, direction: topHeading + Math.PI });
  },

  'let-go'({ x, y, speed }, { debris, rings, feel, land, topHeading }) {
    const force = clamp(speed / USUAL_SPEED, 0.4, 1.3);
    const behind = topHeading + Math.PI;
    debris.strikeSparks(x, y, { count: 12 * force, speed: 420, direction: behind, fan: 0.45 });
    rings.add({ x, y, height: 0, from: 12, to: 54 * force, thickness: 7, life: 0.32, color: MINT });
    debris.puff(x, y, land, { count: 6, speed: 170, startRadius: 14 });
    startRipple(x, y, 10, 170 * force, 24, 5 * force, 0.55);
    feel.shove(topHeading, -2.4 * force);
    feel.punchZoom(-0.013 * force);
  },

  singing(_event, { debris, lamps, feel, world: { top } }) {
    debris.strikeSparks(top.x, top.y, { count: 12, speed: 260 });
    lamps.runRings(top.x, top.y, { radius: 40, rings: 1, color: IVORY });
    feel.punchZoom(0.006);
  },

  /** Spin comes off you as crumbs of your own rubber. */
  hit({ x, y }, context) {
    const { debris, rings, feel } = context;
    context.hotStreak = 0;
    debris.spray(debris.crumbs, x, y, {
      count: 13,
      speed: [90, 330],
      lift: [100, 330],
      size: [2.6, 5.4],
      life: [0.8, 1.7],
      colors: [IVORY, IVORY, MINT],
    });
    debris.strikeSparks(x, y, { count: 13, speed: 460 });
    debris.spray(debris.glints, x, y, {
      count: 8,
      speed: [80, 260],
      lift: [100, 260],
      size: [2.6, 5],
      life: [0.6, 1.2],
      colors: [DARK_GLASS, DARK_GLASS, HEAT],
    });
    rings.add({ x, y, height: 2, from: 20, to: 104, thickness: 8, life: 0.34, color: HEAT });
    startRipple(x, y, 14, 330, 38, 10, 0.7);
    feel.freeze(0.07);
    feel.slowDown(0.3, 0.5);
    feel.tremble(6, 0.4, context.topHeading);
    feel.punchZoom(0.02);
  },

  topple({ x, y }, context) {
    const { debris, rings, feel, land } = context;
    context.hotStreak = 0;
    debris.spray(debris.crumbs, x, y, {
      count: 24,
      speed: [60, 380],
      lift: [120, 420],
      size: [3, 6.4],
      life: [1.2, 2.6],
      colors: [IVORY, IVORY, MINT, BRIGHT_STEEL],
    });
    debris.strikeSparks(x, y, { count: 20, speed: 520 });
    debris.puff(x, y, land, { count: 18, speed: 260, startRadius: 20 });
    rings.add({ x, y, height: 0, from: 20, to: 170, thickness: 13, life: 0.7, color: IVORY });
    startRipple(x, y, 14, 460, 50, 15, 1.1);
    startRipple(x, y, 10, 300, 34, 9, 1.1, 0.24);
    feel.freeze(0.1);
    feel.slowDown(1, 0.32);
    feel.tremble(8, 0.6);
    feel.punchZoom(0.035);
  },

  reset({ x, y }, { debris, rings, lamps, land }) {
    rings.add({ x, y, height: 4, from: 100, to: 22, thickness: 9, life: 0.42, color: MINT });
    lamps.runRings(x, y, { radius: 34, rings: 4, color: MINT, isInward: true, life: 0.5 });
    debris.puff(x, y, land, { count: 6, speed: 90 });
  },
};

/** That was close. Small, quick and yours. */
export function celebrateNearMiss({
  debris,
  lamps,
  feel,
  topHeading,
  world: { top },
}: ReactionContext): void {
  lamps.runRings(top.x, top.y, { radius: 36, rings: 2, color: MINT, spacing: 30, size: 5, life: 0.34 });
  debris.strikeSparks(top.x, top.y, { count: 7, speed: 300, direction: topHeading + Math.PI, fan: 0.7 });
  feel.punchZoom(0.005);
}
