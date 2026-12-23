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
export const STILL: Intent = { x: 0, y: 0, net: false, surge: false, wear: false };
export class Game {
  w: World;
  constructor(progress?: Progress) {
    this.w = makeWorld(progress);
  }
  tick(intent: Intent): void {
    const w = this.w;
    w.time += TICK;
    w.since += TICK;
    const playing = w.phase === 'play';
    const i = playing ? intent : STILL;
    updateParts(w, TICK);
    if (playing || w.phase === 'title') {
      updateTop(w, TICK, i);
      updatePowers(w, TICK, i);
    }
    updateHolds(w, TICK);
    updateThrown(w, TICK);
    updateHostiles(w, TICK);
    updateWorld(w, TICK);
  }
  start(): void {
    this.w.phase = 'play';
    this.w.since = 0;
  }
  drain(): GameEvent[] {
    const e = this.w.events;
    this.w.events = [];
    return e;
  }
}
