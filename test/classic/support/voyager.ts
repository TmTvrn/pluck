// Plays the whole game: the bot does the fighting, and this finds the road between.
import type { Vec } from '../../../src/math/index.ts';
import { angleOf, shortestTurn } from '../../../src/math/index.ts';
import type { Hold, Intent, Top, World } from '../../../src/classic/model/index.ts';
import { NO_INTENT, TICK } from '../../../src/classic/sim/game.ts';
import { ROADS } from '../../../src/classic/sim/layout/index.ts';
import { nextHold, routeTo } from '../../../src/classic/sim/world/index.ts';
import { Bot, SKILLS } from './bot.ts';

/** Nearer to a Hold than this it is a fight. */
const FIGHT_WITHIN = 560;
/** Every so many seconds it asks whether it has got anywhere, and if not wanders for a while. */
const CHECK_EVERY = 4;
const HEADWAY = 260;
const WANDER = 1.2;
/** Leaving a rail: seconds with no key down, then seconds leaning out before it tries again. */
const LET_GO = 0.06;
const LEAN_OUT = 0.25;

export class Voyager {
  private readonly bot: Bot;
  /** The key it is riding with, held until the rail has brought it round. */
  private key: Vec | undefined;
  /** Seconds until it leans out; below zero, how long it has been. */
  private leanIn = 0;
  private sinceCheck = 0;
  private checkedAt: Vec = { x: 0, y: 0 };
  private wanderLeft = 0;
  private wanderSeed: number;

  constructor(skill = 1, seed = 1) {
    this.bot = new Bot(SKILLS[skill]!, seed);
    this.wanderSeed = seed * 77 + 5;
  }

  intent(world: World): Intent {
    const { top } = world;
    const goal = nextHold(world) ?? world.holds.find((hold) => hold.freedAt === undefined);
    const rail = world.rails.find(({ id }) => id === top.railId);
    if (!goal || Math.hypot(goal.x - top.x, goal.y - top.y) < FIGHT_WITHIN || rail?.holdId === goal.id) {
      this.key = undefined;
      return this.bot.intent(world);
    }
    this.noticeIfStuck(top);
    const heading = this.headingFor(world, goal);
    return top.mode === 'rail' ? this.ride(top, heading) : this.fly(world, heading);
  }

  private noticeIfStuck(top: Top): void {
    this.sinceCheck += TICK;
    if (this.sinceCheck <= CHECK_EVERY) return;
    const headway = Math.hypot(top.x - this.checkedAt.x, top.y - this.checkedAt.y);
    if (headway < HEADWAY) this.wanderLeft = WANDER;
    this.checkedAt = { x: top.x, y: top.y };
    this.sinceCheck = 0;
  }

  private headingFor(world: World, goal: Hold): number {
    const { top } = world;
    const next = nextBend(world, goal);
    const astray = this.wanderLeft > 0 ? 1.4 * Math.sin(this.wanderSeed) : 0;
    this.wanderLeft -= TICK;
    if (this.wanderLeft < 0 && this.wanderLeft > -0.01) this.wanderSeed++;
    return angleOf(next.x - top.x, next.y - top.y) + astray;
  }

  /** Loose: leans the way it wants to go, and surges now and then when it is already going there. */
  private fly({ top, time }: World, heading: number): Intent {
    this.key = undefined;
    const isOnCourse = Math.abs(shortestTurn(angleOf(top.vx, top.vy), heading)) < 0.4;
    const canSurge = top.surgeCooldown <= 0 && top.surgeLeft <= 0;
    return {
      ...NO_INTENT,
      x: Math.sin(heading),
      y: -Math.cos(heading),
      surge: isOnCourse && canSurge && Math.floor(time * 3) % 4 === 0,
    };
  }

  /** On a rail: rides until it faces the way, lets the keys go, then leans out. */
  private ride({ angle }: Top, heading: number): Intent {
    const off = shortestTurn(angle, heading);
    if (Math.abs(off) >= 0.35) {
      this.key ??= { x: Math.cos(angle) * Math.sign(off), y: Math.sin(angle) * Math.sign(off) };
      return { ...NO_INTENT, ...this.key };
    }
    if (this.key) {
      this.key = undefined;
      this.leanIn = LET_GO;
    }
    this.leanIn -= TICK;
    if (this.leanIn > 0) return NO_INTENT;
    if (this.leanIn < -LEAN_OUT) this.leanIn = LET_GO;
    return { ...NO_INTENT, x: Math.sin(angle), y: -Math.cos(angle) };
  }
}

/** The next bend of the road it has not reached. */
function nextBend(world: World, goal: Hold): Vec {
  const { top } = world;
  const step = routeTo(world, world.currentLand, goal.land)[0];
  if (step === undefined) return goal;
  const isBackward = step < 0;
  const { points } = ROADS[isBackward ? ~step : step]!;
  const bends = isBackward ? [...points].reverse() : points;
  let nearest = 0;
  let least = Infinity;
  bends.forEach((bend, i) => {
    const distance = Math.hypot(bend.x - top.x, bend.y - top.y);
    if (distance < least) {
      least = distance;
      nearest = i;
    }
  });
  return bends[Math.min(bends.length - 1, nearest + 1)]!;
}
