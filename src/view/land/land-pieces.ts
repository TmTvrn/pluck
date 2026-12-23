import * as THREE from 'three';

interface Limits {
  /** Camera distance beyond which thin pieces will do. */
  thinBeyond: number;
  /** Camera distance within which they throw shadows. Left out, they keep what each mesh was given. */
  shadowsWithin?: number;
}

/** Still parts of the land, each made twice: fine for play, thin for when the lens is far back or the machine is slow. */
export class LandPieces {
  private readonly fine = new THREE.Group();
  private readonly thin = new THREE.Group();
  private castShadows = true;

  constructor(
    scene: THREE.Scene,
    private readonly limits: Limits,
  ) {
    scene.add(this.fine, this.thin);
  }

  add(fine: THREE.Mesh, thin: THREE.Mesh): void {
    this.fine.add(fine);
    this.thin.add(thin);
    for (const mesh of [fine, thin]) {
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
    }
  }

  update(distance: number, quality: number): void {
    const { thinBeyond, shadowsWithin } = this.limits;
    const isThin = distance > thinBeyond * (quality > 0.8 ? 1 : 0.8);
    this.fine.visible = !isThin;
    this.thin.visible = isThin;
    if (shadowsWithin !== undefined) this.setShadows(distance < shadowsWithin);
  }

  private setShadows(castShadows: boolean): void {
    if (castShadows === this.castShadows) return;
    this.castShadows = castShadows;
    for (const group of [this.fine, this.thin])
      for (const mesh of group.children) mesh.castShadow = castShadows;
  }
}
