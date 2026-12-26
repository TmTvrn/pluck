// What playing well earns. Every good thing puts points in a pot, and the combo multiplies it. Leave off for a moment
// and the pot is paid out; take a blow first and it is gone. Winning a hollow or wounding the Still pays at once.
// It listens to what happened and changes nothing in play, except that daring things keep the combo going too.
import type { EventType, GameEvent, Land, Score, Way, World } from '../model/index.ts';
import { HOLLOWS } from '../model/index.ts';
import { dropTrails } from './drops.ts';
import { HERE } from './country.ts';
import { addToChain, isTheirs, tell } from './shared.ts';
import { MOVE, SCORE } from './tuning.ts';

export const makeScore = (): Score => ({
  points: 0,
  owed: 0,
  pot: 0,
  drive: 0,
  times: 1,
  best: 1,
  time: 0,
  falls: 0,
  coin: 0,
  coins: 0,
  coinIn: 0,
});

/** What a combo driven this far multiplies by. */
export const timesFor = (drive: number): number => 1 + SCORE.steps.filter((step) => drive >= step).length;

/** Good things that are no hit, but keep the combo alive all the same. */
const KEEPS: readonly EventType[] = ['near', 'drop', 'drops-all', 'ram'];

/** Points an event puts in the pot, and how far it drives the combo. */
export function worth({ type, size, n = 0 }: GameEvent): readonly [number, number] {
  if (type === 'catch' && size === 1) return SCORE.brave as [number, number];
  // Out of the air onto somebody.
  if (type === 'land') return n ? (SCORE.pounce as [number, number]) : [0, 0];
  return SCORE.worth[type] ?? [0, 0];
}

/** `from` is where this tick's events begin. */
export function updateScore(world: World, from: number, dt: number): void {
  const { score } = world;
  if (world.phase === 'won') {
    score.points += score.owed;
    score.owed = 0;
    return;
  }
  if (world.boss.mood !== 'freed') score.time += dt;
  for (const event of world.events.slice(from)) {
    const [points, drive] = worth(event);
    score.pot += points;
    score.drive += drive;
    score.times = timesFor(score.drive);
    score.best = Math.max(score.best, score.times);
    if (KEEPS.includes(event.type)) addToChain(world);
    if (event.type === 'hurt') spill(world, event, 0);
    else if (event.type === 'topple') {
      score.falls++;
      spill(world, event, Math.round(((score.points + score.owed) * SCORE.fall) / 10) * 10);
    } else if (event.type === 'hollow') pay(world, event, SCORE.hollow);
    else if (event.type === 'boss-wound') pay(world, event, SCORE.wounds[event.n! - 1]!);
    else if (event.type === 'boss-freed') pay(world, event, SCORE.wounds.at(-1)!);
  }
  if (world.chain === 0) {
    if (score.pot > 0) pay(world, world.top, 0);
    score.drive = 0;
    score.times = 1;
  }
  count(world, dt);
}

/** The pot, times the combo, is yours. A prize on top makes it a jackpot. */
function pay(world: World, { x, y }: { x: number; y: number }, prize: number): void {
  const { score } = world;
  const paid = (score.pot + prize) * score.times;
  score.pot = 0;
  score.owed += paid;
  // Small sums drop in with a coin or two, large ones make a run of them.
  score.coin = Math.max(100, Math.ceil(score.owed / SCORE.coins / 10) * 10);
  score.coins = 0;
  score.coinIn = 0;
  tell(world, prize ? 'jackpot' : 'payout', x, y, { n: paid });
}

function spill(world: World, { x, y }: GameEvent, fine: number): void {
  const { score } = world;
  const lost = score.pot * score.times + fine;
  score.pot = score.drive = 0;
  score.times = 1;
  world.chain = 0;
  const fromPoints = Math.min(fine, score.points);
  score.points -= fromPoints;
  score.owed -= fine - fromPoints;
  if (lost > 0) tell(world, 'spill', x, y, { n: lost });
}

function count(world: World, dt: number): void {
  const { score, top } = world;
  score.coinIn -= dt;
  if (score.owed <= 0 || score.coinIn > 0) return;
  const coin = Math.min(score.owed, score.coin);
  score.points += coin;
  score.owed -= coin;
  score.coinIn = SCORE.coinEvery;
  tell(world, 'coin', top.x, top.y, { n: ++score.coins });
}

/** Something that could have hurt you is going away again, and it was close. */
export function findNearMisses(world: World): void {
  const { top, shots, foes, phase } = world;
  if (phase === 'won') return;
  for (const foe of foes) if (foe.mood !== 'charging') foe.isDodged = false;
  if (top.down >= 0 || world.thrown >= 0 || (top.safe > 0 && top.dashing <= 0)) return;
  const passes = (it: { x: number; y: number; vx: number; vy: number; r: number }): boolean => {
    const [dx, dy] = [it.x - top.x, it.y - top.y];
    if (Math.hypot(dx, dy) > it.r + MOVE.r + SCORE.near) return false;
    return dx * (it.vx - top.vx) + dy * (it.vy - top.vy) > 0;
  };
  for (const it of [...shots.filter(isTheirs), ...foes.filter(({ mood }) => mood === 'charging')]) {
    if (it.isDodged || !passes(it)) continue;
    it.isDodged = true;
    tell(world, 'near', it.x, it.y);
  }
}

export interface Tally {
  time: number;
  blades: number;
  trails: number;
  hollows: number;
  best: number;
  /** Points for the time, the blades, the trails and the hollows, in that order. */
  bonus: readonly [number, number, number, number];
  total: number;
  /** Where there are rounds: how far you came. */
  round?: number;
}

/** What it all comes to at the end. */
export function tally(world: World): Tally {
  const { score, top, drops, clearedAt } = world;
  const verdict = HERE.verdict?.(world);
  if (verdict) {
    const { time, best, points, owed } = score;
    const none = [0, 0, 0, 0] as const;
    const { round } = verdict;
    return { time, blades: 0, trails: 0, hollows: 0, best, bonus: none, total: points + owed, round };
  }
  const seen = new Set(drops.map(({ trail }) => trail));
  for (const { trail, takenAt } of drops) if (takenAt < 0) seen.delete(trail);
  const blades = top.blades.filter(Boolean).length;
  const hollows = clearedAt.filter((at) => at >= 0).length;
  const bonus = [
    Math.max(0, Math.round((SCORE.par - score.time) / 2) * 2 * SCORE.second),
    blades * SCORE.blade,
    seen.size * SCORE.trail,
    HOLLOWS.length && hollows === HOLLOWS.length ? SCORE.allHollows : 0,
  ] as const;
  const total = bonus.reduce((sum, each) => sum + each, score.points + score.owed);
  return { time: score.time, blades, trails: seen.size, hollows, best: score.best, bonus, total };
}
/** Trails there are, with the lap of honour in each hollow. */
export const allTrails = (): number => dropTrails() + HOLLOWS.length;

/** How much of the usual points a medal asks for: a creature by itself cannot pay as much as a whole land. */
export const medalShare = ({ medals, hollows }: Land, way: Way): number =>
  way === 'creature' ? SCORE.alone : (medals ?? (hollows.length ? 1 : SCORE.alone));

/** Which medal, counted from 0. */
export const rankFor = (total: number, share = 1): number =>
  SCORE.ranks.filter(([, asks]) => total >= asks * share).length - 1;
/** The same for rounds: one more for every turn of the whole Carousel. */
export const rankForRound = (round: number, per = 7): number =>
  Math.min(SCORE.ranks.length - 1, Math.floor(round / per));
