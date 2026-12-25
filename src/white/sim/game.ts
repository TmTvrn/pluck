// The order things happen in. Each step lives in its own file.
import type { GameEvent, Intent, World } from '../model/index.ts';
import { START } from '../model/index.ts';
import { makeBoss, updateBoss } from './boss.ts';
import { makeFoes, updateFoes } from './foes.ts';
import { updateFight } from './fight.ts';
import { makeDrops, updateDrops } from './drops.ts';
import { leaveSome, makePaint, updatePaint } from './paint.ts';
import { updateRings } from './rings.ts';
import { tell } from './shared.ts';
import { updateShots } from './shots.ts';
import { makeStalks, updateStalks } from './stalks.ts';
import { makeTop, updateTop } from './top.ts';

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
      boss: makeBoss(),
      foes: makeFoes(),
      stalks: makeStalks(),
      drops: makeDrops(),
      shots: [],
      loose: [],
      paint: makePaint(),
      chain: 0,
      chainLeft: 0,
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

  /** From the title: flung to the shore first. */
  launch(): void {
    this.world.phase = 'play';
    this.world.phaseTime = 0;
    this.world.thrown = 0;
    tell(this.world, 'stalk', OVERLOOK.x, OVERLOOK.y, { size: 1 });
  }

  private fly(): void {
    const { world } = this;
    const { top } = world;
    world.thrown += TICK;
    const share = Math.min(1, world.thrown / FLIGHT);
    const eased = share * share * (3 - 2 * share);
    const [x, y] = [OVERLOOK.x + (START.x - OVERLOOK.x) * eased, OVERLOOK.y + (START.y - OVERLOOK.y) * eased];
    [top.vx, top.vy] = [(x - top.x) / TICK, (y - top.y) / TICK];
    [top.x, top.y] = [x, y];
    top.turn += 30 * TICK;
    if (share < 1) return;
    this.start();
    tell(world, 'wall', START.x, START.y, { size: 1 });
    tell(world, 'bloom', START.x, START.y, { size: 400 });
  }

  tick(intent: Intent): void {
    const { world } = this;
    world.time += TICK;
    world.phaseTime += TICK;
    if (world.phase === 'title') return;
    if (world.thrown >= 0) return this.fly();
    updateTop(world, intent, TICK);
    updateStalks(world, TICK);
    updateDrops(world, TICK);
    updateFight(world, intent, TICK);
    updateRings(world, TICK);
    updateBoss(world, TICK);
    updateFoes(world, TICK);
    updateShots(world, TICK);
    updatePaint(world, TICK);
  }

  takeEvents(): GameEvent[] {
    return this.world.events.splice(0);
  }
}
