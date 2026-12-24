// Where we look from. It never turns: up is always away from you. It leads you a little, and makes room for the boss.
import * as THREE from 'three';
import type { GameEvent, World } from '../model/index.ts';

const TILT = 0.76;
const NEAR = 1500;
const FAR = 1950;

export class CameraRig {
  readonly lens = new THREE.PerspectiveCamera(30, 1, 60, 9000);
  readonly focus = { x: 0, y: 0 };
  private distance = NEAR;
  private shake = 0;
  private isPlaced = false;

  update(world: World, events: readonly GameEvent[], dt: number, time: number, calm: boolean): void {
    const { top, boss } = world;
    const away = Math.hypot(top.x - boss.x, top.y - boss.y);
    const isFight = boss.mood !== 'asleep' && away < 950;
    const lean = isFight ? 0.5 : 0;
    const x = top.x + (boss.x - top.x) * lean + (isFight ? 0 : top.vx * 0.22);
    const y = top.y + (boss.y - top.y) * lean + (isFight ? 0 : top.vy * 0.2) - 40;
    const near = world.phase === 'title' ? 1150 : isFight ? FAR : NEAR;
    const share = this.isPlaced ? 1 - Math.exp(-3.2 * dt) : 1;
    this.isPlaced = true;
    this.focus.x += (x - this.focus.x) * share;
    this.focus.y += (y - this.focus.y) * share;
    this.distance += (near - this.distance) * share * 0.6;

    for (const { type, size = 0.5 } of events) {
      if (type === 'hurt' || type === 'boss-blast' || type === 'boss-wound')
        this.shake = Math.max(this.shake, 16);
      if (type === 'arc-burst' || type === 'foe-burst' || type === 'ring-gone')
        this.shake = Math.max(this.shake, 6);
      if (type === 'clash') this.shake = Math.max(this.shake, 9 * size);
    }
    this.shake *= Math.exp(-7 * dt);
    const shaken = calm ? 0 : this.shake;
    const sx = this.focus.x + Math.sin(time * 71) * shaken;
    const sy = this.focus.y + Math.sin(time * 89 + 1) * shaken;
    this.lens.position.set(sx, Math.cos(TILT) * this.distance, sy + Math.sin(TILT) * this.distance);
    this.lens.lookAt(sx, 0, sy);
  }

  resize(aspect: number): void {
    this.lens.aspect = aspect;
    // A tall screen sees as far across as a square one.
    this.lens.fov = aspect >= 1.2 ? 30 : Math.min(58, 36 / aspect);
    this.lens.updateProjectionMatrix();
  }
}
