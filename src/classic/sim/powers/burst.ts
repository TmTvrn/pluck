// Thrown, it goes off on the first thing it meets that does not spring it on. Worn, it clears the glass out of the air at once.
import type { Vec } from '../../../math/index.ts';
import { angleOf } from '../../../math/index.ts';
import type { Hold, HoldImpact, Shot, World } from '../../model/index.ts';
import { damageCell, cellCentre } from '../holds/index.ts';
import { MINION_RADIUS, damageMinion } from '../hostiles/index.ts';
import { strikeByShot } from '../table/index.ts';
import { kickBack, launchTop, makeNoise } from '../top/index.ts';
import { woundOrgan } from './blows.ts';
import type { PowerBehaviour } from './power-behaviour.ts';

/** Its size, plain and hot. `close`: how near a free top must be to be flung by its own burst, and how fast. */
export const BLAST = { r: 98, hot: 136, close: 150, fling: 560 } as const;
/** A singing top throws a bigger one. */
const SUNG_BLAST = 1.18;
/** How far round the top the air is cleared of glass. */
const CLEARED = { plain: 230, hot: 230 * 1.35 } as const;

export const burst: PowerBehaviour = {
  radius: 14,
  strength: { plain: 1, hot: 1 },
  wornFor: 0,
  strikeHold(world, shot, impact) {
    blast(world, impact, shot, impact);
    return false;
  },
  strikeMinion(world, shot, _, at) {
    blast(world, at, shot);
    return false;
  },
  strikeDullPart(world, shot, at) {
    blast(world, at, shot);
    return false;
  },
  putOn(world, isHot) {
    const top = world.top;
    const reach = isHot ? CLEARED.hot : CLEARED.plain;
    world.shots = world.shots.filter((shot) => {
      if (shot.fromPlayer) return true;
      const distance = Math.hypot(shot.x - top.x, shot.y - top.y);
      return (shot.ring ? Math.abs(distance - shot.r) : distance) > reach;
    });
    blowMinionsAway(world, top, reach, 1, 380);
    makeNoise(world, top.x, top.y, 1);
    world.events.push({ type: 'clear-glass', x: top.x, y: top.y, r: reach });
  },
};

function blast(world: World, at: Vec, shot: Shot, impact?: HoldImpact): void {
  const reach = (shot.hot ? BLAST.hot : BLAST.r) * (shot.strength > 1 ? SUNG_BLAST : 1);
  world.events.push({ type: 'blast', x: at.x, y: at.y, r: reach });
  makeNoise(world, at.x, at.y, 1);
  if (impact?.kind === 'cell') damageCell(world, impact.hold, impact.cell, 2);
  for (const hold of world.holds)
    if (hold.freedAt === undefined)
      blastHold(world, hold, at, reach, shot, impact?.kind === 'organ' && impact.hold === hold);
  for (const part of world.parts)
    if (part.kind === 'drop' && part.state < 1 && Math.hypot(part.x - at.x, part.y - at.y) < reach)
      strikeByShot(world, { ...shot }, part, { x: part.x, y: part.y, nx: 0, ny: -1 });
  blowMinionsAway(world, at, reach + 28, 2, 420);
  flingTop(world, at);
}

function blastHold(
  world: World,
  hold: Hold,
  at: Vec,
  reach: number,
  shot: Shot,
  hasStruckOrgan: boolean,
): void {
  const distance = Math.hypot(at.x - hold.x, at.y - hold.y);
  if (distance > reach + 520) return;
  hold.cells.forEach((cell, i) => {
    if (cell.hp <= 0) return;
    const middle = cellCentre(cell);
    const size = cell.kind === 'gem' ? cell.r * 0.5 : 0;
    if (Math.hypot(middle.x - at.x, middle.y - at.y) <= reach + size) damageCell(world, hold, i, 2);
  });
  // An organ behind standing cells is shielded; one the blast can see is not.
  const { organ } = hold;
  if (!hasStruckOrgan && distance - organ.r > reach * 0.55) return;
  const x = hold.x + ((at.x - hold.x) / (distance || 1)) * organ.r;
  const y = hold.y + ((at.y - hold.y) / (distance || 1)) * organ.r;
  woundOrgan(world, hold, shot.hot ? 2 : 1, x, y);
}

function flingTop(world: World, at: Vec): void {
  const top = world.top;
  const dx = top.x - at.x;
  const dy = top.y - at.y;
  const distance = Math.hypot(dx, dy) || 1;
  if (distance >= BLAST.close) return;
  const speed = BLAST.fling * (1.15 - (0.5 * distance) / BLAST.close);
  if (!launchTop(world, (dx / distance) * speed, (dy / distance) * speed))
    kickBack(top, angleOf(-dx, -dy), 260);
}

function blowMinionsAway(world: World, from: Vec, reach: number, damage: number, force: number): void {
  for (const minion of world.minions) {
    if (minion.hp <= 0 || minion.mode === 'docked') continue;
    const dx = minion.x - from.x;
    const dy = minion.y - from.y;
    const distance = Math.hypot(dx, dy) || 1;
    if (distance > reach + MINION_RADIUS[minion.kind]) continue;
    const speed = force * (1 - (0.5 * distance) / reach);
    damageMinion(world, minion, damage, (dx / distance) * speed, (dy / distance) * speed);
  }
}
