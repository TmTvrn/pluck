// The one way the top comes to harm.
import { alongHeading, angleOf } from '../../../math/index.ts';
import type { World } from '../../model/index.ts';
import { motionOf } from './motion-notes.ts';
import { makeNoise } from './noise.ts';
import { shoveTop } from './shoves.ts';
import { topple } from './spin.ts';
import { holdInReach } from './target.ts';
import { isPiercing } from './top.ts';

/** Seconds of safety after a strike, and after a worn push crystal has taken one. */
const SAFE_AFTER = { strike: 1.3, block: 0.5 } as const;
/** Spilled crystals start `gap` from the top, `fan` radians apart. */
const SPILL = { gap: 26, fan: 0.7, speed: 110, radius: 13, life: SAFE_AFTER.strike - 0.15 } as const;

/** Harms the top. Returns false if it was shrugged off. shoveX, shoveY is a shove in units a second. */
export function strikeTop(world: World, amount: number, from: string, shoveX = 0, shoveY = 0): boolean {
  const top = world.top;
  if (top.safeFor > 0 || top.spin <= 0 || top.mode === 'down' || isPiercing(top)) return false;
  if (top.worn?.power === 'push') {
    top.worn = undefined;
    top.safeFor = SAFE_AFTER.block;
    shoveTop(top, shoveX * 0.4, shoveY * 0.4);
    world.events.push({ type: 'blocked', x: top.x, y: top.y }, { type: 'worn-out', power: 'push' });
    return false;
  }
  top.spin = Math.max(0, top.spin - amount);
  if (top.spin < 0.005) top.spin = 0;
  top.safeFor = SAFE_AFTER.strike;
  top.fieldUp = false;
  top.fieldTime = 0;
  world.combo = 0;
  motionOf(top).jolt = 1;
  spillCrystals(world);
  shoveTop(top, shoveX, shoveY);
  makeNoise(world, top.x, top.y, 0.5);
  world.events.push({ type: 'hit', x: top.x, y: top.y, spin: top.spin, from });
  if (top.spin <= 0) topple(world);
  return true;
}

/** What you carried flies outward, harmless while you are hurt: a quick catch can have it back. */
function spillCrystals(world: World): void {
  const top = world.top;
  const hold = holdInReach(world);
  const outward = hold ? angleOf(top.x - hold.x, top.y - hold.y) : top.facing + Math.PI;
  top.held.forEach((crystal, i) => {
    const heading = outward + (i - (top.held.length - 1) / 2) * SPILL.fan;
    const offset = alongHeading(heading, SPILL.gap);
    const velocity = alongHeading(heading, SPILL.speed);
    world.shots.push({
      id: world.nextId++,
      x: top.x + offset.x,
      y: top.y + offset.y,
      vx: velocity.x + top.vx * 0.4,
      vy: velocity.y + top.vy * 0.4,
      r: SPILL.radius,
      power: crystal.power,
      fromPlayer: false,
      hot: false,
      strength: 1,
      age: 0,
      life: SPILL.life,
    });
  });
  top.held = [];
}
