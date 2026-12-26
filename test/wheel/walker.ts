// Plays the whole Wheelhouse honestly: eight directions, and a moment to react. The skilled one runs round the rims of
// wheels; the newcomer walks up to thieves and shoots, and learns nothing.
import type { Intent } from '../../src/white/model/index.ts';
import { NO_INTENT, outside } from '../../src/white/model/index.ts';
import { HOLLOW, TICK } from '../../src/white/sim/index.ts';
import { WHEELHOUSE, isOn } from '../../src/wheel/sim/index.ts';
import type { Wheel } from '../../src/wheel/sim/index.ts';
import type { LumpGame } from './support.ts';
import { houseGame, lumpBot } from './support.ts';

interface Vec {
  x: number;
  y: number;
}
const CELL = 40;
const { bounds, hollows, start } = WHEELHOUSE.land;
const WIDE = Math.ceil((bounds.x1 - bounds.x0) / CELL);
const HIGH = Math.ceil((bounds.y1 - bounds.y0) / CELL);
const STEPS = [-1, 0, 1]
  .flatMap((dx) => [-1, 0, 1].map((dy) => [dx, dy] as const))
  .filter(([a, b]) => a || b);
let floor: Uint8Array | undefined;
const fields = new Map<string, Float64Array>();
const cellOf = ({ x, y }: Vec): number =>
  Math.round((x - bounds.x0) / CELL) + Math.round((y - bounds.y0) / CELL) * WIDE;

/** How far every place is from a goal on foot, never through a wall. */
function field(goal: Vec): Float64Array {
  const name = `${goal.x},${goal.y}`;
  const known = fields.get(name);
  if (known) return known;
  floor ??= Uint8Array.from({ length: WIDE * HIGH }, (_, i) =>
    outside(bounds.x0 + (i % WIDE) * CELL, bounds.y0 + Math.floor(i / WIDE) * CELL) < -46 ? 1 : 0,
  );
  const far = new Float64Array(WIDE * HIGH).fill(Infinity);
  far[cellOf(goal)] = 0;
  let edge = [cellOf(goal)];
  while (edge.length) {
    const next: number[] = [];
    for (const at of edge)
      for (const [dx, dy] of STEPS) {
        const to = at + dx + dy * WIDE;
        const cost = far[at]! + Math.hypot(dx, dy) * CELL;
        if (!floor[to] || cost >= far[to]! - 0.01) continue;
        far[to] = cost;
        next.push(to);
      }
    edge = next;
  }
  fields.set(name, far);
  return far;
}

function toward(x: number, y: number): Vec {
  const eighth = Math.round(Math.atan2(y, x) / (Math.PI / 4)) * (Math.PI / 4);
  return { x: Math.cos(eighth), y: Math.sin(eighth) };
}

export interface Walk {
  wonAt: number;
  hurts: number;
  topples: number;
  hollows: number[];
  woke: number;
  counts: Record<string, number>;
  /** The longest time in which it went nowhere. */
  stuck: number;
  game: LumpGame;
}

export function walkWheelhouse(isGood: boolean, seed: number, seconds: number): Walk {
  const game = houseGame(seed);
  const { world } = game;
  let random = seed * 7919 + 13;
  const chance = (): number => (random = (Math.imul(random, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  const result: Walk = {
    wonAt: -1,
    hurts: 0,
    topples: 0,
    hollows: [],
    woke: -1,
    counts: {},
    stuck: 0,
    game,
  };
  let [reactAt, side, last]: [number, number, Intent] = [0, 1, NO_INTENT];

  const walk = (goal: Vec): Vec => {
    const far = field(goal);
    const from = cellOf(world.top);
    let [best, at] = [Infinity, from];
    for (let dy = -4; dy <= 4; dy++)
      for (let dx = -4; dx <= 4; dx++) {
        const to = from + dx + dy * WIDE;
        const cost = (far[to] ?? Infinity) + Math.hypot(dx, dy) * CELL * 0.9;
        if (cost < best) [best, at] = [cost, to];
      }
    const x = bounds.x0 + (at % WIDE) * CELL - world.top.x;
    const y = bounds.y0 + Math.floor(at / WIDE) * CELL - world.top.y;
    return Math.hypot(x, y) < 20 ? toward(goal.x - world.top.x, goal.y - world.top.y) : toward(x, y);
  };
  /** Round the rim of a wheel, the way it goes already. */
  const round = (wheel: Wheel): Intent => {
    const [x, y] = [world.top.x - wheel.x, world.top.y - wheel.y];
    const away = Math.hypot(x, y) || 1;
    const way = Math.sign(wheel.speed || 1);
    const out = Math.max(-1, Math.min(1, ((wheel.groove ?? wheel.r) - away) / 60));
    return {
      ...NO_INTENT,
      ...toward((x / away) * out - (y / away) * way, (y / away) * out + (x / away) * way),
      shoot: true,
    };
  };
  const decide = (): Intent => {
    const { top, foes, shots } = world;
    const far = (p: Vec): number => Math.hypot(p.x - top.x, p.y - top.y);
    if (Math.hypot(top.x, top.y) < 800) return lumpBot(game);
    const which = hollows.findIndex((_, i) => world.clearedAt[i]! < 0);
    const middle = which >= 0 ? hollows[which]! : { x: 0, y: 0 };
    const target = foes
      .filter(
        (foe) =>
          foe.life > 0 &&
          foe.does !== 'run' &&
          (far(middle) < HOLLOW.r
            ? Math.hypot(foe.home.x - middle.x, foe.home.y - middle.y) < HOLLOW.r
            : far(foe) < 300),
      )
      .sort((a, b) => far(a) - far(b))[0];
    if (!target) return { ...NO_INTENT, ...walk(middle) };
    const isComing = shots.some((shot) => shot.kind === 'pellet' && far(shot) < (isGood ? 200 : 150));
    if (isComing && (isGood || chance() < 0.4))
      return { ...NO_INTENT, ...toward(top.vx, top.vy), hold: true };
    const isSafe = target.mood === 'dizzy' || target.kind === 'clinger';
    if (isGood && !isSafe) {
      const wheel = game.works.wheels.find((it) => isOn(it, target.x, target.y));
      if (wheel && !wheel.held) return round(wheel);
    }
    const [dx, dy] = [target.x - top.x, target.y - top.y];
    if (far(target) < 220 && (isSafe || !isGood) && top.dashRest <= 0 && chance() < (isGood ? 0.8 : 0.3))
      return { ...NO_INTENT, ...toward(dx, dy), dash: true, shoot: true };
    if (isGood && target.mood === 'charging')
      return { ...NO_INTENT, ...toward(-dy * side, dx * side), shoot: true };
    return { ...NO_INTENT, ...(far(target) > 330 ? walk(target) : toward(dx, dy)), shoot: true };
  };

  let [x, y, since] = [start.x, start.y, 0];
  while (world.time < seconds && result.wonAt < 0) {
    let intent: Intent = { ...last, dash: false };
    if (world.top.down >= 0 || world.thrown >= 0 || world.phase !== 'play') intent = NO_INTENT;
    else if (world.time >= reactAt) {
      reactAt = world.time + (isGood ? 0.1 : 0.24) + chance() * (isGood ? 0.04 : 0.16);
      if (chance() < 0.05) side = -side;
      intent = last = decide();
    }
    game.tick(intent);
    since += TICK;
    if (Math.hypot(world.top.x - x, world.top.y - y) > 60) [x, y, since] = [world.top.x, world.top.y, 0];
    result.stuck = Math.max(result.stuck, since);
    for (const { type } of game.takeEvents()) {
      result.counts[type] = (result.counts[type] ?? 0) + 1;
      if (type === 'hurt') result.hurts++;
      if (type === 'topple') result.topples++;
      if (type === 'hollow') result.hollows.push(Math.round(world.time));
      if (type === 'boss-wake') result.woke = Math.round(world.time);
      if (type === 'boss-freed') result.wonAt = world.time;
    }
  }
  return result;
}
