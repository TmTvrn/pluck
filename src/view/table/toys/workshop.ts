// Where the toys are made: the materials they share, and the pools that draw all toys of one shape at once.
import * as THREE from 'three';
import { InstancePool, lathe, slab, swayInWind } from '../../geometry/index.ts';
import { crystal, matte, steel } from '../../materials/index.ts';

export const QUARTER_TURN = Math.PI / 2;

/** Camera distances beyond which toys are drawn with fewer sides, sooner on a slow machine. */
const ROUGH_BEYOND = 1850;
const ROUGH_BEYOND_WHEN_SLOW = 1500;
/** Camera distances beyond which nothing throws a shadow, and small pieces are left out. Only the ending goes so far back. */
const NO_SHADOWS_BEYOND = 2600;
const NO_SMALL_PIECES_BEYOND = 3800;

interface PieceOptions {
  material: THREE.Material;
  /** How many can be drawn at once. */
  most: number;
  /** It never takes a tint. */
  plain?: boolean;
  shadow?: boolean;
  /** Its material bows: see Workshop.stretched. */
  bend?: boolean;
  /** Not worth drawing from as far back as the ending goes. */
  isSmall?: boolean;
  /** Still throws a shadow when the lens is pulled back in play. */
  keepsShadow?: boolean;
}
interface Piece {
  pool: InstancePool;
  isSmall: boolean;
  keepsShadow: boolean;
}

export class Workshop {
  /** Rubber and plastic, for shapes made by fuse(). */
  readonly rubber = matte({ color: '#fff', mixed: true, scale: 0.3 });
  /** The same, bowing along its length by the last argument of put(). */
  readonly stretched = swayInWind(matte({ color: '#fff', mixed: true, scale: 0.3 }));
  readonly metal = steel(0.14);
  readonly glass = crystal({ color: '#ffffff', deep: '#7d6f9a', size: 15 });
  private readonly pieces: Piece[] = [];

  constructor(private readonly scene: THREE.Scene) {}

  /** Makes a piece that toys are put together from. Give a function to have it made twice: fine, and with fewer sides. */
  make(
    shape: THREE.BufferGeometry | ((mould: ToyMould) => THREE.BufferGeometry),
    options: PieceOptions,
  ): InstancePool {
    const { material, most, isSmall = false, keepsShadow = false, ...rest } = options;
    const isFunction = typeof shape === 'function';
    const fine = isFunction ? shape(new ToyMould(true)) : shape;
    const rough = isFunction ? shape(new ToyMould(false)) : undefined;
    const pool = new InstancePool(this.scene, fine, material, most, { ...rest, rough });
    this.pieces.push({ pool, isSmall, keepsShadow });
    return pool;
  }

  /** Clears the table for a new frame, seen from `distance`. */
  begin(distance: number, quality: number): void {
    const isRough = distance > (quality > 0.8 ? ROUGH_BEYOND : ROUGH_BEYOND_WHEN_SLOW);
    const canKeepShadows = distance <= NO_SHADOWS_BEYOND;
    for (const { pool, keepsShadow } of this.pieces) {
      pool.begin();
      pool.setDistant(isRough, canKeepShadows && keepsShadow);
    }
  }

  /** Sends everything put since begin() to be drawn. */
  end(distance: number): void {
    const leaveOutSmall = distance > NO_SMALL_PIECES_BEYOND;
    for (const { pool, isSmall } of this.pieces) {
      if (leaveOutSmall && isSmall) pool.mesh.visible = false;
      else pool.end();
    }
  }
}

/** The basic shapes, with many sides or few. */
export class ToyMould {
  constructor(readonly isFine: boolean) {}

  slab(width: number, height: number, depth: number, bevel: number): THREE.BufferGeometry {
    return slab(width, height, depth, this.isFine ? bevel : Math.min(bevel, 2.4));
  }

  lathe(profile: readonly (readonly number[])[], round: number, sides: number): THREE.BufferGeometry {
    if (this.isFine) return lathe(profile, round, sides);
    return lathe(profile, 0, Math.max(8, Math.round(sides * 0.45)));
  }

  /** A ring lying flat at height y. */
  tyre(
    radius: number,
    thickness: number,
    y: number,
    around = this.isFine ? 40 : 18,
    across = this.isFine ? 10 : 5,
  ): THREE.BufferGeometry {
    return new THREE.TorusGeometry(radius, thickness, across, around)
      .rotateX(QUARTER_TURN)
      .translate(0, y, 0);
  }

  /** A band one unit long, with enough cuts along it to bow. */
  strap(height: number, width: number): THREE.BufferGeometry {
    const [sides, cuts] = this.isFine ? [10, 12] : [6, 6];
    return new THREE.CylinderGeometry(1, 1, 1, sides, cuts, false)
      .rotateZ(QUARTER_TURN)
      .scale(1, height / 2, width / 2);
  }
}
