// The journey, one tick at a time: what the world does in each phase of the game.
import type { Intent, Phase, World } from '../../model/index.ts';
import { landAt } from '../layout/index.ts';
import { updateTop } from '../top/index.ts';
import { keepInBounds } from './edges.ts';
import { continueFreeing } from './freeing.ts';
import { openGates } from './gates.ts';
import { heedEvents } from './heed-events.ts';
import { replanRoute, updateLamps } from './lamps.ts';
import { landById, railById } from './lookup.ts';
import { fallOver, lieDown } from './toppling.ts';

const HANDS_OFF: Intent = { x: 0, y: 0, field: false, surge: false, wear: false };
/** How far inside a land you must be to have entered it. */
const ENTER_DEPTH = 30;
/** Speed at which the top rides round by itself, and the least spin it keeps at the end. */
const DRIFT_SPEED = 210;
const ENDING_SPIN = 0.8;

export function updateWorld(world: World, dt: number): void {
  const toppled = heedEvents(world);
  openGates(world);
  PHASES[world.phase](world, dt, toppled);
  updateLamps(world);
}

const PHASES: Record<Phase, (world: World, dt: number, toppled: boolean) => void> = {
  title: driftAlong,
  play(world, dt, toppled) {
    const top = world.top;
    if (toppled || top.spin <= 0 || top.mode === 'down') {
      fallOver(world, toppled);
      return;
    }
    keepInBounds(world, dt);
    noticeNewLand(world);
  },
  down: lieDown,
  freeing(world, dt) {
    continueFreeing(world);
    updateTop(world, dt, HANDS_OFF);
  },
  ending(world, dt) {
    world.top.safeFor = 1;
    world.top.spin = Math.max(world.top.spin, ENDING_SPIN);
    updateTop(world, dt, HANDS_OFF);
    driftAlong(world);
  },
};

function noticeNewLand(world: World): void {
  const { x, y } = world.top;
  const here = landAt(x, y);
  if (here === world.currentLand) return;
  const land = landById(world, here);
  if (land.open < 1 || Math.hypot(x - land.x, y - land.y) >= land.r - ENTER_DEPTH) return;
  world.currentLand = here;
  replanRoute(world);
  world.events.push({ type: 'enter', land: here });
}

/** Nobody at the controls: round and round, unhurried. */
function driftAlong(world: World): void {
  const top = world.top;
  const rail = top.mode === 'rail' ? railById(world, top.railId) : undefined;
  if (!rail) return;
  const orbit = DRIFT_SPEED / rail.r;
  if (Math.abs(top.orbit) < orbit) top.orbit = orbit * (Math.sign(top.orbit) || 1);
}
