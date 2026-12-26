// Rings that slide outward along the ground. They are cut by whatever big thing they pass, so shelter is something you can see.
import { angleOf, shortestTurn } from '../../../math/index.ts';
import type { Shot, World } from '../../model/index.ts';
import { DAMAGE, cellCentre, holdById } from '../holds/index.ts';
import { addSpin, strikeTop } from '../top/index.ts';
import { canHitTop } from './touching-top.ts';

type Ring = NonNullable<Shot['ring']>;

/** A ring hurts this far either side of its line, and shoves this hard. */
const BITE = 10;
const SHOVE = 240;
/** Gems smaller than this shelter nobody. A bigger one shelters this much more than its own width. */
const SHELTER_RADIUS = 24;
const SHELTER_MARGIN = 14;
/** Gaps in one ring, and how far apart they must be to count as two. */
const MOST_GAPS = 14;
const SAME_GAP = 0.06;
/** What slipping through a gap winds onto your spin, and how much wider a gap is than it looks. */
const GAP_SPIN = 0.035;
const GAP_GRACE = 4;

export function moveRing(world: World, shot: Shot, ring: Ring, dt: number): void {
  if (shot.age >= shot.life) return;
  const inner = shot.r;
  shot.age += dt;
  shot.r += ring.speed * dt;
  if (shot.r >= ring.max) {
    shot.age = shot.life;
    return;
  }
  cutByCells(world, shot, ring, inner);
  if (canHitTop(world) && world.top.surgeLeft <= 0) meetTop(world, shot, ring, inner);
}

/** Each big cell of its own Hold that the ring passes this tick cuts a gap in it. */
function cutByCells(world: World, shot: Shot, ring: Ring, inner: number): void {
  if (ring.gaps.length >= MOST_GAPS) return;
  const owner = shot.firedBy === undefined ? undefined : holdById(world, shot.firedBy);
  if (!owner || owner.freedAt !== undefined) return;
  for (const cell of owner.cells) {
    if (cell.hp <= 0 || (cell.kind === 'gem' && cell.r < SHELTER_RADIUS)) continue;
    const centre = cell.kind === 'arc' ? cellCentre(cell) : cell;
    const distance = Math.hypot(centre.x - shot.x, centre.y - shot.y);
    if (distance <= inner - 4 || distance > shot.r) continue;
    const angle = angleOf(centre.x - shot.x, centre.y - shot.y);
    if (ring.gaps.some((gap) => Math.abs(shortestTurn(gap.angle, angle)) < SAME_GAP)) continue;
    const halfAngle = cell.kind === 'arc' ? cell.halfAngle : (cell.r + SHELTER_MARGIN) / distance;
    ring.gaps.push({ angle, halfAngle });
  }
}

function meetTop(world: World, shot: Shot, ring: Ring, inner: number): void {
  const dx = world.top.x - shot.x;
  const dy = world.top.y - shot.y;
  const distance = Math.hypot(dx, dy);
  if (distance < inner - BITE || distance > shot.r + BITE) return;
  const angle = angleOf(dx, dy);
  const isInGap = ring.gaps.some(
    (gap) => Math.abs(shortestTurn(gap.angle, angle)) < gap.halfAngle + GAP_GRACE / (distance || 1),
  );
  if (!isInGap)
    strikeTop(world, DAMAGE.ring, 'ring', (dx / (distance || 1)) * SHOVE, (dy / (distance || 1)) * SHOVE);
  else if (distance <= shot.r && distance > inner) addSpin(world, GAP_SPIN);
}
