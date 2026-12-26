// What a blow does to you. Every knocked-off blade lands on reachable porcelain inside the land.
import type { World } from '../model/index.ts';
import { outside } from '../model/index.ts';
import { HERE } from './country.ts';
import { takesBlow } from './hooks.ts';
import { tell } from './shared.ts';
import { FIGHT } from './tuning.ts';

const BLADE_SPEED = 420;
/** Skid distance = speed / drag (2.6 in fight.ts). */
const SKID_REACH = BLADE_SPEED / 2.6;

/** Picks the angle closest to `wanted` whose full skid path stays comfortably inside the land. */
function safeBladeAngle(x: number, y: number, wanted: number): number {
  const fits = (angle: number): boolean =>
    outside(x + Math.cos(angle) * SKID_REACH, y + Math.sin(angle) * SKID_REACH) < -36 &&
    outside(x + Math.cos(angle) * SKID_REACH * 0.5, y + Math.sin(angle) * SKID_REACH * 0.5) < -24;
  if (fits(wanted)) return wanted;
  for (let step = 1; step <= 8; step++) {
    const off = (step * Math.PI) / 8;
    if (fits(wanted + off)) return wanted + off;
    if (fits(wanted - off)) return wanted - off;
  }
  // Fallback: aim straight down the inward gradient of `outside`.
  const gx = outside(x + 2, y) - outside(x - 2, y);
  const gy = outside(x, y + 2) - outside(x, y - 2);
  return Math.atan2(-gy, -gx);
}

/** Takes a blow. Each one costs a blade, which always lands inside the land so you can fetch it back. */
export function hurtTop(world: World, fromX: number, fromY: number, blades = 1): boolean {
  const { top } = world;
  if (top.safe > 0 || top.down >= 0 || world.phase !== 'play') return false;
  if (takesBlow(world)) return true;
  const heat = HERE.heat?.(world);
  blades = Math.max(blades, heat?.blow ?? 1);
  const angle = Math.atan2(top.y - fromY, top.x - fromX);
  world.chain = 0;
  top.held = 0;
  if (!top.blades.includes(true)) {
    top.down = 0;
    top.vx = top.vy = 0;
    tell(world, 'topple', top.x, top.y);
    return true;
  }
  for (let i = 0; i < blades; i++) {
    const last = top.blades.lastIndexOf(true);
    if (last < 0) break;
    top.blades[last] = false;
    const way = safeBladeAngle(top.x, top.y, angle + (i - (blades - 1) / 2) * 0.9);
    const [vx, vy] = [Math.cos(way) * BLADE_SPEED, Math.sin(way) * BLADE_SPEED];
    world.loose.push({
      id: world.nextId++,
      x: top.x,
      y: top.y,
      vx,
      vy,
      turn: 0,
      age: 0,
      ...(heat && { lasts: heat.lasts }),
    });
    tell(world, 'blade-off', top.x, top.y, { angle: way });
  }
  top.spin *= 0.75;
  top.safe = FIGHT.safeAfterHurt;
  top.vx += Math.cos(angle) * 380;
  top.vy += Math.sin(angle) * 380;
  tell(world, 'hurt', top.x, top.y, { angle, n: top.blades.filter(Boolean).length });
  return true;
}
