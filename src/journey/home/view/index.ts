import type { Look, Scenery } from '../../../engine/view/index.ts';
import { Critters, Foes, Lake, Plants } from '../../../engine/view/index.ts';
import type { Game } from '../../../engine/sim/index.ts';
import { enter } from '../../../engine/sim/index.ts';
import { PLACES } from '../../places.ts';
import { homeOf } from '../home.ts';
import { BELLS, CUSHIONS, SEATS, SHELF } from '../land.ts';
import type { Toy as ToyType } from './folk.ts';
import { Toy, soul } from './folk.ts';
import { Lodgers } from './lodgers.ts';
import { PALE } from './pale.ts';
import { Sea } from '../../sea.ts';
import type { Honours } from './stands.ts';
import { STAND_HIGH, stands } from './stands.ts';
import { Toys } from './toys.ts';

export type { Honours };
export { PALE };
export { facing } from './stands.ts';
export type { Toy } from './folk.ts';
export { filmAt } from './film.ts';

/** A clear morning by the sea. */
const LOOK: Look = {
  clay: '#f7ecdc',
  sunFrom: [-560, 560, -380],
  sun: '#ffe6bb',
  sunStrength: 2.3,
  sky: '#c4e2ff',
  skyStrength: 0.5,
  bounce: ['#9fb7cf', '#e3c8b0'],
  air: ['#a9e2f2', '#8fdcf2'],
  horizon: '#ffe2b4',
  rose: '#7fd0f5',
  high: '#2f93e8',
  // Only light in the air: there is enough to look at.
  floats: 'specks',
};

export interface Belongings {
  honours: Record<string, Honours>;
  /** The charms you have found, in the order of the shelf. */
  found: readonly string[];
}

export interface HomeScenery extends Scenery {
  toys: ToyType[];
}

export function homeScenery(game: Game, { honours, found }: Belongings): HomeScenery {
  const home = homeOf(game.world);
  const isHome = (land: string): boolean =>
    home.residents.some(({ seat, isHome }) => seat.land === land && isHome);
  const freed = SEATS.map(({ land }) => land).filter(isHome);
  const open = home.gates.filter(({ isOpen }) => isOpen).map(({ seat }) => seat.land);
  const souls = PLACES.filter(({ country }) => isHome(country.land.id)).map(({ country }) => soul(country));
  enter(game.country);
  PALE.value.fill(0);
  const toys: ToyType[] = [];
  const canGrow = (x: number, y: number): boolean => {
    const far = Math.hypot(x, y);
    if (far < 400) return false;
    const clear = (spots: readonly { x: number; y: number }[], r: number): boolean =>
      !spots.some((spot) => Math.hypot(spot.x - x, spot.y - y) < r);
    return (
      clear(SEATS, 118) &&
      clear(
        SEATS.map(({ gate }) => gate),
        96,
      ) &&
      clear(BELLS, 46) &&
      clear(CUSHIONS, 92) &&
      clear(SHELF, 48)
    );
  };
  return {
    look: LOOK,
    toys,
    parts: (scene, paint, world) => {
      scene.add(stands(freed, open, honours, found.length));
      toys.push(
        ...souls.map(
          (each) =>
            new Toy(scene, each, () =>
              homeOf(game.world).residents.find(({ seat }) => seat.land === each.seat.land),
            ),
        ),
      );
      return [
        new Sea(scene),
        new Plants(scene, paint, world, canGrow, { tufts: 1500, blossoms: 230 }),
        new Lake(scene),
        new Toys(scene, () => homeOf(game.world), open, found),
        ...toys,
        new Lodgers(scene, () => homeOf(game.world)),
        new Foes(scene),
        new Critters(scene, {
          many: 26,
          from: 26,
          to: 66,
          // Somebody has to keep the seats of those still to come.
          seats: SEATS.filter(({ land }) => !freed.includes(land)).map(({ x, y }) => ({
            x,
            y,
            high: STAND_HIGH + 1,
          })),
        }),
      ];
    },
  };
}
