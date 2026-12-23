// What every Hold has in common to look at: a mood, a skin, and cells that swell, crack, break and bud.
import * as THREE from 'three';
import type { Vec } from '../../math/index.ts';
import { angleOf, pointAt, clamp, shortestTurn } from '../../math/index.ts';
import type { Cell, GameEvent, Hold, LandId } from '../../model/index.ts';
import type { Surface } from '../../theme/index.ts';
import type { Frame } from '../stage/index.ts';
import type { Many, Mood, Pool, GemTray } from './creature-kit.ts';
import { Hoops, Slabs, Soft, drift, ease, follow, mood, spring, sharedGemTray } from './creature-kit.ts';

/** Each Hold's rubber, from its best-lit side to its insides. */
export interface Skin {
  main: THREE.Color;
  alt: THREE.Color;
  dark: THREE.Color;
  pale: THREE.Color;
  /** Under the skin. */ raw: THREE.Color;
  feel: Surface;
  scale: number;
  glow: string;
}
const skin = (
  main: string,
  alt: string,
  dark: string,
  pale: string,
  raw: string,
  feel: Surface,
  scale: number,
  glow: string,
): Skin => ({
  main: new THREE.Color(main),
  alt: new THREE.Color(alt),
  dark: new THREE.Color(dark),
  pale: new THREE.Color(pale),
  raw: new THREE.Color(raw),
  feel,
  scale,
  glow,
});
export const LAND_SKIN: Record<LandId, Skin> = {
  suede: skin('#3fa79c', '#2e8389', '#174a5a', '#93dcb6', '#ff6d5e', 'hide', 0.42, '#c8ffb0'),
  gill: skin('#eda257', '#d5794a', '#8a3b48', '#ffd694', '#e2466f', 'rubber', 0.4, '#ffe9a0'),
  pith: skin('#f28d78', '#df6470', '#8e2c50', '#ffc7a8', '#a5184a', 'pores', 0.42, '#ffd6b8'),
  marrow: skin('#e7c79d', '#c98f72', '#7c2f34', '#fbe6c8', '#d11f38', 'glaze', 0.4, '#ffe2c0'),
  tendon: skin('#c78bd6', '#9c62be', '#4d3278', '#efc6f0', '#ff8552', 'weave', 0.55, '#ffd8f5'),
  plaster: skin('#efebe5', '#dcd7d2', '#a49fa6', '#ffffff', '#ff7f8e', 'plaster', 0.4, '#ffffff'),
};
interface Life {
  jolt: Soft;
  ready: number;
  heat: number;
}
const UP = new THREE.Vector3(0, 1, 0);
/** Scratch for matrices; nothing here is kept between calls. */
export const T = {
  m: new THREE.Matrix4(),
  n: new THREE.Matrix4(),
  q: new THREE.Quaternion(),
  e: new THREE.Euler(),
  v: new THREE.Vector3(),
  s: new THREE.Vector3(),
  c: new THREE.Color(),
  d: new THREE.Color(),
};
export function pose(
  m: THREE.Matrix4,
  x: number,
  y: number,
  z: number,
  yaw = 0,
  sx = 1,
  sy = sx,
  sz = sx,
  pitch = 0,
  roll = 0,
): THREE.Matrix4 {
  return m.compose(T.v.set(x, y, z), T.q.setFromEuler(T.e.set(pitch, yaw, roll, 'YXZ')), T.s.set(sx, sy, sz));
}

export abstract class HoldBody {
  readonly root = new THREE.Group();
  readonly mood: Mood = mood();
  readonly skin: Skin;
  protected tray: GemTray;
  protected slabs: Slabs;
  protected hoops: Hoops;
  protected life: Life[];
  protected t = 0;
  protected dt = 0;
  protected time = 0;
  protected calm = false;
  /** 0 asleep, 1 awake; seconds since it let go; a jolt from the last blow; how startled it is. */
  protected awake = 0;
  protected free = 0;
  protected shock = new Soft(240, 10);
  protected fright = 0;
  protected blow: Vec = { x: 0, y: 1 };
  protected wind = 0;
  protected act = '';
  protected actAt = -9;
  private shown = true;
  private fresh = true;
  constructor(
    readonly hold: Hold,
    protected scene: THREE.Scene,
    land: LandId = hold.land,
  ) {
    this.skin = LAND_SKIN[land];
    this.tray = sharedGemTray(scene);
    this.root.position.set(hold.x, 0, hold.y);
    scene.add(this.root);
    const s = this.skin;
    const n = hold.cells.filter((cell) => cell.kind === 'arc').length;
    this.slabs = new Slabs(
      scene,
      Math.max(1, n * 2 + 14),
      { feel: s.feel, scale: s.scale, glow: s.glow },
      s.raw,
      this.mood,
    );
    this.hoops = new Hoops(
      scene,
      hold.cells.length + 24,
      { feel: 'rubber', scale: 0.6, glow: s.glow },
      false,
      24,
      7,
    );
    this.life = hold.cells.map(() => ({ jolt: new Soft(520, 15), ready: 1, heat: 0 }));
  }
  /** Everything that must go when the world does. */
  dispose(): void {
    for (const p of [this.slabs, this.hoops, ...this.pools()]) p.dispose();
    for (const o of [this.root, this.slabs.mesh, this.hoops.mesh, ...this.extra()]) {
      this.scene.remove(o);
      o.traverse((q) => {
        const mesh = q as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        if (mesh.material) (mesh.material as THREE.Material).dispose();
        mesh.customDepthMaterial?.dispose();
      });
    }
  }
  protected extra(): THREE.Object3D[] {
    return this.pools().map((p) => p.mesh);
  }
  /** Everything drawn many times, besides slabs and hoops. */
  protected pools(): Pool[] {
    return [];
  }
  /** Seen from far away: simpler, and only the big shapes cast shadows. */
  static far = false; /** Further still: nothing of theirs is big enough to need a shadow. */
  static speck = false;
  private lit = true;
  protected abstract live(frame: Frame, events: readonly GameEvent[]): void;
  /** How far out anything of it can be seen. */
  protected reach = 330;
  update(frame: Frame, events: readonly GameEvent[]): void {
    const hold = this.hold;
    const organ = hold.organ;
    const near =
      Math.hypot(hold.x - frame.visible.x, hold.y - frame.visible.y) < frame.visible.r + this.reach;
    if (!near && !this.shown) return;
    this.shown = near;
    this.root.visible = near;
    this.slabs.begin();
    this.hoops.begin();
    this.clear();
    if (!near) {
      this.close();
      return;
    }
    const skip = frame.world.time - this.time;
    const first = this.fresh;
    this.fresh = false;
    const dt = (this.dt = first || skip > 0.25 ? 4 : Math.min(0.05, frame.dt));
    /* catches up after being out of sight, so the first frame is already right */ this.calm = frame.calm;
    this.t = frame.time + hold.x * 0.013;
    this.time = frame.world.time;
    this.free = hold.freedAt === undefined ? 0 : Math.max(0.0001, frame.world.time - hold.freedAt);
    this.awake +=
      ((hold.awake || this.free ? 1 : 0) - this.awake) *
      follow(hold.awake ? 2.4 : 1.1, first && frame.world.time < 0.5 && !this.free ? 0 : dt);
    for (const event of events)
      if ('holdId' in event && event.holdId === hold.id) {
        if (event.type === 'crack' || event.type === 'break') {
          this.life[event.cell]?.jolt.kick(event.type === 'break' ? 0 : -16);
          this.fright = Math.max(this.fright, 0.6);
        } else if (event.type === 'regrow') this.life[event.cell]!.ready = 0;
        else if (event.type === 'organ-hit' || event.type === 'organ-shut') {
          const l = Math.hypot(event.x - hold.x, event.y - hold.y) || 1;
          this.blow = { x: (event.x - hold.x) / l, y: (event.y - hold.y) / l };
          this.shock.kick(event.type === 'organ-hit' ? 11 : 4);
          this.fright = 1;
        } else if (event.type === 'act') {
          this.act = event.act;
          this.actAt = frame.time;
        } else if (event.type === 'wake' || event.type === 'phase') {
          this.fright = 1;
          this.shock.kick(7);
        }
      }
    this.fright = Math.max(0, this.fright - dt * 1.4);
    this.shock.to(0, dt);
    this.wind += (organ.windUp - this.wind) * follow(26, dt);
    const u = this.mood;
    u.uDust.value = (1 - ease(this.awake)) * (this.free ? 0 : 1);
    u.uFlash.value = clamp(organ.hurt * organ.hurt * 0.8, 0, 0.8);
    u.uWind.value = this.wind;
    u.uT.value = frame.calm ? frame.time * 0.3 : frame.time;
    this.live(frame, events);
    this.close();
  }
  private clear(): void {
    for (const p of this.pools()) {
      p.back(HoldBody.far);
      p.begin();
    }
    this.slabs.back(HoldBody.far, !HoldBody.speck);
    if (this.lit === HoldBody.speck) {
      this.lit = !HoldBody.speck;
      this.root.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          o.userData.casts ??= o.castShadow;
          o.castShadow = this.lit && Boolean(o.userData.casts);
        }
      });
    }
  }
  private close(): void {
    if (HoldBody.far) this.hoops.begin();
    this.slabs.end();
    this.hoops.end();
    for (const p of this.pools()) p.end();
  }
  /** Where a freed cell has got to: 0 in place, 1 gone into the ground. */
  protected gone(i: number): number {
    return this.free ? ease((this.free - 0.35 - ((i * 7) % 11) * 0.06) / 1.1) : 0;
  }
  protected trembling(i: number, much: number): number {
    return this.calm ? 0 : Math.sin(this.t * 53 + i * 2.1) * much;
  }
  protected organJolt(): { x: number; z: number; s: number } {
    const k = this.shock.v;
    return { x: -this.blow.x * k * 16, z: -this.blow.y * k * 16, s: k };
  }

  /** A power's crystal in its setting. `seat` is the height of the collar. */
  protected stone(
    cell: Cell,
    i: number,
    x: number,
    seat: number,
    z: number,
    size: number,
    yaw: number,
  ): void {
    const l = this.life[i]!;
    const want = cell.reload > 0 ? 0.3 + 0.4 * (1 - clamp(cell.reload / 1.8, 0, 1)) : 1;
    l.ready += (want - l.ready) * follow(cell.reload > 2 ? 30 : 7, this.dt);
    if (!cell.power) return;
    const q = cell.charge;
    const g = this.gone(i);
    const away = this.free ? ease((this.free - (i % 5) * 0.07) / 1.3) : 0;
    if (away >= 1) return;
    const spin = this.calm ? 0 : q * q * 5;
    const r = size * l.ready * (1 + 0.55 * ease(q)) * (1 - away);
    const tilt = drift(i * 3.1, 1) * 0.16;
    const y = seat + size * 0.22 + ease(q) * size * 0.75 + away * 90 - g * 6;
    pose(
      T.m,
      x + this.trembling(i, q * 1.5),
      y,
      z,
      yaw + (cell.power === 'bore' ? 0 : spin + this.t * 0.15 * this.awake),
      Math.max(0.01, r),
      Math.max(0.01, r),
      Math.max(0.01, r),
      cell.power === 'bore' ? 0.16 : tilt,
      tilt,
    );
    this.tray.add(cell.power, T.m, 0.02 + 0.1 * this.awake + 0.95 * q * q + away * 0.6);
    if (!g)
      this.hoops.add(
        pose(T.m, x, seat, z),
        size * (1.06 + 0.14 * q),
        size * 0.24 * (1 + 0.3 * q),
        T.c.copy(this.skin.dark).lerp(this.skin.pale, 0.15 + 0.6 * q),
        q * 0.6,
      );
  }
  /** A slab of a ring: thick, soft, and showing what it is up to. */
  protected arc(
    cell: Cell,
    i: number,
    high = 22,
    base = 0,
    stone = Math.min(14, cell.thickness * 0.44),
  ): void {
    if (cell.changedAt === Infinity && cell.hp <= 0) return;
    const l = this.life[i]!;
    const s = this.skin;
    const j = clamp(l.jolt.to(0, this.dt), -0.5, 0.5);
    const sink = this.gone(i);
    if (sink >= 1) return;
    const long = 2 * cell.halfAngle * cell.r;
    const yaw = -cell.angle;
    if (cell.hp <= 0) {
      // the raw bed, and perhaps a bud
      const p = pointAt(cell, cell.angle, cell.r);
      this.slabs.add(
        pose(T.m, p.x, base - sink * 12, p.y, yaw),
        long * 0.9,
        cell.thickness * 0.74,
        6,
        cell.r,
        T.c.copy(s.raw).multiplyScalar(0.62),
        0,
        0,
        i,
        3,
      );
      if (cell.reload > 0) {
        const k = ease(1 - clamp(cell.reload / 1.3, 0, 1));
        this.slabs.add(
          pose(T.m, p.x, base + 4, p.y, yaw),
          long * (0.2 + 0.4 * k),
          cell.thickness * (0.35 + 0.35 * k),
          6 + 12 * k * (1 + 0.1 * Math.sin(this.t * 22)),
          cell.r,
          T.c.copy(s.raw).lerp(s.pale, 0.5),
          0.15,
          0,
          i,
          5,
        );
      }
      return;
    }
    const age = this.time - cell.changedAt;
    const grown = age < 0.7 && age >= 0 ? spring(age / 0.7) : 1;
    const q = ease(cell.charge);
    const breath = this.calm ? 0 : Math.sin(this.t * 1.7 + i * 0.9) * 0.6 * this.awake;
    const r = cell.r + j * 14;
    const p = pointAt(cell, cell.angle, r);
    const H = (high + breath + q * 9) * (0.3 + 0.7 * grown);
    T.d.copy(cell.power ? s.main : s.alt);
    if (!cell.power) T.d.lerp(s.dark, 0.14 + 0.1 * (i % 3));
    T.d.lerp(s.pale, q * 0.45);
    this.slabs.add(
      pose(T.m, p.x + this.trembling(i, q * 1.3), base - sink * (high + 8), p.y, yaw + j * 0.12),
      long * (0.6 + 0.4 * grown),
      (cell.thickness + q * 7) * (0.6 + 0.4 * grown),
      H,
      cell.r,
      T.d,
      q * 0.8,
      cell.hp < cell.maxHp ? 1 : 0,
      i,
      7,
    );
    this.stone(cell, i, p.x, base + H - 1 - sink * (high + 8), p.y, stone, yaw);
  }
  /** A round cell: a cushion with a stone, or without. `lie` flattens it as it is broken. */
  protected knob(
    cell: Cell,
    i: number,
    pool: Many,
    o: {
      y: number;
      /** Collar height for a radius of one. */ seat?: number;
      stone?: number;
      color?: THREE.Color;
      yaw?: number;
      pitch?: number;
      stay?: boolean;
      unit: number;
    },
  ): void {
    if (cell.changedAt === Infinity && cell.hp <= 0) return;
    const l = this.life[i]!;
    const s = this.skin;
    const j = clamp(l.jolt.to(0, this.dt), -0.5, 0.5);
    const g = this.gone(i);
    const sink = o.stay ? 0 : g;
    if (sink >= 1) return;
    const yaw = o.yaw ?? -cell.angle;
    const k = cell.r / o.unit;
    const out = T.v.set(Math.sin(cell.angle), 0, -Math.cos(cell.angle));
    const x = cell.x + out.x * j * 12;
    const z = cell.y + out.z * j * 12;
    if (cell.hp <= 0 && !(o.stay && this.free)) {
      const bud = cell.reload > 0 ? ease(1 - clamp(cell.reload / 1.3, 0, 1)) : 0;
      pool.add(
        pose(
          T.m,
          x,
          o.y * 0.4,
          z,
          yaw,
          k * (0.62 + 0.2 * bud),
          k * (0.2 + 0.4 * bud),
          k * (0.62 + 0.2 * bud),
        ),
        T.c
          .copy(s.raw)
          .lerp(s.pale, 0.35 * bud)
          .multiplyScalar(0.7 + 0.3 * bud),
        0.12 * bud,
        0,
        i,
        k,
      );
      return;
    }
    const age = this.time - cell.changedAt;
    const grown = cell.hp <= 0 ? g : age < 0.7 && age >= 0 ? 0.35 + 0.65 * spring(age / 0.7) : 1;
    const q = ease(cell.charge);
    const breath = this.calm ? 0 : Math.sin(this.t * 1.7 + i * 0.9) * 0.02 * this.awake;
    const S = k * grown * (1 + q * 0.13);
    T.d.copy(o.color ?? (cell.power ? s.main : s.alt)).lerp(s.pale, q * 0.4);
    pool.add(
      pose(
        T.m,
        x + this.trembling(i, q * 1.4),
        o.y - sink * 50,
        z,
        yaw,
        S * (1 - j * 0.2),
        S * (1 + breath + j * 0.35 + q * 0.12),
        S * (1 - j * 0.2),
        o.pitch ?? 0,
      ),
      T.d,
      q * 0.75,
      cell.hp > 0 && cell.hp < cell.maxHp ? 0.5 + 0.5 * (1 - cell.hp / cell.maxHp) : 0,
      i,
      k,
    );
    this.stone(
      cell,
      i,
      x,
      o.y + (o.seat ?? 0.6) * cell.r * (1 + q * 0.15) - sink * 50,
      z,
      o.stone ?? cell.r * 0.6,
      yaw,
    );
  }
  /** Open enough to be hurt looks open; not enough looks shut. The rule turns over at 0.35. */
  protected parted(): number {
    return ease((this.hold.organ.open - 0.18) / 0.4);
  }
  /** Turns a wandering value toward the top when awake, or lets it drift. */
  protected toward(frame: Frame): number {
    const top = frame.world.top;
    return angleOf(top.x - this.hold.x, top.y - this.hold.y);
  }
}
/** An angle that follows another without spinning the long way round. */
export class Heading {
  a: number;
  constructor(a = Math.PI) {
    this.a = a;
  }
  to(b: number, rate: number, dt: number): number {
    this.a += shortestTurn(this.a, b) * follow(rate, dt);
    return this.a;
  }
}
export { UP };
