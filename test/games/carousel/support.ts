// Goes round and round on the Carousel. The good one dodges what is locked on it, takes charms and dashes into whoever
// reels; the newcomer walks up to thieves and shoots.
import type { Intent } from '../../../src/engine/model/index.ts';
import { HOLLOWS, NO_INTENT } from '../../../src/engine/model/index.ts';
import { Game, TICK } from '../../../src/engine/sim/index.ts';
import { CAROUSEL, roundsOf } from '../../../src/games/carousel/sim/index.ts';
import { toward } from '../../support/walker.ts';

export interface Told {
  round: number;
  time: number;
  hurts: number;
  /** When each round was won. */
  won: number[];
  stuck: number;
  points: number;
  charms: number;
  counts: Record<string, number>;
  game: Game;
}

export function ride(isGood: boolean, seed: number, seconds: number, charms: string[] = []): Told {
  const game = new Game(seed, CAROUSEL, { luck: seed, charms });
  game.start();
  const { world } = game;
  const rounds = roundsOf(world);
  let random = seed * 7919 + 13;
  const chance = (): number => (random = (Math.imul(random, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  const told: Told = {
    round: 0,
    time: 0,
    hurts: 0,
    won: [],
    stuck: 0,
    points: 0,
    charms: 0,
    counts: {},
    game,
  };
  let [reactAt, side, last]: [number, number, Intent] = [0, 1, NO_INTENT];
  const decide = (): Intent => {
    const { top } = world;
    const far = (p: { x: number; y: number }): number => Math.hypot(p.x - top.x, p.y - top.y);
    const to = (p: { x: number; y: number }): { x: number; y: number } => toward(p.x - top.x, p.y - top.y);
    if (!rounds.round) return { ...NO_INTENT, x: 0, y: -1 };
    const here = HOLLOWS[rounds.which]!;
    if (world.clearedAt[rounds.which]! >= 0) {
      const gift = world.gifts.find(({ taken, sunk }) => taken < 0 && sunk < 0);
      return { ...NO_INTENT, ...to(gift && !gift.isReady && gift.age > 0 ? here : (gift ?? here)) };
    }
    const target = world.foes
      .filter(({ life, mood }) => life > 0 && mood !== 'rising')
      .sort((a, b) => far(a) - far(b))[0];
    if (!target) return { ...NO_INTENT, ...to(here) };
    const isComing = world.shots.some((shot) => shot.kind === 'pellet' && far(shot) < (isGood ? 200 : 150));
    if (isComing && chance() < (isGood ? 0.9 : 0.4))
      return { ...NO_INTENT, ...toward(top.vx, top.vy), hold: true };
    const [dx, dy] = [target.x - top.x, target.y - top.y];
    if (far(target) < 220 && top.dashRest <= 0 && chance() < (isGood ? 0.7 : 0.25))
      if (target.mood === 'dizzy' || !isGood || target.mood === 'idle')
        return { ...NO_INTENT, ...toward(dx, dy), dash: true, shoot: true };
    const danger = world.foes.find(
      (foe) => (foe.mood === 'charging' || foe.mood === 'warning') && far(foe) < 260,
    );
    if (isGood && danger) {
      const [ax, ay] = [danger.x - top.x, danger.y - top.y];
      // Aside, and never into the bank.
      const way = (ax * (here.y - top.y) - ay * (here.x - top.x) > 0 ? 1 : -1) * (far(here) > 420 ? 1 : side);
      return { ...NO_INTENT, ...toward(-ay * way, ax * way), shoot: true };
    }
    return { ...NO_INTENT, ...toward(dx, dy), shoot: true };
  };
  let [x, y, since] = [world.top.x, world.top.y, 0];
  while (world.time < seconds && world.phase === 'play') {
    let intent: Intent = { ...last, dash: false };
    if (world.top.down >= 0 || world.thrown >= 0) intent = NO_INTENT;
    else if (world.time >= reactAt) {
      reactAt = world.time + (isGood ? 0.1 : 0.24) + chance() * (isGood ? 0.04 : 0.16);
      if (chance() < 0.05) side = -side;
      intent = last = decide();
    }
    game.tick(intent);
    since += TICK;
    if (Math.hypot(world.top.x - x, world.top.y - y) > 60) [x, y, since] = [world.top.x, world.top.y, 0];
    told.stuck = Math.max(told.stuck, since);
    for (const { type } of game.takeEvents()) {
      told.counts[type] = (told.counts[type] ?? 0) + 1;
      if (type === 'hurt') told.hurts++;
      if (type === 'hollow') told.won.push(Math.round(world.time));
    }
  }
  Object.assign(told, {
    round: rounds.round,
    time: world.time,
    points: world.score.points + world.score.owed,
    charms: world.charms.length,
  });
  return told;
}
