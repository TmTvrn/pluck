import { BoxMarks, BoxThieves, Chimes } from '../../../lands/box/view/index.ts';
import { boxOf } from '../../../lands/box/sim/index.ts';
import { GardenThieves, ToysView } from '../../../lands/garden/view/index.ts';
import { Silk, SilkMarks, SilkThieves } from '../../../lands/loom/view/index.ts';
import { poolOf } from '../../../lands/pool/sim/index.ts';
import { PoolThieves, Whirlpools } from '../../../lands/pool/view/index.ts';
import { worksOf } from '../../../lands/wheel/sim/index.ts';
import { Discs, WheelThieves } from '../../../lands/wheel/view/index.ts';
import type { Scenery } from '../../../engine/view/index.ts';
import { Critters, Dolls, Foes, Mounds, Plants } from '../../../engine/view/index.ts';
import { Fair } from './fair.ts';
import { FAIR } from './look.ts';

/** Every toy of the journey on one fairground. */
export const rinkScenery = (): Scenery => ({
  look: FAIR,
  parts: (scene, paint, world) => {
    const silk = new Silk(scene);
    const [box, pool, works] = [boxOf(world), poolOf(world), worksOf(world)];
    const isWet = (x: number, y: number): boolean =>
      pool.wells.some((eye) => Math.hypot(x - eye.x, y - eye.y) < 215);
    const isOnChime = (x: number, y: number): boolean =>
      box.rows.some(({ bars }) => bars.some((bar) => Math.hypot(bar.x - x, bar.y - y) < 76));
    return [
      new Plants(scene, paint, world, (x, y) => !isWet(x, y) && !isOnChime(x, y)),
      new Mounds(scene, paint, '#ff9f9a'),
      new Fair(scene, paint, world),
      new ToysView(scene, world),
      new Discs(scene, paint, works, FAIR.clay),
      new Whirlpools(scene, pool, false),
      new Chimes(scene, box),
      new SilkThieves(scene, silk),
      silk,
      new Foes(scene),
      new Dolls(scene),
      new GardenThieves(scene),
      new WheelThieves(scene, works),
      new PoolThieves(scene),
      new BoxThieves(scene),
      new SilkMarks(scene, { feet: [], hoops: [] }),
      new BoxMarks(scene, { box, mood: 'asleep', act: 'fan' }),
      new Critters(scene),
    ];
  },
});
