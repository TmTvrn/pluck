// What single thieves of the white world do that no other does. Who has which role is told in white.ts.
import type { Vec } from '../../../math/index.ts';
import type { Foe, World } from '../../../engine/model/index.ts';
import type { Habits } from '../../../engine/sim/index.ts';
import { become, hitFoe, pullTo, splash, tell } from '../../../engine/sim/index.ts';

/** The courier runs up and down the orchard. Its twin stone ribs stand here. */
const ORCHARD = { startled: 1370, top: 1280, turns: 1310, ribs: { x: -1080, y: 1730, r: 143 } };
/** The middle of Honeycomb, where the honey is. */
const COMB = { x: 465, y: 5430, r: 590 };

export const HABITS: Readonly<Record<string, Habits>> = {
  /** The first on the slope teaches catching safely. */
  gentle: { isGentle: true },

  /** It avoids a fight. Chase it through the orchard, or cut it off from the meadow. */
  courier: {
    isLaden: true,
    idle({ top }, foe, dt) {
      const away = Math.hypot(top.x - foe.x, top.y - foe.y);
      // Commit to the run once startled. A hit from another rival still leaves it dizzy.
      if (away < 390 && top.down < 0 && foe.y > ORCHARD.startled) foe.angle = -Math.PI / 2;
      const isFleeing = foe.angle < 0;
      const weave = Math.sin(foe.since * 4) * 66;
      const speed = 415 * (1 - 0.2 * foe.full);
      pullTo(foe, foe.home.x + weave, isFleeing ? ORCHARD.top : foe.home.y, speed, dt);
      if (foe.y < ORCHARD.turns && away > 520) foe.angle = Math.PI / 2;
      return true;
    },
    /** Caught as it passes the ribs, its hoard makes the top whole again. */
    burst(world, foe) {
      const { top } = world;
      const { ribs } = ORCHARD;
      if (Math.hypot(foe.x - ribs.x, foe.y - ribs.y) >= ribs.r || top.down >= 0) return;
      top.spin = 1;
      if (top.blades.includes(false)) {
        top.blades.fill(true);
        world.loose.length = 0;
        tell(world, 'blade-back', top.x, top.y, { n: top.blades.length });
      }
      // A second burst runs up the bank, waking the flowers and the little spectators.
      splash(world, -1340, 1750, 380);
    },
  },

  /** Honeycomb's gatekeeper holds the gold bend. */
  guard: {
    /** A return breaks the entire pot. */
    struck(world, foe, shot) {
      if (shot.kind !== 'thrown') return false;
      hitFoe(world, foe, foe.life);
      world.top.spin = 1;
      world.top.dashRest = 0;
      return true;
    },
    /** Its last cell splits open and releases the honey stored inside the comb. */
    burst(world) {
      splash(world, COMB.x, COMB.y, COMB.r);
      world.top.dashRest = 0;
    },
  },
};

const whoIs = ({ foes }: World, role: string): Foe | undefined => foes.find((foe) => foe.role === role);

/** Poppy Cup: its first pod inhales before it spits. Opening the catch field or riding the lip resists it.
 * It only ever crosses your line: it never works against a push or takes the speed of a sling. */
export function inhale(world: World, push: Vec, dt: number): void {
  const { top } = world;
  const pod = whoIs(world, 'puller');
  if (!pod || pod.mood !== 'warning') return;
  const [dx, dy] = [pod.x - top.x, pod.y - top.y];
  const away = Math.hypot(dx, dy);
  if (away < 100 || away > 650) return;
  const along = dx * push.x + dy * push.y;
  const draw = (145 * Math.sin((Math.PI * pod.since) / 0.65) * dt) / away;
  top.x += (dx - push.x * along) * draw;
  top.y += (dy - push.y * along) * draw;
}

/** Fern Lake: the rooted twin calls the skater in on the second beat. Dodge across the locked pellets, then dash
 * against the closing rival. Breaking either leaves a single foe. */
export function ambush(world: World, dt: number): void {
  const { top } = world;
  if (top.down >= 0 || world.phase !== 'play') return;
  const pod = whoIs(world, 'caller');
  if (!pod || pod.mood !== 'warning' || pod.since < 0.32 || pod.since >= 0.32 + dt) return;
  const skater = whoIs(world, 'skater');
  if (!skater || skater.mood !== 'idle' || skater.since < 0.8) return;
  const [dx, dy] = [top.x - skater.x, top.y - skater.y];
  if (Math.hypot(dx, dy) > 780) return;
  become(skater, 'warning');
  skater.angle = Math.atan2(dy, dx);
  tell(world, 'foe-warn', skater.x, skater.y, { angle: skater.angle });
}
