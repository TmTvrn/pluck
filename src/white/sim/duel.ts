// The duel. In a side room of every land lies a dish. Send its thieves away and a rival top drops in from the sky. Neither
// of you can be hurt there: you clash, whoever is hit flies, and every hit makes you looser, so that the next one sends you
// farther. Over the rim you are out. Dodge its dash and it teeters on the very edge.
import { TAU, clamp, shortestTurn } from '../../math/index.ts';
import type { Vec } from '../../math/index.ts';
import type { Dish, DishFloor, Intent, RivalName, World } from '../model/index.ts';
import { PLACE } from '../model/index.ts';
import { raiseGifts } from './gifts.ts';
import { splash } from './paint.ts';
import { chance, tell } from './shared.ts';
import { carveDash, steer } from './top.ts';
import { CHARM, MOVE } from './tuning.ts';

/** What makes each of them somebody. */
export interface Rival {
  name: string;
  /** What a hit moves it, less the heavier it is. */
  weight: number;
  /** How fast it goes round, and how fast it comes at you. */
  walks: number;
  dash: number;
  /** Seconds you have to see it coming, seconds between two attacks, and how many dashes make one. */
  warn: number;
  gap: number;
  dashes: number;
  /** Seconds it totters afterwards. */
  spent: number;
  trick?: 'leaps' | 'pulls' | 'slides';
}
export const RIVALS: Readonly<Record<RivalName, Rival>> = {
  pip: { name: 'Pip', weight: 0.95, walks: 210, dash: 760, warn: 0.62, gap: 1.2, dashes: 1, spent: 1.1 },
  // Up it goes, and where it comes down you had better not be.
  posy: {
    name: 'Posy',
    weight: 0.95,
    walks: 200,
    dash: 620,
    warn: 0.5,
    gap: 1.1,
    dashes: 1,
    spent: 1.05,
    trick: 'leaps',
  },
  // It reels you in first.
  twill: {
    name: 'Twill',
    weight: 1.05,
    walks: 230,
    dash: 800,
    warn: 0.8,
    gap: 1.1,
    dashes: 1,
    spent: 1,
    trick: 'pulls',
  },
  // Slow, heavy, and it takes its time to get its breath back.
  clank: { name: 'Clank', weight: 1.4, walks: 150, dash: 820, warn: 0.75, gap: 1, dashes: 1, spent: 1.45 },
  // On its floor everybody slides.
  drip: {
    name: 'Drip',
    weight: 1,
    walks: 330,
    dash: 820,
    warn: 0.5,
    gap: 0.95,
    dashes: 1,
    spent: 0.95,
    trick: 'slides',
  },
  // Tick, tock, tick.
  tick: { name: 'Tick', weight: 1.1, walks: 240, dash: 780, warn: 0.42, gap: 1.05, dashes: 3, spent: 1.35 },
};

export const DUEL = {
  r: 39,
  /** You are in its room this far beyond the rim, and nobody else may be. */
  room: 130,
  falls: 0.7,
  bows: 1.15,
  /** The kerb: only somebody who flies this fast goes over it. Lean on it this long and it lets you go. */
  kerb: 14,
  flies: 230,
  leans: 0.9,
  /** Speed of a blow: from nothing, for every bit of speed it was struck with, and for being loose. */
  push: 120,
  share: 0.32,
  /** The same for you. It means it. */
  takes: 0.5,
  loose: 1.25,
  /** How much looser a blow makes you, at full dash. */
  loosens: 0.24,
  yours: 0.36,
  /** The same for two of you. */
  two: 0.4,
  mostLoose: 1.6,
  /** A dash of yours hits harder than mere rolling, and a ram far harder. Struck while it totters it flies farther. */
  dash: 1.25,
  ram: 1.9,
  open: 1.45,
  /** While it takes aim it stands firm: it hardly moves, and you do. */
  firm: 0.45,
  firmBack: 260,
  /** Flying slows down at this rate. */
  drag: 2.6,
  slides: 1.8,
  /** A bolt moves it a little. */
  bolt: 24,
  /** Falls it has. Every time it is crosser. */
  lives: 3,
  /** How fast a turning plate turns, and how a melting one shrinks: after how long, for how long, and down to what. */
  spins: 0.75,
  melts: { after: 7, over: 22, to: 0.6 },
  ice: 1.05,
  leap: 0.62,
  leapHits: 118,
  back: 0.8,
  gift: 9,
  points: 2500,
} as const;

export type Bout =
  | 'empty' // nobody there yet
  | 'drops' // here it comes
  | 'waits' // for you to roll in
  | 'bows' // each to a side
  | 'fights'
  | 'out' // it flew over the rim, and hops back in
  | 'gloats' // you did
  | 'over';
export type Doing = 'circles' | 'aims' | 'dashes' | 'leaps' | 'spent';

/** Somebody else's hands on the other top. */
export interface Second {
  intent: Intent;
  dashing: number;
  dashRest: number;
}

export interface Duel {
  dish: Dish;
  who: RivalName;
  rival: Rival;
  /** Whether the plate lies still, turns, is of ice, or melts away from outside. */
  floor: DishFloor;
  /** How far out the rim is now, how far the plate has turned, and how long this bout has gone on. */
  r: number;
  spun: number;
  fought: number;
  /** How much quicker than usual it is about everything. 1 is as usual, less is quicker. */
  haste: number;
  /** How often it has been beaten before: that many more dashes at a time, and they hurt more. */
  rage: number;
  /** Part of something larger, which says what comes after: no charms, and nothing is put right. */
  isBout: boolean;
  second?: Second;
  mood: Bout;
  since: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Off the ground. */
  lift: number;
  does: Doing;
  doing: number;
  angle: number;
  turn: number;
  /** Where it leaps to or hops from. */
  from: Vec;
  to: Vec;
  /** Dashes left in this attack. */
  dashes: number;
  lives: number;
  /** 0 and up: how far a blow sends it, and you. */
  loose: number;
  yours: number;
  /** What blows have given you both, on top of your own rolling. */
  fling: { its: Vec; mine: Vec };
  /** Seconds before you can clash again. */
  rest: number;
  leaning: number;
  /** You were outside since the last bout, or it has just come. */
  isReady: boolean;
  /** The room has been quiet this long. */
  quiet: number;
}

const all = new WeakMap<World, Duel>();

export function duelOf(world: World): Duel | undefined {
  const { dish } = PLACE;
  if (!dish || world.way === 'creature') return undefined;
  let duel = all.get(world);
  if (!duel) {
    const { x, y } = dish;
    const nowhere = (): Vec => ({ x: 0, y: 0 });
    duel = {
      dish,
      who: dish.rival,
      rival: RIVALS[dish.rival],
      floor: 'still',
      r: dish.r,
      spun: 0,
      fought: 0,
      haste: 1,
      rage: 0,
      isBout: false,
      mood: 'empty',
      since: 0,
      x,
      y,
      vx: 0,
      vy: 0,
      lift: 0,
      does: 'circles',
      doing: 0,
      angle: 0,
      turn: 0,
      from: { x, y },
      to: { x, y },
      dashes: 0,
      lives: DUEL.lives,
      loose: 0,
      yours: 0,
      fling: { its: nowhere(), mine: nowhere() },
      rest: 0,
      leaning: 0,
      isReady: false,
      quiet: 0,
    };
    all.set(world, duel);
  }
  return duel;
}

/** It was beaten before: the dish is yours. */
export function settle(world: World): void {
  const duel = duelOf(world);
  if (duel) Object.assign(duel, { mood: 'over', since: 99, lives: 0 });
}

/** Somebody new for the same dish. It drops in at once. */
export function challenge(
  world: World,
  who: RivalName,
  { floor = 'still', haste = 1, rage = 0 }: { floor?: DishFloor; haste?: number; rage?: number } = {},
): void {
  const duel = duelOf(world)!;
  const { dish } = duel;
  Object.assign(duel, {
    who,
    rival: RIVALS[who],
    floor,
    haste,
    rage,
    isBout: true,
    lives: DUEL.lives,
    x: dish.x,
    y: dish.y,
    vx: 0,
    vy: 0,
    r: dish.r,
    fought: 0,
    loose: 0,
    yours: 0,
    isReady: false,
  });
  duel.fling.its = { x: 0, y: 0 };
  start(duel, 'circles');
  go(duel, 'drops');
  tell(world, 'duel-drop', dish.x, dish.y, { size: dish.r });
}

const isThere = ({ mood }: Duel): boolean => mood === 'waits' || mood === 'bows' || mood === 'fights';

/** What your bolts may find by themselves. */
export const duelTarget = (world: World): Vec | undefined => {
  const duel = duelOf(world);
  return duel?.mood === 'fights' ? duel : undefined;
};

function go(duel: Duel, mood: Bout): void {
  duel.mood = mood;
  duel.since = 0;
}
function start(duel: Duel, does: Doing): void {
  duel.does = does;
  duel.doing = 0;
}

export function updateDuel(world: World, intent: Intent, dt: number): void {
  const duel = duelOf(world);
  if (!duel) return;
  const { top } = world;
  const { dish, fling } = duel;
  duel.since += dt;
  duel.doing += dt;
  duel.rest = Math.max(0, duel.rest - dt);
  if (duel.second) {
    const { dashing, dashRest } = duel.second;
    Object.assign(duel.second, {
      dashing: Math.max(0, dashing - dt),
      dashRest: Math.max(0, dashRest - dt),
    });
  }
  duel.turn -= (duel.does === 'spent' ? 9 : duel.does === 'aims' ? 34 : 22) * dt;
  const mine = { x: top.x - dish.x, y: top.y - dish.y };
  const far = Math.hypot(mine.x, mine.y);
  const isUp = top.down < 0 && top.lift <= 0;
  if (duel.mood !== 'over' && duel.mood !== 'empty') {
    // What is left of a blow carries you both on.
    fly(top, fling.mine, duel, dt);
    fly(duel, fling.its, duel, dt);
  }
  if (duel.mood === 'over') return;
  shape(world, duel, dt);
  if (duel.mood === 'empty') {
    const isMine = isUp && far < dish.r + DUEL.room;
    const isFull = world.foes.some(
      ({ x, y }) => Math.hypot(x - dish.x, y - dish.y) < dish.r + DUEL.room + 30,
    );
    duel.quiet = isMine && !isFull ? duel.quiet + dt : 0;
    if (duel.quiet < 0.7) return;
    go(duel, 'drops');
    tell(world, 'duel-drop', dish.x, dish.y, { size: dish.r });
    return;
  }
  // A melted plate is smaller than its dish.
  if (far > duel.r + 10) duel.isReady = true;
  if (duel.mood === 'drops') return drop(world, duel, mine, far);
  if (!isUp && isThere(duel)) return go(duel, 'waits');
  if (duel.mood === 'waits') {
    duel.angle = Math.atan2(top.y - duel.y, top.x - duel.x);
    walk(duel, dish, 120, dt);
    if (duel.isReady && far < duel.r - 30) meet(world, duel);
  } else if (duel.mood === 'bows') {
    // Over there, across from you.
    walk(duel, duel.to, 420, dt);
    duel.angle = Math.atan2(top.y - duel.y, top.x - duel.x);
    if (far > dish.r + 40) return go(duel, 'waits');
    if (duel.since < DUEL.bows) return;
    go(duel, 'fights');
    start(duel, 'circles');
    tell(world, 'duel-go', duel.x, duel.y);
  } else if (duel.mood === 'fights') fight(world, duel, intent, dt);
  else if (duel.mood === 'out') hopBack(world, duel);
  else if (duel.mood === 'gloats') {
    walk(duel, dish, 160, dt);
    if (duel.since > 1.5) go(duel, 'waits');
  }
}

/** What the plate does by itself. */
function shape(world: World, duel: Duel, dt: number): void {
  const { dish, floor } = duel;
  const isOn = duel.mood === 'fights';
  duel.fought = isOn ? duel.fought + dt : 0;
  if (floor === 'melts') {
    const { after, over, to } = DUEL.melts;
    const wants = dish.r * (1 - (1 - to) * clamp((duel.fought - after) / over, 0, 1));
    duel.r += clamp(wants - duel.r, -40 * dt, 260 * dt);
  }
  if (floor !== 'turns') return;
  const by = DUEL.spins * dt * (isOn ? 1 : 0.4);
  duel.spun += by;
  if (!isOn) return;
  // Whoever stands on it goes round with it.
  const carry = (it: Vec): void => {
    const [x, y] = [it.x - dish.x, it.y - dish.y];
    if (Math.hypot(x, y) > duel.r) return;
    it.x = dish.x + x * Math.cos(by) - y * Math.sin(by);
    it.y = dish.y + x * Math.sin(by) + y * Math.cos(by);
  };
  carry(world.top);
  if (duel.lift <= 0) carry(duel);
}

function drop(world: World, duel: Duel, mine: Vec, far: number): void {
  const { dish } = duel;
  const left = 1 - duel.since / DUEL.falls;
  duel.lift = Math.max(0, left) ** 1.2 * 900;
  if (left > 0) return;
  duel.lift = 0;
  tell(world, 'duel-land', dish.x, dish.y, { size: dish.r });
  splash(world, dish.x, dish.y, dish.r * 0.7);
  // Were you standing there? Make room.
  if (far < dish.r) {
    const away = far || 1;
    const force = 480 * (1 - far / dish.r);
    duel.fling.mine = { x: (mine.x / away) * force, y: (far ? mine.y / away : 1) * force };
  }
  duel.isReady = true;
  go(duel, 'waits');
}

function meet(world: World, duel: Duel): void {
  go(duel, 'bows');
  duel.isReady = false;
  duel.loose = duel.yours = duel.leaning = 0;
  duel.fling.its = { x: 0, y: 0 };
  const { dish } = duel;
  const [x, y] = [world.top.x - dish.x, world.top.y - dish.y];
  const far = Math.hypot(x, y);
  const at = far > 20 ? Math.atan2(-y, -x) : -Math.PI / 2;
  duel.to = { x: dish.x + Math.cos(at) * 135, y: dish.y + Math.sin(at) * 135 };
  tell(world, 'duel-ready', duel.x, duel.y, { n: duel.lives });
}

/** Moves by what a blow gave, and less and less. */
function fly(body: Vec, fling: Vec, { rival, floor }: Duel, dt: number): void {
  body.x += fling.x * dt;
  body.y += fling.y * dt;
  const left = Math.exp(
    -(floor === 'ice' ? DUEL.ice : rival.trick === 'slides' ? DUEL.slides : DUEL.drag) * dt,
  );
  fling.x *= left;
  fling.y *= left;
}

function walk(duel: Duel, to: Vec, speed: number, dt: number): void {
  const [dx, dy] = [to.x - duel.x, to.y - duel.y];
  const away = Math.hypot(dx, dy) || 1;
  const fast = Math.min(speed, away * 6);
  const share = 1 - Math.exp(-7 * dt);
  duel.vx += ((dx / away) * fast - duel.vx) * share;
  duel.vy += ((dy / away) * fast - duel.vy) * share;
  duel.x += duel.vx * dt;
  duel.y += duel.vy * dt;
}

function fight(world: World, duel: Duel, intent: Intent, dt: number): void {
  const { top } = world;
  const { dish, fling } = duel;
  if (duel.second) drive(duel, duel.second, dt);
  else act(world, duel, dt);
  struckByBolts(world, duel);
  if (duel.lift <= 0) clash(world, duel);
  // Loose, you wobble. It shows in your spin.
  top.spin = Math.min(top.spin, 1 - 0.5 * clamp(duel.yours / DUEL.mostLoose, 0, 1));
  top.safe = Math.max(top.safe, 0.05);
  // The rim. It keeps whoever is only rolling.
  const isOut = overRim(top, fling.mine, duel, top);
  if (isOut === 'kept') {
    const [x, y] = [top.x - dish.x, top.y - dish.y];
    const leans = (intent.x * x + intent.y * y) / (Math.hypot(x, y) || 1);
    duel.leaning = leans > 0.8 ? duel.leaning + dt : 0;
    if (duel.leaning > DUEL.leans) {
      // You would rather not. No hard feelings.
      top.x += (x / duel.r) * 60;
      top.y += (y / duel.r) * 60;
      go(duel, 'waits');
    }
  } else if (isOut === 'over') {
    tell(world, 'duel-lost', top.x, top.y, { angle: Math.atan2(top.y - dish.y, top.x - dish.x) });
    duel.vx = duel.vy = 0;
    duel.isReady = true;
    go(duel, 'gloats');
    return;
  } else duel.leaning = 0;
  if (duel.lift > 0 || overRim(duel, fling.its, duel, duel) !== 'over') return;
  duel.lives--;
  const angle = Math.atan2(duel.y - dish.y, duel.x - dish.x);
  tell(world, 'duel-out', duel.x, duel.y, { n: duel.lives, angle });
  duel.from = { x: duel.x, y: duel.y };
  if (duel.lives > 0) return go(duel, 'out');
  win(world, duel);
}

/** Whether somebody is over the rim, or was held back by it. */
function overRim(
  body: Vec,
  fling: Vec,
  { dish, r }: Duel,
  speed: { vx: number; vy: number },
): 'in' | 'kept' | 'over' {
  const [x, y] = [body.x - dish.x, body.y - dish.y];
  const far = Math.hypot(x, y) || 1;
  if (far < r - DUEL.kerb) return 'in';
  const out = (fling.x * x + fling.y * y) / far;
  if (out > DUEL.flies) return far > r + 16 ? 'over' : 'in';
  const back = (r - DUEL.kerb) / far;
  body.x = dish.x + x * back;
  body.y = dish.y + y * back;
  const into = (speed.vx * x + speed.vy * y) / far;
  if (into > 0) {
    speed.vx -= (x / far) * into;
    speed.vy -= (y / far) * into;
  }
  if (out > 0) {
    fling.x -= (x / far) * out;
    fling.y -= (y / far) * out;
  }
  return 'kept';
}

/** It goes the way you do. */
function drive(duel: Duel, second: Second, dt: number): void {
  const { intent } = second;
  const length = Math.hypot(intent.x, intent.y);
  const isPushing = length > 0.15;
  const push = isPushing ? { x: intent.x / length, y: intent.y / length } : { x: 0, y: 0 };
  if (isPushing) duel.angle += shortestTurn(duel.angle, Math.atan2(push.y, push.x)) * Math.min(1, 14 * dt);
  if (intent.dash && second.dashRest <= 0) {
    const way = isPushing ? push : { x: Math.cos(duel.angle), y: Math.sin(duel.angle) };
    duel.vx = way.x * MOVE.dash;
    duel.vy = way.y * MOVE.dash;
    [second.dashing, second.dashRest] = [MOVE.dashTime, MOVE.dashRest];
    start(duel, 'dashes');
  } else if (second.dashing > 0) {
    if (isPushing) carveDash(duel, push, dt);
  } else {
    if (duel.does !== 'circles') start(duel, 'circles');
    if (isPushing) steer(duel, push, dt);
    else {
      const left = Math.max(0, 1 - (MOVE.stop * dt) / (Math.hypot(duel.vx, duel.vy) || 1));
      duel.vx *= left;
      duel.vy *= left;
    }
  }
  duel.x += duel.vx * dt;
  duel.y += duel.vy * dt;
}

function act(world: World, duel: Duel, dt: number): void {
  const { top } = world;
  const { dish, rival, fling } = duel;
  const [dx, dy] = [top.x - duel.x, top.y - duel.y];
  const at = Math.atan2(dy, dx);
  const away = Math.hypot(dx, dy) || 1;
  // Every time it comes back it is crosser.
  const cross = duel.haste * (1 - 0.14 * (DUEL.lives - duel.lives));
  switch (duel.does) {
    case 'circles': {
      duel.angle = at;
      const round = Math.atan2(duel.y - dish.y, duel.x - dish.x) + 0.6;
      const wide = duel.r * 0.5;
      walk(
        duel,
        { x: dish.x + Math.cos(round) * wide, y: dish.y + Math.sin(round) * wide },
        rival.walks / cross,
        dt,
      );
      if (duel.doing < rival.gap * cross || Math.hypot(fling.its.x, fling.its.y) > 160) return;
      duel.dashes = dashesOf(duel);
      aim(world, duel);
      return;
    }
    case 'aims': {
      const lasts = rival.warn * cross * (duel.dashes < dashesOf(duel) ? 0.62 : 1);
      // For the last moment it no longer follows you: that is when to step aside.
      if (duel.doing < lasts - 0.16) duel.angle += clamp(shortestTurn(duel.angle, at), -9 * dt, 9 * dt);
      walk(duel, { x: duel.x - Math.cos(duel.angle) * 30, y: duel.y - Math.sin(duel.angle) * 30 }, 90, dt);
      if (rival.trick === 'pulls' && away > 90) {
        fling.mine.x -= (dx / away) * 620 * dt;
        fling.mine.y -= (dy / away) * 620 * dt;
      }
      if (duel.doing < lasts) return;
      duel.dashes--;
      if (rival.trick === 'leaps') {
        duel.from = { x: duel.x, y: duel.y };
        const far = Math.hypot(top.x - dish.x, top.y - dish.y) || 1;
        const in_ = Math.min(1, (duel.r - 40) / far);
        duel.to = { x: dish.x + (top.x - dish.x) * in_, y: dish.y + (top.y - dish.y) * in_ };
        start(duel, 'leaps');
        tell(world, 'doll-leap', duel.x, duel.y);
        return;
      }
      duel.vx = Math.cos(duel.angle) * rival.dash;
      duel.vy = Math.sin(duel.angle) * rival.dash;
      start(duel, 'dashes');
      tell(world, 'dash', duel.x, duel.y, { angle: duel.angle, n: 1 });
      return;
    }
    case 'dashes': {
      duel.x += duel.vx * dt;
      duel.y += duel.vy * dt;
      const [x, y] = [duel.x - dish.x, duel.y - dish.y];
      const far = Math.hypot(x, y);
      const isEdge = far > duel.r * 0.86 && duel.vx * x + duel.vy * y > 0;
      if (duel.doing < 0.46 && !isEdge) return;
      // It just about stops, on the very edge.
      duel.vx *= 0.12;
      duel.vy *= 0.12;
      if (duel.dashes > 0) aim(world, duel);
      else spend(world, duel);
      return;
    }
    case 'leaps': {
      const share = Math.min(1, duel.doing / DUEL.leap);
      duel.x = duel.from.x + (duel.to.x - duel.from.x) * share;
      duel.y = duel.from.y + (duel.to.y - duel.from.y) * share;
      duel.lift = 4 * share * (1 - share) * 170;
      if (share < 1) return;
      duel.lift = duel.vx = duel.vy = 0;
      tell(world, 'slam', duel.x, duel.y, { size: 0.5 });
      if (away < DUEL.leapHits) {
        const force = 520 * (1 + 0.6 * duel.yours) * (1 - (0.4 * away) / DUEL.leapHits);
        const [nx, ny] = away > 4 ? [dx / away, dy / away] : [1, 0];
        fling.mine = { x: nx * force, y: ny * force };
        duel.yours = Math.min(DUEL.mostLoose, duel.yours + 0.26);
      }
      if (duel.dashes > 0) aim(world, duel);
      else spend(world, duel);
      return;
    }
    default: {
      const left = Math.exp(-5 * dt);
      duel.vx *= left;
      duel.vy *= left;
      duel.x += duel.vx * dt;
      duel.y += duel.vy * dt;
      if (duel.doing > rival.spent * duel.haste) start(duel, 'circles');
    }
  }
}

const dashesOf = ({ rival, rage }: Duel): number => rival.dashes + Math.min(3, rage);

function aim(world: World, duel: Duel): void {
  const { top } = world;
  duel.angle = Math.atan2(top.y - duel.y, top.x - duel.x);
  start(duel, 'aims');
  tell(world, 'foe-warn', duel.x, duel.y, { angle: duel.angle });
}
function spend(world: World, duel: Duel): void {
  start(duel, 'spent');
  tell(world, 'duel-spent', duel.x, duel.y);
}

function struckByBolts(world: World, duel: Duel): void {
  world.shots = world.shots.filter((shot) => {
    if (shot.kind !== 'bolt' && shot.kind !== 'thrown' && shot.kind !== 'chip') return true;
    if (Math.hypot(shot.x - duel.x, shot.y - duel.y) > DUEL.r + shot.r + 6) return true;
    const speed = Math.hypot(shot.vx, shot.vy) || 1;
    const force = (DUEL.bolt * (shot.kind === 'thrown' ? 3 : 1)) / duel.rival.weight;
    duel.fling.its.x += (shot.vx / speed) * force;
    duel.fling.its.y += (shot.vy / speed) * force;
    tell(world, 'foe-block', shot.x, shot.y, { angle: Math.atan2(-shot.vy, -shot.vx) });
    return false;
  });
}

/** Whoever brings more speed into it sends the other farther. */
function clash(world: World, duel: Duel): void {
  const { top } = world;
  const { fling, rival } = duel;
  const [dx, dy] = [duel.x - top.x, duel.y - top.y];
  const away = Math.hypot(dx, dy) || 1;
  const over = DUEL.r + MOVE.r + 8 - away;
  if (over <= 0) return;
  const [nx, ny] = [dx / away, dy / away];
  top.x -= nx * over * 0.5;
  top.y -= ny * over * 0.5;
  duel.x += nx * over * 0.5;
  duel.y += ny * over * 0.5;
  const into = top.vx * nx + top.vy * ny;
  const second = duel.second;
  const its = Math.max(0, -(duel.vx * nx + duel.vy * ny)) * (second && second.dashing > 0 ? DUEL.dash : 1);
  if (duel.rest > 0) return;
  duel.rest = 0.14;
  const isRam = top.ram > 0;
  const mine = Math.max(0, into) * (isRam ? DUEL.ram : top.dashing > 0 ? DUEL.dash : 1);
  const isOpen = duel.does === 'spent';
  const isFirm = duel.does === 'aims';
  // Head on, the faster one gets the better of it.
  const [hit, taken] = [Math.max(0, mine - its * 0.35), Math.max(0, its - mine * (second ? 0.35 : 0.4))];
  const send =
    ((DUEL.push + hit * DUEL.share) *
      (1 + DUEL.loose * duel.loose) *
      (isOpen ? DUEL.open : isFirm ? DUEL.firm : 1)) /
    (second ? 1 : rival.weight);
  // Between two of you everything is even.
  const gets = second
    ? (DUEL.push + taken * DUEL.share) * (1 + DUEL.loose * duel.yours)
    : (DUEL.push * 0.8 + taken * DUEL.takes * (1 + 0.2 * duel.rage) + (isFirm ? DUEL.firmBack : 0)) *
      (1 + DUEL.loose * 0.8 * duel.yours);
  fling.its = { x: nx * send, y: ny * send };
  fling.mine = { x: -nx * gets, y: -ny * gets };
  duel.loose = Math.min(DUEL.mostLoose, duel.loose + (hit / 900) * (second ? DUEL.two : DUEL.loosens));
  duel.yours = Math.min(
    DUEL.mostLoose,
    duel.yours + (taken / 900) * (second ? DUEL.two : DUEL.yours) + (isFirm ? 0.1 : 0),
  );
  // You both bounce off, and are free to go at once.
  if (second) {
    top.vx *= -0.22;
    top.vy *= -0.22;
  } else if (into > 0) {
    top.vx -= nx * into * 1.25;
    top.vy -= ny * into * 1.25;
  }
  top.dashing = top.ram = 0;
  duel.vx *= second ? -0.22 : -0.15;
  duel.vy *= second ? -0.22 : -0.15;
  if (second) second.dashing = 0;
  if (duel.does === 'dashes') {
    duel.dashes = 0;
    start(duel, 'circles');
  }
  const force = clamp((hit + taken) / 900, 0.25, 1);
  tell(world, 'clash', (top.x + duel.x) / 2, (top.y + duel.y) / 2, {
    angle: Math.atan2(ny, nx),
    size: force,
  });
  if (hit > 300) tell(world, 'duel-hit', duel.x, duel.y, { angle: Math.atan2(ny, nx), size: force });
}

/** Over the rim it bounces once, and is back with a hop. */
function hopBack(world: World, duel: Duel): void {
  const { dish } = duel;
  if (duel.since < 0.7) return;
  if (duel.lift <= 0 && duel.since < 0.72) {
    duel.from = { x: duel.x, y: duel.y };
    duel.fling.its = { x: 0, y: 0 };
    tell(world, 'doll-leap', duel.x, duel.y);
  }
  const share = Math.min(1, (duel.since - 0.7) / DUEL.back);
  duel.x = duel.from.x + (dish.x - duel.from.x) * share;
  duel.y = duel.from.y + (dish.y - duel.from.y) * share;
  duel.lift = 4 * share * (1 - share) * 220 + 0.001;
  if (share < 1) return;
  duel.lift = duel.vx = duel.vy = 0;
  tell(world, 'duel-land', duel.x, duel.y, { size: 90 });
  duel.isReady = true;
  go(duel, 'waits');
}

function win(world: World, duel: Duel): void {
  const { dish } = duel;
  const { top } = world;
  go(duel, 'over');
  // It lies where it came down, on land.
  const at = Math.atan2(duel.y - dish.y, duel.x - dish.x) + (chance(world) - 0.5) * 0.02;
  duel.to = {
    x: dish.x + Math.cos(at % TAU) * (dish.r + 62),
    y: dish.y + Math.sin(at % TAU) * (dish.r + 62),
  };
  splash(world, dish.x, dish.y, dish.r + DUEL.room);
  if (duel.isBout) return tell(world, 'duel-won', dish.x, dish.y, { size: dish.r, angle: at });
  world.score.owed += DUEL.points;
  if (top.blades.includes(false)) {
    top.blades.fill(true);
    world.loose.length = 0;
    tell(world, 'blade-back', top.x, top.y, { n: top.blades.length });
  }
  top.spin = 1;
  tell(world, 'duel-won', dish.x, dish.y, { size: dish.r, angle: at });
  raiseGifts(world, DUEL.gift, { x: dish.x, y: dish.y - CHARM.aside * 0.2 });
}
