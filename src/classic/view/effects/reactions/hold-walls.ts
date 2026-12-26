// The walls of a Hold: cracking, coming apart and growing back.
import { angleOf, pointAt } from '../../../../math/index.ts';
import type { EventOf, Cell, Hold, Power } from '../../../model/index.ts';
import { LAND_LOOK, POWER_COLOR } from '../../../theme/index.ts';
import { startRipple } from '../../ground/index.ts';
import { between, pick } from '../pieces/index.ts';
import type { ReactionContext, Reactions } from './context.ts';
import { celebrateRam } from './ram.ts';
import { countVolleyHit } from './volley.ts';

export const HOLD_WALL_REACTIONS: Reactions = {
  crack({ holdId, x, y, angle, power }, context) {
    const hold = context.findHold(holdId);
    if (!hold) return;
    const holdLand = LAND_LOOK[hold.land];
    const { debris, feel } = context;
    celebrateRam(x, y, holdLand, context);
    debris.spray(debris.crumbs, x, y, {
      count: 5,
      direction: angle,
      fan: 1.1,
      speed: [60, 210],
      lift: [90, 240],
      size: [2.2, 4.4],
      life: [0.5, 1.1],
      colors: [holdLand.hold, holdLand.holdGlow],
      height: 24,
    });
    if (power)
      debris.shatter(power, x, y, {
        count: 3,
        direction: angle,
        fan: 1,
        speed: [80, 240],
        size: [2, 3.8],
        life: [0.4, 0.9],
        height: 34,
      });
    feel.shove(angle + Math.PI, 0.7);
    countVolleyHit(x, y, context);
  },

  break(event, context) {
    const hold = context.findHold(event.holdId);
    if (!hold) return;
    const { x, y, angle, power } = event;
    const holdLand = LAND_LOOK[hold.land];
    const { debris, feel } = context;
    celebrateRam(x, y, holdLand, context);
    breakIntoLumps(event, hold, context);
    debris.spray(debris.crumbs, x, y, {
      count: 7,
      direction: angle,
      fan: 1.4,
      speed: [60, 280],
      lift: [100, 330],
      size: [2.2, 4.6],
      life: [0.7, 1.5],
      colors: [holdLand.hold, holdLand.holdGlow, holdLand.mid],
      height: 22,
    });
    if (power) burstCrystal(x, y, power, context);
    debris.puff(x, y, holdLand, { count: 6, speed: 170, startRadius: 14 });
    startRipple(x, y, 10, 190, 28, 6, 0.55);
    feel.freeze(0.03);
    feel.shove(angle + Math.PI, 1.6);
    feel.tremble(1.8, 0.18, angle);
    feel.punchZoom(0.006);
    countVolleyHit(x, y, context);
  },

  regrow({ holdId, cell, x, y }, context) {
    const hold = context.findHold(holdId);
    if (!hold) return;
    const holdLand = LAND_LOOK[hold.land];
    const { width } = sizeOf(hold.cells[cell]);
    context.rings.add({
      x,
      y,
      height: 0,
      from: width * 0.7,
      to: 12,
      thickness: 6,
      life: 0.34,
      color: holdLand.hold,
    });
    context.debris.puff(x, y, holdLand, { count: 5, speed: 70, startRadius: 16 });
  },
};

/** Width and depth of a piece of wall, in units. */
function sizeOf(cell: Cell | undefined): { width: number; depth: number } {
  if (!cell) return { width: 40, depth: 30 };
  if (cell.kind === 'arc') return { width: cell.r * cell.halfAngle * 2, depth: cell.thickness };
  return { width: cell.r * 1.7, depth: cell.r * 1.6 };
}

/** The slab comes apart in lumps the size it was. */
function breakIntoLumps(
  { x, y, angle, cell }: EventOf<'break'>,
  hold: Hold,
  { debris }: ReactionContext,
): void {
  const { width, depth } = sizeOf(hold.cells[cell]);
  const count = debris.isCalm ? 2 : width > 70 ? 5 : 4;
  for (let i = 0; i < count; i++) {
    const along = (i / (count - 1) - 0.5) * width * 0.8;
    const speed = between(70, 230);
    const direction = angle + between(-0.7, 0.7);
    debris.lumps.add(
      x + Math.cos(angle) * along,
      18,
      y + Math.sin(angle) * along,
      Math.sin(direction) * speed,
      between(130, 330),
      -Math.cos(direction) * speed,
      (width / count) * between(1, 1.35),
      between(17, 25),
      depth * between(0.6, 0.95),
      between(1.2, 2),
      LAND_LOOK[hold.land].hold,
      'tumble',
      0,
      7,
    );
  }
}

/** The gem it held bursts into pieces of its own cut. */
function burstCrystal(x: number, y: number, power: Power, { debris, rings }: ReactionContext): void {
  debris.shatter(power, x, y, {
    count: 11,
    speed: [70, 300],
    lift: [160, 400],
    size: [3, 7],
    life: [0.8, 1.7],
    height: 36,
  });
  rings.add({ x, y, height: 6, from: 12, to: 60, thickness: 8, life: 0.32, color: POWER_COLOR[power] });
}

/** Crumbs knocked off everything still standing. */
export function shedCrumbs(hold: Hold, count: number, { debris }: ReactionContext): void {
  const holdLand = LAND_LOOK[hold.land];
  const standing = hold.cells.filter((cell) => cell.hp > 0);
  if (!standing.length) return;
  for (let i = 0; i < count; i++) {
    const cell = pick(standing);
    const { x, y } =
      cell.kind === 'arc'
        ? pointAt(cell, cell.angle + between(-cell.halfAngle, cell.halfAngle), cell.r)
        : cell;
    debris.spray(debris.crumbs, x, y, {
      count: 1,
      direction: angleOf(x - hold.x, y - hold.y),
      fan: 0.6,
      speed: [20, 110],
      lift: [80, 220],
      size: [1.8, 4],
      life: [0.6, 1.2],
      colors: [holdLand.hold, holdLand.holdGlow, holdLand.mid],
      height: 28,
    });
  }
}
