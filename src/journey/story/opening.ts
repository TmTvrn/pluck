// How it began, told without a word. Everybody is at home and plays with the top; bottles come up out of the sea and drink
// the island white, slice after slice, and pour what they stole into the creatures till these are frightened of
// themselves; one last bottle wants the last bit of colour too, and gets a surprise. Then the top sets off.
// The home it happens in was made for it alone, so it may do with that world as it likes.
import { clamp, smoothBetween } from '../../math/index.ts';
import type { Foe, GameEvent, World } from '../../engine/model/index.ts';
import { HOME_LAND, SEATS, homeOf, sliceOf } from '../home/index.ts';
import type { HomeScenery } from '../home/view/index.ts';
import { PALE } from '../home/view/index.ts';
import type { Mark, Moment, Scene } from './theatre.ts';
import { along, passes } from './theatre.ts';
import type { Wave } from './wave.ts';

export const OPENS = 25.2;
/** When the bottles come, when the first slice goes, and how long each takes. */
const [COMES, DRINKS, EACH] = [6.7, 8.7, 0.95];
const POURS = 1.15;
const SILENCE = DRINKS + EACH * 6 + 0.5;
const CREEPS = SILENCE + 0.9;
const BANG = CREEPS + 2.3;
const LEAVES = BANG + 1.7;
const WINKS = LEAVES + 1.9;
const JUMPS = WINKS + 1.5;

const GATE = SEATS[2]!.gate;
const polar = (degrees: number, r: number): readonly [number, number] => [
  Math.cos((degrees * Math.PI) / 180) * r,
  Math.sin((degrees * Math.PI) / 180) * r,
];
/** Where the top is, and when. The bells stand at 336, so at 302 it touches every one of them. */
const BELL = (i: number): number => 1.35 + i * 0.24;
const [BUD, STILL] = [SEATS[3]!, SEATS[2]!];
type Step = readonly [t: number, x: number, y: number];
const ROUTE: readonly Step[] = [
  [0, 0, 290],
  [0.5, -60, 300],
  [1, -240, 190],
  ...Array.from({ length: 8 }, (_, i): Step => [BELL(i), ...polar(-192 + i * (204 / 7), 296)]),
  [3.5, 300, -190],
  [4, BUD.x * 0.83, BUD.y * 0.83],
  [4.85, STILL.x * 0.82 + 20, STILL.y * 0.82],
  [6.15, 0, 180],
  [6.9, 0, 120],
  [LEAVES, 0, 120],
  [LEAVES + 0.7, -120, -120],
  [WINKS - 0.3, GATE.x * 0.82, GATE.y * 0.82],
  [JUMPS, GATE.x * 0.82, GATE.y * 0.82],
  [JUMPS + 0.55, GATE.x, GATE.y],
  [OPENS + 1, GATE.x, GATE.y],
];
/** Hops: from when to when, and how high. */
const HOPS: readonly (readonly [number, number, number])[] = [
  [4, 4.85, 210],
  [4.85, 6.15, 330],
  [6.15, 6.5, 26],
  [BANG + 0.05, BANG + 0.75, 150],
  [WINKS, WINKS + 0.5, 62],
  [JUMPS, JUMPS + 1.1, 84],
];

/** The camera. Way, far, high, and what it looks at. */
const PATH: readonly Mark[] = [
  [0, 0.09, 1650, 640, 0, 40, 30],
  [2.2, -0.12, 1120, 480, 0, 40, -60],
  [3.6, 0.1, 1050, 430, 60, 40, -180],
  [4.9, 0.18, 1120, 330, 20, 130, -230],
  [6.2, 0, 1000, 300, 0, 90, 60],
  [7.4, -0.06, 760, 150, -30, 52, 330],
  [DRINKS, -0.35, 900, 430, -330, 30, 20],
  [DRINKS + 1.7, -0.3, 980, 420, -420, 40, -200],
  [DRINKS + 3, 0, 1050, 430, -60, 50, -390],
  [DRINKS + 4.4, 0.3, 980, 420, 380, 40, -260],
  [SILENCE - 0.4, 0.2, 1500, 900, 60, 0, -20],
  [CREEPS + 0.3, 0, 560, 190, 0, 34, 110],
  [BANG - 0.2, -0.3, 440, 120, 16, 42, 108],
  [BANG + 0.6, -0.05, 900, 330, 0, 70, 60],
  [LEAVES + 0.6, 0.1, 900, 360, -110, 40, -130],
  // Down the lane between its two neighbours and over the big hand.
  [WINKS, 0.3, 470, 285, GATE.x, 58, GATE.y],
  [JUMPS, 0.32, 430, 255, GATE.x, 66, GATE.y],
  [JUMPS + 0.8, 0.42, 270, 150, GATE.x, 62, GATE.y],
  [OPENS, 0.567, 62, 64, GATE.x, 61, GATE.y],
];
/** Calm: one place high up, and one near the top. Nothing flies. */
const CALM: readonly Mark[] = [
  [0, 0.05, 1650, 640, 0, 40, 30],
  [SILENCE - 0.4, 0.05, 1650, 700, 0, 40, 0],
  [CREEPS + 0.6, 0, 760, 280, 0, 40, 100],
  [LEAVES, 0, 760, 280, 0, 40, 100],
  [WINKS, 0.15, 700, 260, GATE.x * 0.8, 40, GATE.y * 0.8],
  [OPENS, 0.15, 640, 220, GATE.x * 0.95, 50, GATE.y * 0.95],
];

export function opening(
  world: World,
  home: HomeScenery,
  wave: Wave,
  ends: (isSkipped: boolean) => void,
): Scene {
  const thieves = bottles();
  const last = thief(99, 'rival', 0, 0);
  const residents = homeOf(world).residents;
  const { gates, bells } = homeOf(world);
  let turn = 0;
  let before = { x: 0, y: 290 };
  world.phase = 'title';
  return {
    name: 'opening',
    lasts: OPENS,
    holds: true,
    deaf: 0.5,
    ends,
    film: ({ t, calm }) => ({
      ...along(calm ? CALM : PATH, t),
      // The end is seen from before the gate, wherever that is.
      share: 1,
    }),
    pose(moment, tells) {
      const { t, dt } = moment;
      const { top, paint } = world;
      const say = (type: GameEvent['type'], x: number, y: number, more: Partial<GameEvent> = {}): void =>
        void tells.push({ type, x, y, ...more });

      // The top.
      const [x, y] = along2(ROUTE, t);
      const speed = dt > 0 ? { vx: (x - before.x) / dt, vy: (y - before.y) / dt } : { vx: 0, vy: 0 };
      before = { x, y };
      const isWild = t > BANG - 0.7 && t < LEAVES;
      turn += dt * (isWild ? 26 : 11);
      let lift = 0;
      for (const [from, to, high] of HOPS)
        if (t > from && t < to) {
          const share = (t - from) / (to - from);
          lift = Math.max(1, 4 * high * share * (1 - share));
        }
      Object.assign(top, {
        x,
        y,
        ...speed,
        turn,
        lift,
        groove: -1,
        safe: 0,
        spin: isWild ? 1 : 0.4,
        down: -1,
      });
      top.charge = t > BANG - 0.9 && t < BANG ? clamp((t - BANG + 0.9) / 0.8, 0, 1.2) : 0;
      if (t > JUMPS + 0.58) top.lift = 0.02;

      // The bells it runs along, and those who play with it.
      bells.forEach((bell, i) => {
        bell.since += dt;
        if (!passes(moment, BELL(i))) return;
        Object.assign(bell, { since: 0, force: 0.8, way: Math.atan2(bell.y, bell.x) });
        say('chime', bell.x, bell.y, { n: i + 1, size: 0.6, angle: 0 });
      });
      residents.forEach((it) => (it.since += dt));
      const bump = (which: number, at: number, act: () => void): void => {
        if (!passes(moment, at)) return;
        Object.assign(residents[which]!, { since: 0, force: 1 });
        act();
      };
      bump(3, 4, () => say('toss', x, y, { angle: Math.PI, size: 1, n: 1 }));
      bump(2, 4.85, () => say('stalk', x, y, { angle: Math.PI / 2, size: 1 }));
      if (passes(moment, 6.15)) say('land', x, y, { size: 1 });
      gates.forEach((gate, i) => {
        gate.isNext = i === 2 && t > BANG;
        gate.near = i === 2 ? smoothBetween(LEAVES, WINKS, t) : 0;
      });

      // The colour, slice after slice: from the shore to the middle, as if somebody drew off a cloth.
      const goes = (i: number): number => smoothBetween(DRINKS + i * EACH, DRINKS + i * EACH + POURS, t);
      const rest = smoothBetween(DRINKS + 1, SILENCE - 0.6, t);
      const back = smoothBetween(BANG, BANG + 0.7, t);
      const { x0, y0 } = HOME_LAND.bounds;
      if (t > COMES)
        for (let i = 0; i < paint.amount.length; i++) {
          const px = x0 + ((i % paint.columns) + 0.5) * paint.cell;
          const py = y0 + (Math.floor(i / paint.columns) + 0.5) * paint.cell;
          const far = Math.hypot(px, py);
          const slice = sliceOf(px, py);
          const ragged = 40 * Math.sin(Math.atan2(py, px) * 13) + 24 * Math.sin(px * 0.03 + py * 0.05);
          const gone = slice < 0 ? rest : goes(slice);
          // Drawn in from outside. What is left at the end is a small round about the top.
          const edge = 1250 - gone * 1300 + ragged;
          let amount = far < edge ? 1 : 0;
          const near = Math.hypot(px, py - 120);
          amount = Math.max(
            amount,
            near < 118 + ragged * 0.2 + 300 * back ? smoothBetween(DRINKS + 2, SILENCE - 1, t) : 0,
          );
          for (const { x: fx, y: fy, isDrinking, full } of [thieves[0]!])
            if (isDrinking && Math.hypot(px - fx, py - fy) < 40 + 90 * full) amount = 0;
          paint.amount[i] = amount;
        }
      paint.share = clamp(1 - rest, 0, 1);
      for (let i = 0; i < 6; i++) PALE.value[i] = goes(i);
      PALE.value[2] = goes(2) * (1 - smoothBetween(BANG + 0.6, LEAVES + 0.6, t));
      PALE.value[6] = rest;
      for (let i = 0; i < 6; i++)
        if (passes(moment, DRINKS + i * EACH + 0.15)) {
          const { x: sx, y: sy } = SEATS[i]!;
          say('blanch', sx, sy, { size: 420 });
        }

      // The bottles.
      world.foes = [];
      thieves.forEach((it, i) => act(it, i, moment, say) && world.foes.push(it));
      if (t > CREEPS && t < BANG) {
        creep(last, t);
        world.foes.push(last);
      }
      if (passes(moment, CREEPS)) say('foe-rise', last.x, last.y);
      if (passes(moment, BANG - 0.9)) say('charged', x, y);
      if (passes(moment, BANG)) {
        say('whirl', x, y, { size: 260, n: 1, angle: 1 });
        say('foe-burst', last.x, last.y, { tint: 1 });
        say('bloom', x, y, { size: 420 });
        wave.blow(last);
      }
      if (passes(moment, WINKS)) {
        say('chime', x, y, { n: 5, size: 0.5 });
        say('near', x, y);
      }
      if (passes(moment, WINKS + 0.22)) say('chime', x, y, { n: 8, size: 0.6 });
      if (passes(moment, JUMPS)) say('dash', x, y, { angle: -2 });
      if (passes(moment, JUMPS + 0.5)) say('sink', GATE.x, GATE.y, { tint: 1 });

      // Fuller with every bottle that is emptied into them.
      for (const toy of home.toys) {
        const i = SEATS.findIndex(({ land }) => land === toy.soul.seat.land);
        const from = DRINKS + i * EACH + POURS;
        toy.full =
          0.5 * smoothBetween(from, from + 0.35, t) + 0.5 * smoothBetween(from + 0.55, from + 0.9, t);
      }
      return undefined;
    },
  };
}

/** Straight lines rounded off, so that nothing swings out past where it should be. */
function along2(route: readonly Step[], t: number): [number, number] {
  let i = 0;
  while (i < route.length - 2 && t > route[i + 1]![0]) i++;
  const at = (k: number): Step => route[clamp(k, 0, route.length - 1)]!;
  const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
  const span = c[0] - b[0];
  const s = clamp((t - b[0]) / span, 0, 1);
  const one = (k: 1 | 2): number => {
    const slope = (p: Step, n: Step): number => ((n[k] - p[k]) / (n[0] - p[0] || 1)) * span;
    // Where it stands still before or after, it stops there.
    const [m0, m1] = [
      isStill(a, b) || isStill(b, c) ? 0 : slope(a, c),
      isStill(b, c) || isStill(c, d) ? 0 : slope(b, d),
    ];
    const [s2, s3] = [s * s, s * s * s];
    return (2 * s3 - 3 * s2 + 1) * b[k] + (s3 - 2 * s2 + s) * m0 + (3 * s2 - 2 * s3) * c[k] + (s3 - s2) * m1;
  };
  return [one(1), one(2)];
}
const isStill = (a: Step, b: Step): boolean => a !== b && a[1] === b[1] && a[2] === b[2];

function thief(id: number, kind: Foe['kind'], x: number, y: number): Foe {
  return {
    id,
    kind,
    home: { x, y },
    x,
    y,
    vx: 0,
    vy: 0,
    r: 26,
    life: 3,
    mood: 'idle',
    since: 0,
    rest: 9,
    fright: 0,
    alert: -1,
    leg: 0,
    angle: 0,
    turn: 0,
    full: 0,
    isDrinking: false,
  };
}

/** The first comes by itself. Then two for every slice. */
function bottles(): Foe[] {
  const all = [thief(1, 'rival', -110, 560)];
  SEATS.forEach(({ way }, i) => {
    for (const side of [-1, 1]) {
      const angle = way + side * 0.2 - 0.1;
      all.push(
        thief(
          10 + i * 2 + (side + 1) / 2,
          side < 0 ? 'rival' : 'bearer',
          Math.cos(angle) * 690,
          Math.sin(angle) * 690,
        ),
      );
    }
  });
  return all;
}

/** What each of them does at this moment. Says whether it is there at all. */
function act(
  it: Foe,
  i: number,
  moment: Moment,
  say: (type: GameEvent['type'], x: number, y: number, more?: Partial<GameEvent>) => void,
): boolean {
  const { t } = moment;
  const first = i === 0;
  const which = Math.floor((i - 1) / 2);
  const side = i % 2 ? 0 : 1;
  const comes = first ? COMES : COMES + 1.2 + which * 0.16 + side * 0.1;
  if (t < comes) return false;
  if (passes(moment, comes)) say('foe-rise', it.home.x, it.home.y);
  const age = t - comes;
  it.mood = age < 0.5 ? 'rising' : 'idle';
  it.since = age;
  const seat = first ? { x: 0, y: 0 } : SEATS[which]!;
  const drinks = first ? COMES + 0.9 : DRINKS + which * EACH;
  const pours = first ? 99 : drinks + POURS + side * 0.55;
  const isFull = t > drinks;
  it.isDrinking = isFull && t < drinks + POURS;
  it.full = clamp((t - drinks) / POURS, 0, 1) * (1 - smoothBetween(pours, pours + 0.35, t));
  // Up to the creature with it, and off again.
  const goes = smoothBetween(pours - 0.45, pours, t) * (1 - smoothBetween(pours + 0.4, pours + 1, t));
  const [ox, oy] = [Math.cos(it.id * 2) * 34, 0];
  const wander = first ? smoothBetween(COMES + 0.45, COMES + 0.9, t) : 0;
  const [bx, by] = [it.home.x + (first ? 50 * wander : 0), it.home.y - (first ? 60 * wander : 0)];
  const away = Math.hypot(it.home.x - seat.x, it.home.y - seat.y) || 1;
  const [nx, ny] = [
    seat.x + ((it.home.x - seat.x) / away) * 96 + ox * 0.4,
    seat.y + ((it.home.y - seat.y) / away) * 96 + oy + 50,
  ];
  const [x, y] = [bx + (nx - bx) * goes, by + (ny - by) * goes];
  [it.vx, it.vy] = [(x - it.x) * 20, (y - it.y) * 20];
  [it.x, it.y] = [x, y];
  it.angle = Math.atan2(seat.y - y, seat.x - x);
  if (!first && passes(moment, pours)) say('boss-hit', seat.x, seat.y, { size: 0.3 });
  // Then it makes itself scarce. The first stays, and looks at what it has done.
  return t < Math.min(pours + 1.3, SILENCE + 0.2);
}

/** On tiptoe, three steps and a stop, until it stands right over you. */
function creep(it: Foe, t: number): void {
  const age = t - CREEPS;
  const steps = Math.min(4, Math.floor(age / 0.4) + smoothBetween(0, 0.6, (age % 0.4) / 0.4));
  const y = 120 - 62 - (4 - steps) * 62;
  [it.vx, it.vy] = [0, (y - it.y) * 14];
  Object.assign(it, { x: 84 - steps * 6, y, angle: Math.PI / 2, since: age });
  it.mood = age < 0.35 ? 'rising' : t > BANG - 0.5 ? 'dizzy' : 'idle';
  it.fright = t > BANG - 0.9 ? 1 : 0;
  it.isDrinking = age > 1.65 && t < BANG - 0.8;
  it.full = 0;
}
