// A bot that stays and fights: it goes for the nearest thief of a hollow until the hollow is won. The good one sidesteps
// charges, catches, throws back and dashes at openings; the clumsy one reacts late and mostly runs at things and shoots.
import type { Foe, Intent, World } from '../../../src/engine/model/index.ts';
import { HOLLOWS, NO_INTENT } from '../../../src/engine/model/index.ts';
import type { Setup } from '../../../src/engine/sim/index.ts';
import { Game, HOLLOW, TICK } from '../../../src/engine/sim/index.ts';
import { WHITE } from '../../../src/lands/white/sim/index.ts';

export type Hands = 'good' | 'clumsy';

/** Where you come into each hollow: on foot into the first, off a spring into the others. */
const DOORS = [
  { x: 180, y: 8060 },
  { x: -49, y: 5430 },
  { x: 110, y: 3540 },
] as const;
const LIVELY = new Set(['clash', 'foe-warn', 'foe-spit', 'foe-hit', 'foe-burst', 'catch', 'throw', 'hurt']);

function toward(x: number, y: number): Pick<Intent, 'x' | 'y'> {
  const eighth = Math.round(Math.atan2(y, x) / (Math.PI / 4)) * (Math.PI / 4);
  return { x: Math.cos(eighth), y: Math.sin(eighth) };
}

export class Brawler {
  private readonly hands: Hands;
  private readonly which: number;
  private seed: number;
  private reactAt = 0;
  private side = 1;
  private last: Intent = NO_INTENT;

  constructor(hands: Hands, which: number, seed: number) {
    this.hands = hands;
    this.which = which;
    this.seed = seed * 7919 + 13;
  }

  private random(): number {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 2 ** 32;
  }

  play(world: World): Intent {
    if (world.top.down >= 0 || world.thrown >= 0) return NO_INTENT;
    if (world.time < this.reactAt) return { ...this.last, dash: false };
    const isGood = this.hands === 'good';
    this.reactAt = world.time + (isGood ? 0.1 : 0.24) + this.random() * (isGood ? 0.04 : 0.16);
    return (this.last = this.decide(world, isGood));
  }

  private decide(world: World, isGood: boolean): Intent {
    const { top, shots, foes } = world;
    const middle = HOLLOWS[this.which]!;
    const far = (p: { x: number; y: number }): number => Math.hypot(p.x - top.x, p.y - top.y);
    if (this.random() < 0.06) this.side = -this.side;

    const theirs = foes.filter(({ home }) => Math.hypot(home.x - middle.x, home.y - middle.y) < HOLLOW.r);
    let target: Foe | undefined;
    for (const foe of theirs) if (!target || far(foe) < far(target)) target = foe;
    if (!target) return { ...NO_INTENT, ...toward(middle.x - top.x, middle.y - top.y) };
    const [dx, dy] = [target.x - top.x, target.y - top.y];
    const away = Math.hypot(dx, dy);

    const isComing = shots.some(
      (shot) =>
        shot.kind === 'pellet' && far(shot) < (isGood ? 235 : 180) && this.random() < (isGood ? 1 : 0.45),
    );
    if (isComing) return { ...NO_INTENT, ...toward(dx, dy), hold: true };

    const charger = foes.find(
      (foe) => far(foe) < 380 && (foe.mood === 'charging' || (foe.mood === 'warning' && foe.kind !== 'pod')),
    );
    if (charger && isGood) {
      const at = Math.atan2(top.y - charger.y, top.x - charger.x) + this.side * 1.35;
      // Step aside, back toward the middle when the bank is near.
      return { ...NO_INTENT, ...toward(Math.cos(at), Math.sin(at)), shoot: true };
    }
    const isOpening = target.mood === 'dizzy' || (isGood && target.kind !== 'pod');
    if (away < (isGood ? 230 : 170) && isOpening && top.dashRest <= 0 && this.random() < (isGood ? 0.8 : 0.3))
      return { ...NO_INTENT, ...toward(dx, dy), dash: true, shoot: true };
    if (isGood && away < 150) return { ...NO_INTENT, ...toward(-dy * this.side - dx, dx * this.side - dy) };
    const lean = isGood && away < 420 ? 0.6 * this.side : 0;
    return { ...NO_INTENT, ...toward(dx - dy * lean, dy + dx * lean), shoot: true };
  }
}

export interface Brawl {
  seconds: number;
  hurts: number;
  topples: number;
  /** The longest time in which nothing happened. */
  lull: number;
  isWon: boolean;
  /** How often each charm did its thing. */
  acts: Record<string, number>;
}

export function brawl(which: number, hands: Hands, seed: number, most = 90, setup?: Setup): Brawl {
  const game = new Game(seed, WHITE, setup);
  game.start();
  const { world } = game;
  const door = DOORS[which]!;
  Object.assign(world.top, {
    x: door.x + (seed % 5) * 12 - 24,
    y: door.y,
    vy: -400,
    safe: 1,
    rest: 4 + which,
  });
  const bot = new Brawler(hands, which, seed);
  const result: Brawl = { seconds: 0, hurts: 0, topples: 0, lull: 0, isWon: false, acts: {} };
  let quiet = 0;
  while (result.seconds < most && !result.isWon) {
    game.tick(bot.play(world));
    result.seconds += TICK;
    quiet += TICK;
    for (const { type, charm } of game.takeEvents()) {
      if (charm) result.acts[charm] = (result.acts[charm] ?? 0) + 1;
      if (type === 'hurt') result.hurts++;
      if (type === 'topple') result.topples++;
      if (type === 'hollow') result.isWon = true;
      if (LIVELY.has(type)) quiet = 0;
    }
    result.lull = Math.max(result.lull, quiet);
  }
  return result;
}
