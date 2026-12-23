import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

/** Moves every vertex and works the normals out again. */
export function sculpt(
  geometry: THREE.BufferGeometry,
  move: (point: THREE.Vector3) => void,
): THREE.BufferGeometry {
  moveVertices(geometry, move);
  const welded = geometry.index ? geometry : mergeVertices(geometry);
  welded.computeVertexNormals();
  return welded;
}

/** Moves every vertex and leaves the normals as they were. */
export function moveVertices(
  geometry: THREE.BufferGeometry,
  move: (point: THREE.Vector3) => void,
): THREE.BufferGeometry {
  const position = geometry.attributes.position!;
  const point = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    move(point.fromBufferAttribute(position, i));
    position.setXYZ(i, point.x, point.y, point.z);
  }
  return geometry;
}
