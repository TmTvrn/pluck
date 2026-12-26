// What thrown crystals do to whatever they meet, shared between the powers.
import type { Vec } from '../../../math/index.ts';
import type { Hold, HoldImpact, Minion, Shot, World } from '../../model/index.ts';
import { damageCell, damageOrgan } from '../holds/index.ts';
import { damageMinion } from '../hostiles/index.ts';
import { addSpin } from '../top/index.ts';

/** Hurts an organ, and winds you up if it told. */
export function woundOrgan(world: World, hold: Hold, amount: number, x: number, y: number): void {
  const { organ } = hold;
  const hpBefore = organ.hp;
  damageOrgan(world, hold, amount, x, y);
  if (organ.hp < hpBefore) addSpin(world, 0.07 + 0.03 * Math.min(3, hpBefore - organ.hp));
}

/** Goes through one cell for each point of strength, but never past one that still stands. Spent on an organ. */
export function pierceHold(world: World, shot: Shot, impact: HoldImpact): boolean {
  const { hold } = impact;
  if (impact.kind === 'organ') {
    woundOrgan(world, hold, shot.hot ? 2 : 1, impact.x, impact.y);
    return false;
  }
  damageCell(world, hold, impact.cell, 2);
  if (hold.cells[impact.cell]!.hp > 0) return false;
  shot.strength--;
  return shot.strength > 0;
}

/** Only what is left standing stops it; it goes on through the rest. */
export function pierceMinion(world: World, shot: Shot, minion: Minion): boolean {
  knockMinion(world, shot, minion, crystalDamage(shot));
  shot.strength--;
  return shot.strength > 0 && minion.hp <= 0;
}

export const crystalDamage = (shot: Shot): number => (shot.hot ? 3 : 2);

export function knockMinion(world: World, shot: Shot, minion: Minion, damage: number): void {
  const speed = Math.hypot(shot.vx, shot.vy) || 1;
  damageMinion(world, minion, damage, (shot.vx / speed) * 90, (shot.vy / speed) * 90);
  addSpin(world, 0.02);
}

export function chipCell(world: World, shot: Shot, hold: Hold, cell: number, at: Vec): void {
  damageCell(world, hold, cell, shot.strength);
  world.events.push({ type: 'ricochet', x: at.x, y: at.y });
}
