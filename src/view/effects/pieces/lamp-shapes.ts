// The plastic pieces that light up in the ground. All point up the screen (-z) and stand on their own floor.
import * as THREE from 'three';
import { hull } from './debris-shapes.ts';

type Point2 = readonly [number, number];

const outline = (points: readonly Point2[]): THREE.Shape =>
  new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));

/** Cuts an outline out of a sheet, with rounded edges. */
const cutOut = (shape: THREE.Shape, depth: number, bevel: number, curveSegments = 6): THREE.BufferGeometry =>
  new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 2,
    curveSegments,
  }).rotateX(-Math.PI / 2);

export const LAMP_SHAPE = {
  chevron: (): THREE.BufferGeometry =>
    cutOut(
      outline([
        [0, 9],
        [9.5, 0.5],
        [9.5, -6.5],
        [0, 2],
        [-9.5, -6.5],
        [-9.5, 0.5],
      ]),
      1.4,
      1.4,
    ),
  /** One unit long. */
  bar: (): THREE.BufferGeometry =>
    new THREE.CapsuleGeometry(0.5, 1, 2, 8).rotateX(Math.PI / 2).scale(1, 0.8, 0.5),
  /** A sixth of a ring of radius 1. */
  tooth: (): THREE.BufferGeometry => {
    const shape = new THREE.Shape();
    const up = Math.PI / 2;
    const halfWidth = Math.PI / 6 - 0.09;
    shape.absarc(0, 0, 1.1, up - halfWidth, up + halfWidth, false);
    shape.absarc(0, 0, 0.84, up + halfWidth, up - halfWidth, true);
    return cutOut(shape, 0.1, 0.05, 8);
  },
  /** The corner of a bracket, reaching in. */
  claw: (): THREE.BufferGeometry =>
    cutOut(
      outline([
        [-1.4, 2],
        [2, 2],
        [2, -1.4],
        [0.9, -1.4],
        [0.9, 0.9],
        [-1.4, 0.9],
      ]),
      1.1,
      0.4,
    ),
  /** A splinter of danger, pointing. */
  splinter: (): THREE.BufferGeometry =>
    hull([
      [0, 0.3, -1.25],
      [0.85, 0.1, 0.55],
      [-0.85, 0.1, 0.55],
      [0, 0.75, 0.2],
      [0, 0.1, 0.15],
    ]),
  plate: (): THREE.BufferGeometry => new THREE.BoxGeometry(1, 1, 1),
};
