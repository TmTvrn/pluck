// Tall springy stems. Running into one bends it; it throws you back out the way it wants to stand.
import { clamp } from '../../math/index.ts';
import type { Stalk, World } from '../model/index.ts';
import { paintAt } from './paint.ts';
import { tell } from './shared.ts';
import { MOVE, STALK } from './tuning.ts';

const PLACES: readonly (readonly [number, number])[] = [
  [-510, 7910],
  [-930, 7490],
  [930, 7450],
  [-420, 6900],
  [1090, 5510],
  [660, 5250],
  [-1020, 5450],
  [-570, 5960],
  [-1000, 3510],
  [-490, 3060],
  [1040, 3570],
  [-890, 2790],
  [-420, 2020],
  [60, 2010],
  [250, 1640],
  [760, 1290],
  [1010, 1020],
  [470, 1040],
  // Approach from above for a running start after the orchard courier.
  [-1060, 2110],
  [-1190, 1790],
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
    if (!stalk.isPressed) stepSpring(stalk, dt);
    const dx = top.x - stalk.x - stalk.bendX;
    const dy = top.y - stalk.y - stalk.bendY;
    const away = Math.hypot(dx, dy) || 1;
    const over = STALK.r + MOVE.r - away;
    if (over <= 0 || top.down >= 0) {
      if (stalk.isPressed) letGo(world, stalk);
      stalk.isPressed = false;
      continue;
    }
    // Coupled bend: while pressed, the heavy top holds the stem bent as tension loads.
    stalk.isPressed = true;
    const nx = dx / away;
    const ny = dy / away;
    stalk.bendX -= nx * over;
    stalk.bendY -= ny * over;
    const bendAfter = Math.hypot(stalk.bendX, stalk.bendY);
    if (bendAfter > STALK.maxBend) {
      const excess = bendAfter - STALK.maxBend;
      const scale = STALK.maxBend / bendAfter;
      stalk.bendX *= scale;
      stalk.bendY *= scale;
      top.x += nx * excess;
      top.y += ny * excess;
    }
    const vn = top.vx * nx + top.vy * ny;
    if (vn < 0) {
      // Gentle dt-scaled drag while bending so the stem yields deeply and loads tension.
      const drag = -vn * Math.min(1, 2.5 * dt);
      top.vx += nx * drag;
      top.vy += ny * drag;
    }
    stalk.speedX = 0;
    stalk.speedY = 0;
    const bend = Math.hypot(stalk.bendX, stalk.bendY);
    if (bend > 1) {
      const rx = -stalk.bendX / bend;
      const ry = -stalk.bendY / bend;
      const px = rx * 0.75 + nx * 0.25;
      const py = ry * 0.75 + ny * 0.25;
      const plen = Math.hypot(px, py) || 1;
      const hard = 1 + (bend / STALK.maxBend) ** 2 * 1.4;
      const force = bend * STALK.stiff * hard * 0.2 * dt;
      top.vx += (px / plen) * force;
      top.vy += (py / plen) * force;
    }
  }
}

function stepSpring(stalk: Stalk, dt: number): void {
  const bend = Math.hypot(stalk.bendX, stalk.bendY);
  const hard = 1 + (bend / STALK.maxBend) ** 2 * 1.4;
  stalk.speedX += (-stalk.bendX * STALK.stiff * hard - stalk.speedX * STALK.damp) * dt;
  stalk.speedY += (-stalk.bendY * STALK.stiff * hard - stalk.speedY * STALK.damp) * dt;
  stalk.bendX += stalk.speedX * dt;
  stalk.bendY += stalk.speedY * dt;
  const now = Math.hypot(stalk.bendX, stalk.bendY);
  if (now > STALK.maxBend) {
    stalk.bendX *= STALK.maxBend / now;
    stalk.bendY *= STALK.maxBend / now;
  }
}

function letGo(world: World, stalk: Stalk): void {
  const { top } = world;
  const bend = Math.hypot(stalk.bendX, stalk.bendY);
  if (bend < STALK.minFling) return;
  const rx = -stalk.bendX / bend;
  const ry = -stalk.bendY / bend;
  const kick = 1 + STALK.colourKick * paintAt(world.paint, stalk.x, stalk.y);
  const tension = clamp((bend - STALK.minFling) / (STALK.maxBend - STALK.minFling), 0, 1);
  const snap = (140 + 340 * tension) * kick;
  top.vx += rx * snap;
  top.vy += ry * snap;
  const speed = Math.hypot(top.vx, top.vy);
  if (speed > MOVE.most) {
    top.vx *= MOVE.most / speed;
    top.vy *= MOVE.most / speed;
  }
  top.spin = Math.min(1, top.spin + 0.1 * tension * kick);
  // Whip the tip back past upright so the stem visibly rings out after the fling.
  stalk.speedX = rx * bend * 10;
  stalk.speedY = ry * bend * 10;
  tell(world, 'stalk', stalk.x, stalk.y, { angle: Math.atan2(ry, rx), size: Math.min(1, bend / 72) });
}
