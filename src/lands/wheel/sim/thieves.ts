// The Wheelhouse's own thieves. The answer to both is the wheel they sit on:
//   spout     sits on the hub with its lid shut, and pours out shots while the wheel turns it round and round. Whirl the
//             wheel and its lid flies off: then everything gets in
//   clinger   holds on to a wheel with all it has, so that it hardly turns. Harms nobody. Bolts hardly tickle it; roll
//             into it hard and it pops off
import { shortestTurn, clamp } from '../../../math/index.ts';
import type { Foe, World } from '../../../engine/model/index.ts';
import type { Kind } from '../../../engine/sim/index.ts';
import { addToChain, become, fire, hasTurn, hitFoe, tell, warn } from '../../../engine/sim/index.ts';
import { worksOf } from './state.ts';
import { isOn } from './wheels.ts';
import { CLINGER, SPOUT } from './tuning.ts';

/** How many shots it has poured this time: worked out, never remembered. */
const pouredBy = (since: number): number => Math.floor(since / SPOUT.gap);

const wheelUnder = (world: World, foe: Foe): number =>
  worksOf(world).wheels.find((wheel) => isOn(wheel, foe.x, foe.y))?.speed ?? 0;

const spout: Kind = {
  r: SPOUT.r,
  life: SPOUT.life,
  isRooted: true,
  update(world, foe, dt) {
    const { top } = world;
    const [dx, dy] = [top.x - foe.x, top.y - foe.y];
    const way = wheelUnder(world, foe) < 0 ? -1 : 1;
    if (foe.mood === 'idle') {
      foe.angle += shortestTurn(foe.angle, Math.atan2(dy, dx)) * 2 * dt;
      if (foe.since < SPOUT.every || Math.hypot(dx, dy) > SPOUT.sees || !hasTurn(world, foe)) return;
      // It begins a little ahead of you on the side it will sweep away from.
      warn(world, foe, Math.atan2(dy, dx) + 0.45 * way);
    } else if (foe.mood === 'warning') {
      if (foe.since < SPOUT.warn) return;
      become(foe, 'charging');
    } else if (foe.mood === 'charging') {
      const before = pouredBy(foe.since - dt);
      foe.angle += SPOUT.turns * way * dt;
      if (foe.since > SPOUT.pours) return become(foe, 'idle');
      if (pouredBy(foe.since) === before) return;
      const { angle } = foe;
      const out = foe.r + 12;
      fire(world, 'pellet', foe.x + Math.cos(angle) * out, foe.y + Math.sin(angle) * out, angle, SPOUT.speed);
      if (before % 3 === 0) tell(world, 'foe-spit', foe.x, foe.y, { angle });
    } else if (foe.since > SPOUT.popped) become(foe, 'idle');
  },
  struck(world, foe, shot) {
    if (shot.kind === 'chip') return false;
    // Lid off, or pouring: it gets in. Otherwise it rattles off the lid.
    if (foe.mood === 'dizzy' || foe.mood === 'charging') return undefined;
    if (shot.kind === 'thrown') {
      hitFoe(world, foe, 5);
      return true;
    }
    addToChain(world);
    hitFoe(world, foe, 0.34);
    if (foe.life > 0)
      tell(world, 'foe-block', shot.x, shot.y, { angle: Math.atan2(shot.y - foe.y, shot.x - foe.x) });
    return true;
  },
};

const clinger: Kind = {
  r: CLINGER.r,
  life: CLINGER.life,
  isRooted: true,
  update(world, foe, dt) {
    if (foe.mood === 'dizzy') {
      if (foe.since > 1) become(foe, 'idle');
      return;
    }
    // It presses itself flat, and looks anxiously over its shoulder.
    const { top } = world;
    foe.angle += shortestTurn(foe.angle, Math.atan2(top.y - foe.y, top.x - foe.x)) * clamp(4 * dt, 0, 1);
  },
  struck(world, foe, shot) {
    if (shot.kind === 'chip') return false;
    if (shot.kind === 'thrown') return undefined;
    hitFoe(world, foe, CLINGER.bolt);
    return true;
  },
};

export const KINDS: Readonly<Record<string, Kind>> = { spout, clinger };
