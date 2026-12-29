// Shapes turned on a wheel, like most things made of clay.
import * as THREE from 'three';

/** Points from the foot up, each as how far out and how high. From the top down it would be inside out. */
export type Outline = readonly (readonly [out: number, up: number])[];

const points = (outline: Outline): THREE.Vector2[] => outline.map(([out, up]) => new THREE.Vector2(out, up));

/** Turned with its corners as they are. */
export const turned = (outline: Outline, sides: number): THREE.BufferGeometry =>
  new THREE.LatheGeometry(points(outline), sides);

/** Turned along a soft line through the points, cut into so many `steps`. */
export const turnedSoft = (outline: Outline, steps: number, sides: number): THREE.BufferGeometry =>
  new THREE.LatheGeometry(new THREE.SplineCurve(points(outline)).getPoints(steps), sides);
