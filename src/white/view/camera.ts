// Where we look from. It never turns: up is always away from you. It leads you a little, squeezes at the pass, and opens wide for the Still.
import * as THREE from 'three';
import { clamp } from '../../math/index.ts';
import type { GameEvent, World } from '../model/index.ts';
import { outside } from '../model/index.ts';

const TILT = 0.76;
const TITLE = 1150;
const SQUEEZE = 1290;
const NEAR = 1520;
const FAR = 2040;

const smooth = (edge0: number, edge1: number, x: number): number => {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
};

export class CameraRig {
  readonly lens = new THREE.PerspectiveCamera(30, 1, 60, 9000);
  readonly focus = { x: 0, y: 0 };
  private distance = NEAR;
  private leadX = 0;
  private leadY = 0;
  private shake = 0;
  private isPlaced = false;

  update(world: World, events: readonly GameEvent[], dt: number, time: number, calm: boolean): void {
    const { top, boss } = world;
    const away = Math.hypot(top.x - boss.x, top.y - boss.y);

    // Smoothly transition from narrow pass (squeeze) to the open hollow (reveal).
    const isFighting = boss.mood !== 'asleep' && boss.mood !== 'freed';
    const fight = isFighting ? smooth(1080, 740, away) : 0;
    const reveal = boss.mood === 'asleep' ? smooth(860, 700, away) * 0.65 : 0;
    const freed = boss.mood === 'freed' ? smooth(1150, 760, away) * 0.65 : 0;
    const hollow = Math.max(fight, reveal, freed);

    const inPass = smooth(1280, 1080, away) * (1 - smooth(860, 740, away));
    const narrow = smooth(-340, -235, outside(top.x, top.y));
    const squeeze = boss.mood === 'asleep' && top.y > 420 ? inPass * narrow : 0;

    // Smooth velocity look-ahead separately so sudden bounces or reversals never jerk the view.
    const leadScale = calm ? 0.08 : 0.22;
    const maxLead = calm ? 55 : 155;
    let rawLeadX = top.vx * leadScale;
    let rawLeadY = top.vy * leadScale;
    const rawLen = Math.hypot(rawLeadX, rawLeadY);
    if (rawLen > maxLead) {
      rawLeadX *= maxLead / rawLen;
      rawLeadY *= maxLead / rawLen;
    }
    const leadShare = this.isPlaced ? 1 - Math.exp(-(calm ? 2.2 : 4) * dt) : 1;
    this.leadX += (rawLeadX - this.leadX) * leadShare;
    this.leadY += (rawLeadY - this.leadY) * leadShare;

    // Gently frame the nearest active foe when outside the boss fight so threats never blindside you.
    let threatX = 0;
    let threatY = 0;
    if (fight < 0.8) {
      let bestCost = 680;
      for (const foe of world.foes) {
        const dx = foe.x - top.x;
        const dy = foe.y - top.y;
        const dist = Math.hypot(dx, dy);
        const urgent = foe.mood === 'warning' || foe.mood === 'charging' ? 0.78 : 1;
        if (dist * urgent < bestCost) {
          bestCost = dist * urgent;
          const pull = (1 - dist / 680) * 0.22 * (1 - fight);
          threatX = clamp(dx * pull, -130, 130);
          threatY = clamp(dy * pull, -130, 130);
        }
      }
    }

    const bossLean = fight * 0.44 + reveal * 0.22 + squeeze * 0.1;
    const leadWeight = 1 - fight * 0.75;
    const targetX = top.x + (boss.x - top.x) * bossLean + this.leadX * leadWeight + threatX;
    const targetY =
      top.y + (boss.y - top.y) * bossLean + this.leadY * leadWeight + threatY - 40 * (1 - fight * 0.6);

    const baseDistance =
      world.phase === 'title'
        ? TITLE
        : NEAR + (FAR - NEAR) * hollow - (NEAR - SQUEEZE) * squeeze * (1 - hollow);
    // Tall screens pull back slightly so the arena and nearby threats still fit across.
    const narrowBoost = this.lens.aspect < 1 ? 1 + (1 - this.lens.aspect) * 0.45 : 1;
    const desiredDistance = baseDistance * narrowBoost;

    const rate = calm ? 2.6 : 3.4;
    const share = this.isPlaced ? 1 - Math.exp(-rate * dt) : 1;
    this.isPlaced = true;
    this.focus.x += (targetX - this.focus.x) * share;
    this.focus.y += (targetY - this.focus.y) * share;
    this.distance += (desiredDistance - this.distance) * share * 0.65;

    // Keep the player comfortably inside the safe inner frame at every aspect ratio.
    const halfH = this.distance * Math.tan((this.lens.fov * Math.PI) / 360);
    const halfW = halfH * this.lens.aspect;
    const halfD = halfH / Math.cos(TILT);
    const maxOffX = halfW * 0.58;
    const maxOffY = halfD * 0.55;
    this.focus.x = clamp(this.focus.x, top.x - maxOffX, top.x + maxOffX);
    this.focus.y = clamp(this.focus.y, top.y - maxOffY, top.y + maxOffY);

    for (const { type, size = 0.5 } of events) {
      if (type === 'hurt' || type === 'boss-blast' || type === 'boss-wound')
        this.shake = Math.max(this.shake, 16);
      if (type === 'arc-burst' || type === 'foe-burst' || type === 'ring-gone')
        this.shake = Math.max(this.shake, 6);
      if (type === 'clash') this.shake = Math.max(this.shake, 9 * size);
      if (type === 'slingshot') this.shake = Math.max(this.shake, 3.5 * size);
      if (type === 'stalk') this.shake = Math.max(this.shake, 3 * size);
    }
    this.shake *= Math.exp(-7 * dt);
    const shaken = calm ? 0 : this.shake;
    const sx = this.focus.x + Math.sin(time * 71) * shaken;
    const sy = this.focus.y + Math.sin(time * 89 + 1) * shaken;
    this.lens.position.set(sx, Math.cos(TILT) * this.distance, sy + Math.sin(TILT) * this.distance);
    this.lens.lookAt(sx, 0, sy);
    this.lens.updateMatrixWorld();
  }

  resize(aspect: number): void {
    this.lens.aspect = aspect;
    // A tall screen sees across the arena without fisheye warp.
    this.lens.fov = aspect >= 1.2 ? 30 : Math.min(54, 36 / aspect);
    this.lens.updateProjectionMatrix();
  }
}
