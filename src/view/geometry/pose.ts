import * as THREE from 'three';

const position = new THREE.Vector3();
const rotation = new THREE.Quaternion();
const angles = new THREE.Euler();
const scale = new THREE.Vector3();

/** Fills `matrix`: scaled, then rolled, pitched and turned by `yaw`, then moved. Yaw is minus the simulation's angle. */
export function pose(
  matrix: THREE.Matrix4,
  x: number,
  y: number,
  z: number,
  yaw = 0,
  scaleX = 1,
  scaleY = scaleX,
  scaleZ = scaleX,
  pitch = 0,
  roll = 0,
): THREE.Matrix4 {
  return matrix.compose(
    position.set(x, y, z),
    rotation.setFromEuler(angles.set(pitch, yaw, roll, 'YXZ')),
    scale.set(scaleX, scaleY, scaleZ),
  );
}
