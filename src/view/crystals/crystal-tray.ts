// Every crystal with a power in it, wherever it is: in a cell, in the air, or on you. One draw for each power.
import * as THREE from 'three';
import type { Power } from '../../model/index.ts';
import { POWERS } from '../../model/index.ts';
import { POWER_COLOR } from '../../theme/index.ts';
import { InstancedDraw, gemShape } from '../geometry/index.ts';
import { crystal } from '../materials/index.ts';

const MOST_OF_ONE_POWER = 72;
/** The size gemShape() is cut at. */
const CUT_RADIUS = 15;

class Crystals extends InstancedDraw {
  private readonly light = this.addInput('aLit', 1);

  constructor(parent: THREE.Object3D, power: Power) {
    super(parent, gemShape(power).clone(), crystal({ color: POWER_COLOR[power] }), MOST_OF_ONE_POWER);
  }

  add(matrix: THREE.Matrix4, light: number): void {
    const i = this.place(matrix);
    if (i < 0) return;
    this.light.array[i] = light;
    const placed = this.mesh.instanceMatrix.array;
    for (let k = i * 16; k < i * 16 + 12; k++) placed[k]! *= 1 / CUT_RADIUS;
  }
}

/** The Holds open the tray, everyone puts crystals on it, the actors close it. */
export class CrystalTray {
  private readonly byPower: Record<Power, Crystals>;
  private readonly all: readonly Crystals[];

  constructor(parent: THREE.Object3D) {
    this.byPower = Object.fromEntries(POWERS.map((power) => [power, new Crystals(parent, power)])) as Record<
      Power,
      Crystals
    >;
    this.all = Object.values(this.byPower);
  }

  begin(isDistant: boolean): void {
    for (const crystals of this.all) {
      crystals.setDistant(isDistant);
      crystals.begin();
    }
  }

  /** A matrix of scale 1 is a stone of radius 1. `light` is its charge, 0..1. */
  add(power: Power, matrix: THREE.Matrix4, light: number): void {
    this.byPower[power].add(matrix, light);
  }

  end(): void {
    for (const crystals of this.all) crystals.end();
  }
}

const trays = new WeakMap<THREE.Scene, CrystalTray>();

export function sharedCrystalTray(scene: THREE.Scene): CrystalTray {
  let tray = trays.get(scene);
  if (!tray) trays.set(scene, (tray = new CrystalTray(scene)));
  return tray;
}
