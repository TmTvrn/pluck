// The air and light of the place we look at: a blend of every land's, by nearness.
import * as THREE from 'three';
import type { Camera, World } from '../../model/index.ts';
import type { LandLook } from '../../theme/index.ts';
import { LAND_LOOK } from '../../theme/index.ts';
import { LAND_IDS, aliveAt } from '../ground/index.ts';

const HUES = [
  'sky',
  'fog',
  'horizon',
  'bounce',
  'key',
  'fill',
] as const satisfies readonly (keyof LandLook)[];
type Hue = (typeof HUES)[number];
type LightColors = Record<Hue, THREE.Color>;
const eachHue = (color: (hue: Hue) => THREE.Color): LightColors =>
  Object.fromEntries(HUES.map((hue) => [hue, color(hue)])) as LightColors;

/** Lands with a smaller share than this are left out of the blend. */
const LEAST_SHARE = 0.002;

export class LandLight {
  /** The blend. These objects stay the same, so they may be shared. */
  readonly colors = eachHue(() => new THREE.Color(0, 0, 0));
  /** How awake the lands round here are, 0..1. */
  alive = 0;
  private readonly landColors = LAND_IDS.map((land) =>
    eachHue((hue) => new THREE.Color(LAND_LOOK[land][hue])),
  );
  /** By nearness, to be divided by their sum. */
  private readonly weights = new Float32Array(LAND_IDS.length);
  private readonly grey = new THREE.Color();

  update(world: World, camera: Camera): void {
    this.blendColors(world, camera, this.weighLands(world, camera));
    this.fadeWhileStill();
  }

  /** Returns the sum of the weights. */
  private weighLands({ lands }: World, camera: Camera): number {
    let sum = 0;
    for (let i = 0; i < lands.length; i++) {
      const land = lands[i]!;
      const outside = Math.hypot(land.x - camera.x, land.y - camera.y) - land.r * 0.55;
      sum += this.weights[i] = 1 / Math.max(120, outside) ** 4;
    }
    return sum;
  }

  private blendColors({ lands }: World, camera: Camera, totalWeight: number): void {
    this.alive = 0;
    for (const hue of HUES) this.colors[hue].setRGB(0, 0, 0);
    for (let i = 0; i < lands.length; i++) {
      const share = this.weights[i]! / totalWeight;
      if (share < LEAST_SHARE) continue;
      const { x, y } = lands[i]!;
      this.alive += share * aliveAt(x + (camera.x - x) * 0.5, y + (camera.y - y) * 0.5, i);
      for (const hue of HUES) {
        const from = this.landColors[i]![hue];
        const blend = this.colors[hue];
        blend.r += from.r * share;
        blend.g += from.g * share;
        blend.b += from.b * share;
      }
    }
  }

  /** Stillness: thinner colour, lower light. */
  private fadeWhileStill(): void {
    for (const hue of HUES) {
      const color = this.colors[hue];
      const grey = color.r * 0.3 + color.g * 0.55 + color.b * 0.15;
      color
        .lerp(this.grey.setRGB(grey, grey, grey * 1.06), 0.24 * (1 - this.alive))
        .multiplyScalar(0.9 + 0.1 * this.alive);
    }
  }
}
