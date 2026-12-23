// OWNER: Sculptor. You, everything thrown, and the minions.
import * as THREE from 'three';
import type { GameEvent, World } from '../types.ts';
import { steel } from './materials.ts';
import type { Frame } from './stage.ts';
export class ActorsView {
  private top: THREE.Mesh;
  constructor(scene: THREE.Scene) { this.top = new THREE.Mesh(new THREE.ConeGeometry(26, 40, 40).rotateX(Math.PI), steel()); this.top.castShadow = true; scene.add(this.top); }
  reset(_w: World): void {}
  update(f: Frame, _e: readonly GameEvent[]): void { this.top.position.set(f.w.top.x, 26, f.w.top.y); }
}
