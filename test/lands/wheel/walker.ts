// Good hands run round the rims of wheels until everybody flies.
import { WHEELHOUSE, isOn, worksOf } from '../../../src/lands/wheel/sim/index.ts';
import type { Walk } from '../../support/walker.ts';
import { toward, walkLand } from '../../support/walker.ts';
import { asLump, lumpBot } from './support.ts';
import { NO_INTENT } from '../../../src/engine/model/index.ts';

export const walkWheelhouse = (isGood: boolean, seed: number, seconds: number): Walk =>
  walkLand(
    WHEELHOUSE,
    {
      isGood,
      fight: (game) => lumpBot(asLump(game)),
      isSafe: ({ kind }) => kind === 'clinger',
      clever({ world }, target) {
        const wheel = worksOf(world).wheels.find((it) => isOn(it, target.x, target.y));
        if (!wheel || wheel.held) return undefined;
        const [x, y] = [world.top.x - wheel.x, world.top.y - wheel.y];
        const away = Math.hypot(x, y) || 1;
        const way = Math.sign(wheel.speed || 1);
        const out = Math.max(-1, Math.min(1, ((wheel.groove ?? wheel.r) - away) / 60));
        return {
          ...NO_INTENT,
          ...toward((x / away) * out - (y / away) * way, (y / away) * out + (x / away) * way),
          shoot: true,
        };
      },
    },
    seed,
    seconds,
  );
