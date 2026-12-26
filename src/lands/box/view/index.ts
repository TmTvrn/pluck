import type { Look, Scenery } from '../../../engine/view/index.ts';
import { Critters, Foes, Dolls, Mounds, Plants } from '../../../engine/view/index.ts';
import type { Hum } from '../sim/index.ts';
import { COURSES } from '../sim/index.ts';
import { Chimes } from './chimes.ts';
import { HumBody } from './hum.ts';
import { Marks } from './marks.ts';
import { SCROLLS } from './scrolls.ts';
import { BoxThieves } from './thieves.ts';
import { Works } from './works.ts';

/** Rose lacquer with gold drawn on it, just as the sun comes up. */
const LOOK: Look = {
  clay: '#f0a0a8',
  sunFrom: [-520, 420, -560],
  sun: '#ffdca0',
  sunStrength: 2.25,
  sky: '#ffd9e6',
  skyStrength: 0.5,
  bounce: ['#b86a8c', '#d98aa0'],
  air: ['#ffcbb8', '#ffd9c0'],
  horizon: '#fff0b0',
  rose: '#ff9a9e',
  high: '#7a6fd0',
  pattern: SCROLLS,
};
const bars = COURSES.flatMap((course) => course.bars);

export const boxScenery = (hum: Hum): Scenery => ({
  look: LOOK,
  parts: (scene, paint, world) => [
    // Nothing grows through the chimes.
    new Plants(scene, paint, world, (x, y) => !bars.some((bar) => Math.hypot(bar.x - x, bar.y - y) < 76)),
    new Mounds(scene, paint, '#d9546f'),
    new Works(scene, paint, hum),
    new Chimes(scene, hum.box),
    new HumBody(scene, hum),
    new Marks(scene, hum),
    new Foes(scene),
    new Dolls(scene),
    new BoxThieves(scene),
    new Critters(scene),
  ],
});
// For the Carousel, which borrows them.
export { Chimes } from './chimes.ts';
export { Marks as BoxMarks } from './marks.ts';
export { BoxThieves } from './thieves.ts';

// At home the creature lives by itself, small.
export { HumBody } from './hum.ts';
