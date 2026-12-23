// OWNER: Maker. The ground, its growths, the rails, the lamps, and how it all starts to move when a Hold lets go.
import type * as THREE from 'three';
import type { GameEvent, World } from '../types.ts';
import { buildGround, level } from './land/ground.ts';
import { Growths } from './land/growths.ts';
import { buildRails } from './land/rails.ts';
import { updateWake } from './land/wake.ts';
import type { Frame } from './stage.ts';
/** The one true ground height: 0 wherever play happens, except in the dish of a well. Pure, so anything may ask. */
export { groundAt } from './land/shape.ts';
export { aliveAt } from './land/wake.ts';
export class LandView {
  private growths?: Growths;
  private pieces: THREE.Group[] = [];
  constructor(private scene: THREE.Scene) {}
  /** The land never changes shape, so it is built once and only its state is reset. */
  reset(world: World): void {
    if (!this.growths) {
      this.growths = new Growths(this.scene);
      this.pieces = [buildGround(), buildRails(world)];
      this.scene.add(...this.pieces);
    }
    updateWake(world);
  }
  update(frame: Frame, _e: readonly GameEvent[]): void {
    updateWake(frame.world);
    for (const p of this.pieces) level(p, frame.camera.distance, frame.quality);
    this.growths?.update(frame);
  }
}
