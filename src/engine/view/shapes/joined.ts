// Several shapes made into one with their colours painted on, so that they are one thing to draw.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** One colour all over, or one for every corner by where it lies and by its place on a picture. */
export type Paint =
  | THREE.ColorRepresentation
  | ((x: number, y: number, z: number, u: number, v: number) => THREE.ColorRepresentation);

/** Paints every corner of a shape. */
export function dyed(shape: THREE.BufferGeometry, paint: Paint): THREE.BufferGeometry {
  const at = shape.getAttribute('position');
  const uv = shape.getAttribute('uv');
  const colours = new Float32Array(at.count * 3);
  const colour = new THREE.Color();
  if (typeof paint !== 'function') colour.set(paint);
  for (let i = 0; i < at.count; i++) {
    if (typeof paint === 'function')
      colour.set(paint(at.getX(i), at.getY(i), at.getZ(i), uv.getX(i), uv.getY(i)));
    colour.toArray(colours, i * 3);
  }
  return shape.setAttribute('color', new THREE.BufferAttribute(colours, 3));
}

/** Shapes that have the same attributes, as one. */
export function together(shapes: readonly THREE.BufferGeometry[]): THREE.BufferGeometry {
  const whole = mergeGeometries([...shapes]);
  if (!whole) throw new Error('These shapes do not fit together');
  return whole;
}

/** Any shapes as one, each in its own colour. Without one a shape keeps the colours it has. */
export const joined = (parts: readonly (readonly [THREE.BufferGeometry, Paint?])[]): THREE.BufferGeometry =>
  together(
    parts.map(([shape, paint]) => {
      const part = new THREE.BufferGeometry();
      const { count } = shape.getAttribute('position');
      for (const name of ['position', 'normal', 'color'])
        if (shape.hasAttribute(name)) part.setAttribute(name, shape.getAttribute(name));
      part.setAttribute(
        'uv',
        shape.getAttribute('uv') ?? new THREE.BufferAttribute(new Float32Array(count * 2), 2),
      );
      part.setIndex(shape.index ?? Array.from({ length: count }, (_, i) => i));
      return paint === undefined ? part : dyed(part, paint);
    }),
  );
