// Many of one shape that move: they are set down anew for every picture.
import * as THREE from 'three';

export class Many {
  readonly mesh: THREE.InstancedMesh;
  private readonly matrix = new THREE.Matrix4();
  private readonly spot = new THREE.Vector3();
  private readonly quat = new THREE.Quaternion();
  private readonly euler = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly size = new THREE.Vector3();

  constructor(
    scene: THREE.Scene,
    shape: THREE.BufferGeometry,
    material: THREE.Material,
    most: number,
    casts = true,
  ) {
    this.mesh = new THREE.InstancedMesh(shape, material, most);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = casts;
    this.mesh.receiveShadow = true;
    scene.add(this.mesh);
  }

  begin(): void {
    this.mesh.count = 0;
  }

  /** Turned round y first, then nodded and rolled. */
  put(
    [x, y, z]: readonly [number, number, number],
    [turn, nod, tip]: readonly [number, number, number],
    [sx, sy, sz]: readonly [number, number, number],
    color?: THREE.Color,
  ): void {
    const { mesh } = this;
    if (mesh.count >= mesh.instanceMatrix.count) return;
    this.quat.setFromEuler(this.euler.set(nod, turn, tip));
    this.matrix.compose(this.spot.set(x, y, z), this.quat, this.size.set(sx, sy, sz));
    if (color) mesh.setColorAt(mesh.count, color);
    mesh.setMatrixAt(mesh.count++, this.matrix);
  }

  end(): void {
    this.mesh.visible = this.mesh.count > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}
