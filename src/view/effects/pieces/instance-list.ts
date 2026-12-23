import type * as THREE from 'three';
import { InstancedDraw } from '../../geometry/index.ts';

/** An InstancedDraw to own rather than to extend: what a copy looks like is left to whoever fills it. */
export class InstanceList extends InstancedDraw {
  constructor(
    parent: THREE.Object3D,
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    capacity: number,
    castsShadow = false,
  ) {
    super(parent, geometry, material, capacity, { castsShadow, isTinted: true });
  }

  get isShown(): boolean {
    return this.mesh.visible;
  }

  override get isFull(): boolean {
    return super.isFull;
  }

  override addInput(name: string, itemSize: number): THREE.InstancedBufferAttribute {
    return super.addInput(name, itemSize);
  }

  /** Returns the number of the new copy. Ask isFull first. */
  add(matrix: THREE.Matrix4, red: number, green: number, blue: number): number {
    const index = this.place(matrix);
    this.tint(index, red, green, blue);
    return index;
  }
}
