// One tick, in order.
import type { GameEvent, Intent, World } from '../model/index.ts';
import { updateHolds } from './holds/index.ts';
import { updateHostiles } from './hostiles/index.ts';
import { updatePowers, updateThrown } from './powers/index.ts';
import { updateParts } from './table/index.ts';
import { updateTop } from './movement/index.ts';
import type { Progress } from './world/index.ts';
import { makeWorld, updateWorld } from './world/index.ts';
export const TICK = 1 / 120;
export const NO_INTENT: Intent = { x: 0, y: 0, field: false, surge: false, wear: false };
export class Game {
  world: World;
  constructor(progress?: Progress) {
    this.world = makeWorld(progress);
  }
  tick(intent: Intent): void {
    const world = this.world;
    world.time += TICK;
    world.phaseTime += TICK;
    const playing = world.phase === 'play';
    const i = playing ? intent : NO_INTENT;
    updateParts(world, TICK);
    if (playing || world.phase === 'title') {
      updateTop(world, TICK, i);
      updatePowers(world, TICK, i);
    }
    updateHolds(world, TICK);
    updateThrown(world, TICK);
    updateHostiles(world, TICK);
    updateWorld(world, TICK);
  }
  start(): void {
    this.world.phase = 'play';
    this.world.phaseTime = 0;
  }
  takeEvents(): GameEvent[] {
    const e = this.world.events;
    this.world.events = [];
    return e;
  }
}
