// OWNER: Sculptor. You, everything thrown, and the minions.
import type * as THREE from 'three';
import type { GameEvent, World } from '../types.ts';
import type { Frame } from './stage.ts';
import { trayOf } from './holds/clay.ts';
import type { Tray } from './holds/clay.ts';
import { MinionsView } from './actors/minions.ts';
import { ShotsView } from './actors/shots.ts';
import { TopView } from './actors/top.ts';
export class ActorsView {
  private top: TopView;
  private shots: ShotsView;
  private minions: MinionsView;
  private tray: Tray;
  constructor(scene: THREE.Scene) {
    this.tray = trayOf(scene);
    this.top = new TopView(scene);
    this.shots = new ShotsView(scene);
    this.minions = new MinionsView(scene);
  }
  reset(world: World): void {
    this.top.reset(world);
    this.minions.reset(world);
  }
  /** Runs after the Holds, who opened the tray of gems; this closes it. */
  update(frame: Frame, e: readonly GameEvent[]): void {
    this.top.update(frame, e);
    this.shots.update(frame);
    this.minions.update(frame);
    this.tray.end();
  }
}
