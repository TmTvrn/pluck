// Drops of colour the thieves spilled on their way, strung out along the empty stretches. Follow a trail and each one you
// catch rings a note higher; the last lets all of it go. They lead you round the long ways, which are otherwise pale.
import { clamp } from '../../math/index.ts';
import type { Drop, World } from '../model/index.ts';
import { GROOVES } from '../model/index.ts';
import { splash, spread } from './paint.ts';
import { tell } from './shared.ts';
import { DROPS, MOVE } from './tuning.ts';

/** From where to where, and how far the string swings out to the side. */
const TRAILS: readonly (readonly [number, number, number, number, number])[] = [
  [180, 8440, 180, 7990, 60], // off the shore
  [1030, 7370, 640, 6300, 70], // the hook round Poppy Cup
  [-40, 6990, -360, 6560, -50], // the way north
  [-555, 6820, -720, 6060, 60], // the western bypass
  [640, 5020, 640, 4600, 60],
  [-710, 5180, -330, 4310, -70], // west of the comb
  [830, 4540, 1030, 3880, 60], // the small eastern eye
  [990, 3420, 560, 2620, -60],
  [-760, 3080, -1050, 2230, 50], // the shortcut into the orchard
  [50, 2250, 500, 1700, 40], // the long slope
  [-500, 1880, -860, 1360, 40], // the back way
  [-860, 960, -450, 550, 50],
];
/** The first groove has a ring of them, so that whirling round it is the obvious thing to do. */
const RING = GROOVES[0]!;

/** How many trails lie there from the start. The laps of honour come after them. */
export const DROP_TRAILS = TRAILS.length + 1;

export function makeDrops(): Drop[] {
  const drops: Drop[] = [];
  const add = (x: number, y: number, trail: number): void => {
    drops.push({ x, y, trail, takenAt: -1 });
  };
  TRAILS.forEach(([ax, ay, bx, by, swing], trail) => {
    const long = Math.hypot(bx - ax, by - ay);
    const count = Math.round(long / DROPS.apart);
    for (let i = 0; i <= count; i++) {
      const share = i / count;
      const aside = Math.sin(share * Math.PI * 2) * swing;
      add(
        ax + (bx - ax) * share - ((by - ay) / long) * aside,
        ay + (by - ay) * share + ((bx - ax) / long) * aside,
        trail,
      );
    }
  });
  for (let i = 0; i < DROPS.ring; i++) {
    const angle = (i / DROPS.ring) * Math.PI * 2;
    add(RING.x + Math.cos(angle) * RING.r, RING.y + Math.sin(angle) * RING.r, TRAILS.length);
  }
  return drops;
}

export function updateDrops(world: World, dt: number): void {
  const { top, drops } = world;
  if (top.down >= 0 || world.boss.mood === 'freed') return;
  for (const drop of drops) {
    if (drop.takenAt >= 0) continue;
    const dx = top.x - drop.x;
    const dy = top.y - drop.y;
    const away = Math.hypot(dx, dy);
    if (away > DROPS.pulls) continue;
    if (away > DROPS.reach) {
      // They want to come along.
      const pull = (DROPS.pullSpeed * dt) / away;
      drop.x += dx * pull;
      drop.y += dy * pull;
      continue;
    }
    take(world, drop);
  }
}

function take(world: World, drop: Drop): void {
  const { top } = world;
  drop.takenAt = world.time;
  const trail = world.drops.filter((each) => each.trail === drop.trail);
  const taken = trail.filter((each) => each.takenAt >= 0).length;
  spread(world, drop.x, drop.y, DROPS.spill, 0.9);
  tell(world, 'drop', drop.x, drop.y, { n: taken });
  // Each one winds you up a little and carries you on to the next.
  top.spin = Math.min(1, top.spin + DROPS.spin);
  const speed = Math.hypot(top.vx, top.vy);
  if (speed > 60 && speed < MOVE.most) {
    const push = clamp(DROPS.push, 0, MOVE.most - speed) / speed;
    top.vx += top.vx * push;
    top.vy += top.vy * push;
  }
  if (taken < trail.length) return;
  splash(world, drop.x, drop.y, DROPS.last);
  tell(world, 'drops-all', drop.x, drop.y, { n: taken });
  top.dashRest = 0;
  const gone = top.blades.indexOf(false);
  if (gone < 0) return;
  top.blades[gone] = true;
  tell(world, 'blade-back', top.x, top.y, { n: top.blades.filter(Boolean).length });
}
