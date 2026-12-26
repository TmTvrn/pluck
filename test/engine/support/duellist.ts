// Hands for the duel. Good ones step aside and strike while it totters, new ones run at it and dash when they feel like it.
import type { Intent, World } from '../../../src/engine/model/index.ts';
import { NO_INTENT } from '../../../src/engine/model/index.ts';
import type { Country } from '../../../src/engine/sim/index.ts';
import { Game, duelOf } from '../../../src/engine/sim/index.ts';

/** Decides every now and then what to do with the top at `me` against the one at `it`. */
export function mindOf(world: World, isGood: boolean, seed: number, isSecond = false): () => Intent {
  let random = seed * 7919 + 13;
  const chance = (): number => (random = (Math.imul(random, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  let [last, until]: [Intent, number] = [NO_INTENT, 0];
  return () => {
    const duel = duelOf(world)!;
    const { dish } = duel;
    const [me, it] = isSecond ? [duel, world.top] : [world.top, duel];
    const rest = isSecond ? (duel.second?.dashRest ?? 0) : world.top.dashRest;
    if (world.time < until) return (last = { ...last, dash: false });
    until = world.time + (isGood ? 0.12 : 0.28) + chance() * 0.1;
    const [dx, dy] = [it.x - me.x, it.y - me.y];
    const away = Math.hypot(dx, dy) || 1;
    const to = { x: dx / away, y: dy / away };
    const toMiddle = { x: (dish.x - me.x) / 200, y: (dish.y - me.y) / 200 };
    last = { ...NO_INTENT, ...to };
    if (duel.mood !== 'fights') last = { ...NO_INTENT, ...toMiddle };
    else if (isGood) {
      const isComing = !duel.second && ['aims', 'dashes', 'leaps'].includes(duel.does);
      // Round it rather than away from it, and not out to the rim.
      const side = -to.y * toMiddle.x + to.x * toMiddle.y > 0 ? 1 : -1;
      if (isComing) last = { ...NO_INTENT, x: -to.y * side, y: to.x * side };
      else if (away < 250 && rest <= 0) last = { ...NO_INTENT, ...to, dash: true };
      else if (duel.does !== 'spent' && away < 170) last = { ...NO_INTENT, x: -to.y * side, y: to.x * side };
    } else if (chance() < 0.25) last = { ...NO_INTENT, ...to, dash: true };
    else if (chance() < 0.25) last = { ...NO_INTENT, x: -to.y, y: to.x };
    if (!isGood) last.shoot = chance() < 0.6;
    return last;
  };
}

export function duelIn(
  country: Country,
  isGood: boolean,
  seed: number,
  seconds = 180,
): { wonAt: number; lost: number; outs: number; bouts: number; game: Game } {
  const game = new Game(seed, country);
  game.start();
  const { world } = game;
  const { dish } = duelOf(world)!;
  world.foes.length = 0;
  Object.assign(world.top, { x: dish.x, y: dish.y + dish.r + 60, vx: 0, vy: 0 });
  const result = { wonAt: -1, lost: 0, outs: 0, bouts: 0, game };
  const mind = mindOf(world, isGood, seed);
  let begun = -1;
  while (world.time < seconds && result.wonAt < 0) {
    game.tick(mind());
    for (const { type } of game.takeEvents()) {
      if (type === 'duel-ready') result.bouts++;
      if (type === 'duel-ready' && begun < 0) begun = world.time;
      if (type === 'duel-lost') result.lost++;
      if (type === 'duel-out') result.outs++;
      if (type === 'duel-won') result.wonAt = world.time - begun;
    }
  }
  return result;
}
