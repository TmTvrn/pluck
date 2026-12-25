// Honest bots: a skilled player and a clumsy newcomer, both using 8-way hands and real reaction time.
import type { Intent, World } from '../../../src/white/model/index.ts';
import { NO_INTENT } from '../../../src/white/model/index.ts';
import { Game, TICK, hasClearLine } from '../../../src/white/sim/index.ts';

export type Skill = 'skilled' | 'newcomer';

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
  private readonly skill: Skill;
  private leg = 0;
  private heldFor = 0;
  private reactAt = 0;
  private dir = 1;
  private lastIntent: Intent = NO_INTENT;

  constructor(skill: Skill = 'skilled') {
    this.skill = skill;
  }

  play(world: World): Intent {
    const { top, boss } = world;
    if (top.down >= 0 || world.phase !== 'play') return NO_INTENT;
    // Honest reaction cadence: newcomer reacts every ~0.28s, skilled every ~0.10s.
    if (world.time < this.reactAt) return { ...this.lastIntent, dash: false };
    this.reactAt = world.time + (this.skill === 'newcomer' ? 0.28 : 0.1);
    if (top.rest === 0 && this.leg > 1) this.leg = 0;
    const next = WAY[this.leg];
    if (next && Math.hypot(top.x, top.y) > 780) {
      if (Math.hypot(next[0] - top.x, next[1] - top.y) < 90) this.leg++;
      this.lastIntent = { ...NO_INTENT, ...toward(next[0] - top.x, next[1] - top.y), shoot: true };
      return this.lastIntent;
    }
    this.lastIntent = this.fight(world, boss);
    return this.lastIntent;
  }

  private fight(world: World, boss: World['boss']): Intent {
    const { top } = world;
    const away = Math.hypot(top.x, top.y) || 1;
    const isSkilled = this.skill === 'skilled';
    const isBlast = boss.act === 'blast' && (boss.mood === 'warning' || boss.mood === 'blasting');

    // Skilled bot catches comets too (worth 4) and releases held orbs into a winding-up Still to counter.
    const catchRange = isSkilled ? 195 : 135;
    const threat = world.shots.some(
      (shot) =>
        (shot.kind === 'pellet' || shot.kind === 'mote' || (isSkilled && shot.kind === 'comet')) &&
        Math.hypot(shot.x - top.x, shot.y - top.y) < catchRange,
    );
    const shouldCounter = isSkilled && top.held > 0 && boss.mood === 'warning' && !threat;
    this.heldFor = threat || (top.held > 0 && this.heldFor < 0.35 && !shouldCounter) ? this.heldFor + 0.1 : 0;
    const hold = !shouldCounter && (threat || (top.held > 0 && this.heldFor > 0 && this.heldFor < 0.35));

    // Whip-reverse when a locked fan threatens the skilled bot's orbit.
    if (isSkilled && boss.isLocked && boss.act === 'fan' && boss.since > 0.5 && boss.since < 0.65) {
      this.dir = -this.dir;
    }

    const wantR = isSkilled ? 500 : 540;
    const out = (wantR - away) / 60;
    const way = (isBlast ? 1.4 : 1) * this.dir;
    const go = toward(
      (-top.y / away) * way + (top.x / away) * out,
      (top.x / away) * way + (top.y / away) * out,
    );
    const dash = isBlast && boss.since > (isSkilled ? 0.65 : 0.85) && hasClearLine(world, top);
    return { ...go, shoot: !hold, hold, dash };
  }
}

/** Plays until it is won or the time runs out. */
export function playThrough(
  seconds: number,
  seed = 7,
  skill: Skill = 'skilled',
): { game: Game; hurts: number; topples: number; wonAt: number; hurtSpots: { x: number; y: number }[] } {
  const game = new Game(seed);
  const bot = new Bot(skill);
  let hurts = 0;
  let topples = 0;
  let wonAt = -1;
  const hurtSpots: { x: number; y: number }[] = [];
  game.start();
  while (game.world.time < seconds && wonAt < 0) {
    game.tick(bot.play(game.world));
    for (const event of game.takeEvents()) {
      if (event.type === 'hurt') {
        hurts++;
        hurtSpots.push({ x: Math.round(event.x), y: Math.round(event.y) });
      }
      if (event.type === 'topple') topples++;
      if (event.type === 'won') wonAt = game.world.time;
    }
  }
  return { game, hurts, topples, wonAt, hurtSpots };
}
