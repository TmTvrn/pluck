// Many of one shape that stay where they are: stones, pots, lamps along the banks.
import * as THREE from 'three';

export interface Placed {
  matrix: THREE.Matrix4;
  tint: THREE.Color;
}

export function plantAll(
  scene: THREE.Scene,
  shape: THREE.BufferGeometry,
  stuff: THREE.Material,
  placed: readonly Placed[],
): void {
  if (!placed.length) return;
  const mesh = new THREE.InstancedMesh(shape, stuff, placed.length);
  placed.forEach(({ matrix, tint }, i) => {
    mesh.setMatrixAt(i, matrix);
    mesh.setColorAt(i, tint);
  });
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  scene.add(mesh);
}
