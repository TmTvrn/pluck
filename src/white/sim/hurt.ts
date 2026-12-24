// What a blow does to you.
import type { World } from '../model/index.ts';
import { tell } from './shared.ts';
import { FIGHT } from './tuning.ts';

/** Takes a blow. Each one costs a blade, which can be fetched back. */
export function hurtTop(world: World, fromX: number, fromY: number, blades = 1): boolean {
  const { top } = world;
  if (top.safe > 0 || top.down >= 0 || world.phase !== 'play') return false;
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
    const way = angle + (i - (blades - 1) / 2) * 0.9;
    const speed = 420;
    const [vx, vy] = [Math.cos(way) * speed, Math.sin(way) * speed];
    world.loose.push({ id: world.nextId++, x: top.x, y: top.y, vx, vy, turn: 0, age: 0 });
    tell(world, 'blade-off', top.x, top.y, { angle: way });
  }
  top.spin *= 0.75;
  top.safe = FIGHT.safeAfterHurt;
  top.vx += Math.cos(angle) * 380;
  top.vy += Math.sin(angle) * 380;
  tell(world, 'hurt', top.x, top.y, { angle, n: top.blades.filter(Boolean).length });
  return true;
}
