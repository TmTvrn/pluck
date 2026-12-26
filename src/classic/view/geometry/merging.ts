// Several shapes made one.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** A copy with only position and normal, and no index: ready to be merged with any other. */
export function stripped(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const copy = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  for (const name of Object.keys(copy.attributes))
    if (name !== 'position' && name !== 'normal') copy.deleteAttribute(name);
  return copy;
}

/** Merges shapes that all carry the same inputs, such as the results of facet(). */
export function cluster(shapes: readonly THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(shapes as THREE.BufferGeometry[]);
  if (!merged) throw new Error('These shapes do not carry the same inputs');
  return merged;
}

/** Merges any shapes, keeping only position and normal. */
export const join = (shapes: readonly THREE.BufferGeometry[]): THREE.BufferGeometry =>
  cluster(shapes.map(stripped));
