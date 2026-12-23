// Drop targets are knocked down and lanes are rolled over: state 1. Those that share a bank pay out when all are done,
// which also opens the bank's gates and brings back its crystals. Then they begin again.
import type { Part, World } from '../../model/index.ts';
import { TOP_RADIUS, addSpin, makeNoise } from '../top/index.ts';
import type { PartBehaviour } from './part-behaviour.ts';
import { sendOff } from './part-behaviour.ts';
import { comeBackWhenDue, comeBackWithBank, useUp } from './returning.ts';
import { BONUS, awardPoints, scoreHit } from './scoring.ts';

const comeBackOnceClear = (world: World, part: Part): void =>
  comeBackWhenDue(world, part, part.r + TOP_RADIUS + 6, 0.5);

export const drop: PartBehaviour = {
  isSolid: (part) => part.state < 1,
  countsShots: true,
  isKnockedDown: true,
  bounce: (_, bounce) => sendOff(bounce, Math.max(90, bounce.closing * 0.55)),
  update: comeBackOnceClear,
};

export const lane: PartBehaviour = {
  rollOver(world, part, { distance, speed, contact }) {
    if (distance > Math.max(10, part.r) + 6 || part.state === 1) return;
    useUp(world, part, 'lane');
    scoreHit(world, part, contact, speed);
    settleBank(world, part.bank);
  },
  update: comeBackOnceClear,
};

/** Has that finished the bank? */
export function settleBank(world: World, bank: string | undefined): void {
  if (!bank) return;
  const members = world.parts.filter((part) => part.bank === bank);
  const targets = members.filter((part) => part.kind === 'drop' || part.kind === 'lane');
  if (targets.some((part) => part.state < 1)) return;
  let x = 0;
  let y = 0;
  for (const part of targets) {
    x += part.x / targets.length;
    y += part.y / targets.length;
    part.lit = 1;
    comeBackWithBank(world, part, part.kind as 'drop' | 'lane');
  }
  for (const part of members) {
    if (part.kind === 'gate' && part.state < 1) {
      part.state = 1;
      part.lit = 1;
      part.hitAt = world.time;
    } else if (part.kind === 'crystal') {
      part.state = 0;
      part.lit = 1;
    }
  }
  world.events.push({ type: 'bank-cleared', bank, x, y });
  awardPoints(world, BONUS.bank, x, y);
  addSpin(world, 0.14);
  makeNoise(world, x, y, 0.9);
}
