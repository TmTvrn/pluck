// OWNER: Sculptor. The Holds as creatures. One file per kind here; this one makes, updates and lets them go.
import * as THREE from 'three';
import { at } from '../../types.ts';
import type { GameEvent, World } from '../../types.ts';
import { crystal, matte } from '../materials.ts';
import { LOOK, POWER } from '../palette.ts';
import type { Frame } from '../stage.ts';
export class HoldsView {
  private cells: { m: THREE.Mesh; h: number; c: number }[] = [];
  constructor(private scene: THREE.Scene) {}
  reset(w: World): void { this.cells = []; w.holds.forEach((h, hi) => { const o = new THREE.Mesh(new THREE.SphereGeometry(h.organ.r, 48, 32), matte({ color: LOOK[h.land].hold, feel: 'hide', scale: 0.3, glow: LOOK[h.land].holdGlow })); o.position.set(h.x, 20, h.y); o.castShadow = true; this.scene.add(o); h.cells.forEach((c, ci) => { const m = new THREE.Mesh(c.power ? new THREE.OctahedronGeometry(20) : new THREE.BoxGeometry(30, 24, 40), c.power ? crystal({ color: POWER[c.power] }) : matte({ color: LOOK[h.land].hold, feel: 'hide', scale: 0.3 })); m.castShadow = true; this.scene.add(m); this.cells.push({ m, h: hi, c: ci }); }); }); }
  update(f: Frame, _e: readonly GameEvent[]): void { for (const q of this.cells) { const c = f.w.holds[q.h]!.cells[q.c]!; const p = c.kind === 'arc' ? at(c, c.angle, c.r) : c; q.m.position.set(p.x, 18, p.y); q.m.rotation.y = -c.angle; q.m.visible = c.hp > 0; } }
}
