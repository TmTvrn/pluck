import * as THREE from 'three';
import type { Vec } from '../../../../math/index.ts';
import { Spring, clamp } from '../../../../math/index.ts';
import type { Cell } from '../../../model/index.ts';
import { pose } from '../../geometry/index.ts';
import type { FleshPool, Skin } from '../body/index.ts';

const LOWEST_KNUCKLE = 8;

export interface FingerPose {
  /** -0.3 pressed flat, 0 at rest, 1 reared back. */
  rear: number;
  /** Bones it still has, counted from the palm. */
  bones: number;
  /** 0..1. */
  heat: number;
  /** Seconds. */
  time: number;
  /** How deep in the ground it has gone. */
  sunk?: number;
}

const matrix = new THREE.Matrix4();

/** One finger, however many knuckles. Heights are its own; places are the simulation's. */
export class Finger {
  /** Where its knuckles are on the ground, the one at the palm first. Set these or follow(), then pose it. */
  readonly knuckles: Vec[];
  private readonly heights: number[];
  private readonly rear = new Spring(150, 13);

  constructor(
    private readonly boneCount: number,
    private readonly bones: FleshPool,
    private readonly skin: Skin,
    /** Of the finger at each knuckle. */
    private readonly radiusAt: (knuckle: number) => number,
  ) {
    this.knuckles = Array.from({ length: boneCount + 1 }, () => ({ x: 0, y: 0 }));
    this.heights = this.knuckles.map(() => 0);
  }

  /** Puts its knuckles where the simulation has them, from joint number `first` on. */
  follow(joints: readonly Vec[], first: number): void {
    this.knuckles.forEach((knuckle, k) => {
      const joint = joints[first + k]!;
      knuckle.x = joint.x;
      knuckle.y = joint.y;
    });
  }

  pose({ rear, bones, heat, time, sunk = 0 }: FingerPose, dt: number): void {
    this.lift(this.rear.pullTo(rear, dt), time);
    for (let bone = 0; bone < bones; bone++) this.drawBone(bone, heat, sunk);
  }

  /** Of a knuckle, before any sinking. */
  heightAt(knuckle: number): number {
    return this.heights[knuckle]!;
  }

  /** Which way a bone points, as a rotation about y. */
  yawOf(bone: number): number {
    const from = this.knuckles[bone]!;
    const to = this.knuckles[bone + 1]!;
    return -Math.atan2(to.x - from.x, from.y - to.y);
  }

  private lift(rear: number, time: number): void {
    for (let i = 0; i <= this.boneCount; i++) {
      const along = i / this.boneCount;
      const arch = Math.sin(Math.min(1, along * 1.15) * Math.PI) * 15 * (1 - Math.max(0, -rear) * 2);
      const height = 16 + arch + Math.max(0, rear) * along * 52 - along * 6 + Math.sin(time * 1.8 + i) * 0.7;
      this.heights[i] = Math.max(LOWEST_KNUCKLE, height);
    }
  }

  private drawBone(bone: number, heat: number, sunk: number): void {
    const from = this.knuckles[bone]!;
    const to = this.knuckles[bone + 1]!;
    const height = this.heights[bone]! - sunk;
    const dx = to.x - from.x;
    const dy = this.heights[bone + 1]! - sunk - height;
    const dz = to.y - from.y;
    const flat = Math.hypot(dx, dz) || 1;
    const length = Math.hypot(flat, dy);
    const girth =
      (this.radiusAt(bone) * 0.35 + this.radiusAt(bone + 1) * 0.35) * clamp(52 / length, 0.8, 1.2);
    pose(
      matrix,
      from.x,
      height - 3,
      from.y,
      Math.atan2(-dx, -dz),
      girth,
      girth,
      length,
      Math.atan2(dy, flat),
    );
    this.bones.add(matrix, bone % 2 ? this.skin.main : this.skin.alt, heat, 0, bone, girth);
  }
}

/**
 * How far a finger rears for a swipe: back as it winds up; then up again if it has caught you, or flat if
 * not.
 */
export const rearForSwipe = (windUp: number, hasGrip: boolean): number =>
  windUp > 0 ? 0.2 + 0.8 * windUp : hasGrip ? 0.75 : -0.3;

/** How many cells live, counted from `first` until one does not. */
export function livingFrom(cells: readonly Cell[], first: number, most: number): number {
  let count = 0;
  while (count < most && cells[first + count]!.hp > 0) count++;
  return count;
}
