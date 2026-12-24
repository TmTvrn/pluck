// A simple player: it walks the land, circles the boss, catches what it can and gets out of the way.
import type { Intent, World } from '../../../src/white/model/index.ts';
import { NO_INTENT } from '../../../src/white/model/index.ts';
import { Game, TICK, hasClearLine } from '../../../src/white/sim/index.ts';

const WAY = [
  [200, 1840],
  [620, 1420],
  [760, 1050],
  [420, 990],
  [80, 700],
] as const;

/** Real hands press one of eight directions. */
function toward(x: number, y: number): Pick<Intent, 'x' | 'y'> {
  const eighth = Math.round(Math.atan2(y, x) / (Math.PI / 4)) * (Math.PI / 4);
  return { x: Math.cos(eighth), y: Math.sin(eighth) };
}

export class Bot {
  private leg = 0;
  private heldFor = 0;

  play(world: World): Intent {
    const { top, boss } = world;
    if (top.down >= 0 || world.phase !== 'play') return NO_INTENT;
    if (top.rest === 0 && this.leg > 1) this.leg = 0;
    const next = WAY[this.leg];
    if (next && Math.hypot(top.x, top.y) > 780) {
      if (Math.hypot(next[0] - top.x, next[1] - top.y) < 90) this.leg++;
      return { ...NO_INTENT, ...toward(next[0] - top.x, next[1] - top.y), shoot: true };
    }
    return this.fight(world, boss);
  }

  private fight(world: World, boss: World['boss']): Intent {
    const { top } = world;
    const away = Math.hypot(top.x, top.y) || 1;
    const isBlast = boss.act === 'blast' && (boss.mood === 'warning' || boss.mood === 'blasting');
    const threat = world.shots.some(
      (shot) =>
        (shot.kind === 'pellet' || shot.kind === 'mote') && Math.hypot(shot.x - top.x, shot.y - top.y) < 190,
    );
    this.heldFor = threat || (top.held > 0 && this.heldFor < 0.4) ? this.heldFor + TICK : 0;
    const hold = threat || (top.held > 0 && this.heldFor > 0 && this.heldFor < 0.4);
    const out = (500 - away) / 60;
    const way = isBlast ? 1.4 : 1;
    const go = toward(
      (-top.y / away) * way + (top.x / away) * out,
      (top.x / away) * way + (top.y / away) * out,
    );
    const dash = isBlast && boss.since > 0.65 && hasClearLine(world, top);
    return { ...go, shoot: true, hold, dash };
  }
}

/** Plays until it is won or the time runs out. */
export function playThrough(
  seconds: number,
  seed = 7,
): { game: Game; hurts: number; topples: number; wonAt: number } {
  const game = new Game(seed);
  const bot = new Bot();
  let hurts = 0;
  let topples = 0;
  let wonAt = -1;
  game.start();
  while (game.world.time < seconds && wonAt < 0) {
    game.tick(bot.play(game.world));
    for (const event of game.takeEvents()) {
      if (event.type === 'hurt') hurts++;
      if (event.type === 'topple') topples++;
      if (event.type === 'won') wonAt = game.world.time;
    }
  }
  return { game, hurts, topples, wonAt };
}
