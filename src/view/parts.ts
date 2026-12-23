// OWNER: Maker. The table furniture, built like real toys and squashed when struck.
import * as THREE from 'three';
import type { GameEvent, World } from '../types.ts';
import { matte } from './materials.ts';
import type { Frame } from './stage.ts';
export class PartsView {
  constructor(private scene: THREE.Scene) {}
  reset(w: World): void { for (const p of w.parts) { const m = new THREE.Mesh(new THREE.SphereGeometry(p.r, 32, 16).scale(1, 0.6, 1), matte({ color: '#ffb12e', feel: 'pores', scale: 0.32 })); m.position.set(p.x, 10, p.y); m.castShadow = true; this.scene.add(m); } }
  update(_f: Frame, _e: readonly GameEvent[]): void {}
}
