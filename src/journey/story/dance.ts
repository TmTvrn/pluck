// The end of the journey: they come down off their stands, dance round you, throw you up, and stand still for one picture.
import { during, smoothBetween } from '../../math/index.ts';
import type { GameEvent, World } from '../../engine/model/index.ts';
import { SEATS, homeOf } from '../home/index.ts';
import type { HomeScenery } from '../home/view/index.ts';
import type { Mark, Scene } from './theatre.ts';
import { along, passes } from './theatre.ts';

export const DANCES = 23;
/** Seconds of a beat, when they start, change round, throw you and stand together. */
const BEAT = 0.48;
const [ROUND, TURNS, THROWS, STANDS] = [2.2, 8.2, 14.2, 16.6];
const RING = 330;
/** A little song that goes up and comes home: notes of the bells. */
const TUNE = [1, 3, 5, 6, 5, 3, 4, 2, 1, 3, 5, 8, 6, 5, 3, 1];

const PATH: readonly Mark[] = [
  [0, 0.1, 1650, 640, 0, 40, 30],
  [2.4, 0.2, 1250, 430, 0, 110, -10],
  [6, 0.6, 1160, 340, 0, 130, 0],
  [10, -0.35, 1180, 420, 0, 120, 0],
  [THROWS, -0.2, 1050, 260, 0, 130, 0],
  [THROWS + 1.1, -0.1, 1150, 250, 0, 200, 0],
  [STANDS + 1, 0, 1060, 250, 0, 122, 40],
  [DANCES, 0, 985, 225, 6, 116, 40],
];
const CALM: readonly Mark[] = [
  [0, 0, 1500, 560, 0, 40, 0],
  [3, 0, 1350, 480, 0, 60, 0],
  [STANDS, 0, 1350, 480, 0, 60, 0],
  [DANCES, 0, 1150, 360, 0, 80, 30],
];
/** Where each stands for the picture: the big ones at the back. */
const PICTURE: readonly (readonly [number, number])[] = [
  [-370, 60],
  [-205, 0],
  [-20, -90],
  [140, 10],
  [285, -40],
  [388, 74],
];

export function dance(world: World, home: HomeScenery, ends: (isSkipped: boolean) => void): Scene {
  const { bells } = homeOf(world);
  let turn = 0;
  return {
    name: 'dance',
    lasts: DANCES,
    holds: true,
    deaf: 1,
    ends(isSkipped) {
      for (const { move } of home.toys) Object.assign(move, { x: 0, y: 0, up: 0, turn: 0, squash: 0 });
      ends(isSkipped);
    },
    film: ({ t, calm }) => ({ ...along(calm ? CALM : PATH, t), share: 1 }),
    pose(moment, tells) {
      const { t, dt, calm } = moment;
      const { top } = world;
      const say = (type: GameEvent['type'], x: number, y: number, more: Partial<GameEvent> = {}): void =>
        void tells.push({ type, x, y, ...more });
      // You, in the middle; up in the air once; and in front for the picture.
      const front = smoothBetween(STANDS - 0.2, STANDS + 0.8, t);
      const start = 1 - smoothBetween(0.3, 1.8, t);
      const share = (t - THROWS) / 1.7;
      const lift = share > 0 && share < 1 ? Math.max(1, 4 * 420 * share * (1 - share)) : 0;
      turn += dt * (12 + 10 * during(ROUND, ROUND + 1, STANDS, STANDS + 1, t));
      Object.assign(top, {
        x: 0,
        y: 290 * start + 210 * front,
        vx: 0,
        vy: 0,
        lift,
        turn,
        spin: 1,
        groove: -1,
        down: -1,
      });
      if (passes(moment, THROWS)) say('toss', 0, 0, { angle: 0, size: 1, n: 1 });
      if (passes(moment, THROWS + 1.7)) {
        say('land', 0, 0, { size: 1 });
        say('bloom', 0, 0, { size: 520 });
      }

      const beat = (t - ROUND) / BEAT;
      for (const bell of bells) bell.since += dt;
      if (t > ROUND && t < STANDS && Math.floor(beat) !== Math.floor(beat - dt / BEAT)) {
        const note = TUNE[Math.floor(beat) % TUNE.length]!;
        const bell = bells[note - 1]!;
        Object.assign(bell, { since: 0, force: 0.7, way: 0 });
        say('chime', bell.x, bell.y, { n: note, size: 0.45 });
      }
      // Round one way, and round the other.
      const gone = 0.52 * (Math.min(t, TURNS) - ROUND) - 0.62 * Math.max(0, Math.min(t, THROWS) - TURNS);
      const isOut = smoothBetween(ROUND - 1.4, ROUND, t);
      const together = smoothBetween(STANDS - 0.6, STANDS + 0.5, t);
      for (const { move, soul } of home.toys) {
        const i = SEATS.findIndex(({ land }) => land === soul.seat.land);
        const { x, y, way } = soul.seat;
        const angle = way + gone;
        // In to the middle all together, and out again, on every eighth beat.
        const closer = 70 * Math.max(0, Math.sin((beat * Math.PI) / 4)) * (t > ROUND ? 1 - together : 0);
        const own = [Math.cos(angle) * (RING - closer), Math.sin(angle) * (RING - closer)] as const;
        const picture = PICTURE[i]!;
        const [px, py] = [
          own[0] + (picture[0] - own[0]) * together,
          own[1] + (picture[1] - own[1]) * together,
        ];
        const step = Math.abs(Math.sin((beat + (i % 2) * 0.5) * Math.PI));
        const isDancing = t > ROUND ? 1 - 0.72 * smoothBetween(STANDS, STANDS + 0.6, t) : 0;
        const heave = during(THROWS - 0.35, THROWS - 0.05, THROWS, THROWS + 0.25, t);
        const [sx, sy] = [(px - x) * isOut, (py - y) * isOut];
        Object.assign(move, {
          x: sx,
          y: sy,
          up:
            -24 * isOut +
            150 * Math.sin(Math.PI * isOut) +
            (calm ? 14 : 52) * step * isDancing +
            90 * Math.sin(Math.PI * together),
          turn: calm ? 0 : 0.3 * Math.sin(beat * Math.PI * 0.5 + i) * isDancing,
          squash: 0.16 * (1 - step) * isDancing + 0.4 * heave,
        });
      }
      return undefined;
    },
  };
}

/** The words over it: when each comes, and when it goes. */
export const CREDITS: readonly (readonly [from: number, to: number, small: string, big: string])[] = [
  [3, 7.4, '', 'Everybody is home'],
  [8.6, 13.4, 'A game by', 'Steven Casteel'],
  [17.6, DANCES + 9, '', 'Thank you for playing'],
];
