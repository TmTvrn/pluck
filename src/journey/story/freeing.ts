// It is free. Time nearly stops on the last blow; then the camera goes once all the way round it, while the colour runs out
// over the land to the end of what you can see, and comes to rest where the two of you can be seen together.
import type { Intent } from '../../white/model/index.ts';
import { NO_INTENT } from '../../white/model/index.ts';
import type { Game } from '../../white/sim/index.ts';
import type { Mark, Moment, Scene } from './theatre.ts';
import { along, during } from './theatre.ts';
import type { Wave } from './wave.ts';

export const FREES = 8.2;
const ROUND = Math.PI * 2;

const PATH: readonly Mark[] = [
  [0, 0.12, 900, 330, 0, 90, 0],
  [1.5, 0.5, 700, 210, 0, 110, 0],
  [3.4, Math.PI - 0.12, 1050, 640, 0, 60, 420],
  [4.9, Math.PI + 0.2, 1150, 980, 0, 40, 900],
  [6.9, ROUND - 0.1, 900, 330, 0, 110, 60],
  [FREES, ROUND, 860, 290, 0, 115, 60],
];
/** For those who like it calm: up, and down again, and never round. */
const CALM: readonly Mark[] = [
  [0, 0, 1000, 420, 0, 60, 60],
  [3.4, 0, 1700, 1250, 0, 0, 250],
  [5.2, 0, 1700, 1250, 0, 0, 250],
  [FREES, 0, 1000, 380, 0, 90, 60],
];

/** You run round it for joy, and end up before it. */
function lap({ t, world: { top } }: Moment): Intent {
  const way = Math.atan2(top.y, top.x);
  const away = Math.hypot(top.x, top.y);
  if (t > 6.3) {
    const [dx, dy] = [0 - top.x, 330 - top.y];
    const far = Math.hypot(dx, dy);
    return far < 40 ? NO_INTENT : { ...NO_INTENT, x: (dx / far) * 0.8, y: (dy / far) * 0.8 };
  }
  // Straight on along the round, and a little in or out to keep to it.
  const off = Math.max(-0.9, Math.min(0.9, (away - 350) / 110));
  const heading = way + Math.PI / 2 + off;
  return { ...NO_INTENT, x: Math.cos(heading), y: Math.sin(heading) };
}

export function freeing({ world }: Game, wave: Wave): Scene {
  return {
    name: 'freeing',
    lasts: FREES + 1.4,
    // Whoever strikes the last blow goes on pressing for a while.
    deaf: 1.1,
    hands: (moment) => {
      // Nothing can touch you now.
      world.top.safe = Math.max(world.top.safe, 0.5);
      return lap(moment);
    },
    film: ({ t, calm }) => ({
      ...along(calm ? CALM : PATH, Math.min(t, FREES)),
      share: during(0, calm ? 1.6 : 0.9, FREES, FREES + 1.4, t),
    }),
    // The thieves it meets are swept up, and that is the last of them.
    pose() {
      const { boss, foes } = world;
      const swept = foes.filter((foe) => wave.takes(foe, boss.since));
      for (const foe of swept) wave.blow(foe);
      if (swept.length) world.foes = foes.filter((foe) => !swept.includes(foe));
      return undefined;
    },
    ends: () => void (world.foes.length = 0),
  };
}
