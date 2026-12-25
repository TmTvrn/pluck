// Small porcelain creatures up on the banks: three playful kinds, instanced together for speed.
// Frozen mid-leap while blank; wake to hop, chase, duck, wince, cheer, and pour down the hills at the end.
import * as THREE from 'three';
import { clamp, seededRandom } from '../../math/index.ts';
import { BOUNDS, heightAt, outside } from '../model/index.ts';
import { Far } from './far/index.ts';
import { INK, PORCELAIN, porcelain } from './materials.ts';
import type { Frame, Part } from './part.ts';
import { tintColor } from './plants.ts';

const COUNT = 72;

type Kind = 0 | 1 | 2; // 0: long-eared hopper (still-a bunny), 1: plump pebble-roller, 2: perky twin-horn

interface Critter {
  homeX: number;
  homeZ: number;
  x: number;
  z: number;
  yaw: number;
  kind: Kind;
  tint: THREE.Color;
  beat: number;
  scale: number;
  frozenTilt: number;
  frozenHop: number;
  chaseRadius: number;
  chaseSpeed: number;
  jumpAt: number;
}

export class Critters implements Part {
  private readonly all: Critter[] = [];
  private readonly bodies: THREE.InstancedMesh;
  private readonly ears: THREE.InstancedMesh;
  private readonly eyes: THREE.InstancedMesh;
  private readonly tails: THREE.InstancedMesh;
  private readonly far: Far;
  private readonly blank = new THREE.Color(PORCELAIN);
  private readonly tempColor = new THREE.Color();
  private readonly matrix = new THREE.Matrix4();
  private readonly local = new THREE.Matrix4();
  private readonly bodyMat = new THREE.Matrix4();
  private readonly pos = new THREE.Vector3();
  private readonly quat = new THREE.Quaternion();
  private readonly scale = new THREE.Vector3();
  private readonly euler = new THREE.Euler();
  private cheer = 0;
  private wince = 0;
  private duck = 0;
  private pour = 0;

  constructor(scene: THREE.Scene) {
    this.far = new Far(scene);
    const rand = seededRandom(9);

    // 4 InstancedMeshes total for all 72 creatures (down from 350+ individual meshes!).
    const bodyGeo = new THREE.SphereGeometry(16.5, 20, 14).scale(1.18, 0.92, 0.98).translate(0, 14, 0);
    const earGeo = new THREE.CapsuleGeometry(3.4, 19, 5, 10).translate(0, 11, 0);
    const eyeGeo = new THREE.SphereGeometry(2.6, 10, 8);
    const tailGeo = new THREE.SphereGeometry(5.5, 10, 8);

    const skinMat = porcelain('#ffffff');
    const inkMat = porcelain(INK);

    this.bodies = new THREE.InstancedMesh(bodyGeo, skinMat, COUNT);
    this.bodies.castShadow = true;
    this.bodies.receiveShadow = true;
    this.bodies.frustumCulled = false;

    this.ears = new THREE.InstancedMesh(earGeo, skinMat, COUNT * 2);
    this.ears.frustumCulled = false;

    this.eyes = new THREE.InstancedMesh(eyeGeo, inkMat, COUNT * 2);
    this.eyes.frustumCulled = false;

    this.tails = new THREE.InstancedMesh(tailGeo, skinMat, COUNT);
    this.tails.frustumCulled = false;

    const MIN_SPACING = 72;
    let attempts = 0;
    while (this.all.length < COUNT && attempts < 6000) {
      attempts++;
      const x = BOUNDS.x0 + rand() * (BOUNDS.x1 - BOUNDS.x0);
      const z = BOUNDS.y0 + rand() * (BOUNDS.y1 - BOUNDS.y0);
      const out = outside(x, z);
      if (out < 95 || out > 265) continue;
      if (this.all.some((other) => Math.hypot(other.homeX - x, other.homeZ - z) < MIN_SPACING)) continue;
      const kind = (this.all.length % 3) as Kind;
      const tint = tintColor(x, z).lerp(new THREE.Color('#ffffff'), 0.35);
      this.all.push({
        homeX: x,
        homeZ: z,
        x,
        z,
        yaw: rand() * Math.PI * 2,
        kind,
        tint,
        beat: rand() * Math.PI * 2,
        scale: 0.85 + rand() * 0.35,
        frozenTilt: (rand() - 0.5) * 0.45,
        frozenHop: 4 + rand() * 9,
        jumpAt: -1,
        chaseRadius: 12 + rand() * 10,
        chaseSpeed: (rand() > 0.5 ? 1 : -1) * (0.65 + rand() * 0.7),
      });
    }

    scene.add(this.bodies, this.ears, this.eyes, this.tails);
  }

  update(frame: Frame): void {
    this.far.update(frame);
    const { world, events, dt, time } = frame;
    const { top, paint, boss } = world;

    for (const { type, x, y } of events) {
      // A ripple of answering hops runs along the nearby bank, starting at the action.
      if (
        !frame.calm &&
        (type === 'stalk' ||
          type === 'slingshot' ||
          type === 'catch' ||
          type === 'blade-back' ||
          type === 'bloom')
      ) {
        for (const c of this.all) {
          const distance = Math.hypot(c.homeX - x, c.homeZ - y);
          if (distance < 610 && time - c.jumpAt > 0.38) c.jumpAt = time + distance / 1500;
        }
      }
      if (type === 'arc-burst' || type === 'foe-burst' || type === 'boss-hit' || type === 'boss-wound')
        this.cheer = 1;
      if (type === 'hurt' || type === 'blade-off' || type === 'topple') this.wince = 1;
    }
    this.cheer *= Math.exp(-1.5 * dt);
    this.wince *= Math.exp(-4.5 * dt);

    const scary = boss.mood === 'drinking' || (boss.mood === 'warning' && boss.act === 'blast');
    this.duck += ((scary ? 1 : 0) - this.duck) * (1 - Math.exp(-7 * dt));
    const isFreed = boss.mood === 'freed';
    this.pour += ((isFreed ? 1 : 0) - this.pour) * (1 - Math.exp(-0.7 * dt));

    for (let i = 0; i < this.all.length; i++) {
      const c = this.all[i]!;
      const col = Math.floor((c.homeX - BOUNDS.x0) / paint.cell);
      const row = Math.floor((c.homeZ - BOUNDS.y0) / paint.cell);
      const awake = isFreed ? 1 : nearestColour(paint.amount, paint.columns, col, row);
      const isAwake = awake > 0.25;

      // Pour merrily down the hills toward the bowl when the Still is freed; otherwise chase & hop on the banks.
      if (this.pour > 0.01) {
        const pull = this.pour * 0.28;
        c.x = c.homeX * (1 - pull) + Math.cos(time * c.chaseSpeed + c.beat) * 32 * this.pour;
        c.z = c.homeZ * (1 - pull) + Math.sin(time * c.chaseSpeed + c.beat) * 32 * this.pour;
      } else if (isAwake && c.kind === 1) {
        // Pebble-rollers chase each other in tiny loops up on the bank (never entering the play floor).
        const orbit = time * c.chaseSpeed + c.beat;
        const tx = c.homeX + Math.cos(orbit) * c.chaseRadius * 0.55;
        const tz = c.homeZ + Math.sin(orbit) * c.chaseRadius * 0.55;
        if (outside(tx, tz) >= 88) {
          c.x = tx;
          c.z = tz;
        }
      } else {
        c.x = c.homeX;
        c.z = c.homeZ;
      }

      const groundY = heightAt(c.x, c.z) - 2;
      const hopPhase = time * (isFreed ? 7.5 : 5.2) + c.beat;
      const bounce = Math.abs(Math.sin(hopPhase));
      const leap = Math.sin(Math.PI * clamp((time - c.jumpAt) / 0.38, 0, 1));
      const hop = isAwake
        ? (bounce * (4 + 26 * this.cheer + 14 * this.pour) + 32 * leap) * (1 - 0.85 * this.duck)
        : c.frozenHop;

      // Turn to watch the player when awake, or stay posed when frozen blank.
      if (isAwake) {
        const watchYaw = -Math.atan2(top.y - c.z, top.x - c.x);
        c.yaw = watchYaw + (c.kind === 2 ? Math.sin(time * 2.1 + c.beat) * 0.25 : 0);
      }

      const squashY = isAwake ? (1 - 0.36 * this.duck - 0.24 * this.wince) * (0.92 + 0.16 * bounce) : 1.06;
      const stretchXZ = 1 / Math.sqrt(Math.max(0.5, squashY));
      const pitch = isAwake ? (bounce - 0.35) * 0.24 + this.duck * 0.25 - this.wince * 0.3 : c.frozenTilt;

      this.pos.set(c.x, groundY + hop, c.z);
      this.euler.set(0, c.yaw, pitch, 'YXZ');
      this.quat.setFromEuler(this.euler);
      this.scale.set(
        c.scale * stretchXZ * (c.kind === 1 ? 1.15 : 1),
        c.scale * squashY * (c.kind === 1 ? 0.84 : c.kind === 2 ? 1.1 : 1),
        c.scale * stretchXZ,
      );
      this.bodyMat.compose(this.pos, this.quat, this.scale);
      this.bodies.setMatrixAt(i, this.bodyMat);

      this.tempColor.copy(this.blank).lerp(c.tint, clamp(awake, 0, 1));
      this.bodies.setColorAt(i, this.tempColor);
      this.tails.setColorAt(i, this.tempColor);

      // Ears: long sweeping bunny ears (kind 0), short round ears (kind 1), or perky tall ears (kind 2).
      const earLen = c.kind === 0 ? 1.25 : c.kind === 1 ? 0.55 : 0.92;
      const earBack = c.kind === 0 ? -0.68 : c.kind === 1 ? -0.25 : -0.15;
      const earFlap = isAwake
        ? Math.sin(hopPhase * 2) * (0.12 + 0.35 * this.cheer + 0.4 * leap) - this.duck * 0.65
        : -0.2;
      for (let side = 0; side < 2; side++) {
        const s = side === 0 ? -1 : 1;
        this.pos.set(c.kind === 0 ? 2 : 5, 24, s * 6.5);
        this.euler.set(s * (0.24 + (c.kind === 0 ? 0.14 : 0)), 0, earBack + earFlap);
        this.quat.setFromEuler(this.euler);
        this.scale.set(1, earLen, 1);
        this.local.compose(this.pos, this.quat, this.scale);
        this.matrix.multiplyMatrices(this.bodyMat, this.local);
        const idx = i * 2 + side;
        this.ears.setMatrixAt(idx, this.matrix);
        this.ears.setColorAt(idx, this.tempColor);

        // Eyes sit warmly on the front face.
        this.pos.set(17.5, 18.5, s * 5.8);
        this.quat.identity();
        this.scale.setScalar(1 - this.wince * 0.45);
        this.local.compose(this.pos, this.quat, this.scale);
        this.matrix.multiplyMatrices(this.bodyMat, this.local);
        this.eyes.setMatrixAt(idx, this.matrix);
      }

      // Little round porcelain tail on the back.
      this.pos.set(-18, 12, 0);
      this.quat.identity();
      this.scale.setScalar(c.kind === 0 ? 1.15 : 0.85);
      this.local.compose(this.pos, this.quat, this.scale);
      this.matrix.multiplyMatrices(this.bodyMat, this.local);
      this.tails.setMatrixAt(i, this.matrix);
    }

    this.bodies.instanceMatrix.needsUpdate = true;
    this.ears.instanceMatrix.needsUpdate = true;
    this.eyes.instanceMatrix.needsUpdate = true;
    this.tails.instanceMatrix.needsUpdate = true;
    if (this.bodies.instanceColor) this.bodies.instanceColor.needsUpdate = true;
    if (this.ears.instanceColor) this.ears.instanceColor.needsUpdate = true;
    if (this.tails.instanceColor) this.tails.instanceColor.needsUpdate = true;
  }
}

/** Colour reaches the floor before the banks, so look a few squares round. */
function nearestColour(amount: Float32Array, columns: number, column: number, row: number): number {
  let most = 0;
  for (const [dx, dy] of [
    [0, 0],
    [7, 0],
    [-7, 0],
    [0, 7],
    [0, -7],
  ] as const)
    most = Math.max(most, amount[(row + dy) * columns + column + dx] ?? 0);
  return most;
}
