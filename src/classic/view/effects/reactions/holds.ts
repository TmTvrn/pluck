// A Hold wakes, aims, fires, grabs you, is hurt, shrugs it off and changes its mind.
import { angleOf, clamp } from '../../../../math/index.ts';
import type { EventOf, Hold, Power } from '../../../model/index.ts';
import { LAND_LOOK, ROLE_COLOR } from '../../../theme/index.ts';
import { startRipple } from '../../ground/index.ts';
import { DARK_GLASS } from '../pieces/index.ts';
import type { ReactionContext, Reactions } from './context.ts';
import { startFreeing } from './freeing.ts';
import { shedCrumbs } from './hold-walls.ts';
import { celebrateRam } from './ram.ts';
import { countVolleyHit } from './volley.ts';

const { ivory: IVORY, heat: HEAT, warn: WARN } = ROLE_COLOR;

export const HOLD_REACTIONS: Reactions = {
  wake({ holdId }, context) {
    const hold = context.findHold(holdId);
    if (!hold) return;
    const { x, y, organ, reach } = hold;
    const { debris, feel } = context;
    startRipple(x, y, organ.r, reach * 0.8, 70, 16, 1.3);
    startRipple(x, y, organ.r, reach * 0.6, 40, 8, 1.2, 0.18);
    shedCrumbs(hold, 16, context);
    debris.puff(x, y, LAND_LOOK[hold.land], { count: 22, speed: 300, startRadius: organ.r + 40 });
    feel.tremble(3, 0.55);
    feel.punchZoom(0.014);
  },

  lock({ holdId }, context) {
    const aim = context.findHold(holdId)?.aim;
    if (!aim) return;
    const { rings, feel } = context;
    rings.add({ ...aim.from, height: 14, from: 40, to: 14, thickness: 7, life: 0.16, color: WARN });
    feel.shove(aim.angle + Math.PI, 0.8);
  },

  fire(event, context) {
    if (event.power) sendCrystal(event, event.power, context);
    else fireGlass(event, context);
  },

  grab({ holdId, x, y }, context) {
    const { debris, rings, feel } = context;
    const hold = context.findHold(holdId);
    const color = hold ? LAND_LOOK[hold.land].hold : HEAT;
    rings.add({ x, y, height: 10, from: 80, to: 22, thickness: 13, life: 0.3, color });
    debris.spray(debris.crumbs, x, y, {
      count: 9,
      speed: [40, 180],
      size: [2.5, 5],
      life: [0.6, 1.2],
      colors: [color, IVORY],
    });
    startRipple(x, y, 170, 20, 34, -9, 0.4);
    feel.freeze(0.07);
    feel.slowDown(0.22, 0.55);
    feel.tremble(3.4, 0.28);
    feel.punchZoom(0.022);
  },

  fling({ x, y }, { debris, rings, feel, land, topHeading }) {
    const behind = topHeading + Math.PI;
    debris.puff(x, y, land, { count: 12, speed: 280, startRadius: 14, direction: behind });
    debris.strikeSparks(x, y, { count: 9, speed: 480, direction: behind, fan: 0.4 });
    rings.add({ x, y, height: 0, from: 16, to: 90, thickness: 10, life: 0.38, color: IVORY });
    startRipple(x, y, 12, 300, 36, 9, 0.7);
    feel.shove(topHeading, 5);
    feel.punchZoom(-0.024);
    feel.tremble(2.8, 0.26, topHeading);
  },

  'organ-hit'(event, context) {
    const hold = context.findHold(event.holdId);
    if (!hold) return;
    const { x, y, damage, counter } = event;
    const holdLand = LAND_LOOK[hold.land];
    const { organ } = hold;
    const { rings, lamps, feel } = context;
    const outward = angleOf(x - hold.x, y - hold.y);
    const force = clamp(0.8 + damage * 0.22, 1, 1.9) * (counter ? 1.3 : 1);
    splashJelly(event, outward, force, hold, context);
    rings.add({
      x,
      y,
      height: 16,
      from: 14,
      to: 74 * force,
      thickness: 7 * force,
      life: 0.3,
      color: holdLand.hold,
    });
    startRipple(hold.x, hold.y, organ.r * 0.8, organ.r + 330 * force, 46, 11 * force, 0.8);
    lamps.runRings(hold.x, hold.y, {
      radius: organ.r + 40,
      rings: counter ? 4 : 2,
      color: counter ? HEAT : holdLand.holdGlow,
      gap: 26,
      spacing: 38,
    });
    feel.freeze(0.05 + 0.014 * Math.min(3, damage) + (counter ? 0.03 : 0));
    feel.shove(outward + Math.PI, 3.6 * force);
    feel.tremble(3 * force, 0.3, outward);
    feel.punchZoom(0.018 * force);
    countVolleyHit(x, y, context);
    celebrateRam(x, y, holdLand, context);
    if (!counter) return;
    feel.slowDown(0.36, 0.4);
    shedCrumbs(hold, 26, context);
    startRipple(hold.x, hold.y, organ.r, hold.reach, 60, 14, 1, 0.1);
  },

  /** A shrug: dull, nothing bright. */
  'organ-shut'({ holdId, x, y }, context) {
    const { debris, feel } = context;
    const hold = context.findHold(holdId);
    const holdLand = hold ? LAND_LOOK[hold.land] : context.land;
    const outward = hold ? angleOf(x - hold.x, y - hold.y) : 0;
    debris.spray(debris.crumbs, x, y, {
      count: 3,
      direction: outward,
      fan: 1.2,
      speed: [40, 130],
      size: [2, 3.6],
      life: [0.4, 0.8],
      colors: [holdLand.hold, holdLand.mid],
    });
    debris.puff(x, y, holdLand, { count: 4, speed: 90, startRadius: 4, direction: outward });
    feel.tremble(1.2, 0.14, outward + Math.PI / 2);
  },

  phase({ holdId, phase }, context) {
    const hold = context.findHold(holdId);
    if (!hold) return;
    if (hold.kind === 'still' && phase >= 3) goSlack(hold, context);
    else lashOut(hold, context);
  },

  freed({ holdId }, context) {
    const hold = context.findHold(holdId);
    if (hold) startFreeing(hold, context);
  },
};

function sendCrystal(
  { x, y, angle }: EventOf<'fire'>,
  power: Power,
  { debris, land }: ReactionContext,
): void {
  debris.shatter(power, x, y, {
    count: 3,
    direction: angle,
    speed: [70, 190],
    size: [1.8, 3.2],
    life: [0.3, 0.6],
  });
  debris.puff(x, y, land, { count: 3, speed: 130, startRadius: 6, direction: angle });
}

function fireGlass({ holdId, x, y, angle }: EventOf<'fire'>, context: ReactionContext): void {
  const { debris, rings, feel } = context;
  debris.spray(debris.glints, x, y, {
    count: 7,
    direction: angle,
    fan: 0.6,
    speed: [120, 380],
    size: [2.4, 4.6],
    life: [0.35, 0.8],
    colors: [DARK_GLASS, DARK_GLASS, HEAT],
  });
  debris.strikeSparks(x, y, { count: 8, speed: 620, direction: angle, fan: 0.3 });
  rings.add({ x, y, height: 8, from: 12, to: 58, thickness: 9, life: 0.28, color: HEAT });
  startRipple(x, y, 10, 200, 28, 7, 0.5);
  const hold = context.findHold(holdId);
  if (hold) debris.puff(x, y, LAND_LOOK[hold.land], { count: 7, speed: 260, direction: angle });
  feel.shove(angle, 3.2);
  feel.tremble(2.2, 0.2, angle);
}

/** Jelly: big soft gobs that flatten where they fall, and a few bright splinters. */
function splashJelly(
  { x, y }: EventOf<'organ-hit'>,
  outward: number,
  force: number,
  hold: Hold,
  { debris }: ReactionContext,
): void {
  const holdLand = LAND_LOOK[hold.land];
  debris.spray(debris.crumbs, x, y, {
    count: 11 * force,
    direction: outward,
    fan: 1.1,
    speed: [80, 300 * force],
    lift: [140, 380],
    size: [3.4, 8.5],
    life: [0.9, 1.9],
    colors: [holdLand.hold, holdLand.hold, holdLand.holdGlow],
    height: 34,
  });
  debris.spray(debris.glints, x, y, {
    count: 6 * force,
    direction: outward,
    fan: 0.9,
    speed: [140, 380],
    lift: [160, 380],
    size: [2, 4.4],
    life: [0.5, 1.1],
    colors: [holdLand.accent, IVORY],
    height: 34,
  });
}

/** The end of a phase: it is furious. */
function lashOut(hold: Hold, context: ReactionContext): void {
  const { x, y, organ, reach } = hold;
  const { debris, lamps, feel } = context;
  const holdLand = LAND_LOOK[hold.land];
  startRipple(x, y, organ.r, reach, 90, 22, 1.3);
  startRipple(x, y, organ.r, reach * 0.7, 44, 12, 1.1, 0.2);
  lamps.runRings(x, y, {
    radius: organ.r + 60,
    rings: 5,
    color: holdLand.holdGlow,
    gap: 40,
    spacing: 52,
    life: 0.6,
    size: 7,
  });
  shedCrumbs(hold, 34, context);
  debris.puff(x, y, holdLand, { count: 26, speed: 380, startRadius: organ.r + 40 });
  feel.freeze(0.08);
  feel.slowDown(0.45, 0.42);
  feel.tremble(5, 0.6);
  feel.punchZoom(0.024);
}

/** The last phase of the Still: it has nothing left to hold you with. */
function goSlack({ x, y, organ, reach, land }: Hold, { debris, feel }: ReactionContext): void {
  startRipple(x, y, organ.r, reach, 140, 9, 3.4);
  debris.puff(x, y, LAND_LOOK[land], { count: 16, speed: 120, startRadius: organ.r + 40 });
  feel.slowDown(1.2, 0.55);
}
