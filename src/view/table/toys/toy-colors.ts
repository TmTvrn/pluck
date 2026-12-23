// What the toys of each land are dyed with. In a still land they are a little faded, like everything there.
import * as THREE from 'three';
import type { LandId, Part } from '../../../model/index.ts';
import { landSpec } from '../../../sim/layout/index.ts';
import { LAND_LOOK } from '../../../theme/index.ts';
import type { LandSpot } from '../../ground/index.ts';
import { LAND_IDS, aliveAt, findPouredLand } from '../../ground/index.ts';
import type { Toy } from './toy.ts';

const DYES = ['main', 'second', 'ground', 'hold', 'crystal', 'flipper'] as const;
export type ToyColors = Record<(typeof DYES)[number], THREE.Color>;

const colorsOf = (land: LandId): ToyColors => {
  const look = LAND_LOOK[land];
  return {
    main: new THREE.Color(look.toyA),
    second: new THREE.Color(look.toyB),
    ground: new THREE.Color(look.mid),
    hold: new THREE.Color(look.hold),
    crystal: new THREE.Color(look.accent),
    flipper: new THREE.Color(look.flipper),
  };
};

export class LandDyes {
  /** How awake each land is, 0..1, by index in LAND_IDS. */
  readonly alive: number[] = LAND_IDS.map(() => -1);
  private readonly full = LAND_IDS.map(colorsOf);
  private readonly faded = LAND_IDS.map(colorsOf);
  private readonly blend = colorsOf('plaster');
  private readonly grey = new THREE.Color();

  /** Fades every land's colours by how still it is. */
  update(lands: readonly { x: number; y: number }[]): void {
    for (let i = 0; i < lands.length; i++) {
      const { x, y } = lands[i]!;
      const alive = aliveAt(x + 400, y, i);
      if (alive === this.alive[i]) continue;
      this.alive[i] = alive;
      for (const dye of DYES) this.fade(this.faded[i]![dye].copy(this.full[i]![dye]), alive);
    }
  }

  private fade(color: THREE.Color, alive: number): void {
    const grey = color.r * 0.3 + color.g * 0.55 + color.b * 0.15;
    color.lerp(this.grey.setRGB(grey, grey, grey), 0.26 * (1 - alive)).multiplyScalar(0.88 + 0.12 * alive);
  }

  ofLand(land: number): ToyColors {
    return this.faded[land]!;
  }

  /** In the last land each toy takes the colours of the land poured there, as it wakes. Good until the next call. */
  ofToy({ part, land, colorLand }: Toy): ToyColors {
    const still = this.faded[land]!;
    if (colorLand === land) return still;
    const alive = aliveAt(part.x, part.y, land);
    if (alive <= 0) return still;
    const poured = this.full[colorLand]!;
    for (const dye of DYES) this.blend[dye].copy(still[dye]).lerp(poured[dye], alive);
    return this.blend;
  }
}

const spot: LandSpot = { land: 0, toSeam: 0 };
/** Index of the land whose colours a part takes once awake. */
export function colorLandOf(part: Part): number {
  if (part.land !== 'plaster') return LAND_IDS.indexOf(part.land);
  const lastLand = landSpec('plaster');
  findPouredLand(part.x - lastLand.x, part.y - lastLand.y, spot);
  return spot.land;
}
