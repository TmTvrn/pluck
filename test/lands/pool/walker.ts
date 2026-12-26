// Good hands get behind a thief, with an eye on the other side of it, and dash.
import { ISLET, MOONPOOL, poolOf } from '../../../src/lands/pool/sim/index.ts';
import { NO_INTENT } from '../../../src/engine/model/index.ts';
import type { Walk } from '../../support/walker.ts';
import { toward, walkLand } from '../../support/walker.ts';
import { asGulp, gulpBot } from './support.ts';

export const walkMoonPool = (isGood: boolean, seed: number, seconds: number): Walk =>
  walkLand(
    MOONPOOL,
    {
      isGood,
      lost: () => ISLET,
      fight: (game) => gulpBot(asGulp(game)),
      clever({ world }, target) {
        const { top } = world;
        if (target.kind === 'pod' || target.mood === 'charging') return undefined;
        const { wells } = poolOf(world);
        const eye = wells.reduce((a, b) =>
          Math.hypot(b.x - target.x, b.y - target.y) < Math.hypot(a.x - target.x, a.y - target.y) ? b : a,
        );
        const [ex, ey] = [eye.x - target.x, eye.y - target.y];
        const far = Math.hypot(ex, ey) || 1;
        if (far > 480) return undefined;
        const at = { x: target.x - (ex / far) * 130, y: target.y - (ey / far) * 130 };
        const [dx, dy] = [at.x - top.x, at.y - top.y];
        if (Math.hypot(dx, dy) < 60 && top.dashRest <= 0)
          return { ...NO_INTENT, x: (target.x - top.x) / 130, y: (target.y - top.y) / 130, dash: true };
        return { ...NO_INTENT, ...toward(dx, dy), shoot: true };
      },
    },
    seed,
    seconds,
  );
