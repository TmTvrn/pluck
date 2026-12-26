import * as THREE from 'three';
import { angleOf, overshoot } from '../../../../math/index.ts';
import type { Shot } from '../../../model/index.ts';
import type { Splinter } from '../../crystals/index.ts';
import { blackGlass, splinter } from '../../crystals/index.ts';
import { InstancedDraw, cluster, painted, pose } from '../../geometry/index.ts';
import type { Frame } from '../../stage/index.ts';

const CAPACITY = 160;
/** Smaller ones are drawn this big, so that they can be seen. */
const SMALLEST = 9;

const SPLINTERS: readonly Splinter[] = [
  { direction: [0.05, 0.12, -1], length: 2, width: 0.42, twist: 0.4, root: 0.25 },
  { direction: [-0.1, -0.05, 1], length: 2.5, width: 0.36, twist: 1.2, root: 0.2 },
  { direction: [1, 0.15, -0.5], length: 1.15, width: 0.36, twist: 2, root: 0.25 },
  { direction: [-1, -0.05, -0.42], length: 1.3, width: 0.34, twist: 0.9, root: 0.25 },
  { direction: [0.95, -0.1, 0.65], length: 1.35, width: 0.32, twist: 3.1, root: 0.25 },
  { direction: [-0.9, 0.2, 0.75], length: 1.1, width: 0.36, twist: 0.2, root: 0.25 },
  { direction: [0.25, 1, 0.45], length: 0.75, width: 0.3, twist: 1.7, root: 0.3 },
  { direction: [-0.2, -1, 0.1], length: 0.8, width: 0.34, twist: 1, root: 0.3 },
];

const matrix = new THREE.Matrix4();

/** Not to be touched: tumbling splinters of black glass, hot at the heart. */
export class GlassShards extends InstancedDraw {
  constructor(scene: THREE.Scene) {
    super(scene, shard(), blackGlass(), CAPACITY);
  }

  add({ id, x, y, vx, vy, r, age }: Shot, height: number, { time, calm }: Frame): void {
    const size = Math.max(SMALLEST, r) * 1.5 * overshoot(Math.min(1, age * 5 + 0.2));
    const roll = calm ? 0 : time * 7 + id;
    this.place(pose(matrix, x, height, y, -angleOf(vx, vy), size, size, size, 0, roll));
  }
}

/** Points -z first. About one unit to its shoulders. */
const shard = (): THREE.BufferGeometry =>
  cluster([
    painted(new THREE.IcosahedronGeometry(0.62, 0).scale(1, 0.85, 1.15), '#000', 1),
    ...SPLINTERS.map(splinter),
  ]);
