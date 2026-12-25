// Big soft puffball hills on the far banks, white and asleep until their colour comes back.
import type * as THREE from 'three';
import type { PaintTexture } from './ground.ts';
import type { Frame, Part } from './part.ts';

export class Mounds implements Part {
  constructor(_scene: THREE.Scene, _paint: PaintTexture) {}

  update(_frame: Frame): void {}
}
