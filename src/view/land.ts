// OWNER: Maker. The ground, its growths, the rails, the lamps, and how it all starts to move when a Hold lets go.
import * as THREE from 'three';
import type { GameEvent, World } from '../types.ts';
import { matte, steel } from './materials.ts';
import { LOOK } from './palette.ts';
import type { Frame } from './stage.ts';
/** The one true ground height. Play areas are flat (0). Pure, so anything may ask. */
export function groundAt(_x: number, _y: number): number { return 0; }
export class LandView {
  constructor(private scene: THREE.Scene) {}
  reset(w: World): void { for (const l of w.lands) { const m = new THREE.Mesh(new THREE.CircleGeometry(l.r, 64).rotateX(-Math.PI / 2), matte({ color: LOOK[l.id].mid, feel: LOOK[l.id].feel, scale: 0.42, glow: LOOK[l.id].glow })); m.position.set(l.x, -8, l.y); m.receiveShadow = true; this.scene.add(m); } for (const g of w.grooves) { const m = new THREE.Mesh(new THREE.TorusGeometry(g.r, 7, 12, 140).rotateX(Math.PI / 2), steel()); m.position.set(g.x, 6, g.y); m.castShadow = m.receiveShadow = true; this.scene.add(m); } }
  update(_f: Frame, _e: readonly GameEvent[]): void {}
}
