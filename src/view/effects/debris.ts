// Things that fly off other things. Each kind is one instanced mesh with a hard cap: it tumbles, falls,
// bounces on the real ground, squashes if it is soft, and sinks away at the end. Nothing here glows or fades.
import * as THREE from 'three';
import type { Vec } from '../../math/index.ts';
import { clamp } from '../../math/index.ts';
import type { Frame } from '../stage/index.ts';
import { rippleHeightAt } from '../ground/index.ts';

export const R = Math.random; // cosmetic only: nothing here feeds the game
export const span = (a: number, b: number): number => a + (b - a) * R();
export const pick = <T>(a: readonly T[]): T => a[Math.floor(R() * a.length)]!;
const colors = new Map<string, THREE.Color>();
export function tint(c: string): THREE.Color {
  let q = colors.get(c);
  if (!q) colors.set(c, (q = new THREE.Color(c)));
  return q;
}

/** tumble: falls and bounces. dart: points along its flight. away: a freed motion, hopping off for good. rise: floats up in a slow turn, then goes. */
export type Way = 'tumble' | 'dart' | 'away' | 'rise';
const WAYS: readonly Way[] = ['tumble', 'dart', 'away', 'rise'];
export interface Habit {
  cap: number;
  gravity?: number;
  bounce?: number;
  /** Share of sideways speed kept on touching down. */ slide?: number;
  drag?: number;
  shadow?: boolean;
  /** How much it flattens when it lands. */ soft?: number;
  /** Dragged about by the Holds. */ light?: boolean;
  /** How many units across the shape itself is. */ unit?: number;
  /** Everything in this pool drawn this much larger. */ big?: number;
}
const W = 25; // x h y | vx vh vy | qx qy qz qw | wx wy wz | sx sy sz | age life | ground | squash | way | r g b | pad
const q = new THREE.Quaternion();
const m = new THREE.Matrix4();
const p = new THREE.Vector3();
const s = new THREE.Vector3();
const dir = new THREE.Vector3();
const Z = new THREE.Vector3(0, 0, 1);

export class DebrisPool {
  readonly mesh: THREE.InstancedMesh;
  private d: Float32Array;
  private n = 0;
  private next = 0;
  private tick = 0;
  private o: Required<Habit>;
  constructor(scene: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, o: Habit) {
    this.o = {
      gravity: 620,
      bounce: 0.4,
      slide: 0.75,
      drag: 0.5,
      shadow: true,
      soft: 0,
      light: false,
      unit: 1,
      big: 1,
      ...o,
    };
    this.d = new Float32Array(o.cap * W);
    const mesh = (this.mesh = new THREE.InstancedMesh(geo, mat, o.cap));
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(o.cap * 3).fill(1), 3);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    mesh.castShadow = this.o.shadow;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.visible = false;
    scene.add(mesh);
  }
  clear(): void {
    this.n = 0;
    this.mesh.count = 0;
    this.mesh.visible = false;
  }
  get alive(): number {
    return this.n;
  }
  add(
    x: number,
    h: number,
    y: number,
    vx: number,
    vh: number,
    vy: number,
    sx: number,
    sy: number,
    sz: number,
    life: number,
    color: string,
    way: Way = 'tumble',
    delay = 0,
    spin = 9,
  ): void {
    let i = this.n;
    if (i < this.o.cap) this.n++;
    else {
      i = this.next = (this.next + 1) % this.o.cap;
    }
    const d = this.d;
    const o = i * W;
    const c = tint(color);
    const k = span(0.86, 1.1);
    q.set(R() - 0.5, R() - 0.5, R() - 0.5, R() - 0.5).normalize();
    d[o] = x;
    d[o + 1] = h;
    d[o + 2] = y;
    d[o + 3] = vx;
    d[o + 4] = vh;
    d[o + 5] = vy;
    d[o + 6] = q.x;
    d[o + 7] = q.y;
    d[o + 8] = q.z;
    d[o + 9] = q.w;
    d[o + 10] = span(-spin, spin);
    d[o + 11] = span(-spin, spin);
    d[o + 12] = span(-spin, spin);
    const b = this.o.big;
    d[o + 13] = sx * b;
    d[o + 14] = sy * b;
    d[o + 15] = sz * b;
    d[o + 16] = -delay;
    d[o + 17] = life;
    d[o + 18] = NaN;
    d[o + 19] = 0;
    d[o + 20] = WAYS.indexOf(way);
    d[o + 21] = c.r * k;
    d[o + 22] = c.g * k;
    d[o + 23] = c.b * k;
  }
  update(frame: Frame, dt: number, travel: number, pull?: (p: Vec) => Vec): void {
    const { d, o: h } = this;
    const T = ++this.tick;
    let shown = 0;
    const M = this.mesh.instanceMatrix.array as Float32Array;
    const C = this.mesh.instanceColor!.array as Float32Array;
    const far = frame.visible.r + 120;
    const step = dt * travel;
    for (let i = this.n - 1; i >= 0; i--) {
      let o = i * W;
      const age = (d[o + 16] = d[o + 16]! + dt);
      const life = d[o + 17]!;
      if (age >= life) {
        const l = --this.n * W;
        if (l !== o) d.copyWithin(o, l, l + W);
        continue;
      }
      if (age < 0) continue;
      const way = WAYS[d[o + 20]!]!;
      if (Number.isNaN(d[o + 18]!) || (T + i) % 5 === 0) d[o + 18] = frame.ground(d[o]!, d[o + 2]!);
      const floor =
        d[o + 18]! + d[o + 14]! * 0.55 + (d[o + 1]! < d[o + 18]! + 60 ? rippleHeightAt(d[o]!, d[o + 2]!) : 0);
      const k = Math.exp(-h.drag * dt);
      let vx = d[o + 3]! * k;
      let vy = d[o + 5]! * k;
      let vh = d[o + 4]!;
      if (pull && h.light) {
        const a = pull({ x: d[o]!, y: d[o + 2]! });
        vx += a.x * dt * 0.8;
        vy += a.y * dt * 0.8;
      }
      if (way === 'rise') {
        const t = age / life;
        vh = 46 * Math.sin(Math.min(1, t * 1.25) * Math.PI) * (1 - t * 0.4);
        const c = Math.cos(dt * 0.5);
        const n = Math.sin(dt * 0.5);
        const ox = vx;
        vx = ox * c - vy * n;
        vy = ox * n + vy * c;
      } else vh -= h.gravity * dt;
      let y = d[o + 1]! + vh * step;
      let sq = d[o + 19]! * Math.exp(-7 * dt);
      if (y < floor && vh < 0) {
        const hit = -vh;
        y = floor;
        sq = Math.max(sq, h.soft * clamp(hit / 320, 0, 1));
        const slow = hit < 46 && way !== 'away';
        vh = way === 'away' ? span(150, 230) : slow ? 0 : hit * h.bounce * span(0.8, 1.15);
        if (way !== 'away') {
          vx *= h.slide;
          vy *= h.slide;
          const w = slow ? 0.4 : 0.8;
          d[o + 10] = d[o + 10]! * w;
          d[o + 11] = d[o + 11]! * w;
          d[o + 12] = d[o + 12]! * w;
        }
      }
      d[o] = d[o]! + vx * step;
      d[o + 2] = d[o + 2]! + vy * step;
      d[o + 1] = y;
      d[o + 3] = vx;
      d[o + 4] = vh;
      d[o + 5] = vy;
      d[o + 19] = sq;
      const x = d[o]!;
      const z = d[o + 2]!;
      if (Math.hypot(x - frame.visible.x, z - frame.visible.y) > far) continue;
      const end = clamp((life - age) / Math.min(0.5, life * 0.3), 0, 1);
      const e = (Math.min(1, 0.45 + age * 12) * end * (2 - end)) / h.unit;
      p.set(x, y, z);
      s.set(d[o + 13]! * e, d[o + 14]! * e, d[o + 15]! * e);
      if (way === 'dart') {
        const v = Math.hypot(vx, vh, vy);
        dir.set(vx, vh, vy).divideScalar(v || 1);
        q.setFromUnitVectors(Z, dir);
        s.z *= clamp(v / 260, 0.35, 1.8);
      } else {
        q.set(d[o + 6]!, d[o + 7]!, d[o + 8]!, d[o + 9]!);
        const a = step * 0.5;
        const wx = d[o + 10]! * a,
          wy = d[o + 11]! * a,
          wz = d[o + 12]! * a;
        const { x: qx, y: qy, z: qz, w: qw } = q;
        q.set(
          qx + wx * qw + wy * qz - wz * qy,
          qy + wy * qw + wz * qx - wx * qz,
          qz + wz * qw + wx * qy - wy * qx,
          qw - wx * qx - wy * qy - wz * qz,
        ).normalize();
        d[o + 6] = q.x;
        d[o + 7] = q.y;
        d[o + 8] = q.z;
        d[o + 9] = q.w;
      }
      m.compose(p, q, s);
      if (sq > 0.01) {
        const a = 1 - sq;
        const b = 1 + sq * 0.6;
        const w = m.elements;
        for (let j = 0; j < 12; j += 4) {
          w[j] = w[j]! * b;
          w[j + 1] = w[j + 1]! * a;
          w[j + 2] = w[j + 2]! * b;
        }
        w[13] = w[13]! - sq * d[o + 14]! * 0.4;
      }
      m.toArray(M, shown * 16);
      C[shown * 3] = d[o + 21]!;
      C[shown * 3 + 1] = d[o + 22]!;
      C[shown * 3 + 2] = d[o + 23]!;
      shown++;
    }
    show(this.mesh, shown);
  }
}
/** Shows the first n instances and sends only those to the card. */
export function show(mesh: THREE.InstancedMesh, n: number): void {
  mesh.count = n;
  mesh.visible = n > 0;
  if (!n) return;
  for (const a of [mesh.instanceMatrix, mesh.instanceColor])
    if (a) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, n * a.itemSize);
      a.needsUpdate = true;
    }
}
