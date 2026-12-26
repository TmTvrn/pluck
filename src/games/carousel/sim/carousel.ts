// The Carousel: a floor from every land, and no end. It borrows the toys of all of them, laid out anew, and their thieves.
import { TAU } from '../../../math/index.ts';
import type { World } from '../../../engine/model/index.ts';
import { GARDEN, layWind, toysOf } from '../../../lands/garden/sim/index.ts';
import type { Cup } from '../../../lands/garden/sim/index.ts';
import { MUSICBOX, boxOf } from '../../../lands/box/sim/index.ts';
import type { Row } from '../../../lands/box/sim/index.ts';
import { LOOM, silkOf, spin } from '../../../lands/loom/sim/index.ts';
import { MOONPOOL, poolOf } from '../../../lands/pool/sim/index.ts';
import { WHEELHOUSE, worksOf } from '../../../lands/wheel/sim/index.ts';
import type { Country } from '../../../engine/sim/index.ts';
import { FOES, dollLife, makeFoe } from '../../../engine/sim/index.ts';
import { RINK_LAND, WELLS, WHEEL_GROOVE, WHEEL_R, floorOf, wellGroove } from './land.ts';
import { Rounds } from './rounds.ts';

const LANDS = [GARDEN, WHEELHOUSE, LOOM, MOONPOOL, MUSICBOX];
const all = new WeakMap<World, Rounds>();
export const roundsOf = (world: World): Rounds => all.get(world)!;

export const CAROUSEL: Country = {
  land: RINK_LAND,
  first: [],
  second: RINK_LAND.hollows.map(() => []),
  kinds: Object.assign({}, ...LANDS.map(({ kinds }) => kinds)) as NonNullable<Country['kinds']>,
  creature(world) {
    layToys(world);
    const rounds = new Rounds(world);
    all.set(world, rounds);
    rounds.make = (_world, born) => makeFoe(born);
    rounds.lifeOf = (kind) =>
      kind === 'doll'
        ? dollLife(rounds.round < 9 ? 1 : 2)
        : Math.round((CAROUSEL.kinds?.[kind]?.life ?? PLAIN[kind]!) * rounds.tougher);
    // Every floor but the first is somebody else's until you get there.
    world.secondAt.fill(0);
    return rounds;
  },
  update(world, intent, dt) {
    for (const land of LANDS) land.update?.(world, intent, dt);
  },
  waiting: (world, which) => all.get(world)?.next(which) ?? [],
  heat: (world) => all.get(world)?.heat(),
  sign(world) {
    const rounds = all.get(world);
    if (!rounds?.round) return undefined;
    const left = rounds.left(world);
    const { name } = RINK_LAND.hollows[rounds.which]!;
    const more = left > 2 ? '' : left > 1 ? ' · 2 falls left' : left ? ' · last chance' : '';
    return { which: rounds.which, name: `${rounds.round} · ${name}${more}`, won: `Round ${rounds.round}!` };
  },
  verdict(world) {
    const { round } = all.get(world)!;
    return { title: `Round ${round}`, round };
  },
};
const PLAIN: Record<string, number> = {
  rival: FOES.rivalLife + 3,
  pod: FOES.podLife + 5,
  bearer: FOES.bearerLife + 3,
};

function layToys(world: World): void {
  const flowers = floorOf('flowers');
  const toys = toysOf(world);
  // A wind goes round behind the flowers.
  toys.winds = [
    layWind({
      through: Array.from({ length: 16 }, (_, i): [number, number] => {
        const angle = (i / 16) * TAU;
        return [flowers.x + Math.cos(angle) * 590, flowers.y + Math.sin(angle) * 590];
      }),
      half: 62,
      isLoop: true,
    }),
  ];
  toys.cups = Array.from({ length: 5 }, (_, i): Cup => {
    const angle = (i / 5) * TAU - TAU / 4;
    return {
      x: flowers.x + Math.cos(angle) * 400,
      y: flowers.y + Math.sin(angle) * 400,
      isRim: false,
      isOpen: true,
      held: -1,
      came: 0,
      isFast: false,
      rest: 0,
      isLeft: true,
      flung: 0,
    };
  });

  const wheel = floorOf('wheel');
  worksOf(world).wheels = [
    {
      ...wheel,
      r0: 0,
      r: WHEEL_R,
      rest: 0.34,
      groove: WHEEL_GROOVE,
      turn: 0,
      speed: 0.34,
      share: 0,
      held: 0,
      flung: 0,
      gives: 1,
    },
  ];

  const water = floorOf('water');
  poolOf(world).wells = WELLS.map(({ x, y, twin, tint }, i) => ({
    x: water.x + x,
    y: water.y + y,
    twin,
    tint,
    groove: wellGroove(i),
    rest: 0,
    gulped: 0,
  }));

  // Three rows like the blades of a windmill.
  const chimes = floorOf('chimes');
  boxOf(world).rows = [0, 1, 2].map((k): Row => {
    const turn = (k / 3) * TAU + 0.5;
    const bars = Array.from({ length: 7 }, (_, i) => {
      const [along, off] = [-190 + (i / 6) * 420, 250];
      const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
      return { x: chimes.x + cos * along - sin * off, y: chimes.y + sin * along + cos * off, angle: turn };
    });
    return { bars, struck: bars.map(() => -9), last: -1, count: 0, way: 0, rest: 0 };
  });

  // A square of thread round the middle, and a corner post outside each side.
  const loom = floorOf('silk');
  const silk = silkOf(world);
  const post = (angle: number, r: number) => ({
    x: loom.x + Math.cos(angle) * r,
    y: loom.y + Math.sin(angle) * r,
  });
  for (let i = 0; i < 4; i++) {
    const [a, b] = [post((i / 4) * TAU + 0.35, 430), post(((i + 0.62) / 4) * TAU + 0.35, 330)];
    spin(world, a, b, (i * 2) % 5);
    silk.posts.push(a, b);
  }
}
