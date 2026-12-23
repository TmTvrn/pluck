import * as THREE from 'three';

const position = new THREE.Vector3();
const rotation = new THREE.Quaternion();
const angles = new THREE.Euler();
const scale = new THREE.Vector3();

/**
 * Fills `matrix`: scaled, then rolled, pitched and turned by `yaw`, then moved. Yaw is minus the simulation's
 * angle.
 */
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
  // Most things only turn. The general way gives them the same answer, with three times the trigonometry.
  if (pitch === 0 && roll === 0) rotation.set(0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2));
  else rotation.setFromEuler(angles.set(pitch, yaw, roll, 'YXZ'));
  return matrix.compose(position.set(x, y, z), rotation, scale.set(scaleX, scaleY, scaleZ));
}
