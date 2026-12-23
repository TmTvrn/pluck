// OWNER: Coordinator. One tick, in order.
import type { GameEvent, Intent, World } from './types.ts';
import { makeWorld, updateWorld } from './sim/world.ts';
import type { Progress } from './sim/world.ts';
import { updateShip } from './sim/ship.ts';
import { updatePowers, updateThrown } from './sim/powers.ts';
import { updateCastles } from './sim/castles.ts';
import { updateHostiles } from './sim/hostiles.ts';
import { updateStory } from './sim/story.ts';
export const TICK = 1 / 120;
export const STILL: Intent = { x: 0, y: 0, net: false, boost: false, wear: false };
export class Game {
  w: World;
  constructor(progress?: Progress) { this.w = makeWorld(progress); }
  tick(intent: Intent): void {
    const w = this.w; w.time += TICK; w.since += TICK;
    const playing = w.phase === 'play'; const i = playing ? intent : STILL;
    if (playing || w.phase === 'title') { updateShip(w, TICK, i); updatePowers(w, TICK, i); }
    updateCastles(w, TICK); updateThrown(w, TICK); updateHostiles(w, TICK); updateWorld(w, TICK); updateStory(w, TICK);
  }
  start(): void { this.w.phase = 'play'; this.w.since = 0; }
  drain(): GameEvent[] { const e = this.w.events; this.w.events = []; return e; }
}
