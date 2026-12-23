// Many copies of one shape in a single draw call, listed afresh every frame: begin(), add() each, end().
import * as THREE from 'three';

export class InstanceList {
  private readonly mesh: THREE.InstancedMesh;
  private readonly extras: THREE.InstancedBufferAttribute[] = [];
  private length = 0;
  private colorsChanged = false;

  constructor(
    scene: THREE.Object3D,
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    readonly capacity: number,
    castsShadow = false,
  ) {
    const mesh = (this.mesh = new THREE.InstancedMesh(geometry, material, capacity));
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    mesh.castShadow = castsShadow;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    this.hide();
    scene.add(mesh);
  }

  /** One more number (or a few) per copy, for the shader to read under `name`. */
  addAttribute(name: string, itemSize: number): THREE.InstancedBufferAttribute {
    const attribute = new THREE.InstancedBufferAttribute(
      new Float32Array(this.capacity * itemSize),
      itemSize,
    );
    attribute.setUsage(THREE.DynamicDrawUsage);
    this.mesh.geometry.setAttribute(name, attribute);
    this.extras.push(attribute);
    return attribute;
  }

  get isShown(): boolean {
    return this.mesh.visible;
  }

  get isFull(): boolean {
    return this.length >= this.capacity;
  }

  hide(): void {
    this.mesh.count = 0;
    this.mesh.visible = false;
  }

  begin(): void {
    this.length = 0;
    this.colorsChanged = false;
  }

  /** Returns the place it got in the list. */
  add(matrix: THREE.Matrix4, red: number, green: number, blue: number): number {
    const index = this.length++;
    matrix.toArray(this.mesh.instanceMatrix.array, index * 16);
    this.paint(index, Math.fround(red), Math.fround(green), Math.fround(blue));
    return index;
  }

  private paint(index: number, red: number, green: number, blue: number): void {
    const colors = this.mesh.instanceColor!.array;
    const at = index * 3;
    if (colors[at] === red && colors[at + 1] === green && colors[at + 2] === blue) return;
    colors[at] = red;
    colors[at + 1] = green;
    colors[at + 2] = blue;
    this.colorsChanged = true;
  }

  /** Shows what was listed, and sends only that to the card. Colours go along only if they changed. */
  end(): void {
    const { mesh, length } = this;
    mesh.count = length;
    mesh.visible = length > 0;
    if (!length) return;
    sendFirst(mesh.instanceMatrix, length);
    if (this.colorsChanged) sendFirst(mesh.instanceColor!, length);
    for (const extra of this.extras) sendFirst(extra, length);
  }
}

function sendFirst(attribute: THREE.BufferAttribute, count: number): void {
  attribute.clearUpdateRanges();
  attribute.addUpdateRange(0, count * attribute.itemSize);
  attribute.needsUpdate = true;
}
