// Minions, and what clears them away: blasts, broken glass, shots that glance off.
import { angleOf } from '../../../../math/index.ts';
import type { MinionKind } from '../../../model/index.ts';
import { POWER_COLOR, ROLE_COLOR } from '../../../theme/index.ts';
import { startRipple } from '../../ground/index.ts';
import { DARK_GLASS } from '../pieces/index.ts';
import type { Reactions } from './context.ts';

const { heat: HEAT } = ROLE_COLOR;
/** How much there is of each to fall apart. */
const MINION_BULK: Record<MinionKind, number> = { mote: 1, burr: 1.25, lump: 1.7 };

export const HOSTILE_REACTIONS: Reactions = {
  'minion-out'({ x, y }, { debris, land }) {
    debris.puff(x, y, land, { count: 7, speed: 150 });
    debris.spray(debris.crumbs, x, y, {
      count: 4,
      speed: [40, 130],
      size: [2, 3.6],
      life: [0.5, 0.9],
      colors: [land.hold, DARK_GLASS],
    });
  },

  'minion-hit'({ x, y }, { debris, feel, land, world: { top } }) {
    debris.spray(debris.crumbs, x, y, {
      count: 5,
      direction: angleOf(top.x - x, top.y - y),
      fan: 1,
      speed: [80, 240],
      size: [2.2, 4],
      life: [0.5, 0.9],
      colors: [DARK_GLASS, land.hold],
    });
    debris.strikeSparks(x, y, { count: 4, speed: 280 });
    feel.freeze(0.025);
  },

  'minion-die'({ x, y, kind }, { debris, rings, feel, land }) {
    const bulk = MINION_BULK[kind];
    debris.spray(debris.crumbs, x, y, {
      count: 9 * bulk,
      speed: [80, 290],
      lift: [120, 340],
      size: [2.6, 4.6 * bulk],
      life: [0.8, 1.7],
      colors: [DARK_GLASS, '#4a3852', land.hold],
    });
    debris.spray(debris.glints, x, y, {
      count: 5 * bulk,
      speed: [70, 260],
      lift: [120, 300],
      size: [2.4, 4.6],
      life: [0.6, 1.2],
      colors: [DARK_GLASS, HEAT],
    });
    rings.add({
      x,
      y,
      height: 2,
      from: 14,
      to: 56 * bulk,
      thickness: 8 * bulk,
      life: 0.32,
      color: land.hold,
    });
    startRipple(x, y, 10, 170 * bulk, 26, 6 * bulk, 0.5);
    feel.freeze(0.03);
    feel.tremble(2 * bulk, 0.2);
  },

  blast({ x, y, r }, { debris, rings, lamps, feel, land }) {
    const color = POWER_COLOR.burst;
    debris.shatter('burst', x, y, {
      count: 16,
      speed: [120, 430],
      lift: [120, 400],
      size: [3, 6.5],
      life: [0.7, 1.5],
      startRadius: r * 0.25,
    });
    debris.puff(x, y, land, { count: 22, speed: 420, startRadius: r * 0.4 });
    rings.add({ x, y, height: 0, from: r * 0.3, to: r * 1.2, thickness: 18, life: 0.42, color });
    startRipple(x, y, 10, r * 3.4, 48, 17, 0.9);
    lamps.runRings(x, y, { radius: r * 0.5, rings: 3, color, gap: 34 });
    feel.freeze(0.045);
    feel.tremble(4.4, 0.36);
    feel.punchZoom(0.018);
  },

  ricochet({ x, y }, { debris }) {
    debris.strikeSparks(x, y, { count: 3, speed: 260 });
  },

  'clear-glass'({ x, y, r }, { debris, rings, feel }) {
    rings.add({ x, y, height: 4, from: 20, to: r, thickness: 14, life: 0.36, color: POWER_COLOR.burst });
    startRipple(x, y, 14, r * 1.4, 40, 11, 0.6);
    debris.spray(debris.glints, x, y, {
      count: 12,
      speed: [120, 330],
      size: [2.6, 5],
      life: [0.5, 1.1],
      colors: [DARK_GLASS],
      startRadius: r * 0.4,
    });
    feel.tremble(2, 0.2);
  },
};
