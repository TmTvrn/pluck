// OWNER: Spark. Debris, sparks, shocks, shake, hit stop, slow motion.
import type { GameEvent } from '../types.ts';
import type { Frame } from './kit.ts';
export class Fx {
  /** Read by the coordinator every frame. */
  shake = { x: 0, y: 0, zoom: 0 };
  update(_f: Frame, _e: readonly GameEvent[]): void {}
  /** 1 is full speed, 0 is a hit stop. Called with real time, before the game moves. */
  pace(_dt: number, _calm: boolean): number { return 1; }
  under(_f: Frame): void {}
  over(_f: Frame): void {}
  /** Screen space, after everything: flashes and vignettes. */
  screen(_c: CanvasRenderingContext2D, _w: number, _h: number, _f: Frame): void {}
}
