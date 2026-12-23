// You, everything thrown, and the minions.
import type * as THREE from 'three';
import type { GameEvent, World } from '../../model/index.ts';
import type { GemTray } from '../holds/index.ts';
import { sharedGemTray } from '../holds/index.ts';
import type { Frame } from '../stage/index.ts';
import { MinionsView } from './minions-view.ts';
import { ShotsView } from './shots-view.ts';
import { TopView } from './top-view.ts';
export class ActorsView {
  private top: TopView;
  private shots: ShotsView;
  private minions: MinionsView;
  private tray: GemTray;
  constructor(scene: THREE.Scene) {
    this.tray = sharedGemTray(scene);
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
