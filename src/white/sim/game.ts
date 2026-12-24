// The order things happen in. Each step lives in its own file.
import type { GameEvent, Intent, World } from '../model/index.ts';
import { START } from '../model/index.ts';
import { makeBoss, updateBoss } from './boss.ts';
import { makeFoes, updateFoes } from './foes.ts';
import { updateFight } from './fight.ts';
import { leaveSome, makePaint, updatePaint } from './paint.ts';
import { updateRings } from './rings.ts';
import { updateShots } from './shots.ts';
import { makeStalks, updateStalks } from './stalks.ts';
import { makeTop, updateTop } from './top.ts';

export const TICK = 1 / 120;

export class Game {
  readonly world: World;

  constructor(seed = 7) {
    this.world = {
      time: 0,
      phase: 'title',
      phaseTime: 0,
      seed,
      nextId: 1,
      top: makeTop(START),
      boss: makeBoss(),
      foes: makeFoes(),
      stalks: makeStalks(),
      shots: [],
      loose: [],
      paint: makePaint(),
      chain: 0,
      chainLeft: 0,
      events: [],
    };
    leaveSome(this.world);
  }

  start(): void {
    this.world.phase = 'play';
    this.world.phaseTime = 0;
  }

  tick(intent: Intent): void {
    const { world } = this;
    world.time += TICK;
    world.phaseTime += TICK;
    if (world.phase === 'title') return;
    updateTop(world, intent, TICK);
    updateStalks(world, TICK);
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
