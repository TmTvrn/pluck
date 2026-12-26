import type { Look, Scenery } from '../../../engine/view/index.ts';
import { Critters, Foes, Dolls, Mounds, Plants } from '../../../engine/view/index.ts';
import type { Gulp } from '../sim/index.ts';
import { SPRINGS } from '../sim/index.ts';
import { GulpBody } from './gulp.ts';
import { Moons } from './moons.ts';
import { Shore } from './shore.ts';
import { PoolThieves } from './thieves.ts';
import { Whirlpools } from './water.ts';

/** Wet black rock under a moon that is much too big. */
const LOOK: Look = {
  clay: '#1f5a78',
  sunFrom: [420, 640, -620],
  sun: '#dcefff',
  sunStrength: 1.9,
  sky: '#5f8fd0',
  skyStrength: 0.42,
  bounce: ['#1d5a7a', '#254a86'],
  air: ['#123a5c', '#1b5070'],
  horizon: '#4fc3c9',
  rose: '#2a6fae',
  high: '#0a1c47',
  shine: 0.8,
  windows: '#6fb4ff',
};

export const poolScenery = (gulp: Gulp): Scenery => ({
  look: LOOK,
  parts: (scene, paint, world) => [
    new Plants(scene, paint, world, (x, y) => !SPRINGS.some((eye) => Math.hypot(x - eye.x, y - eye.y) < 215)),
    new Mounds(scene, paint, '#4f7fa6'),
    new Shore(scene, paint),
    new Whirlpools(scene, gulp.pool),
    new GulpBody(scene, gulp),
    new Moons(scene, gulp.pool),
    new Foes(scene),
    new Dolls(scene),
    new PoolThieves(scene),
    new Critters(scene),
  ],
});
// For the Carousel, which borrows them.
export { PoolThieves } from './thieves.ts';
export { Whirlpools } from './water.ts';

// At home the creature lives by itself, small.
export { GulpBody } from './gulp.ts';
