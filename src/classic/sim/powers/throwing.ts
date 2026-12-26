import type { Held, World } from '../../model/index.ts';
import { alongHeading } from '../../../math/index.ts';
import { TOP_RADIUS, isSinging, kickBack, makeNoise } from '../top/index.ts';
import { aimThrow } from './aiming.ts';
import { POWER_BEHAVIOURS } from './power-behaviours.ts';

/** Speeds in units a second, life in seconds. */
const THROW = { speed: 700, hotSpeed: 910, sungSpeed: 1.12, life: 1.5, recoil: 260 } as const;

export function throwCrystal(world: World, { power, hot }: Held): void {
  const top = world.top;
  const { radius, strength } = POWER_BEHAVIOURS[power];
  const angle = aimThrow(world);
  const isSung = isSinging(world);
  const speed = (hot ? THROW.hotSpeed : THROW.speed) * (isSung ? THROW.sungSpeed : 1);
  const offset = alongHeading(angle, TOP_RADIUS);
  const velocity = alongHeading(angle, speed);
  const x = top.x + offset.x;
  const y = top.y + offset.y;
  world.shots.push({
    id: world.nextId++,
    x,
    y,
    vx: velocity.x,
    vy: velocity.y,
    r: radius,
    power,
    fromPlayer: true,
    hot,
    // A singing top puts one more point into whatever counts them, and a bigger blast into a burst.
    strength: (hot ? strength.hot : strength.plain) + (isSung ? 1 : 0),
    age: 0,
    life: THROW.life,
  });
  top.recoil = 1;
  kickBack(top, angle, THROW.recoil);
  makeNoise(world, top.x, top.y, 0.35);
  world.events.push({ type: 'throw', power, hot, x, y, angle });
}
