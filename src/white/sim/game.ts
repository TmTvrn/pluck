// The order things happen in. Each step lives in its own file.
import type { GameEvent, Intent, World } from '../model/index.ts';
import { HOLLOWS, PLACE, START } from '../model/index.ts';
import { makeBoss } from './boss.ts';
import type { Country, Creature } from './country.ts';
import { HERE, enter } from './country.ts';
import { makeFoes, updateFoes } from './foes.ts';
import { updateSprings } from './hollows.ts';
import { updateFight } from './fight.ts';
import { makeDrops, updateDrops } from './drops.ts';
import { leaveSome, makePaint, splash, updatePaint } from './paint.ts';
import { makeScore, updateScore } from './score.ts';
import { tell } from './shared.ts';
import { updateShots } from './shots.ts';
import { makeStalks, updateStalks } from './stalks.ts';
import { makeTop, updateTop } from './top.ts';
import { FIGHT, GROOVE } from './tuning.ts';
import { WHITE } from './white.ts';

export const TICK = 1 / 120;

/** From the title you are flung right across the land to the far shore, and see the whole way back. */
const FLIGHT = 2.6;

export class Game {
  readonly world: World;
  readonly country: Country;
  readonly creature: Creature;

  constructor(seed = 7, country = WHITE) {
    this.country = country;
    enter(country);
    this.world = {
      time: 0,
      phase: 'title',
      phaseTime: 0,
      seed,
      nextId: 1,
      top: makeTop(PLACE.overlook),
      thrown: -1,
      flight: { from: PLACE.overlook, to: START, lasts: FLIGHT },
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
    this.creature = country.creature(this.world);
    this.world.events.length = 0;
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
    this.world.flight = { from: PLACE.overlook, to: START, lasts: FLIGHT };
    tell(this.world, 'stalk', PLACE.overlook.x, PLACE.overlook.y, { size: 1 });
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
    if (from !== PLACE.overlook) {
      // Down into the next groove, already whirling. The colour you took with you spills where you land.
      world.thrown = -1;
      const { x: vx, y: vy } = flight.rolls ?? { x: 0, y: -1 };
      Object.assign(top, { vx: vx * GROOVE.cruise, vy: vy * GROOVE.cruise, safe: FIGHT.safeAfterRise });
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
    if (HERE !== this.country) enter(this.country);
    world.time += TICK;
    world.phaseTime += TICK;
    if (world.phase === 'title') return;
    const before = world.events.length;
    this.play(intent);
    updateScore(world, before, TICK);
  }

  private play(intent: Intent): void {
    const { world, country, creature } = this;
    if (world.thrown >= 0) {
      this.fly();
      if (world.flight.from === PLACE.overlook) return;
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
    country.update?.(world, intent, TICK);
    creature.update(world, intent, TICK);
    updateFoes(world, TICK);
    updateShots(world, TICK);
    updatePaint(world, TICK);
    updateSprings(world);
  }

  takeEvents(): GameEvent[] {
    return this.world.events.splice(0);
  }
}
