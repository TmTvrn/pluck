// A dish that draws the top in from as far as its r, and throws it on when it has swung round. `state` is the pull in
// units/s2 at r / 2; 3 or less is a multiple of WELL.pull.
import type { Vec } from '../../../math/index.ts';
import { angleOf, shortestTurn } from '../../../math/index.ts';
import type { Part, World } from '../../model/index.ts';
import { privateNotes } from '../../model/index.ts';
import type { PartBehaviour } from './part-behaviour.ts';
import { wellsOf } from './part-index.ts';
import { scoreHit } from './scoring.ts';

const WELL = {
  pull: 460,
  /** Turn round one this far, in radians, and it throws you on this much faster. */
  sweep: 1.1,
  throws: 190,
} as const;

const visitOf = privateNotes((_: Part) => ({ isInside: false, swept: 0, bearing: 0 }));

/** Adds the acceleration at a point from every well into `out`. */
export function addWellPull(world: World, x: number, y: number, out: Vec): void {
  for (const part of wellsOf(world)) {
    const dx = part.x - x;
    const dy = part.y - y;
    const distance = Math.hypot(dx, dy);
    if (distance >= part.r || distance < 1e-3) continue;
    const strength = Math.abs(part.state) <= 3 ? part.state * WELL.pull : part.state;
    const share = (strength * falloff(distance, part.r)) / distance;
    out.x += dx * share;
    out.y += dy * share;
  }
}

/** Share of a pull felt at a distance, 1 at half its reach. Never so hard near the middle that you cannot leave. */
function falloff(distance: number, reach: number): number {
  const share = distance / reach;
  return share >= 1 ? 0 : Math.min(1.25, 2 * (1 - share)) * Math.min(1, share / 0.12);
}

export const well: PartBehaviour = {
  update(world, part) {
    const top = world.top;
    const visit = visitOf(part);
    const dx = top.x - part.x;
    const dy = top.y - part.y;
    const distance = Math.hypot(dx, dy);
    if (distance >= part.r || top.mode !== 'free') {
      visit.isInside = false;
      visit.swept = 0;
      return;
    }
    const bearing = angleOf(dx, dy);
    if (!visit.isInside) {
      visit.isInside = true;
      visit.swept = 0;
      visit.bearing = bearing;
    }
    visit.swept += shortestTurn(visit.bearing, bearing);
    visit.bearing = bearing;
    part.lit = Math.max(part.lit, 0.35 * (1 - distance / part.r));

    const speed = Math.hypot(top.vx, top.vy);
    const isLeaving = distance > part.r * 0.55 && (top.vx * dx + top.vy * dy) / distance > speed * 0.55;
    const isRested = world.time - part.hitAt > 1;
    if (Math.abs(visit.swept) <= WELL.sweep || !isLeaving || !isRested || speed <= 120) return;
    top.vx += (top.vx / speed) * WELL.throws;
    top.vy += (top.vy / speed) * WELL.throws;
    const contact = { x: top.x, y: top.y, nx: top.vx / speed, ny: top.vy / speed };
    scoreHit(world, part, contact, speed + WELL.throws);
    visit.swept = 0;
  },
};
