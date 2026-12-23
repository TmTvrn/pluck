// One tick, in order.
import type { GameEvent, Intent, World } from '../model/index.ts';
import { updateHolds } from './holds/index.ts';
import { updateHostiles } from './hostiles/index.ts';
import { updateTop } from './movement/index.ts';
import { updatePowers, updateThrown } from './powers/index.ts';
import { updateParts } from './table/index.ts';
import type { Progress } from './world/index.ts';
import { makeWorld, updateWorld } from './world/index.ts';

/** Seconds. */
export const TICK = 1 / 120;
export const NO_INTENT: Intent = { x: 0, y: 0, field: false, surge: false, wear: false };

export class Game {
  world: World;

  constructor(progress?: Progress) {
    this.world = makeWorld(progress);
  }

  start(): void {
    this.world.phase = 'play';
    this.world.phaseTime = 0;
  }

  tick(intent: Intent): void {
    const { world } = this;
    world.time += TICK;
    world.phaseTime += TICK;
    updateParts(world, TICK);
    // In every other phase the world itself moves the top.
    if (world.phase === 'play' || world.phase === 'title') {
      const heeded = world.phase === 'play' ? intent : NO_INTENT;
      updateTop(world, TICK, heeded);
      updatePowers(world, TICK, heeded);
    }
    updateHolds(world, TICK);
    updateThrown(world, TICK);
    updateHostiles(world, TICK);
    updateWorld(world, TICK);
  }

  /** What has happened since they were last taken. */
  takeEvents(): GameEvent[] {
    const { events } = this.world;
    this.world.events = [];
    return events;
  }
}
