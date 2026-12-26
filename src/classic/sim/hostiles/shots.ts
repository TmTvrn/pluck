// The Holds' shots in flight: crystals you may catch, and black glass you may not.
import type { Hold, Shot, World } from '../../model/index.ts';
import { DAMAGE, damageCell, holdById, pullAt, sweepCircle, traceHold } from '../holds/index.ts';
import { strikeTop } from '../top/index.ts';
import { TOP_HIT_RADIUS, canHitTop } from './touching-top.ts';

/** A Hold pulling or pushing harder than this bends its own shots, by this share for crystals and for glass. */
const BENDING_PULL = 200;
const CRYSTAL_BEND = 0.55;
const GLASS_BEND = 0.2;
/** Nothing about a Hold is solid further out than this, each way. */
const HOLD_REACH = 420;
/** Speed a hit adds to the top. */
const CRYSTAL_SHOVE = 90;
const GLASS_SHOVE = 170;

export function moveShot(world: World, shot: Shot, dt: number): void {
  if (shot.age >= shot.life) return;
  const fromX = shot.x;
  const fromY = shot.y;
  const owner = shot.firedBy === undefined ? undefined : holdById(world, shot.firedBy);
  if (owner && Math.abs(owner.pull) > BENDING_PULL) {
    const pull = pullAt(world, shot);
    const share = (shot.power ? CRYSTAL_BEND : GLASS_BEND) * dt;
    shot.vx += pull.x * share;
    shot.vy += pull.y * share;
  }
  shot.x += shot.vx * dt;
  shot.y += shot.vy * dt;
  shot.age += dt;
  if (stopAtHold(world, shot, fromX, fromY, owner)) return;
  if (canHitTop(world)) hitTop(world, shot, fromX, fromY);
}

/** Its own Hold lets it out. Anyone else's stops it, and glass cracks them. */
function stopAtHold(
  world: World,
  shot: Shot,
  fromX: number,
  fromY: number,
  owner: Hold | undefined,
): boolean {
  for (const hold of world.holds) {
    if (hold === owner || hold.freedAt !== undefined) continue;
    if (Math.abs(shot.x - hold.x) > HOLD_REACH || Math.abs(shot.y - hold.y) > HOLD_REACH) continue;
    const impact = traceHold(hold, fromX, fromY, shot.x, shot.y, shot.r);
    if (!impact) continue;
    shot.age = shot.life;
    world.events.push({ type: 'ricochet', x: impact.x, y: impact.y });
    if (!shot.power && impact.kind === 'cell') damageCell(world, hold, impact.cell, 1);
    return true;
  }
  return false;
}

function hitTop(world: World, shot: Shot, fromX: number, fromY: number): void {
  const { x, y } = world.top;
  if (sweepCircle(fromX, fromY, shot.x, shot.y, x, y, shot.r + TOP_HIT_RADIUS) === undefined) return;
  shot.age = shot.life;
  const speed = Math.hypot(shot.vx, shot.vy) || 1;
  const shove = shot.power ? CRYSTAL_SHOVE : GLASS_SHOVE;
  strikeTop(
    world,
    shot.power ? DAMAGE.crystal : DAMAGE.glass,
    shot.power ?? 'glass',
    (shot.vx / speed) * shove,
    (shot.vy / speed) * shove,
  );
}
