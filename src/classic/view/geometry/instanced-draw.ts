// Many copies of one shape in a single draw call, written afresh each frame: begin(), add each one, end().
import * as THREE from 'three';

const WHITE = new THREE.Color(1, 1, 1);

export interface InstancedDrawOptions {
  castsShadow?: boolean;
  receivesShadow?: boolean;
  /** Each copy has its own colour. */
  isTinted?: boolean;
  /** The same shape with far fewer sides, for when the lens is far back. */
  distantGeometry?: THREE.BufferGeometry;
}

/**
 * Owns its geometry and material: hand it clones of anything shared. Subclasses say what one copy is made of.
 */
export abstract class InstancedDraw {
  readonly mesh: THREE.InstancedMesh;
  private readonly castsShadow: boolean;
  private readonly distantGeometry: THREE.BufferGeometry | undefined;
  /** Everything a copy has besides its matrix and colour. */
  private readonly inputs: THREE.InstancedBufferAttribute[] = [];
  private used = 0;
  private haveTintsChanged = false;

  constructor(
    parent: THREE.Object3D,
    private readonly geometry: THREE.BufferGeometry,
    material: THREE.Material,
    private readonly capacity: number,
    options: InstancedDrawOptions = {},
  ) {
    const mesh = (this.mesh = new THREE.InstancedMesh(geometry, material, capacity));
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    if (options.isTinted) {
      mesh.setColorAt(0, WHITE);
      mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
    }
    mesh.castShadow = this.castsShadow = options.castsShadow ?? true;
    mesh.receiveShadow = options.receivesShadow ?? true;
    mesh.frustumCulled = false;
    this.distantGeometry = options.distantGeometry;
    this.hide();
    parent.add(mesh);
  }

  hide(): void {
    this.show(0);
  }

  begin(): void {
    this.used = 0;
  }

  /** Shows what was added since begin(), and sends the card no more than that: colours only if any changed. */
  end(): void {
    this.show(this.used);
    if (!this.used) return;
    sendFirst(this.mesh.instanceMatrix, this.used);
    for (const input of this.inputs) sendFirst(input, this.used);
    if (this.haveTintsChanged) sendFirst(this.mesh.instanceColor!, this.used);
    this.haveTintsChanged = false;
  }

  /** Far off, things are simpler and cast no shadow unless told to keep it. */
  setDistant(isDistant: boolean, keepsShadow = false): void {
    this.mesh.castShadow = this.castsShadow && (!isDistant || keepsShadow);
    if (this.distantGeometry) this.mesh.geometry = isDistant ? this.distantGeometry : this.geometry;
  }

  dispose(): void {
    this.geometry.dispose();
    this.distantGeometry?.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.customDepthMaterial?.dispose();
    this.mesh.dispose();
  }

  /** One more number, or up to four, for every copy, read by the shader as attribute `name`. */
  protected addInput(name: string, itemSize: number): THREE.InstancedBufferAttribute {
    const values = new Float32Array(this.capacity * itemSize);
    const input = new THREE.InstancedBufferAttribute(values, itemSize).setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute(name, input);
    this.distantGeometry?.setAttribute(name, input);
    this.inputs.push(input);
    return input;
  }

  /** Puts down the next copy and returns its number, or -1 if there is no room for it. */
  protected place(matrix: THREE.Matrix4): number {
    if (this.isFull) return -1;
    this.mesh.setMatrixAt(this.used, matrix);
    return this.used++;
  }

  protected get isFull(): boolean {
    return this.used >= this.capacity;
  }

  protected tint(index: number, red: number, green: number, blue: number): void {
    const tints = this.mesh.instanceColor!.array;
    const at = index * 3;
    if (
      tints[at] === Math.fround(red) &&
      tints[at + 1] === Math.fround(green) &&
      tints[at + 2] === Math.fround(blue)
    )
      return;
    tints[at] = red;
    tints[at + 1] = green;
    tints[at + 2] = blue;
    this.haveTintsChanged = true;
  }

  private show(count: number): void {
    this.mesh.count = count;
    this.mesh.visible = count > 0;
  }
}

function sendFirst(attribute: THREE.InstancedBufferAttribute, count: number): void {
  attribute.clearUpdateRanges();
  attribute.addUpdateRange(0, count * attribute.itemSize);
  attribute.needsUpdate = true;
}
