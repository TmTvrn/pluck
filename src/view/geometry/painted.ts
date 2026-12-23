import * as THREE from 'three';
import { stripped } from './merging.ts';

/**
 * A copy painted one colour, ready to be merged with others like it. The material can read `hot`, 0 or more,
 * at every point.
 */
export function painted(
  geometry: THREE.BufferGeometry,
  color: THREE.ColorRepresentation,
  hot = 0,
): THREE.BufferGeometry {
  const copy = stripped(geometry);
  const count = copy.attributes.position!.count;
  const paint = new THREE.Color(color);
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) paint.toArray(colors, i * 3);
  copy.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  copy.setAttribute('hot', new THREE.BufferAttribute(new Float32Array(count).fill(hot), 1));
  return copy;
}
