// What the table gives back when you hit it, part by part, and what a good run of hits looks like.
import { angleOf, clamp } from '../../../../math/index.ts';
import type { EventOf, PartKind, Power } from '../../../model/index.ts';
import type { LandLook } from '../../../theme/index.ts';
import { LAND_LOOK, POWER_COLOR, ROLE_COLOR } from '../../../theme/index.ts';
import { startRipple } from '../../ground/index.ts';
import type { ReactionContext, Reactions } from './context.ts';

const { ivory: IVORY } = ROLE_COLOR;
/** An ordinary speed off a part, in units per second. */
const USUAL_SPEED = 620;
/** Flippers slower than this only stir the dust. */
const FLIPPER_STIRS = 40;
/** Saucers slower than this are taking you in, not firing you out. */
const SAUCER_FIRES = 800;
/** The combo at which everything is at its brightest. */
const FULL_HEAT_COMBO = 10;

export const TABLE_REACTIONS: Reactions = {
  part(event, context) {
    PART_REACTIONS[event.kind](describeHit(event, context), context);
  },

  combo({ count, x, y }, { debris, lamps, feel, land, world: { top } }) {
    if (count < 3) return;
    const heat = Math.min(1, (count - 2) / 10);
    if (count % 2)
      lamps.runRings(x, y, {
        radius: 36,
        rings: 1 + Math.floor(heat * 2.5),
        color: count >= 9 ? IVORY : land.toyA,
        spacing: 26 - 6 * heat,
      });
    debris.spray(debris.glints, x, y, {
      count: 1 + 7 * heat,
      speed: [60, 170 + 90 * heat],
      lift: [150, 300],
      size: [2, 3 + 2.4 * heat],
      life: [0.6, 1.2],
      colors: [land.accent, IVORY],
      height: 24,
      carriedBy: { vx: top.vx * 0.5, vy: top.vy * 0.5 },
    });
    if (count % 5 === 0) {
      startRipple(x, y, 20, 300, 40, 7, 0.8);
      feel.punchZoom(0.008 + 0.006 * heat);
    }
  },

  'bank-cleared'({ x, y }, { debris, rings, lamps, feel, land }) {
    rings.add({ x, y, height: 0, from: 30, to: 200, thickness: 15, life: 0.7, color: land.toyA });
    startRipple(x, y, 20, 520, 60, 11, 1.2);
    lamps.runRings(x, y, { radius: 60, rings: 5, color: IVORY, gap: 30, life: 0.7, size: 6.5 });
    debris.spray(debris.glints, x, y, {
      count: 18,
      speed: [60, 260],
      lift: [240, 430],
      size: [3, 6],
      life: [1, 1.9],
      colors: [land.accent, IVORY, land.holdGlow],
    });
    feel.freeze(0.05);
    feel.punchZoom(0.016);
  },
};

interface PartHit {
  /** Where the top touched it. */
  x: number;
  y: number;
  speed: number;
  /** The part itself. */
  part: { x: number; y: number; r: number; power?: Power };
  /** Straight out of the part, 0 up the screen. */
  outward: number;
  /** 0.35 for a touch, 1 for an ordinary hit, a little more for a hard one. */
  force: number;
  /** 0..1 with the length of your run. */
  heat: number;
  /** The look of the land the part stands in, which need not be the one you are in. */
  partLand: LandLook;
}

function describeHit(event: EventOf<'part'>, { world }: ReactionContext): PartHit {
  const part = world.parts.find((candidate) => candidate.id === event.id);
  return {
    x: event.x,
    y: event.y,
    speed: event.speed,
    part: part ?? { x: event.x, y: event.y, r: 40 },
    outward: angleOf(event.nx, event.ny),
    force: clamp(event.speed / USUAL_SPEED, 0.35, 1.25),
    heat: Math.min(1, world.combo / FULL_HEAT_COMBO),
    partLand: LAND_LOOK[part?.land ?? world.currentLand],
  };
}

const PART_REACTIONS: Record<PartKind, (hit: PartHit, context: ReactionContext) => void> = {
  /** Pop: a fat ring jumps off it, crumbs kick out where you hit, lamps race away. The longer your run, the more of it. */
  bumper({ x, y, part, outward, force, heat, partLand }, { debris, rings, lamps, feel }) {
    rings.add({
      x: part.x,
      y: part.y,
      height: 2,
      from: part.r * 0.95,
      to: part.r * (1.45 + 0.3 * heat),
      thickness: 9 + 3 * heat,
      life: 0.3,
      color: IVORY,
    });
    lamps.runRings(part.x, part.y, {
      radius: part.r + 20,
      rings: 2 + Math.round(heat * 2),
      color: heat > 0.6 ? IVORY : partLand.toyA,
      spacing: 30,
    });
    debris.spray(debris.crumbs, x, y, {
      count: (4 + 5 * heat) * force,
      direction: outward,
      fan: 1.1,
      speed: [70, 230],
      lift: [110, 300],
      size: [2.2, 4.4],
      life: [0.6, 1.3],
      colors: [IVORY, partLand.accent, partLand.ridge],
      height: 26,
    });
    if (heat > 0.35)
      debris.spray(debris.glints, part.x, part.y, {
        count: 5 * heat,
        speed: [60, 170],
        lift: [240, 380],
        size: [2, 4],
        life: [0.7, 1.2],
        colors: [partLand.accent, IVORY],
        height: 50,
      });
    startRipple(part.x, part.y, part.r * 0.8, part.r + 130 * force, 22, 5 * force, 0.5);
    feel.shove(outward, 1.5 * force);
    feel.punchZoom(0.0035 * force);
    feel.freeze(0.02);
  },

  sling({ x, y, outward, force, partLand }, { debris, lamps, feel, land }) {
    debris.spray(debris.crumbs, x, y, {
      count: 5 * force,
      direction: outward,
      fan: 0.6,
      speed: [110, 320],
      size: [2, 3.6],
      life: [0.5, 1],
      colors: [IVORY, partLand.accent],
      height: 20,
    });
    debris.puff(x, y, land, { count: 5, speed: 190, startRadius: 6, direction: outward });
    lamps.runLine(x, y, outward, 4, partLand.toyA);
    feel.shove(outward, 1.8 * force);
  },

  flipper({ x, y, speed, outward, force }, { debris, lamps, feel, land }) {
    const behind = outward + Math.PI;
    if (speed < FLIPPER_STIRS) {
      debris.puff(x, y, land, { count: 4, speed: 130, startRadius: 6, direction: behind });
      return;
    }
    debris.strikeSparks(x, y, { count: 8 * force, speed: 440, direction: outward });
    debris.puff(x, y, land, { count: 6, speed: 220, startRadius: 8, direction: behind });
    lamps.runLine(x, y, outward, 6, IVORY);
    startRipple(x, y, 10, 190, 26, 6 * force, 0.5);
    feel.shove(outward, 3 * force);
    feel.punchZoom(-0.008 * force);
    feel.freeze(0.03);
  },

  spinner({ part, force, partLand }, { debris, lamps, topHeading }) {
    debris.strikeSparks(part.x, part.y, { count: 5 + 5 * force, speed: 380, direction: topHeading });
    lamps.runLine(part.x, part.y, topHeading, 3 + Math.round(3 * force), partLand.toyA);
  },

  drop({ part, outward, partLand }, { debris, lamps, feel, land }) {
    debris.spray(debris.crumbs, part.x, part.y, {
      count: 4,
      direction: outward + Math.PI,
      fan: 0.9,
      speed: [50, 170],
      size: [2, 3.8],
      life: [0.5, 1],
      colors: [partLand.accent, IVORY],
    });
    debris.puff(part.x, part.y, land, { count: 5, speed: 120, startRadius: part.r * 0.8 });
    startRipple(part.x, part.y, 8, 110, 18, 4, 0.4);
    lamps.runRings(part.x, part.y, { radius: part.r + 10, rings: 1, color: partLand.toyA });
    feel.shove(outward, 0.9);
  },

  saucer(hit, context) {
    if (hit.speed < SAUCER_FIRES) closeSaucer(hit, context);
    else fireSaucer(hit, context);
  },

  post({ x, y, outward, force }, { debris, feel }) {
    debris.spray(debris.crumbs, x, y, {
      count: 3 * force,
      direction: outward,
      fan: 1,
      speed: [60, 180],
      size: [1.8, 3],
      life: [0.4, 0.8],
      colors: [IVORY],
    });
    feel.shove(outward, 0.7 * force);
  },

  wall({ x, y, outward, force }, { debris, feel, topHeading }) {
    debris.strikeSparks(x, y, { count: 5 * force, speed: 320, direction: topHeading, fan: 0.4 });
    feel.shove(outward, 0.7 * force);
  },

  lane({ part }, { lamps, topHeading }) {
    lamps.runLine(part.x, part.y, topHeading, 4, IVORY);
    lamps.runRings(part.x, part.y, { radius: part.r, rings: 1, color: IVORY });
  },

  well({ x, y, partLand }, { debris, lamps, topHeading, land }) {
    debris.puff(x, y, land, {
      count: 9,
      speed: 200,
      startRadius: 20,
      direction: topHeading + Math.PI,
    });
    lamps.runLine(x, y, topHeading, 5, partLand.toyA);
  },

  /** The catch itself does the rest. */
  crystal({ part }, { debris, lamps }) {
    const power = part.power ?? 'push';
    debris.shatter(power, part.x, part.y, {
      count: 9,
      speed: [60, 230],
      lift: [140, 340],
      size: [2.4, 4.6],
      life: [0.6, 1.3],
      height: 26,
    });
    lamps.runRings(part.x, part.y, { radius: 30, rings: 2, color: POWER_COLOR[power] });
  },

  gate({ x, y, part }, { debris, land }) {
    debris.puff(part.x, part.y, land, { count: 7, speed: 150, startRadius: 14 });
    debris.strikeSparks(x, y, { count: 5, speed: 240 });
  },
};

/** You are in: lamps close round you. */
function closeSaucer({ part, partLand }: PartHit, { rings, lamps }: ReactionContext): void {
  const { x, y, r } = part;
  rings.add({ x, y, height: 0, from: r * 1.5, to: r * 0.8, thickness: 7, life: 0.26, color: IVORY });
  lamps.runRings(x, y, { radius: r + 14, rings: 3, color: partLand.toyA, isInward: true, spacing: 28 });
  startRipple(x, y, r * 2.4, r, 24, -5, 0.36);
}

/** And out: a solenoid under the ground. */
function fireSaucer({ part, outward, partLand }: PartHit, context: ReactionContext): void {
  const { debris, rings, lamps, feel } = context;
  const { x, y, r } = part;
  rings.add({ x, y, height: 2, from: r * 0.7, to: r * 1.7, thickness: 11, life: 0.32, color: partLand.toyA });
  lamps.runLine(x, y, outward, 7, IVORY);
  debris.puff(x, y, context.land, { count: 10, speed: 240, direction: outward + Math.PI });
  debris.strikeSparks(x, y, { count: 7, speed: 460, direction: outward, fan: 0.4 });
  startRipple(x, y, r, r + 190, 28, 8, 0.6);
  feel.shove(outward, 3.4);
  feel.punchZoom(-0.01);
}
