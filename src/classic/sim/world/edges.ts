// Where you may not go: closed lands throw you back, and the wilds bend you round.
import { clamp } from '../../../math/index.ts';
import type { Land, Top, World } from '../../model/index.ts';
import { distanceOutside } from '../layout/index.ts';

/** Closed land turns you back this far outside its own edge, even where no membrane is drawn. */
const BRINK = 18;
/** A tick never moves you further than this to put you right. */
const LARGEST_SHOVE = 9;
/** It is rubber: this much of the speed inward is taken off, so you leave with most of it. */
const REBOUND = 1.75;
/** The wilds begin to turn you back here, and are a wall this much further on. */
const WILDS_FROM = 36;
const WILDS_DEPTH = 250;
/** Outward speed the edge of the wilds lets through, and how hard their depths push you home. */
const WILDS_SPEED = 760;
const WILDS_PUSH = 900;
/** Share of the outward speed lost that is kept going sideways, so you curve along the edge. */
const KEPT_SIDEWAYS = 0.45;
/** Half the step used to feel which way the ground lies. */
const PROBE = 4;

export function keepInBounds(world: World, dt: number): void {
  if (world.top.mode !== 'free') return;
  for (const land of world.lands) if (land.open < 1) bounceOffLand(world.top, land);
  const outside = distanceOutside(world.top.x, world.top.y);
  if (outside > WILDS_FROM) turnBackFromWilds(world, outside, dt);
}

function bounceOffLand(top: Top, land: Land): void {
  const dx = top.x - land.x;
  const dy = top.y - land.y;
  const distance = Math.hypot(dx, dy) || 1;
  const edge = land.r + BRINK;
  if (distance >= edge) return;
  const nx = dx / distance;
  const ny = dy / distance;
  const shove = Math.min(edge - distance, LARGEST_SHOVE);
  top.x += nx * shove;
  top.y += ny * shove;
  const outward = top.vx * nx + top.vy * ny;
  if (outward >= 0) return;
  top.vx -= nx * outward * REBOUND;
  top.vy -= ny * outward * REBOUND;
}

function turnBackFromWilds(world: World, outside: number, dt: number): void {
  const top = world.top;
  const slopeX = distanceOutside(top.x + PROBE, top.y) - distanceOutside(top.x - PROBE, top.y);
  const slopeY = distanceOutside(top.x, top.y + PROBE) - distanceOutside(top.x, top.y - PROBE);
  const slope = Math.hypot(slopeX, slopeY);
  // Where the ground lies as near on both sides there is no slope to follow, so head for the first land.
  const home = world.lands[0]!;
  const nx = slope > 1 ? -slopeX / slope : (home.x - top.x) / Math.hypot(top.x, top.y);
  const ny = slope > 1 ? -slopeY / slope : (home.y - top.y) / Math.hypot(top.x, top.y);
  bendFlight(top, nx, ny, clamp((outside - WILDS_FROM) / WILDS_DEPTH, 0, 1), dt);
}

/** Bends flight toward (nx, ny). A depth of 0 is a suggestion, 1 as far as it goes. */
function bendFlight(top: Top, nx: number, ny: number, depth: number, dt: number): void {
  const slowest = -WILDS_SPEED * (1 - depth) ** 1.6;
  const inward = top.vx * nx + top.vy * ny;
  if (inward < slowest) {
    const change = slowest - inward;
    const side = top.vx * -ny + top.vy * nx < 0 ? -1 : 1;
    top.vx += nx * change + -ny * side * change * KEPT_SIDEWAYS;
    top.vy += ny * change + nx * side * change * KEPT_SIDEWAYS;
  }
  const push = WILDS_PUSH * depth * depth * dt;
  top.vx += nx * push;
  top.vy += ny * push;
}
