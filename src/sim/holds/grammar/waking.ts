// Noticing you, losing interest, and lying down again.
import type { Hold, World } from '../../../model/index.ts';
import { riddenRail } from '../../top/index.ts';
import { cancel } from './acts.ts';
import { behaviourOf } from './behaviour.ts';
import { memoryOf } from './memory.ts';
import { recallShots } from './shots.ts';
import { say } from './speech.ts';

/** It wakes when you come this near, and settles when you have been this far off for so many seconds. */
const WAKE_WITHIN = 620;
const LEAVE_BEYOND = 820;
const SETTLE_AFTER = 5;
/** Seconds it gathers itself on waking. */
const FIRST_REST = 1.4;
/** After a topple: the share of its hp it takes back, and of its broken cells that grow back. */
const RECOVERED_HP = 0.15;
const RECOVERED_CELLS = 0.4;

export function wake(world: World, hold: Hold): void {
  if (hold.awake || hold.freedAt !== undefined) return;
  const memory = memoryOf(hold);
  hold.awake = true;
  memory.away = 0;
  memory.rest = FIRST_REST;
  if (memory.met) return;
  memory.met = 1;
  world.events.push({ type: 'wake', holdId: hold.id });
  say(world, hold, behaviourOf(hold).words.wake);
}

function settle(world: World, hold: Hold): void {
  hold.awake = false;
  cancel(world, hold);
}

/** Wakes or settles it, by how far off the top is. */
export function noticeTop(world: World, hold: Hold, distance: number, dt: number): void {
  const memory = memoryOf(hold);
  const isWithin = (reach: number): boolean => distance < reach || riddenRail(world)?.holdId === hold.id;
  if (!hold.awake) {
    if (isWithin(WAKE_WITHIN) && isLandOpen(world, hold)) wake(world, hold);
  } else if (isWithin(LEAVE_BEYOND)) memory.away = 0;
  else {
    memory.away += dt;
    if (memory.away > SETTLE_AFTER) settle(world, hold);
  }
}

const isLandOpen = (world: World, hold: Hold): boolean =>
  world.lands.find((land) => land.id === hold.land)!.open > 0.5;

/** For a topple: it gathers itself and takes back some of what you did, but never a whole phase, and lies down again. */
export function recoverHold(world: World, hold: Hold): void {
  if (hold.freedAt !== undefined) return;
  const { organ } = hold;
  const most = organ.phase ? behaviourOf(hold).phases[organ.phase - 1]! : organ.maxHp;
  organ.hp = Math.min(most, organ.hp + Math.ceil(organ.maxHp * RECOVERED_HP));
  organ.stunLeft = 0;
  settle(world, hold);
  for (const cell of hold.cells)
    if (cell.hp <= 0 && !cell.reload && cell.changedAt !== Infinity && hold.random() < RECOVERED_CELLS)
      cell.reload = 0.3 + hold.random() * 1.2;
  recallShots(world, hold);
  for (const minion of world.minions) if (minion.homeId === hold.id) minion.hp = 0;
}
