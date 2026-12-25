// The order things happen in. Each step lives in its own file.
import type { GameEvent, Intent, World } from '../model/index.ts';
import { HOLLOWS, START } from '../model/index.ts';
import { makeBoss, updateBoss } from './boss.ts';
import { makeFoes, updateFoes } from './foes.ts';
import { updateSprings } from './hollows.ts';
import { updateFight } from './fight.ts';
import { makeDrops, updateDrops } from './drops.ts';
import { leaveSome, makePaint, splash, updatePaint } from './paint.ts';
import { updateRings } from './rings.ts';
import { makeScore, updateScore } from './score.ts';
import { tell } from './shared.ts';
import { updateShots } from './shots.ts';
import { makeStalks, updateStalks } from './stalks.ts';
import { makeTop, updateTop } from './top.ts';
import { FIGHT, GROOVE } from './tuning.ts';

export const TICK = 1 / 120;

/** Before the game begins you sit at the edge of the Still's hollow, so that you see where you are going. */
const OVERLOOK = { x: -200, y: 2330 };
/** Then you are flung right across the land to the far shore, and see the whole way back. */
const FLIGHT = 2.6;

export class Game {
  readonly world: World;

  constructor(seed = 7) {
    this.world = {
      time: 0,
      phase: 'title',
      phaseTime: 0,
      seed,
      nextId: 1,
      top: makeTop(OVERLOOK),
      thrown: -1,
      flight: { from: OVERLOOK, to: START, lasts: FLIGHT },
      clearedAt: HOLLOWS.map(() => -1),
      secondAt: HOLLOWS.map(() => -1),
      boss: makeBoss(),
      foes: makeFoes(),
      stalks: makeStalks(),
      drops: makeDrops(),
      shots: [],
      loose: [],
      paint: makePaint(),
      chain: 0,
      chainLeft: 0,
      score: makeScore(),
      events: [],
    };
    leaveSome(this.world);
  }

  /** Straight to the shore, ready to play. */
  start(): void {
    this.world.phase = 'play';
    this.world.phaseTime = 0;
    this.world.thrown = -1;
    Object.assign(this.world.top, makeTop(START));
  }

  /** Another go: straight to the shore, with a splash. */
  again(): void {
    this.start();
    tell(this.world, 'wall', START.x, START.y, { size: 1 });
    tell(this.world, 'bloom', START.x, START.y, { size: 400 });
  }

  /** From the title: flung to the shore first. */
  launch(): void {
    this.world.phase = 'play';
    this.world.phaseTime = 0;
    this.world.thrown = 0;
    this.world.flight = { from: OVERLOOK, to: START, lasts: FLIGHT };
    tell(this.world, 'stalk', OVERLOOK.x, OVERLOOK.y, { size: 1 });
  }

  private fly(): void {
    const { world } = this;
    const { top, flight } = world;
    const { from, to } = flight;
    world.thrown += TICK;
    const share = Math.min(1, world.thrown / flight.lasts);
    const eased = share * share * (3 - 2 * share);
    const [x, y] = [from.x + (to.x - from.x) * eased, from.y + (to.y - from.y) * eased];
    [top.vx, top.vy] = [(x - top.x) / TICK, (y - top.y) / TICK];
    [top.x, top.y] = [x, y];
    top.turn += 30 * TICK;
    if (share < 1) return;
    if (from !== OVERLOOK) {
      // Down into the next groove, already whirling. The colour you took with you spills where you land.
      world.thrown = -1;
      Object.assign(top, { vx: 0, vy: -GROOVE.cruise, safe: FIGHT.safeAfterRise });
      splash(world, to.x, to.y, 360);
      tell(world, 'wall', to.x, to.y, { size: 1 });
      return;
    }
    this.start();
    tell(world, 'wall', START.x, START.y, { size: 1 });
    tell(world, 'bloom', START.x, START.y, { size: 400 });
  }

  tick(intent: Intent): void {
    const { world } = this;
    world.time += TICK;
    world.phaseTime += TICK;
    if (world.phase === 'title') return;
    const before = world.events.length;
    this.play(intent);
    updateScore(world, before, TICK);
  }

  private play(intent: Intent): void {
    const { world } = this;
    if (world.thrown >= 0) {
      this.fly();
      if (world.flight.from === OVERLOOK) return;
      // Off a spring the land goes on below you, and nothing down there can touch you.
      world.top.safe = Math.max(world.top.safe, 0.2);
      updateFoes(world, TICK);
      updateShots(world, TICK);
      updatePaint(world, TICK);
      return;
    }
    updateTop(world, intent, TICK);
    updateStalks(world, TICK);
    updateDrops(world, TICK);
    updateFight(world, intent, TICK);
    updateRings(world, TICK);
    updateBoss(world, TICK);
    updateFoes(world, TICK);
    updateShots(world, TICK);
    updatePaint(world, TICK);
    updateSprings(world);
  }

  takeEvents(): GameEvent[] {
    return this.world.events.splice(0);
  }
}
