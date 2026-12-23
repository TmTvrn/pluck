// OWNER: Sculptor. The Holds as creatures. One file per kind here; this one makes, updates and lets them go.
import type * as THREE from 'three';
import type { GameEvent, Hold, HoldKind, World } from '../../types.ts';
import type { Frame } from '../stage.ts';
import { trayOf } from './clay.ts';
import { Body } from './body.ts';
import { Looker } from './looker.ts';
import { Listener } from './listener.ts';
import { Gulper } from './gulper.ts';
import { Throb } from './throb.ts';
import { Clutch } from './clutch.ts';
import { Still } from './still.ts';
const MAKE: Record<HoldKind, new (hold: Hold, scene: THREE.Scene) => Body> = {
  looker: Looker,
  listener: Listener,
  gulper: Gulper,
  throb: Throb,
  clutch: Clutch,
  still: Still,
};
export class HoldsView {
  private bodies: Body[] = [];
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
    Body.far = d > (Body.far ? 1780 : 1900);
    Body.speck = d > 3000;
    const tray = trayOf(this.scene);
    tray.back(Body.far);
    tray.begin();
    for (const b of this.bodies) b.update(frame, e);
  }
}
