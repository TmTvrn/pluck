// A cup that catches a slow top, holds it a moment, and fires it toward `angle`. `state` is the seconds it will still hold.
import { alongHeading, approach } from '../../../math/index.ts';
import type { Part, World } from '../../model/index.ts';
import { privateNotes } from '../../model/index.ts';
import { grabTimeLeft, grabTop, makeNoise, releaseTop } from '../top/index.ts';
import type { PartBehaviour } from './part-behaviour.ts';
import { scoreHit } from './scoring.ts';

/** It takes a top slower than `takes`, `holds` it for seconds, `fires` it at a speed, and `rests` for seconds. */
export const SAUCER = { takes: 560, holds: 0.75, fires: 860, rests: 1.3 } as const;

const notesOn = privateNotes((_: Part) => ({ isHolding: false, readyAt: 0 }));

export const saucer: PartBehaviour = {
  rollOver(world, part, { distance, speed, contact }) {
    const top = world.top;
    const notes = notesOn(part);
    if (top.mode !== 'free' || distance > part.r * 0.85 || world.time < notes.readyAt || notes.isHolding)
      return;
    if (speed > SAUCER.takes) {
      rattleRim(world, part);
      return;
    }
    grabTop(world, SAUCER.holds);
    notes.isHolding = true;
    part.state = SAUCER.holds;
    scoreHit(world, part, contact, speed);
  },
  update(world, part, dt) {
    const top = world.top;
    const notes = notesOn(part);
    const stillHasIt =
      notes.isHolding && top.mode === 'held' && Math.hypot(top.x - part.x, top.y - part.y) <= part.r + 40;
    if (!stillHasIt) {
      notes.isHolding = false;
      part.state = 0;
      return;
    }
    top.x = approach(top.x, part.x, 16, dt);
    top.y = approach(top.y, part.y, 16, dt);
    part.state = Math.max(0, grabTimeLeft(world));
    part.lit = Math.max(part.lit, 1 - part.state / SAUCER.holds);
    if (part.state > 0) return;
    notes.isHolding = false;
    notes.readyAt = world.time + SAUCER.rests;
    fire(world, part);
  },
};

/** Too fast to be caught, the top is pulled aside a little and goes on. */
function rattleRim(world: World, part: Part): void {
  if (world.time - part.hitAt <= 0.3) return;
  const top = world.top;
  part.hitAt = world.time;
  part.lit = 0.4;
  top.vx += (part.x - top.x) * 1.5;
  top.vy += (part.y - top.y) * 1.5;
}

function fire(world: World, part: Part): void {
  const { x: nx, y: ny } = alongHeading(part.angle, 1);
  releaseTop(world, nx * SAUCER.fires, ny * SAUCER.fires);
  part.lit = 1;
  part.hitAt = world.time;
  const { id, x, y } = part;
  world.events.push({ type: 'part', kind: 'saucer', id, x, y, nx, ny, speed: SAUCER.fires });
  makeNoise(world, x, y, 0.8);
}
