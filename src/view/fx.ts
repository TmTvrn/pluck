// OWNER: Spark. Impact: hit stop, slow motion, shake, chunks, sparks, shocks, squash. And every warning.
import type * as THREE from 'three';
import type { GameEvent, World } from '../types.ts';
import type { Frame } from './stage.ts';
export class Fx {
  /** Read by the stage every frame, in ground units; punch is a share of the distance. */
  shake = { x: 0, y: 0, punch: 0 };
  constructor(_scene: THREE.Scene) {}
  reset(_w: World): void {}
  /** 1 is full speed, 0 a hit stop. Called with real time before the game moves. */
  pace(_dt: number, _calm: boolean): number { return 1; }
  update(_f: Frame, _e: readonly GameEvent[]): void {}
}
