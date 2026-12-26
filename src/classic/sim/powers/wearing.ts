import type { Held, World } from '../../model/index.ts';
import { POWER_BEHAVIOURS } from './power-behaviours.ts';

/** A hot crystal lasts this much longer. */
const HOT_LASTS = 1.5;

/** Puts a crystal on, in place of whatever was worn. */
export function wearCrystal(world: World, { power, hot }: Held): void {
  const top = world.top;
  const behaviour = POWER_BEHAVIOURS[power];
  if (top.worn) world.events.push({ type: 'worn-out', power: top.worn.power });
  const left = behaviour.wornFor * (hot ? HOT_LASTS : 1);
  top.worn = left > 0 ? { power, left } : undefined;
  world.events.push({ type: 'wear', power, x: top.x, y: top.y });
  behaviour.putOn?.(world, hot);
}

/** Each tick. */
export function updateWorn(world: World, dt: number): void {
  const { worn } = world.top;
  if (!worn) return;
  worn.left -= dt;
  if (worn.left > 0) {
    POWER_BEHAVIOURS[worn.power].whileWorn?.(world);
    return;
  }
  world.top.worn = undefined;
  world.events.push({ type: 'worn-out', power: worn.power });
}
