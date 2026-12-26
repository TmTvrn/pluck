// A bot that plays the whole land as it is meant to be played: it wins every hollow, rolls over one of the two charms,
// takes the spring, and only then goes for the Still. It has the hands of the two bots it is made of.
import type { Intent, World } from '../../../src/engine/model/index.ts';
import { HOLLOWS, NO_INTENT } from '../../../src/engine/model/index.ts';
import type { Setup } from '../../../src/engine/sim/index.ts';
import { Game, HOLLOW } from '../../../src/engine/sim/index.ts';
import { Bot } from './bot.ts';
import { Brawler } from './brawler.ts';
import { WHITE } from '../../../src/lands/white/sim/index.ts';

export class Pilgrim {
  private readonly bot: Bot;
  private readonly brawlers: Brawler[];
  private reactAt = 0;
  private last: Intent = NO_INTENT;

  constructor(isSkilled: boolean, seed: number) {
    this.bot = new Bot(isSkilled ? 'skilled' : 'newcomer');
    this.brawlers = HOLLOWS.map((_, i) => new Brawler(isSkilled ? 'good' : 'clumsy', i, seed + i));
  }

  play(world: World): Intent {
    const { top, gifts, clearedAt } = world;
    if (top.down >= 0 || world.thrown >= 0 || world.phase !== 'play') return NO_INTENT;
    const which = HOLLOWS.findIndex(({ x, y }) => Math.hypot(top.x - x, top.y - y) < HOLLOW.r);
    if (which < 0) return this.bot.play(world);
    if (clearedAt[which]! < 0) return this.brawlers[which]!.play(world);
    if (world.time < this.reactAt) return this.last;
    this.reactAt = world.time + 0.1;
    const offered = gifts.filter((gift) => gift.which === which && gift.taken < 0 && gift.sunk < 0);
    const gift = offered.find(({ isReady }) => isReady);
    // Waits beside the spring until they are there to be chosen from.
    if (offered.length && !gift) return (this.last = goTo(world, HOLLOWS[which]!, 150));
    return (this.last = goTo(world, gift ?? HOLLOWS[which]!));
  }
}

/** Eight directions, and eases off near the end so as not to swing round it for ever. */
function goTo({ top }: World, to: { x: number; y: number }, short = 0): Intent {
  const [dx, dy] = [to.x - top.x - top.vx * 0.12, to.y - top.y - top.vy * 0.12];
  if (Math.hypot(dx, dy) < Math.max(12, short)) return NO_INTENT;
  const eighth = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
  return { ...NO_INTENT, x: Math.cos(eighth), y: Math.sin(eighth) };
}

export interface Pilgrimage {
  game: Game;
  wonAt: number;
  hurts: number;
  topples: number;
  /** Seconds at which each hollow was won, and from there to the charm. */
  hollows: number[];
  waits: number[];
  acts: Record<string, number>;
}

export function pilgrimage(seed: number, isSkilled = true, setup?: Setup, most = 400): Pilgrimage {
  const game = new Game(seed, WHITE, setup);
  const bot = new Pilgrim(isSkilled, seed);
  const result: Pilgrimage = { game, wonAt: -1, hurts: 0, topples: 0, hollows: [], waits: [], acts: {} };
  game.start();
  while (game.world.time < most && result.wonAt < 0) {
    game.tick(bot.play(game.world));
    const { time } = game.world;
    for (const { type, charm } of game.takeEvents()) {
      if (type === 'hurt') result.hurts++;
      if (type === 'topple') result.topples++;
      if (type === 'hollow') result.hollows.push(time);
      if (type === 'charm') result.waits.push(time - result.hollows.at(-1)!);
      if (type === 'charm-act') result.acts[charm!] = (result.acts[charm!] ?? 0) + 1;
      if (type === 'won') result.wonAt = time;
    }
  }
  return result;
}
