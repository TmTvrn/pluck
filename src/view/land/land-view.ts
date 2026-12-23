// The ground, its growths, the rails, the lamps, and how it all starts to move when a Hold lets go.
import type * as THREE from 'three';
import type { GameEvent, World } from '../../model/index.ts';
import type { Frame } from '../stage/index.ts';
import { updateAwakening } from '../ground/index.ts';
import { buildGround, setDetail } from './ground.ts';
import { Growths } from './growths.ts';
import { buildRails } from './rails.ts';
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
    updateAwakening(world);
  }
  update(frame: Frame, _e: readonly GameEvent[]): void {
    updateAwakening(frame.world);
    for (const p of this.pieces) setDetail(p, frame.camera.distance, frame.quality);
    this.growths?.update(frame);
  }
}
