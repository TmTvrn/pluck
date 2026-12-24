// Tall springy stems. Running into one bends it; it throws you back out the way it wants to stand.
import type { Stalk, World } from '../model/index.ts';
import { paintAt } from './paint.ts';
import { tell } from './shared.ts';
import { MOVE } from './tuning.ts';

const R = 20;
const STIFF = 210;
const DAMP = 5;
/** How much livelier a stem is once its ground has colour. */
const COLOUR_KICK = 0.45;

const PLACES: readonly (readonly [number, number])[] = [
  [-420, 2020],
  [60, 2010],
  [250, 1640],
  [760, 1290],
  [1010, 1020],
  [470, 1040],
  [-960, 900],
  [-1180, 1220],
  [-700, 1290],
  [-560, -480],
  [560, -480],
  [-640, 380],
  [650, 370],
];

export function makeStalks(): Stalk[] {
  return PLACES.map(([x, y]) => ({ x, y, bendX: 0, bendY: 0, speedX: 0, speedY: 0, isPressed: false }));
}

export function updateStalks(world: World, dt: number): void {
  const { top } = world;
  for (const stalk of world.stalks) {
    stalk.speedX += (-stalk.bendX * STIFF - stalk.speedX * DAMP) * dt;
    stalk.speedY += (-stalk.bendY * STIFF - stalk.speedY * DAMP) * dt;
    stalk.bendX += stalk.speedX * dt;
    stalk.bendY += stalk.speedY * dt;
    const dx = top.x - stalk.x - stalk.bendX;
    const dy = top.y - stalk.y - stalk.bendY;
    const away = Math.hypot(dx, dy) || 1;
    const over = R + MOVE.r - away;
    if (over <= 0 || top.down >= 0) {
      if (stalk.isPressed) letGo(world, stalk);
      stalk.isPressed = false;
      continue;
    }
    // It leans with you, and pushes you back harder the further it is bent.
    stalk.isPressed = true;
    const nx = dx / away;
    const ny = dy / away;
    stalk.bendX -= nx * over;
    stalk.bendY -= ny * over;
    stalk.speedX = Math.min(Math.abs(top.vx), 600) * Math.sign(top.vx) * 0.6;
    stalk.speedY = Math.min(Math.abs(top.vy), 600) * Math.sign(top.vy) * 0.6;
    const bend = Math.hypot(stalk.bendX, stalk.bendY);
    const force = bend * STIFF * 0.32 * dt;
    top.vx += nx * force;
    top.vy += ny * force;
  }
}

function letGo(world: World, stalk: Stalk): void {
  const { top } = world;
  const bend = Math.hypot(stalk.bendX, stalk.bendY);
  if (bend < 12) return;
  const kick = 1 + COLOUR_KICK * paintAt(world.paint, stalk.x, stalk.y);
  const speed = Math.hypot(top.vx, top.vy);
  if (speed > 60) {
    top.vx += (top.vx / speed) * bend * 4 * kick;
    top.vy += (top.vy / speed) * bend * 4 * kick;
  }
  tell(world, 'stalk', stalk.x, stalk.y, { angle: Math.atan2(top.vy, top.vx), size: Math.min(1, bend / 70) });
}
