// The Holds as creatures. One file per kind here; this one makes, updates and lets them go.
import type * as THREE from 'three';
import type { GameEvent, Hold, HoldKind, World } from '../../model/index.ts';
import type { Frame } from '../stage/index.ts';
import { Clutch } from './clutch.ts';
import { sharedGemTray } from './creature-kit.ts';
import { Gulper } from './gulper.ts';
import { HoldBody } from './hold-body.ts';
import { Listener } from './listener.ts';
import { Looker } from './looker.ts';
import { Still } from './still.ts';
import { Throb } from './throb.ts';
const MAKE: Record<HoldKind, new (hold: Hold, scene: THREE.Scene) => HoldBody> = {
  looker: Looker,
  listener: Listener,
  gulper: Gulper,
  throb: Throb,
  clutch: Clutch,
  still: Still,
};
export class HoldsView {
  private bodies: HoldBody[] = [];
  constructor(private scene: THREE.Scene) {}
  reset(world: World): void {
    for (const b of this.bodies) b.dispose();
    this.bodies = [];
    for (const hold of world.holds) {
      this.bodies.push(new MAKE[hold.kind](hold, this.scene));
    }
  }
  update(frame: Frame, e: readonly GameEvent[]): void {
    const d = frame.camera.distance;
    HoldBody.far = d > (HoldBody.far ? 1780 : 1900);
    HoldBody.speck = d > 3000;
    const tray = sharedGemTray(this.scene);
    tray.back(HoldBody.far);
    tray.begin();
    for (const b of this.bodies) b.update(frame, e);
  }
}
