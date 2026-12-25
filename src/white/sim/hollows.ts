// The three hollows on the way. Break the last thief of one and it is yours: all its colour comes back, a ring of drops
// lands in its groove for a lap of honour, and a spring rises in the middle that throws you on to the next.
import type { Foe, World } from '../model/index.ts';
import { GROOVES, HOLLOWS } from '../model/index.ts';
import { DROP_TRAILS } from './drops.ts';
import { splash } from './paint.ts';
import { tell } from './shared.ts';
import { HOLLOW } from './tuning.ts';

/** Its thieves live within this far of its middle. One that has carried its load further off no longer counts. */
const belongs = ({ home, x, y }: Foe, middle: { x: number; y: number }): boolean =>
  Math.hypot(home.x - middle.x, home.y - middle.y) < HOLLOW.r &&
  Math.hypot(x - middle.x, y - middle.y) < HOLLOW.r * 1.3;

/** How many thieves still stand in a hollow. */
export const thievesIn = (world: World, which: number): number =>
  world.foes.filter((foe) => foe.life > 0 && belongs(foe, HOLLOWS[which]!)).length;

/** Called when a thief has burst. */
export function clearHollow(world: World, burst: Foe): void {
  HOLLOWS.forEach((hollow, i) => {
    if (world.clearedAt[i]! >= 0 || !belongs(burst, hollow)) return;
    if (thievesIn(world, i)) return;
    world.clearedAt[i] = world.time;
    splash(world, hollow.x, hollow.y, HOLLOW.r * 1.15);
    const { top } = world;
    if (top.down < 0 && top.blades.includes(false)) {
      top.blades.fill(true);
      world.loose.length = 0;
      tell(world, 'blade-back', top.x, top.y, { n: top.blades.length });
    }
    const { r } = GROOVES[hollow.groove]!;
    for (let k = 0; k < HOLLOW.lap; k++) {
      const angle = (k / HOLLOW.lap) * Math.PI * 2;
      const [x, y] = [hollow.x + Math.cos(angle) * r, hollow.y + Math.sin(angle) * r];
      world.drops.push({ x, y, trail: DROP_TRAILS + i, takenAt: -1 });
    }
    tell(world, 'hollow', hollow.x, hollow.y, { n: i, size: HOLLOW.r });
  });
}

/** The spring in the middle of a hollow that is yours: roll onto it and off you go. */
export function updateSprings(world: World): void {
  const { top } = world;
  if (top.down >= 0 || world.phase !== 'play') return;
  HOLLOWS.forEach(({ x, y, to }, i) => {
    const at = world.clearedAt[i]!;
    if (at < 0 || world.time - at < HOLLOW.rises || Math.hypot(top.x - x, top.y - y) > HOLLOW.pad) return;
    world.thrown = 0;
    world.flight = { from: { x, y }, to, lasts: HOLLOW.flight };
    Object.assign(top, { x, y, vx: 0, vy: 0, groove: -1, dashing: 0, ram: 0, charge: 0, isOpen: false });
    tell(world, 'spring', x, y, { n: i, size: 1, angle: Math.atan2(to.y - y, to.x - x) });
  });
}
