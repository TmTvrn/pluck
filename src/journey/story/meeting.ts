// The first time you roll into its bowl: the land holds its breath, the camera goes over to whoever sleeps there, it does
// something only it would do, and you have your hands back before three seconds are over. Never twice.
import { during, smoothBetween } from '../../math/index.ts';
import type { Bud } from '../../lands/garden/sim/index.ts';
import type { Hum } from '../../lands/box/sim/index.ts';
import type { Weaver } from '../../lands/loom/sim/index.ts';
import type { Gulp } from '../../lands/pool/sim/index.ts';
import type { Lump } from '../../lands/wheel/sim/index.ts';
import type { GameEvent, World } from '../../engine/model/index.ts';
import type { Creature, Game } from '../../engine/sim/index.ts';
import type { Moment, Scene } from './theatre.ts';
import { both, dress, passes } from './theatre.ts';

/** From how far you see it, and how long all of it takes. */
const NEAR = 985;
export const MEETS = 2.9;

/** Whether this is the moment. */
export function isMeeting({ boss, top, thrown, phase }: World): boolean {
  return (
    phase === 'play' &&
    boss.mood === 'asleep' &&
    thrown < 0 &&
    top.lift <= 0 &&
    top.down < 0 &&
    Math.hypot(top.x - boss.x, top.y - boss.y) < NEAR
  );
}

interface Greeting {
  /** How far off the camera stops, how high, and how high it looks. */
  far: number;
  high: number;
  at: number;
  pose?(creature: Creature, moment: Moment, tells: GameEvent[]): () => void;
}

const says = (tells: GameEvent[], type: GameEvent['type'], more: Partial<GameEvent> = {}): void =>
  void tells.push({ type, x: 0, y: 0, ...more });

const GREETINGS: Record<string, Greeting> = {
  // It opens one eye, shuts it again, and opens it wide. The eye itself knows how: see Still.
  white: {
    far: 1050,
    high: 330,
    at: 130,
    pose(_creature, moment, tells) {
      if (passes(moment, 0.5)) says(tells, 'puff');
      if (passes(moment, 1.25)) says(tells, 'chime', { n: 3, size: 0.4 });
      return () => {};
    },
  },
  // It peeps out between its petals, and is gone.
  garden: {
    far: 640,
    high: 300,
    at: 62,
    pose(creature, moment, tells) {
      const { flower } = creature as Bud;
      const { t, world } = moment;
      if (passes(moment, 0.85)) says(tells, 'puff');
      if (passes(moment, 2.05)) says(tells, 'cup', { size: 0.5 });
      const peeps = during(0.65, 1, 1.95, 2.1, t);
      if (peeps <= 0) return () => {};
      return both(
        ...flower.layers.map((layer) => dress(layer, { open: Math.max(layer.open, 0.66 * peeps) })),
        dress(flower, { mood: peeps > 0.4 ? 'open' : 'shut' }),
        dress(world.boss, { mood: 'awake' }),
      );
    },
  },
  // Company, and nothing nice on! Two of its eight slippers go up before its face.
  loom: {
    far: 840,
    high: 280,
    at: 95,
    pose(creature, moment, tells) {
      const weaver = creature as Weaver;
      const { t, world } = moment;
      if (passes(moment, 0.55)) says(tells, 'thread-hum', { n: 9, size: 0.7 });
      if (passes(moment, 0.95)) says(tells, 'thread-hum', { n: 4, size: 0.9 });
      if (passes(moment, 1.75)) says(tells, 'thread-hum', { n: 7, size: 0.4 });
      if (t < 0.5 || t > 2.5) return () => {};
      return both(
        dress(world.boss, { mood: 'awake' }),
        dress(weaver, { bare: t > 0.95 ? 2.9 - t * 0.6 : 0, giggle: during(1.9, 2, 2.3, 2.5, t) * 0.6 }),
      );
    },
  },
  // It shakes the clay off like a wet dog.
  wheel: {
    far: 740,
    high: 270,
    at: 92,
    pose(creature, moment, tells) {
      const { t, world } = moment;
      const shakes = t > 0.75 && t < 1.55;
      for (let i = 0; i < 5; i++)
        if (passes(moment, 0.8 + i * 0.15)) {
          const angle = 1.57 + (i % 2 ? 1 : -1) * (0.5 + i * 0.25);
          const [x, y] = [Math.cos(angle) * 95, Math.sin(angle) * 95];
          says(tells, 'carve', { x, y, size: 0.9, ring: 0, tint: i % 5 });
        }
      if (passes(moment, 0.8)) says(tells, 'boss-hit', { size: 0.7 });
      if (passes(moment, 1.6)) says(tells, 'drum', { size: 120 });
      if (t < 0.55 || t > 2.6) return () => {};
      return both(
        dress(creature as Lump, { mood: shakes ? 'dizzy' : 'turning', since: 2 }),
        dress(world.boss, { mood: 'awake' }),
      );
    },
  },
  // Too much moon. It hiccups, and is as surprised as you are.
  pool: {
    far: 660,
    high: 250,
    at: 58,
    pose(creature, moment, tells) {
      const { t, world } = moment;
      let isHic = false;
      for (const at of [0.8, 1.3, 1.95]) {
        isHic ||= t > at && t < at + 0.14;
        if (passes(moment, at)) {
          says(tells, 'boss-hit', { size: 1, y: 100 });
          says(tells, 'gush', { n: 1, y: 105, angle: Math.PI / 2, tint: at > 1 ? 1 : 3 });
        }
      }
      if (t < 0.5 || t > 2.55) return () => {};
      return both(
        dress(creature as Gulp, { mood: isHic ? 'panting' : 'lying' }),
        dress(world.boss, { mood: 'awake' }),
      );
    },
  },
  // Visitors: first the left half of the moustache, then the right.
  box: {
    far: 680,
    high: 270,
    at: 92,
    pose(creature, moment, tells) {
      const { t, world } = moment;
      for (const [at, n] of [
        [0.75, 2],
        [1.4, 4],
        [2.05, 7],
      ] as const)
        if (passes(moment, at)) says(tells, 'chime', { n, size: 0.5, y: 90 });
      if (t < 0.35 || t > 2.65) return () => {};
      return both(dress(creature as Hum, { mood: 'humming' }), dress(world.boss, { mood: 'awake' }));
    },
  },
};

export function meeting({ creature, country }: Game, ends: () => void): Scene {
  const greeting = GREETINGS[country.land.id] ?? GREETINGS.white!;
  return {
    name: 'meeting',
    lasts: MEETS,
    holds: true,
    deaf: 0.45,
    film: ({ t, calm }) => ({
      eye: [70, greeting.high + (calm ? 0 : 26 * (1 - smoothBetween(0.3, 2.4, t))), greeting.far],
      at: [0, greeting.at, 0],
      // With calm motion it only leans in.
      share: during(0, calm ? 1.1 : 0.8, MEETS - 0.6, MEETS, t) * (calm ? 0.55 : 1),
    }),
    greets: ({ t }) => Math.min(1, t / (MEETS - 0.25)),
    pose: (moment, tells) => greeting.pose?.(creature, moment, tells),
    ends,
  };
}
