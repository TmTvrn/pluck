// The pull, made visible: dust and crumbs that lie about and are dragged along the ground by whatever drags you.
// Where the pull is strong there are many, long and quick; at its edge they thin out and stop. Read them and you can see the current you swim in.
import * as THREE from 'three';
import type { Vec } from '../../math/index.ts';
import { clamp } from '../../math/index.ts';
import type { LandId, World } from '../../model/index.ts';
import { pullAt } from '../../sim/holds/index.ts';
import { addWellPull } from '../../sim/table/index.ts';
import { LAND_LOOK } from '../../theme/index.ts';
import type { Frame } from '../stage/index.ts';
import { R, pick, show, span } from './debris.ts';
import { fluff, shards, tuft } from './marks.ts';

const MOST = 340;
const GLINTS = 60;
interface Speck {
  x: number;
  y: number;
  vx: number;
  vy: number;
  h: number;
  ground: number;
  size: number;
  age: number;
  life: number;
  c: THREE.Color;
  glint: boolean;
}
/** Every awake Hold, and every well: the same forces the top feels. */
export function current(world: World, p: Vec): Vec {
  const a = pullAt(world, p);
  addWellPull(world, p.x, p.y, a);
  return a;
}
interface Well extends Vec {
  r: number;
}
const m = new THREE.Matrix4();
const p = new THREE.Vector3();
const q = new THREE.Quaternion();
const s = new THREE.Vector3();
const e = new THREE.Euler();

export class Flow {
  private tufts: THREE.InstancedMesh;
  private glints: THREE.InstancedMesh;
  private specks: Speck[] = [];
  readonly wells: Well[] = [];
  private shades = new Map<LandId, THREE.Color[]>();
  private tick = 0;
  /** Set while a Hold lets go: everything streams this way (positive in) toward a point. */ surge:
    { x: number; y: number; force: number } | undefined;
  constructor(scene: THREE.Object3D) {
    const make = (geometry: THREE.BufferGeometry, mat: THREE.Material, n: number): THREE.InstancedMesh => {
      const mesh = new THREE.InstancedMesh(geometry, mat, n);
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      mesh.visible = false;
      mesh.count = 0;
      scene.add(mesh);
      return mesh;
    };
    this.tufts = make(tuft(), fluff(), MOST);
    this.glints = make(new THREE.OctahedronGeometry(1, 0), shards('#ffffff', 0.3, 1), GLINTS);
  }
  reset(): void {
    this.specks.length = 0;
    this.surge = undefined;
    this.tufts.count = this.glints.count = 0;
    this.tufts.visible = this.glints.visible = false;
  }
  private hues(landId: LandId): THREE.Color[] {
    let c = this.shades.get(landId);
    if (!c) {
      const k = LAND_LOOK[landId];
      const mix = (a: string, b: string, t: number): THREE.Color =>
        new THREE.Color(a).lerp(new THREE.Color(b), t);
      this.shades.set(
        landId,
        (c = [
          mix(k.ridge, k.glow, 0.4),
          mix(k.ridge, k.mid, 0.35),
          mix(k.glow, '#fff4e4', 0.4),
          new THREE.Color(k.accent),
        ]),
      );
    }
    return c;
  }
  update(frame: Frame, dt: number): void {
    const { world: world, visible: seen } = frame;
    if (this.tick++ % 20 === 0) {
      this.wells.length = 0;
      for (const part of world.parts)
        if (part.kind === 'well' && Math.hypot(part.x - seen.x, part.y - seen.y) < seen.r + part.r)
          this.wells.push({ x: part.x, y: part.y, r: part.r });
    }
    const most = (frame.calm ? 0.5 : 1) * MOST;
    const list = this.specks;
    const at = (v: Vec): Vec => {
      const a = current(world, v);
      const g = this.surge;
      if (g) {
        const dx = g.x - v.x;
        const dy = g.y - v.y;
        const d = Math.hypot(dx, dy) || 1;
        const k = g.force * clamp(1.4 - d / 900, 0, 1);
        a.x += (dx / d) * k;
        a.y += (dy / d) * k;
      }
      return a;
    };
    // Sow where it pulls; ask a few places a frame and keep the ones that answer.
    const hold = world.holds.find(
      (hold) => Math.abs(hold.pull) > 5 && Math.hypot(hold.x - seen.x, hold.y - seen.y) < hold.reach + seen.r,
    );
    const awake = this.surge || this.wells.length > 0 || hold;
    const full = this.surge ? 1 : hold ? clamp(Math.abs(hold.pull) / 320, 0.34, 1) : 0.5;
    const field = this.surge
      ? { x: this.surge.x, y: this.surge.y, r: 900 }
      : hold
        ? { x: hold.x, y: hold.y, r: hold.reach * 0.95 }
        : { x: seen.x, y: seen.y, r: 0 };
    if (awake)
      for (let i = 0; i < 16 && list.length < most * full; i++) {
        const near = this.wells.length && (!field.r || R() < 0.22) ? pick(this.wells) : field;
        const r = Math.sqrt(R()) * near.r;
        const t = R() * 6.283;
        const x = near.x + Math.cos(t) * r;
        const y = near.y + Math.sin(t) * r;
        const a = at({ x, y });
        const k = Math.hypot(a.x, a.y);
        if (k < 10 || R() > k / 70 + 0.2) continue;
        if (world.holds.some((hold) => Math.hypot(hold.x - x, hold.y - y) < hold.organ.r + 60)) continue;
        const c = this.hues(world.currentLand);
        const glint = R() < 0.16;
        list.push({
          x,
          y,
          vx: a.x * 0.2,
          vy: a.y * 0.2,
          h: span(1.5, 9),
          ground: frame.ground(x, y),
          size: glint ? span(2.6, 4.6) : span(3, 6.6),
          age: 0,
          life: span(1.6, 3.4),
          c: glint ? c[3]! : pick(c.slice(0, 3)),
          glint,
        });
      }
    let n = 0;
    let g = 0;
    const M = this.tufts.instanceMatrix.array as Float32Array;
    const N = this.glints.instanceMatrix.array as Float32Array;
    const step = dt * (frame.calm ? 0.6 : 1);
    for (let i = list.length - 1; i >= 0; i--) {
      const b = list[i]!;
      b.age += dt;
      if (b.age < b.life - 0.3)
        for (const q of this.wells) if (Math.hypot(q.x - b.x, q.y - b.y) < q.r * 0.24) b.life = b.age + 0.25; // down the hole
      if (b.age >= b.life) {
        list[i] = list[list.length - 1]!;
        list.pop();
        continue;
      }
      if ((this.tick + i) % 3 === 0) {
        const a = at(b);
        b.vx += a.x * dt * 3 * 1.1;
        b.vy += a.y * dt * 3 * 1.1;
        if ((this.tick + i) % 6 === 0) b.ground = frame.ground(b.x, b.y);
      }
      const top = 330 / Math.max(330, Math.hypot(b.vx, b.vy));
      const k = Math.exp(-1.7 * dt) * top;
      b.vx *= k;
      b.vy *= k;
      b.x += b.vx * step;
      b.y += b.vy * step;
      const v = Math.hypot(b.vx, b.vy);
      const o = Math.min(1, b.age * 3, (b.life - b.age) * 2.5);
      const z = b.size * o;
      if (z < 0.2) continue;
      const hop = Math.abs(Math.sin(b.age * (3 + v * 0.02) + b.size * 9)) * Math.min(7, v * 0.035);
      p.set(b.x, b.ground + b.h * 0.5 + hop + z * 0.4, b.y);
      q.setFromEuler(e.set(b.age * v * 0.05, Math.atan2(b.vx, b.vy), 0, 'YXZ'));
      if (b.glint) {
        if (g >= GLINTS) continue;
        s.setScalar(z);
        m.compose(p, q, s).toArray(N, g * 16);
        b.c.toArray(this.glints.instanceColor!.array, g * 3);
        g++;
      } else {
        q.setFromEuler(e.set(0, Math.atan2(b.vx, b.vy), 0, 'YXZ'));
        s.set(z * 0.8, z * 0.7, z * (1 + Math.min(2.4, v * 0.016)));
        m.compose(p, q, s).toArray(M, n * 16);
        b.c.toArray(this.tufts.instanceColor!.array, n * 3);
        n++;
      }
    }
    show(this.tufts, n);
    show(this.glints, g);
  }
}
