// OWNER: Coordinator. One tick, in order.
import type { GameEvent, Intent, World } from './types.ts';
import { makeWorld, updateWorld } from './sim/world.ts';
import type { Progress } from './sim/world.ts';
import { updateTop } from './sim/top.ts';
import { updateParts } from './sim/parts.ts';
import { updatePowers, updateThrown } from './sim/powers.ts';
import { updateHolds } from './sim/holds/index.ts';
import { updateHostiles } from './sim/hostiles.ts';
export const TICK = 1 / 120;
export const STILL: Intent = { x: 0, y: 0, field: false, surge: false, wear: false };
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
    const i = playing ? intent : STILL;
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
  drain(): GameEvent[] {
    const e = this.world.events;
    this.world.events = [];
    return e;
  }
}
