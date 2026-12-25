// Shallow streams, pools and little falls on the banks. Dry channels in blank land, running when it wakes.
import type * as THREE from 'three';
import type { PaintTexture } from './ground.ts';
import type { Frame, Part } from './part.ts';

export class Water implements Part {
  constructor(_scene: THREE.Scene, _paint: PaintTexture) {}

  update(_frame: Frame): void {}
}
