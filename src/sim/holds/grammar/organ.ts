// The organ: striking it, stunning it, the phases it goes through, and its letting go.
import type { Hold, Organ, World } from '../../../model/index.ts';
import { TOP_RADIUS } from '../../top/index.ts';
import { cancel } from './acts.ts';
import { behaviourOf } from './behaviour.ts';
import { isShed } from './cells.ts';
import { memoryOf } from './memory.ts';
import { range } from './senses.ts';
import { recallShots } from './shots.ts';
import { sayNow } from './speech.ts';
import { wake } from './waking.ts';

/** No more open than this, it counts as shut. */
const SHUT = 0.35;
/** A blow during a wind-up counts double, up to a point, and stuns for this long. */
const COUNTER_MOST = 6;
const COUNTER_STUN = 1.6;
/** A new phase opens with a breath, and with some of what you broke growing back. */
const PHASE_REST = 1.3;
const PHASE_STUN = 0.6;
const PHASE_REGROWN = 0.45;

export const isOrganOpen = (organ: Organ): boolean => organ.open > SHUT;

/** An organ takes harm while it is open wide enough, or stunned. */
export const canBeHurt = (organ: Organ): boolean => isOrganOpen(organ) || organ.stunLeft > 0;

export function damageOrgan(world: World, hold: Hold, amount: number, x: number, y: number): void {
  const { organ } = hold;
  const behaviour = behaviourOf(hold);
  if (hold.freedAt !== undefined || amount <= 0) return;
  wake(world, hold);
  if (!canBeHurt(organ)) {
    world.events.push({ type: 'organ-shut', holdId: hold.id, x, y });
    behaviour.shut?.(world, hold);
    return;
  }
  const blow = Math.max(amount, rammingDamage(world, hold));
  const isCounter = organ.windUp > 0;
  const damage = isCounter ? Math.min(COUNTER_MOST, blow * 2) : blow;
  // It stops where the next phase begins, so that none is ever skipped.
  organ.hp = Math.max(behaviour.phases[organ.phase] ?? 0, organ.hp - damage);
  organ.hurt = 1;
  if (isCounter) stunOrgan(world, hold, COUNTER_STUN);
  world.events.push({
    type: 'organ-hit',
    holdId: hold.id,
    x,
    y,
    damage,
    hp: organ.hp,
    counter: isCounter,
  });
  if (organ.hp <= 0) {
    freeHold(world, hold);
    return;
  }
  const phase = behaviour.phases.filter((hp) => organ.hp <= hp).length;
  if (phase > organ.phase) enterPhase(world, hold, phase);
}

/** The top itself, arriving at speed, is the best thing you can throw. */
function rammingDamage(world: World, hold: Hold): number {
  const { top } = world;
  if (top.mode !== 'free' || range(world, hold) > hold.organ.r + TOP_RADIUS + 8) return 0;
  const speed = Math.hypot(top.vx, top.vy);
  return speed > 820 ? 3 : speed > 600 ? 2 : 1;
}

/** Green, and blows struck during a wind-up: it drops what it was doing and hangs open. */
export function stunOrgan(world: World, hold: Hold, seconds: number): void {
  if (hold.freedAt !== undefined) return;
  wake(world, hold);
  if (behaviourOf(hold).soothed?.(hold)) {
    freeHold(world, hold);
    return;
  }
  cancel(world, hold);
  hold.organ.stunLeft = Math.max(hold.organ.stunLeft, seconds);
}

function enterPhase(world: World, hold: Hold, phase: number): void {
  const behaviour = behaviourOf(hold);
  const memory = memoryOf(hold);
  cancel(world, hold);
  hold.organ.phase = phase;
  hold.organ.stunLeft = Math.min(hold.organ.stunLeft, PHASE_STUN);
  memory.rest = PHASE_REST;
  memory.step = 0;
  let regrown = 0;
  for (let i = hold.cells.length - 1; i >= 0; i--) {
    const cell = hold.cells[i]!;
    if (cell.hp <= 0 && !isShed(cell) && hold.random() < PHASE_REGROWN) cell.reload = 0.4 + 0.08 * regrown++;
  }
  world.events.push({ type: 'phase', holdId: hold.id, phase });
  sayNow(world, hold, behaviour.words.phases[phase - 1]!);
  behaviour.phase?.(world, hold, phase);
}

/** It lets go. Nothing it made may hurt you afterwards. */
export function freeHold(world: World, hold: Hold): void {
  if (hold.freedAt !== undefined) return;
  cancel(world, hold);
  hold.freedAt = world.time;
  hold.organ.hp = 0;
  hold.organ.mood = 'free';
  hold.organ.stunLeft = 0;
  hold.awake = false;
  for (const cell of hold.cells) cell.reload = 0;
  recallShots(world, hold);
  for (const minion of world.minions) {
    if (minion.homeId !== hold.id || minion.hp <= 0) continue;
    minion.hp = 0;
    world.events.push({ type: 'minion-die', kind: minion.kind, x: minion.x, y: minion.y });
  }
  world.events.push({ type: 'freed', holdId: hold.id });
  sayNow(world, hold, behaviourOf(hold).words.free);
}

/** For a saved game: already let go, long ago. */
export function markFree(hold: Hold): void {
  hold.freedAt = -99;
  hold.organ.hp = 0;
  hold.organ.mood = 'free';
  hold.organ.open = 1;
  hold.awake = false;
  hold.pull = 0;
}
