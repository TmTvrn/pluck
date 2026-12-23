// Everything that is about to hurt you, set in the ground as lit plastic before it happens.
// One language: yellow lamps come on in order and it happens when the last one lights. Red-hot means it can no longer be changed.
// A mint arrow means go here. Warnings part round the top, and only the few most urgent are shown.
import * as THREE from 'three';
import type { Vec } from '../../math/index.ts';
import { TAU, angleOf, pointAt, clamp, shortestTurn } from '../../math/index.ts';
import type { Hold, Minion, Shot } from '../../model/index.ts';
import { GLASS_SHOT, cellCentre, predictTop } from '../../sim/holds/index.ts';
import { ROLE_COLOR } from '../../theme/index.ts';
import type { Frame } from '../stage/index.ts';
import { STAMP, Stamp } from './marks.ts';

const WARN = ROLE_COLOR.warn;
const HEAT = ROLE_COLOR.heat;
const DARK = '#3a2412';
const PIT = '#30101c';
const GO = ROLE_COLOR.mint;
const c01 = (v: number): number => clamp(v, 0, 1);
const quart = (t: number): number => 1 - (1 - c01(t)) ** 3;
const SLOT = 27;
const FEW = 4;
interface Item {
  /** Seconds until it lands. */ eta: number;
  draw: () => void;
}
interface Threat {
  x: number;
  y: number;
  eta: number;
}

export class Warnings {
  private chevron: Stamp;
  private bar: Stamp;
  private tooth: Stamp;
  private claw: Stamp;
  private wedge: Stamp;
  private slab: Stamp;
  private all: Stamp[];
  private items: Item[] = [];
  private threats: Threat[] = [];
  private v = new THREE.Vector3();
  private d = new THREE.Vector3();
  private f!: Frame;
  private z = 1;
  private inside = 0;
  private insideHot = false;
  constructor(scene: THREE.Object3D) {
    this.chevron = new Stamp(scene, STAMP.chevron(), 150);
    this.bar = new Stamp(scene, STAMP.bar(), 260);
    this.tooth = new Stamp(scene, STAMP.tooth(), 48);
    this.claw = new Stamp(scene, STAMP.claw(), 8, true);
    this.wedge = new Stamp(scene, STAMP.wedge(), 8, true);
    this.slab = new Stamp(scene, STAMP.slab(), 90);
    this.all = [this.chevron, this.bar, this.tooth, this.claw, this.wedge, this.slab];
  }
  update(frame: Frame): void {
    this.f = frame;
    const { world: world } = frame;
    this.z = clamp(frame.camera.distance / 1050, 1, 1.45);
    for (const s of this.all) s.begin();
    this.items.length = 0;
    this.threats.length = 0;
    this.inside = 0;
    this.insideHot = false;
    if (world.phase === 'play') {
      for (const hold of world.holds) {
        if (
          hold.freedAt !== undefined ||
          !hold.awake ||
          Math.hypot(hold.x - frame.visible.x, hold.y - frame.visible.y) > frame.visible.r + hold.reach
        )
          continue;
        this.lanes(hold);
        this.aim(hold);
        this.act(hold);
      }
      for (const minion of world.minions)
        if (minion.mode === 'warning' && this.sees(minion, 200)) this.rush(minion);
      for (const shot of world.shots) if (!shot.fromPlayer) this.incoming(shot);
      this.items.sort((a, b) => a.eta - b.eta);
      for (let i = 0; i < Math.min(FEW, this.items.length); i++) this.items[i]!.draw();
      if (this.inside > 0) this.brackets(world.top, this.inside, this.insideHot);
      this.edges();
    }
    for (const s of this.all) s.end();
  }
  private sees(p: Vec, more = 0): boolean {
    return Math.hypot(p.x - this.f.visible.x, p.y - this.f.visible.y) < this.f.visible.r + more;
  }
  private h(x: number, y: number): number {
    return this.f.ground(x, y);
  }
  /** How far the top is; things keep clear of it so you are never hidden by your own warning. */
  private clear(x: number, y: number, r: number): boolean {
    const top = this.f.world.top;
    return Math.hypot(x - top.x, y - top.y) > r;
  }

  // ---- crystals on their way ---------------------------------------------------
  private lanes(hold: Hold): void {
    for (const cell of hold.cells) {
      if (cell.hp <= 0 || !cell.power || cell.charge <= 0.02) continue;
      const p = cellCentre(cell);
      const k = cell.charge;
      this.items.push({ eta: (1 - k) * 0.55 + 0.35, draw: () => this.lane(hold, p, k) });
    }
  }
  /** Lamps come on outward from the cell; it fires as the last one lights. Soft and small: this is something you may want. */
  private lane(hold: Hold, p: Vec, k: number): void {
    const world = this.f.world;
    const to = predictTop(world, 0.7);
    const out = angleOf(p.x - hold.x, p.y - hold.y);
    const a = out + clamp(shortestTurn(out, angleOf(to.x - p.x, to.y - p.y)), -0.96, 0.96);
    const len = clamp(Math.hypot(world.top.x - p.x, world.top.y - p.y) - 40, 70, 330);
    const z = this.z;
    const n = Math.floor((len - 24) / SLOT / z);
    const lit = k * (n + 0.4);
    const rise = quart(k * 5);
    for (let i = 0; i < n; i++) {
      const q = pointAt(p, a, 40 + i * SLOT * z);
      if (!this.clear(q.x, q.y, 40)) continue;
      const on = i < lit;
      this.chevron.put(
        q.x,
        this.h(q.x, q.y) - 2 + 2 * rise,
        q.y,
        a,
        0.85 * z,
        1.1 * rise + 0.05,
        0.85 * z,
        on ? WARN : DARK,
        on ? 0.95 - 0.35 * c01((lit - i) / 6) : 0,
      );
    }
  }

  // ---- black glass ------------------------------------------------------------
  private aim(hold: Hold): void {
    const a = hold.aim;
    if (!a) return;
    const eta = a.total - a.elapsed;
    this.items.push({ eta: eta * 0.6, draw: () => this.groove(hold) });
  }
  /** A groove pressed into the ground. Its lips close while it hunts; once it locks they run red-hot from the organ outward, and it fires when the heat arrives. */
  private groove(hold: Hold): void {
    const m = hold.aim!;
    const world = this.f.world;
    const top = world.top;
    const locked = m.elapsed >= m.lock;
    const rack = locked ? 1 : c01(m.elapsed / m.lock);
    const heat = locked ? c01((m.elapsed - m.lock) / Math.max(0.05, m.total - m.lock)) : 0;
    const slam = locked ? c01(1 - (m.elapsed - m.lock) / 0.1) : 0;
    const half = 13 + (1 - rack) ** 1.4 * 34 + slam * 6;
    const from = (hold.memory.extent ?? hold.organ.r) + 44;
    const o = { x: hold.x, y: hold.y };
    const born = quart(m.elapsed / 0.18);
    const angles =
      m.pattern === 'spread'
        ? [m.angle, m.angle - GLASS_SHOT.spread, m.angle + GLASS_SHOT.spread]
        : [m.angle];
    angles.forEach((a, lane) => {
      const sn = Math.sin(a),
        cs = Math.cos(a);
      const dx = top.x - o.x,
        dy = top.y - o.y;
      const along = dx * sn - dy * cs;
      const off = dx * cs + dy * sn;
      const end = clamp(along + 190, from + 200, lane ? 620 : 900);
      const front = from + (end - from) * heat;
      const L = 46;
      if (along > 0 && Math.abs(off) < half + 22) {
        this.inside = Math.max(this.inside, 0.001 + (locked ? 1 : rack * 0.6));
        this.insideHot ||= locked;
      }
      for (let d = from + L / 2; d < from + (end - from) * born; d += L) {
        const fade = c01((end - d) / 130);
        const hot = d < front;
        const near = Math.hypot(d - along, off) < 52;
        const q = pointAt(o, a, d);
        if (!this.sees(q, 40)) continue;
        const g = this.h(q.x, q.y);
        if (!near && locked)
          this.slab.put(q.x, g + 0.3, q.y, a, half * 2 - 5, 1.6, L + 1, hot ? HEAT : PIT, hot ? 0.3 : 0);
        if (!near && locked)
          this.chevron.put(q.x, g + 1.4, q.y, a, 0.8, 0.7, 0.9, hot ? WARN : PIT, hot ? 0.8 : 0);
        for (const e of [-1, 1]) {
          const x = q.x + cs * half * e,
            y = q.y + sn * half * e;
          if (!this.clear(x, y, 36)) continue;
          this.bar.put(
            x,
            this.h(x, y) + 1.5,
            y,
            a,
            (locked ? 7.5 : 6) * this.z * (0.35 + 0.65 * fade),
            locked ? 9 : 7,
            L * (locked ? 1.04 : 0.66),
            locked ? HEAT : WARN,
            locked ? (hot ? 1.15 : 0.45) : 0.35 + 0.5 * rack,
          );
        }
      }
    });
    // The dial at the muzzle: six teeth, one for each sixth of the wait.
    const p = pointAt(o, m.angle, from - 24);
    const done = c01(m.elapsed / m.total) * 6;
    const r = (17 + (1 - rack) * 8) * born;
    for (let i = 0; i < 6; i++) {
      const on = c01(done - i);
      this.tooth.put(
        p.x,
        this.h(p.x, p.y) + 1,
        p.y,
        m.angle + ((i + 0.5) * TAU) / 6,
        r,
        26,
        r,
        on > 0 ? (locked ? HEAT : WARN) : PIT,
        on > 0 ? 0.35 + 0.75 * on : 0,
      );
    }
  }
  /** Four claws close on you when a line runs through you. */
  private brackets(p: Vec, k: number, hot: boolean): void {
    const r = 62 - 26 * k;
    const g = this.h(p.x, p.y);
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      const x = p.x + Math.sin(a) * r * 1.2;
      const y = p.y - Math.cos(a) * r * 1.2;
      this.claw.put(x, g + 2, y, (i * Math.PI) / 2, 4.6, 5, 4.6, hot ? HEAT : WARN, hot ? 1 : 0.7);
    }
  }

  // ---- acts --------------------------------------------------------------------
  private act(hold: Hold): void {
    const organ = hold.organ;
    if (
      !organ.act ||
      ['aim', 'draw', 'skip', 'spit', 'chew', 'glare', 'fling', 'offer'].includes(organ.act) ||
      organ.windUp <= 0
    )
      return;
    const left = (hold.memory.windFor ?? 1) * (1 - organ.windUp);
    const k = organ.windUp;
    this.items.push({ eta: left, draw: () => this.doom(hold, organ.act!, k) });
  }
  private doom(hold: Hold, act: string, k: number): void {
    const m = hold.memory;
    const top = this.f.world.top;
    const b = angleOf(top.x - hold.x, top.y - hold.y);
    const out = (m.extent ?? hold.organ.r) + 34;
    const still = hold.kind === 'still';
    const tip = { x: m.tx ?? hold.x, y: m.ty ?? hold.y };
    switch (act) {
      case 'tap':
        this.zone(tip, 54, k);
        break;
      case 'reach':
        this.zone(tip, 48, k);
        this.brackets(tip, k, k > 0.8);
        break; // where the hand will close
      case 'sweep': {
        const r = Math.min(Math.hypot(top.x - hold.x, top.y - hold.y), 372);
        const d = m.dir ?? 1;
        const n = Math.round((1.7 * r) / SLOT);
        const from = k < 0.6 ? b : (m.b ?? b);
        for (let i = 0; i < n; i++) {
          const a = from + d * (-0.85 + (1.7 * (i + 0.5)) / n);
          const p = pointAt(hold, a, r);
          if (!this.clear(p.x, p.y, 40)) continue;
          const on = i < k * n;
          this.chevron.put(
            p.x,
            this.h(p.x, p.y),
            p.y,
            a + (d * Math.PI) / 2,
            1.2,
            1.1,
            1,
            on ? (k > 0.82 ? HEAT : WARN) : DARK,
            on ? 0.9 : 0,
          );
        }
        break;
      }
      case 'pinch':
      case 'fence': {
        const r = Math.min(Math.hypot(top.x - hold.x, top.y - hold.y), 372);
        const wide = act === 'pinch' ? 0.5 : 0.65;
        for (const e of [-1, 1])
          for (let i = 0; i < 3; i++) {
            const p = pointAt(hold, (m.b ?? b) + e * (wide - i * 0.08), r);
            if (!this.clear(p.x, p.y, 40)) continue;
            const on = i < k * 3.2;
            this.chevron.put(
              p.x,
              this.h(p.x, p.y),
              p.y,
              (m.b ?? b) + e * wide - (e * Math.PI) / 2,
              1.3,
              1.1,
              1.1,
              on ? WARN : DARK,
              on ? 0.9 : 0,
            );
          }
        break;
      }
      case 'fist': {
        const n = still ? 3 : 5;
        const turn = (m.turn ?? 0) + (still ? Math.PI / 3 : 0);
        this.rim(
          hold,
          156,
          k,
          Array.from({ length: n }, (_, i) => ({ angle: turn + ((i + 0.5) * TAU) / n, half: 0.27 })),
          out,
        );
        break;
      }
      case 'shriek':
        this.rim(
          hold,
          Math.max(90, out),
          k,
          [0, 1, 2, 3].map((i) => ({ angle: b + 0.5 + (i * TAU) / 4, half: 0.3 })),
          out + 34,
        );
        break;
      case 'pulse':
      case 'race':
        if (still)
          this.rim(
            hold,
            180,
            k,
            [0, 1, 2].map((i) => ({ angle: (m.turn ?? 0) + ((i + 0.5) * TAU) / 3, half: 0.3 })),
            330,
          );
        else {
          const race = act === 'race';
          const cut = [0, 1, 2, 3, 4].map((i) => ({
            angle: (m.turn ?? 0) + (i * TAU) / 5 + (race ? Math.PI / 5 : 0),
            half: race ? 0.27 : hold.cells[i * 3]!.hp > 0 ? 0.01 : 0.33,
          }));
          this.rim(hold, 142, k, cut, 268);
        }
        break; // a chamber shelters what is behind it
      case 'inhale':
        for (const e of [-0.36, 0, 0.36])
          for (let i = 0; i < 4; i++) {
            const p = pointAt(hold, hold.organ.facing + e, 330 - i * 34);
            if (!this.clear(p.x, p.y, 40)) continue;
            const on = i < k * 4.4;
            this.chevron.put(
              p.x,
              this.h(p.x, p.y),
              p.y,
              hold.organ.facing + e + Math.PI,
              1.15 - i * 0.08,
              1.1,
              1.15 - i * 0.08,
              on ? WARN : DARK,
              on ? 0.9 : 0,
            );
          }
        break;
      case 'blow':
        for (let j = 0; j < 6; j++) {
          const a = hold.organ.facing + ((j - 2.5) * 1.7) / 5;
          for (let i = 0; i < 4; i++) {
            const p = pointAt(hold, a, 214 + i * 30);
            if (!this.clear(p.x, p.y, 40)) continue;
            const on = i < k * 4.4;
            this.chevron.put(
              p.x,
              this.h(p.x, p.y),
              p.y,
              a,
              0.95,
              1.1,
              0.95,
              on ? (k > 0.82 ? HEAT : WARN) : DARK,
              on ? 0.9 : 0,
            );
          }
        }
        break;
      case 'yank': {
        const p = hold.joints[still ? 3 : 0] ?? hold;
        for (let j = 0; j < 8; j++)
          for (let i = 0; i < 2; i++) {
            const a = (j * TAU) / 8;
            const q = pointAt(p, a, 150 - i * 34 - 26 * k);
            if (!this.clear(q.x, q.y, 38)) continue;
            const on = i < k * 2.3;
            this.chevron.put(
              q.x,
              this.h(q.x, q.y),
              q.y,
              a + Math.PI,
              1,
              1.1,
              1,
              on ? WARN : DARK,
              on ? 0.9 : 0,
            );
          }
        break;
      }
      case 'prick': {
        const p = hold.joints[still ? 3 : 0] ?? hold;
        this.zone(p, 92 - 34 * k, k);
        break;
      }
      case 'answer':
        if (hold.organ.phase > 0)
          for (const e of hold.organ.phase > 1 ? [-0.24, 0, 0.24] : [-0.13, 0.13]) {
            const j = hold.joints[0] ?? hold;
            const a = angleOf(j.x - hold.x, j.y - hold.y) + e;
            for (let i = 0; i < 6; i++) {
              const p = pointAt(hold, a, out + i * 34);
              if (!this.clear(p.x, p.y, 38)) continue;
              const on = i < k * 6.3;
              this.chevron.put(
                p.x,
                this.h(p.x, p.y),
                p.y,
                a,
                0.85,
                1.1,
                0.95,
                on ? HEAT : DARK,
                on ? 0.8 : 0,
              );
            }
          }
        break;
      default:
        break; // draw, skip, spit, glare: the body and the dust say it
    }
  }
  /** A ring of lamps in the ground round a place, lighting in turn: when it closes, that place is struck. */
  zone(p: Vec, r: number, k: number, color: string = WARN): void {
    const n = Math.max(10, Math.round((r * TAU) / 34));
    const R = r * (1.12 - 0.12 * quart(k * 2));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const x = p.x + Math.sin(a) * R;
      const y = p.y - Math.cos(a) * R;
      if (!this.clear(x, y, 34)) continue;
      const on = i < k * n;
      this.bar.put(
        x,
        this.h(x, y) + 1,
        y,
        a + Math.PI / 2,
        10.5 * this.z,
        9,
        ((TAU * R) / n) * 0.74,
        on ? (k > 0.82 ? HEAT : color) : DARK,
        on ? 0.95 : 0,
      );
    }
  }
  /** Where a pulse is about to run, and the ways through it. */
  rim(p: Vec, r: number, k: number, gaps: readonly { angle: number; half: number }[], way = r + 34): void {
    const n = Math.round((r * TAU) / 24);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      if (gaps.some((g) => Math.abs(shortestTurn(g.angle, a)) < g.half)) continue;
      const x = p.x + Math.sin(a) * r;
      const y = p.y - Math.cos(a) * r;
      if (!this.clear(x, y, 32)) continue;
      this.bar.put(
        x,
        this.h(x, y) + 1 + 9 * k * k,
        y,
        a + Math.PI / 2,
        9 + 7 * k,
        8 + 20 * k * k,
        25,
        k > 0.8 ? HEAT : WARN,
        0.25 + 0.8 * k,
      );
    }
    for (const g of gaps)
      for (let i = 0; i < 4; i++) {
        const q = pointAt(p, g.angle, way + i * 26);
        const on = i < k * 4.2;
        this.chevron.put(
          q.x,
          this.h(q.x, q.y),
          q.y,
          g.angle,
          1.05,
          1.1,
          1.05,
          on ? GO : '#123a30',
          on ? 0.9 : 0,
        );
      }
  }

  // ---- minions and the edge of sight --------------------------------------------
  private rush(minion: Minion): void {
    const k = c01(minion.flash);
    this.items.push({
      eta: 0.5 * (1 - k) + 0.3,
      draw: () => {
        const len = minion.kind === 'lump' ? 6 : 5;
        for (let i = 0; i < len; i++) {
          const p = pointAt(minion, minion.facing, 40 + i * SLOT * 0.95);
          if (!this.clear(p.x, p.y, 36)) continue;
          const on = i < k * len;
          const s = (minion.kind === 'lump' ? 1.35 : 0.9) * (1 - i * 0.07);
          this.chevron.put(
            p.x,
            this.h(p.x, p.y),
            p.y,
            minion.facing,
            s,
            1.1,
            s,
            on ? WARN : DARK,
            on ? 0.95 : 0,
          );
        }
      },
    });
    this.threats.push({ x: minion.x, y: minion.y, eta: 1.2 - k });
  }
  private incoming(shot: Shot): void {
    const top = this.f.world.top;
    if (shot.ring) {
      const d = Math.hypot(top.x - shot.x, top.y - shot.y) - shot.r;
      if (d > 0) this.threats.push({ x: shot.x, y: shot.y, eta: d / shot.ring.speed });
      return;
    }
    if (shot.power) return;
    const rx = top.x - shot.x,
      ry = top.y - shot.y;
    const vx = shot.vx - top.vx,
      vy = shot.vy - top.vy;
    const v2 = vx * vx + vy * vy;
    if (v2 < 1) return;
    const eta = (rx * vx + ry * vy) / v2;
    if (eta < 0 || eta > 1.6) return;
    if (Math.hypot(rx - vx * eta, ry - vy * eta) < 90) this.threats.push({ x: shot.x, y: shot.y, eta });
  }
  /** Out of sight: a red-hot splinter stands at the rim of the picture, on the side it comes from. */
  private edges(): void {
    const { lens, world: world } = this.f;
    for (const hold of world.holds)
      if (hold.aim)
        this.threats.push({ x: hold.aim.from.x, y: hold.aim.from.y, eta: hold.aim.total - hold.aim.elapsed });
    this.threats.sort((a, b) => a.eta - b.eta);
    let n = 0;
    const M = 0.9;
    for (const t of this.threats) {
      if (n >= 3) break;
      const p = this.v.set(t.x, this.h(t.x, t.y) + 10, t.y).project(lens);
      const behind = p.z > 1;
      if (!behind && Math.abs(p.x) < 0.98 && Math.abs(p.y) < 0.98) continue;
      let x = behind ? -p.x : p.x;
      let y = behind ? -p.y : p.y;
      const k = M / Math.max(Math.abs(x), Math.abs(y), 0.01);
      x *= k;
      y *= k;
      const from = this.d.set(x, y, 0.5).unproject(lens).sub(lens.position);
      const g = this.h(world.top.x, world.top.y) + 24;
      const s = (g - lens.position.y) / (from.y || -1);
      if (s <= 0) continue;
      const gx = lens.position.x + from.x * s;
      const gy = lens.position.z + from.z * s;
      const a = angleOf(t.x - gx, t.y - gy);
      const size = this.f.camera.distance * 0.0125 * (1 + 0.5 * c01(1 - t.eta / 1.5));
      this.wedge.put(gx, g, gy, a, size, size, size, HEAT, 0.7);
      n++;
    }
  }
}
