// What floats in the air: petals, seeds, small winged things and drifting light. Never on the play floor's threats.
import type * as THREE from 'three';
import type { PaintTexture } from './ground.ts';
import type { Frame, Part } from './part.ts';

export class Drift implements Part {
  constructor(_scene: THREE.Scene, _paint: PaintTexture) {}

  update(_frame: Frame): void {}
}
