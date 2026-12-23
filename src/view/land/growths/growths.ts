// What grows here: plants, crystal, and panes of crystal in the floor.
import type * as THREE from 'three';
import { fuse } from '../../geometry/index.ts';
import { crystal, matte } from '../../materials/index.ts';
import type { Footprint, Frame } from '../../stage/index.ts';
import { makeFootprint, measureFootprint } from '../../stage/index.ts';
import type { FloraLand, PlantShape } from './flora/index.ts';
import { FLORA, Mould, pane, splinter } from './flora/index.ts';
import type { GrowthOptions } from './growth-bed.ts';
import { GrowthBed } from './growth-bed.ts';
import type { Beds } from './planting.ts';
import { plantEverything } from './planting.ts';
import { rooted } from './rooted.ts';

/** Room round the screen for tall things and their shadows, and for the view to move before plants are gathered again. */
const MARGIN = 210;
const REGATHER_AFTER = 80;
/** On a slow machine, no more than this many of each kind. */
const MOST_WHEN_SLOW = 60;

const FULL_MOULD = new Mould(1);
const THIN_MOULD = new Mould(0.45);
const THINNEST_MOULD = new Mould(0.35);
const shapes = (plant: PlantShape, thinMould: Mould): Pick<GrowthOptions, 'shape' | 'thinShape'> => ({
  shape: fuse(plant(FULL_MOULD)),
  thinShape: fuse(plant(thinMould)),
});

export class Growths {
  private readonly beds: GrowthBed[] = [];
  private readonly footprint = makeFootprint();
  /** What the view covered when plants were last gathered. */
  private readonly gathered: Footprint = { x0: Infinity, x1: Infinity, y0: Infinity, y1: Infinity };

  constructor(private readonly scene: THREE.Object3D) {
    plantEverything(this.makeBeds());
  }

  private makeBeds(): Beds {
    const tall = rooted(matte({ color: '#fff', mixed: true, scale: 0.3 }), { sway: 0.0011 });
    const low = rooted(matte({ color: '#fff', mixed: true, scale: 0.45 }), { sway: 0.006, liesDown: true });
    const standing = rooted(crystal({ color: '#ffffff', deep: '#6a5f92', size: 26 }), {
      turn: 0.22,
      chimes: true,
    });
    const hanging = rooted(crystal({ color: '#ffffff', deep: '#6a5f92', size: 14 }), {
      turn: 0.9,
      hover: 34,
      chimes: true,
    });
    const inFloor = rooted(crystal({ color: '#ffffff', deep: '#4a3f78', size: 34 }), { chimes: true });

    const tallBed = (plant: PlantShape): GrowthBed =>
      this.bed({ ...shapes(plant, THIN_MOULD), material: tall, most: 130, castShadow: true });
    const landBeds = (land: FloraLand): Beds['lands'][FloraLand] => {
      const flora = FLORA[land];
      return {
        tall: [tallBed(flora.tall[0]), tallBed(flora.tall[1])],
        low: this.bed({
          ...shapes(flora.low, THINNEST_MOULD),
          material: low,
          most: 240,
          hiddenBeyond: 4200,
          castShadow: false,
        }),
        crystal: this.bed({ shape: flora.crystal(), material: standing, most: 110, castShadow: true }),
      };
    };
    return {
      lands: {
        suede: landBeds('suede'),
        gill: landBeds('gill'),
        pith: landBeds('pith'),
        marrow: landBeds('marrow'),
        tendon: landBeds('tendon'),
      },
      splinters: this.bed({
        shape: splinter(),
        material: hanging,
        most: 160,
        hiddenBeyond: 5200,
        castShadow: true,
      }),
      panes: this.bed({ shape: pane(), material: inFloor, most: 300, castShadow: false }),
    };
  }

  private bed(options: GrowthOptions): GrowthBed {
    const bed = new GrowthBed(this.scene, options);
    this.beds.push(bed);
    return bed;
  }

  /** Gathers what is near the view, but only once it has moved a good step. */
  update(frame: Frame): void {
    const { footprint, gathered } = this;
    measureFootprint(frame, footprint, MARGIN);
    if (isNear(footprint, gathered)) return;
    Object.assign(gathered, footprint);
    const limit = frame.quality > 0.8 ? Infinity : MOST_WHEN_SLOW;
    for (const bed of this.beds) bed.gather(footprint, limit);
  }
}

const isNear = (a: Footprint, b: Footprint): boolean =>
  Math.abs(a.x0 - b.x0) < REGATHER_AFTER &&
  Math.abs(a.x1 - b.x1) < REGATHER_AFTER &&
  Math.abs(a.y0 - b.y0) < REGATHER_AFTER &&
  Math.abs(a.y1 - b.y1) < REGATHER_AFTER;
