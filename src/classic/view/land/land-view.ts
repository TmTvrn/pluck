// The ground, what grows on it and the rails, and how it all starts to move when a Hold lets go.
import type * as THREE from 'three';
import type { World } from '../../model/index.ts';
import { updateAwakening } from '../ground/index.ts';
import type { Frame, ViewPart } from '../stage/index.ts';
import { buildGround } from './ground-mesh.ts';
import { Growths } from './growths/index.ts';
import type { LandPieces } from './land-pieces.ts';
import { buildRails } from './rails.ts';

export class LandView implements ViewPart {
  private growths?: Growths;
  private pieces: LandPieces[] = [];

  constructor(private readonly scene: THREE.Scene) {}

  /** The land never changes shape, so it is built once and only its state is reset. */
  reset(world: World): void {
    if (!this.growths) {
      this.growths = new Growths(this.scene);
      this.pieces = [...buildGround(this.scene), buildRails(world, this.scene)];
    }
    updateAwakening(world);
  }

  update(frame: Frame): void {
    updateAwakening(frame.world);
    for (const pieces of this.pieces) pieces.update(frame.camera.distance, frame.quality);
    this.growths?.update(frame);
  }
}
