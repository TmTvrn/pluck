// OWNER: Spark. Impact, and every warning. Effects here are things: crystal that tumbles and catches the light, rubber that bounces,
// dust that is dragged by whatever drags you, steel that sparks, and waves that run through the ground itself.
import type * as THREE from 'three';
import { rammed } from '../audio.ts';
import { Near } from '../audio/near.ts';
import { POWERS, TAU, angleOf, pointAt, clamp } from '../types.ts';
import type { GameEvent, Hold, Power, Vec, World } from '../types.ts';
import { gem } from './kit/kit.ts';
import { LOOK, POWER, ROLE } from './palette.ts';
import type { LandLook } from './palette.ts';
import type { Frame } from './stage.ts';
import { Feel } from './fx/feel.ts';
import { Flow, current } from './fx/flow.ts';
import { FREED, freedWaveRadius, ripple, runRipples, stillRipples } from './fx/ripples.ts';
import {
  Beads,
  CUT,
  FRAGMENT,
  LUMP,
  STAMP,
  Stamp,
  crumb,
  crumbs,
  filing,
  fluff,
  lump,
  shards,
  sparks,
  tuft,
} from './fx/shapes.ts';
import { R, Solids, pick, span } from './fx/solids.ts';
import type { Way } from './fx/solids.ts';
import { Warnings } from './fx/warn.ts';

const IVORY = ROLE.ivory;
const MINT = ROLE.mint;
const STEEL = '#f2f4f8';
const HEAT = ROLE.heat;
const GLASS = '#2a1f33';
/** How a handful is thrown. dir 0 is up the screen; without it, all round. */
interface Toss {
  n: number;
  dir?: number;
  fan?: number;
  v: readonly [number, number];
  up?: readonly [number, number];
  size: readonly [number, number];
  life: readonly [number, number];
  colors: readonly string[];
  from?: number;
  h?: number;
  vx?: number;
  vy?: number;
  delay?: number;
  way?: Way;
  spin?: number;
}
interface Stud {
  x: number;
  y: number;
  angle: number;
  r: number;
  color: string;
  age: number;
  life: number;
}
interface Loosen {
  h: Hold;
  still: boolean;
  step: number;
  next: number;
  wave: number;
}
const STUDS = 190;

export class Fx {
  private feel = new Feel();
  private near = new Near();
  /** Read by the stage every frame, in ground units; punch is a share of the distance. */ shake =
    this.feel.shake;
  private crumb: Solids;
  private lump: Solids;
  private spark: Solids;
  private dust: Solids;
  private glint: Solids;
  private frag: Record<Power, Solids>;
  private gem: Record<Power, Solids>;
  private solids: Solids[];
  private beads: Beads;
  private studs: Stamp;
  private lamps: Stud[] = [];
  private flow: Flow;
  private warn: Warnings;
  private loose: Loosen | undefined;
  private calm = false;
  private volley = 0;
  private landed = 0;
  private run = 0;
  private opened = -9;
  private L: LandLook = LOOK.suede;
  constructor(scene: THREE.Scene) {
    this.crumb = new Solids(scene, crumb(), crumbs(), {
      cap: 240,
      bounce: 0.6,
      slide: 0.8,
      soft: 0.6,
      drag: 0.7,
      light: true,
      gravity: 760,
      big: 1.45,
    });
    this.lump = new Solids(scene, lump(), crumbs(), {
      cap: 64,
      bounce: 0.42,
      slide: 0.6,
      soft: 0.35,
      drag: 0.5,
      gravity: 760,
      unit: LUMP,
    });
    this.spark = new Solids(scene, filing(), sparks(), {
      cap: 130,
      bounce: 0.35,
      slide: 0.7,
      drag: 1.6,
      gravity: 520,
      shadow: false,
      big: 1.2,
    });
    this.dust = new Solids(scene, tuft(), fluff(), {
      cap: 150,
      bounce: 0,
      slide: 0.9,
      drag: 3.6,
      gravity: 70,
      shadow: false,
      light: true,
      big: 1.35,
    });
    this.glint = new Solids(scene, FRAGMENT.push(), shards('#ffffff', 0.1), {
      cap: 120,
      bounce: 0.42,
      slide: 0.7,
      drag: 0.6,
      gravity: 700,
      unit: CUT,
      big: 1.75,
    });
    const each = <T>(f: (p: Power) => T): Record<Power, T> =>
      Object.fromEntries(POWERS.map((p) => [p, f(p)])) as Record<Power, T>;
    this.frag = each(
      (p) =>
        new Solids(scene, FRAGMENT[p](), shards(POWER[p], 0.2), {
          cap: 44,
          bounce: 0.42,
          slide: 0.7,
          drag: 0.6,
          gravity: 700,
          unit: CUT,
          big: 1.75,
        }),
    );
    this.gem = each(
      (p) =>
        new Solids(scene, gem(p), shards(POWER[p], 0.15, 15), {
          cap: 26,
          bounce: 0.5,
          slide: 1,
          drag: 0.05,
          gravity: 620,
          unit: 15,
        }),
    );
    this.solids = [
      this.crumb,
      this.lump,
      this.spark,
      this.dust,
      this.glint,
      ...Object.values(this.frag),
      ...Object.values(this.gem),
    ];
    this.beads = new Beads(scene);
    this.studs = new Stamp(scene, STAMP.bar(), STUDS);
    this.flow = new Flow(scene);
    this.warn = new Warnings(scene);
  }
  reset(_w: World): void {
    this.feel.reset();
    this.near.reset();
    this.opened = -9;
    for (const s of this.solids) s.clear();
    this.beads.clear();
    this.lamps.length = 0;
    this.flow.reset();
    stillRipples();
    this.loose = undefined;
    this.volley = this.landed = this.run = 0;
  }
  /** 1 is full speed, 0 a hit stop. Called with real time before the game moves. */
  pace(dt: number, calm: boolean): number {
    return this.feel.pace(dt, calm);
  }

  update(f: Frame, events: readonly GameEvent[]): void {
    const { world: w } = f;
    this.calm = f.calm;
    this.L = LOOK[w.currentLand];
    let thrown = 0;
    for (const e of events) {
      if (e.type === 'throw') thrown++;
      this.on(e, w);
    }
    if (thrown >= 3) this.salvo(w);
    if (this.near.check(w)) this.phew(w);
    // Pieces keep creeping through a held frame, so a stop reads as weight and not as a dropped frame.
    const dt = Math.min(0.05, f.dt) * Math.max(0.08, this.feel.rate);
    this.volley = Math.max(0, this.volley - dt);
    runRipples(dt);
    if (this.loose) this.letGo(this.loose, f, dt);
    this.flow.update(f, dt);
    const drawn =
      this.flow.wells.length > 0 ||
      w.holds.some(
        (h) =>
          Math.abs(h.pull) > 5 && Math.hypot(h.x - f.visible.x, h.y - f.visible.y) < h.reach + f.visible.r,
      );
    const pull = drawn ? (p: Vec): Vec => current(w, p) : undefined;
    const travel = f.calm ? 0.5 : 1;
    for (const s of this.solids) if (s.alive || s.mesh.visible) s.update(f, dt, travel, pull);
    this.beads.update(dt);
    this.light(f, dt);
    this.warn.update(f);
    this.feel.update(f.dt, f.calm);
  }
  private light(f: Frame, dt: number): void {
    this.studs.begin();
    for (let i = this.lamps.length - 1; i >= 0; i--) {
      const s = this.lamps[i]!;
      s.age += dt;
      if (s.age >= s.life) {
        this.lamps[i] = this.lamps[this.lamps.length - 1]!;
        this.lamps.pop();
        continue;
      }
      if (s.age < 0) continue;
      const t = s.age / s.life;
      const o = Math.min(1, t * 7) * (1 - t ** 3);
      const r = s.r * (0.5 + 0.5 * o);
      this.studs.put(
        s.x,
        f.ground(s.x, s.y) + 0.4,
        s.y,
        s.angle,
        r,
        s.r * 0.9 * o + 0.05,
        r * 2.6,
        s.color,
        1.1 * (1 - t),
      );
    }
    this.studs.end();
  }

  // ---- the vocabulary ------------------------------------------------------------
  private toss(s: Solids, x: number, y: number, o: Toss): void {
    const n = Math.round(o.n * (this.calm ? 0.45 : 1));
    const up = o.up ?? [60, 220];
    const h = o.h ?? 14;
    for (let i = 0; i < n; i++) {
      const a = o.dir === undefined ? ((i + R()) / n) * TAU : o.dir + (R() + R() - 1) * (o.fan ?? 0.8);
      const v = span(o.v[0], o.v[1]);
      const r = o.from ?? 6;
      const z = span(o.size[0], o.size[1]);
      s.add(
        x + Math.sin(a) * r,
        h,
        y - Math.cos(a) * r,
        Math.sin(a) * v + (o.vx ?? 0),
        span(up[0], up[1]),
        -Math.cos(a) * v + (o.vy ?? 0),
        z,
        z,
        z,
        span(o.life[0], o.life[1]),
        pick(o.colors),
        o.way,
        o.delay ?? 0,
        o.spin,
      );
    }
  }
  /** Flock and dust kicked up low and wide; it hangs, then lies down. */
  private puff(
    x: number,
    y: number,
    n: number,
    v: number,
    from = 10,
    dir?: number,
    look = this.L,
    delay = 0,
  ): void {
    this.toss(this.dust, x, y, {
      n,
      v: [v * 0.4, v],
      up: [10, 46],
      size: [2.6, 6],
      life: [0.5, 1.2],
      colors: [look.ridge, look.mid, look.glow],
      from,
      h: 5,
      spin: 3,
      delay,
      ...(dir === undefined ? {} : { dir, fan: 0.8 }),
    });
  }
  private steel(x: number, y: number, n: number, dir: number | undefined, v: number, fan = 0.5): void {
    this.toss(this.spark, x, y, {
      n,
      v: [v * 0.35, v],
      up: [40, 190],
      size: [4, 7.5],
      life: [0.22, 0.6],
      colors: [STEEL, '#ffe2c0'],
      way: 'dart',
      h: 16,
      ...(dir === undefined ? {} : { dir, fan }),
    });
  }
  /** Lamps in the ground coming on in rings, running outward (or inward), then sinking back. */
  private chase(
    x: number,
    y: number,
    r: number,
    rings: number,
    color: string,
    o: { gap?: number; every?: number; size?: number; back?: boolean; life?: number } = {},
  ): void {
    const gap = o.gap ?? 24;
    const wait = 0.055;
    for (let i = 0; i < rings; i++) {
      const R0 = r + i * gap;
      const n = clamp(Math.round((R0 * TAU) / (o.every ?? 34) / 1.45), 6, 34);
      const turn = ((i % 2) * Math.PI) / n;
      for (let j = 0; j < n; j++) {
        if (this.lamps.length >= STUDS) return;
        const a = turn + (j / n) * TAU;
        this.lamps.push({
          x: x + Math.sin(a) * R0,
          y: y - Math.cos(a) * R0,
          angle: a,
          r: (o.size ?? 5.4) * 1.1 * (1 - i * 0.1),
          color,
          age: -(o.back ? rings - 1 - i : i) * wait,
          life: o.life ?? 0.42,
        });
      }
    }
  }
  private line(x: number, y: number, a: number, n: number, color: string): void {
    for (let i = 0; i < n && this.lamps.length < STUDS; i++) {
      const p = pointAt({ x, y }, a, 26 + i * 22);
      this.lamps.push({ ...p, angle: a, r: 6.6 - i * 0.4, color, age: -i * 0.045, life: 0.4 });
    }
  }
  private look(h: Hold): LandLook {
    return LOOK[h.land];
  }

  private on(e: GameEvent, w: World): void {
    const s = w.top;
    const L = this.L;
    const F = this.feel;
    const hold = (id: string): Hold | undefined => w.holds.find((h) => h.id === id);
    const away = angleOf(s.vx, s.vy);
    switch (e.type) {
      // ---- the table ----
      case 'part':
        this.table(e, w);
        break;
      case 'bump': {
        const k = clamp(e.speed / 420, 0.15, 1.2);
        const a = angleOf(e.nx, e.ny);
        this.toss(this.crumb, e.x, e.y, {
          n: 1 + 4 * k,
          dir: a,
          fan: 1,
          v: [40, 70 + 150 * k],
          size: [2, 3.6],
          life: [0.5, 1],
          colors: [IVORY, L.ridge],
        });
        if (k > 0.4) this.puff(e.x, e.y, 4 * k, 110, 4, a);
        F.kick(a, 0.9 * k);
        if (k > 0.7) ripple(e.x, e.y, 6, 110, 18, 2.4 * k, 0.4);
        break;
      }
      case 'combo': {
        if (e.count < 3) break;
        const k = Math.min(1, (e.count - 2) / 10);
        const c = e.count >= 9 ? IVORY : L.toyA;
        if (e.count % 2) this.chase(e.x, e.y, 36, 1 + Math.floor(k * 2.5), c, { every: 26 - 6 * k });
        this.toss(this.glint, e.x, e.y, {
          n: 1 + 7 * k,
          v: [60, 170 + 90 * k],
          up: [150, 300],
          size: [2, 3 + 2.4 * k],
          life: [0.6, 1.2],
          colors: [L.accent, IVORY],
          h: 24,
          vx: s.vx * 0.5,
          vy: s.vy * 0.5,
        });
        if (e.count % 5 === 0) {
          ripple(e.x, e.y, 20, 300, 40, 7, 0.8);
          F.punch(0.008 + 0.006 * k);
        }
        break;
      }
      case 'bank-cleared':
        this.beads.add(e.x, e.y, 0, 30, 200, 15, 0.7, L.toyA);
        ripple(e.x, e.y, 20, 520, 60, 11, 1.2);
        this.chase(e.x, e.y, 60, 5, IVORY, { gap: 30, life: 0.7, size: 6.5 });
        this.toss(this.glint, e.x, e.y, {
          n: 18,
          v: [60, 260],
          up: [240, 430],
          size: [3, 6],
          life: [1, 1.9],
          colors: [L.accent, IVORY, L.holdGlow],
        });
        F.hold(0.05);
        F.punch(0.016);
        break;
      case 'surge':
        this.puff(e.x, e.y, 9, 240, 12, e.angle + Math.PI);
        this.steel(e.x, e.y, 5, e.angle + Math.PI, 420, 0.35);
        ripple(e.x, e.y, 8, 130, 20, 4, 0.45);
        F.kick(e.angle, -2.2);
        F.punch(-0.009);
        break;
      case 'let-go': {
        const k = clamp(e.speed / 420, 0.4, 1.3);
        this.steel(e.x, e.y, 12 * k, away + Math.PI, 420, 0.45);
        this.beads.add(e.x, e.y, 0, 12, 54 * k, 7, 0.32, MINT);
        this.puff(e.x, e.y, 6, 170, 14);
        ripple(e.x, e.y, 10, 170 * k, 24, 5 * k, 0.55);
        F.kick(away, -2.4 * k);
        F.punch(-0.013 * k);
        break;
      }
      case 'latch': {
        const k = clamp(e.speed / 420, 0.3, 1.3);
        this.steel(e.x, e.y, 9 * k, away, 380, 0.3);
        this.steel(e.x, e.y, 5 * k, away + Math.PI, 220, 0.5);
        this.beads.add(e.x, e.y, 2, 46 * k, 14, 6, 0.2, IVORY);
        F.kick(away, 2.3 * k);
        F.rock(1.3 * k, 0.16, away);
        break;
      }
      case 'lane-change':
        this.steel(e.x, e.y, 4, away + Math.PI, 260);
        break;
      case 'no-surge':
        this.puff(s.x, s.y, 3, 70);
        break;
      case 'singing':
        this.steel(s.x, s.y, 12, undefined, 260);
        this.chase(s.x, s.y, 40, 1, IVORY);
        F.punch(0.006);
        break;
      // ---- catch, throw, wear: a catch gathers, everything else scatters ----
      case 'catch': {
        const hue = POWER[e.power];
        this.run = e.hot ? Math.min(4, this.run + 1) : 0;
        const r = e.hot ? 74 + this.run * 6 : 44;
        const n = e.hot ? 11 + this.run * 2 : 5;
        const toward = angleOf(s.x - e.x, s.y - e.y) || 0;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU + R();
          const p = pointAt(s, a, r * span(0.8, 1.1));
          const v = r / 0.17;
          const z = span(2.2, e.hot ? 5 : 3.6);
          this.frag[e.power].add(
            p.x,
            span(14, 44),
            p.y,
            -Math.sin(a) * v + s.vx,
            60,
            Math.cos(a) * v + s.vy,
            z,
            z,
            z,
            0.19,
            hue,
          );
        }
        this.beads.add(e.x, e.y, 12, r, 16, e.hot ? 9 : 5, e.hot ? 0.24 : 0.18, e.hot ? hue : MINT);
        if (!e.hot) {
          F.kick(toward, 0.8);
          break;
        }
        this.chase(s.x, s.y, 34, 2, hue, { back: true, every: 24, life: 0.34 });
        ripple(s.x, s.y, 150, 20, 26, -7, 0.3);
        ripple(s.x, s.y, 14, 190, 26, 6, 0.55, 0.12);
        this.toss(this.frag[e.power], s.x, s.y, {
          n: 6,
          v: [80, 230],
          up: [160, 330],
          size: [2, 4],
          life: [0.5, 1],
          colors: [hue],
          delay: 0.15,
          h: 26,
          vx: s.vx * 0.6,
          vy: s.vy * 0.6,
        });
        F.hold(0.045 + this.run * 0.006);
        F.punch(0.011 + this.run * 0.003);
        F.kick(toward, 2.2);
        break;
      }
      case 'throw': {
        const hue = POWER[e.power];
        const k = (e.power === 'burst' ? 1.3 : e.power === 'mend' ? 0.7 : 1) * (e.hot ? 1.35 : 1);
        this.toss(this.frag[e.power], e.x, e.y, {
          n: 4 * k,
          dir: e.angle + Math.PI,
          fan: 0.8,
          v: [70, 220],
          size: [1.8, 3.6],
          life: [0.35, 0.8],
          colors: [hue],
          vx: s.vx,
          vy: s.vy,
        });
        this.puff(e.x, e.y, 5 * k, 200, 8, e.angle + Math.PI);
        this.beads.add(e.x, e.y, 10, 12, 34 * k, 6 * k, 0.22, hue);
        F.kick(e.angle + Math.PI, 1.9 * k);
        if (e.hot) F.rock(1.2, 0.14, e.angle);
        break;
      }
      case 'wear': {
        const hue = POWER[e.power];
        this.beads.add(e.x, e.y, 14, 62, 26, 9, 0.3, hue);
        this.beads.add(e.x, e.y, 0, 22, 74, 6, 0.36, IVORY, 0.2);
        this.chase(s.x, s.y, 40, 2, hue, { back: true });
        this.toss(this.frag[e.power], e.x, e.y, {
          n: 7,
          v: [60, 160],
          up: [140, 280],
          size: [2, 4],
          life: [0.5, 1],
          colors: [hue],
          delay: 0.16,
          h: 22,
        });
        F.punch(0.009);
        break;
      }
      case 'worn-out':
        this.toss(this.frag[e.power], s.x, s.y, {
          n: 6,
          v: [30, 110],
          size: [2, 4.4],
          life: [0.7, 1.3],
          colors: [POWER[e.power]],
          h: 24,
        });
        break;
      case 'blocked':
        this.toss(this.frag.push, e.x, e.y, {
          n: 13,
          v: [90, 300],
          up: [120, 330],
          size: [3, 6],
          life: [0.7, 1.4],
          colors: [POWER.push],
          from: 24,
        });
        this.beads.add(e.x, e.y, 4, 26, 84, 10, 0.34, POWER.push);
        ripple(e.x, e.y, 20, 240, 32, 8, 0.6);
        F.hold(0.05);
        F.rock(3.4, 0.24);
        break;
      case 'hit': // spin comes off you as crumbs of your own rubber
        this.run = 0;
        this.toss(this.crumb, e.x, e.y, {
          n: 13,
          v: [90, 330],
          up: [100, 330],
          size: [2.6, 5.4],
          life: [0.8, 1.7],
          colors: [IVORY, IVORY, MINT],
        });
        this.steel(e.x, e.y, 13, undefined, 460);
        this.toss(this.glint, e.x, e.y, {
          n: 8,
          v: [80, 260],
          up: [100, 260],
          size: [2.6, 5],
          life: [0.6, 1.2],
          colors: [GLASS, GLASS, HEAT],
        });
        this.beads.add(e.x, e.y, 2, 20, 104, 8, 0.34, HEAT);
        ripple(e.x, e.y, 14, 330, 38, 10, 0.7);
        F.hold(0.07);
        F.linger(0.3, 0.5);
        F.rock(6, 0.4, away);
        F.punch(0.02);
        break;
      case 'topple':
        this.run = 0;
        this.toss(this.crumb, e.x, e.y, {
          n: 24,
          v: [60, 380],
          up: [120, 420],
          size: [3, 6.4],
          life: [1.2, 2.6],
          colors: [IVORY, IVORY, MINT, STEEL],
        });
        this.steel(e.x, e.y, 20, undefined, 520);
        this.puff(e.x, e.y, 18, 260, 20);
        this.beads.add(e.x, e.y, 0, 20, 170, 13, 0.7, IVORY);
        ripple(e.x, e.y, 14, 460, 50, 15, 1.1);
        ripple(e.x, e.y, 10, 300, 34, 9, 1.1, 0.24);
        F.hold(0.1);
        F.linger(1, 0.32);
        F.rock(8, 0.6);
        F.punch(0.035);
        break;
      case 'reset':
        this.beads.add(e.x, e.y, 4, 100, 22, 9, 0.42, MINT);
        this.chase(e.x, e.y, 34, 4, MINT, { back: true, life: 0.5 });
        this.puff(e.x, e.y, 6, 90);
        break;
      // ---- Holds ----
      case 'wake': {
        const h = hold(e.holdId);
        if (!h) break;
        ripple(h.x, h.y, h.organ.r, h.reach * 0.8, 70, 16, 1.3);
        ripple(h.x, h.y, h.organ.r, h.reach * 0.6, 40, 8, 1.2, 0.18);
        this.shed(h, 16);
        this.puff(h.x, h.y, 22, 300, h.organ.r + 40, undefined, this.look(h));
        F.rock(3, 0.55);
        F.punch(0.014);
        break;
      }
      case 'fire': {
        if (e.power) {
          this.toss(this.frag[e.power], e.x, e.y, {
            n: 3,
            dir: e.angle,
            fan: 0.8,
            v: [70, 190],
            size: [1.8, 3.2],
            life: [0.3, 0.6],
            colors: [POWER[e.power]],
          });
          this.puff(e.x, e.y, 3, 130, 6, e.angle);
          break;
        }
        const h = hold(e.holdId);
        this.toss(this.glint, e.x, e.y, {
          n: 7,
          dir: e.angle,
          fan: 0.6,
          v: [120, 380],
          size: [2.4, 4.6],
          life: [0.35, 0.8],
          colors: [GLASS, GLASS, HEAT],
        });
        this.steel(e.x, e.y, 8, e.angle, 620, 0.3);
        this.beads.add(e.x, e.y, 8, 12, 58, 9, 0.28, HEAT);
        ripple(e.x, e.y, 10, 200, 28, 7, 0.5);
        if (h) this.puff(e.x, e.y, 7, 260, 10, e.angle, this.look(h));
        F.kick(e.angle, 3.2);
        F.rock(2.2, 0.2, e.angle);
        break;
      }
      case 'lock': {
        const h = hold(e.holdId);
        if (!h?.aim) break;
        this.beads.add(h.aim.from.x, h.aim.from.y, 14, 40, 14, 7, 0.16, ROLE.warn);
        F.kick(h.aim.angle + Math.PI, 0.8);
        break;
      }
      case 'act':
        if (e.act === 'offer') {
          const h = hold(e.holdId);
          if (h) {
            ripple(h.x, h.y, h.organ.r, 440, 90, 4, 2.6);
            for (let i = 0; i < 6; i++) {
              const p = pointAt(h, (i * TAU) / 6 + R(), h.organ.r + 26);
              this.glint.add(
                p.x,
                4,
                p.y,
                0,
                10,
                0,
                3,
                3,
                3,
                span(2.4, 3.6),
                POWER.mend,
                'rise',
                i * 0.12,
                1.5,
              );
            }
          }
        } else if (e.act.endsWith('!')) this.unleash(e, w);
        break;
      case 'grab': {
        const h = hold(e.holdId);
        const c = h ? this.look(h).hold : HEAT;
        this.beads.add(e.x, e.y, 10, 80, 22, 13, 0.3, c);
        this.toss(this.crumb, e.x, e.y, {
          n: 9,
          v: [40, 180],
          size: [2.5, 5],
          life: [0.6, 1.2],
          colors: [c, IVORY],
        });
        ripple(e.x, e.y, 170, 20, 34, -9, 0.4);
        F.hold(0.07);
        F.linger(0.22, 0.55);
        F.rock(3.4, 0.28);
        F.punch(0.022);
        break;
      }
      case 'fling':
        this.puff(e.x, e.y, 12, 280, 14, away + Math.PI);
        this.steel(e.x, e.y, 9, away + Math.PI, 480, 0.4);
        this.beads.add(e.x, e.y, 0, 16, 90, 10, 0.38, IVORY);
        ripple(e.x, e.y, 12, 300, 36, 9, 0.7);
        F.kick(away, 5);
        F.punch(-0.024);
        F.rock(2.8, 0.26, away);
        break;
      case 'crack':
      case 'break':
      case 'regrow':
        this.wall(e, w);
        break;
      case 'organ-hit': {
        const h = hold(e.holdId);
        if (!h) break;
        const K = this.look(h);
        const a = angleOf(e.x - h.x, e.y - h.y);
        const k = clamp(0.8 + e.damage * 0.22, 1, 1.9) * (e.counter ? 1.3 : 1);
        // Jelly: big soft gobs that flatten where they fall.
        this.toss(this.crumb, e.x, e.y, {
          n: 11 * k,
          dir: a,
          fan: 1.1,
          v: [80, 300 * k],
          up: [140, 380],
          size: [3.4, 8.5],
          life: [0.9, 1.9],
          colors: [K.hold, K.hold, K.holdGlow],
          h: 34,
        });
        this.toss(this.glint, e.x, e.y, {
          n: 6 * k,
          dir: a,
          fan: 0.9,
          v: [140, 380],
          up: [160, 380],
          size: [2, 4.4],
          life: [0.5, 1.1],
          colors: [K.accent, IVORY],
          h: 34,
        });
        this.beads.add(e.x, e.y, 16, 14, 74 * k, 7 * k, 0.3, K.hold);
        ripple(h.x, h.y, h.organ.r * 0.8, h.organ.r + 330 * k, 46, 11 * k, 0.8);
        this.chase(h.x, h.y, h.organ.r + 40, e.counter ? 4 : 2, e.counter ? HEAT : K.holdGlow, {
          gap: 26,
          every: 38,
        });
        F.hold(0.05 + 0.014 * Math.min(3, e.damage) + (e.counter ? 0.03 : 0));
        F.kick(a + Math.PI, 3.6 * k);
        F.rock(3 * k, 0.3, a);
        F.punch(0.018 * k);
        this.hitLanded(e.x, e.y);
        this.jackpot(e.x, e.y, w, K);
        if (e.counter) {
          F.linger(0.36, 0.4);
          this.shed(h, 26);
          ripple(h.x, h.y, h.organ.r, h.reach, 60, 14, 1, 0.1);
        }
        break;
      }
      case 'organ-shut': {
        const h = hold(e.holdId);
        const K = h ? this.look(h) : L;
        const a = h ? angleOf(e.x - h.x, e.y - h.y) : 0;
        this.toss(this.crumb, e.x, e.y, {
          n: 3,
          dir: a,
          fan: 1.2,
          v: [40, 130],
          size: [2, 3.6],
          life: [0.4, 0.8],
          colors: [K.hold, K.mid],
        });
        this.puff(e.x, e.y, 4, 90, 4, a, K);
        F.rock(1.2, 0.14, a + Math.PI / 2);
        break;
      } // a shrug: dull, nothing bright
      case 'phase': {
        const h = hold(e.holdId);
        if (!h) break;
        const K = this.look(h);
        if (h.kind === 'still' && e.phase >= 3) {
          ripple(h.x, h.y, h.organ.r, h.reach, 140, 9, 3.4);
          this.puff(h.x, h.y, 16, 120, h.organ.r + 40, undefined, K);
          F.linger(1.2, 0.55);
          break;
        }
        /* it has nothing left to hold you with */ ripple(h.x, h.y, h.organ.r, h.reach, 90, 22, 1.3);
        ripple(h.x, h.y, h.organ.r, h.reach * 0.7, 44, 12, 1.1, 0.2);
        this.chase(h.x, h.y, h.organ.r + 60, 5, K.holdGlow, { gap: 40, every: 52, life: 0.6, size: 7 });
        this.shed(h, 34);
        this.puff(h.x, h.y, 26, 380, h.organ.r + 40, undefined, K);
        F.hold(0.08);
        F.linger(0.45, 0.42);
        F.rock(5, 0.6);
        F.punch(0.024);
        break;
      }
      case 'freed': {
        const h = hold(e.holdId);
        if (h) this.begin(h);
        break;
      }
      case 'blast':
        this.toss(this.frag.burst, e.x, e.y, {
          n: 16,
          v: [120, 430],
          up: [120, 400],
          size: [3, 6.5],
          life: [0.7, 1.5],
          colors: [POWER.burst],
          from: e.r * 0.25,
        });
        this.puff(e.x, e.y, 22, 420, e.r * 0.4);
        this.beads.add(e.x, e.y, 0, e.r * 0.3, e.r * 1.2, 18, 0.42, POWER.burst);
        ripple(e.x, e.y, 10, e.r * 3.4, 48, 17, 0.9);
        this.chase(e.x, e.y, e.r * 0.5, 3, POWER.burst, { gap: 34 });
        F.hold(0.045);
        F.rock(4.4, 0.36);
        F.punch(0.018);
        break;
      case 'ricochet':
        this.steel(e.x, e.y, 3, undefined, 260);
        break;
      case 'clear-glass':
        this.beads.add(e.x, e.y, 4, 20, e.r, 14, 0.36, POWER.burst);
        ripple(e.x, e.y, 14, e.r * 1.4, 40, 11, 0.6);
        this.toss(this.glint, e.x, e.y, {
          n: 12,
          v: [120, 330],
          size: [2.6, 5],
          life: [0.5, 1.1],
          colors: [GLASS],
          from: e.r * 0.4,
        });
        F.rock(2, 0.2);
        break;
      // ---- minions ----
      case 'minion-out':
        this.puff(e.x, e.y, 7, 150);
        this.toss(this.crumb, e.x, e.y, {
          n: 4,
          v: [40, 130],
          size: [2, 3.6],
          life: [0.5, 0.9],
          colors: [L.hold, GLASS],
        });
        break;
      case 'minion-hit':
        this.toss(this.crumb, e.x, e.y, {
          n: 5,
          dir: angleOf(s.x - e.x, s.y - e.y),
          fan: 1,
          v: [80, 240],
          size: [2.2, 4],
          life: [0.5, 0.9],
          colors: [GLASS, L.hold],
        });
        this.steel(e.x, e.y, 4, undefined, 280);
        F.hold(0.025);
        break;
      case 'minion-die': {
        const k = e.kind === 'lump' ? 1.7 : e.kind === 'burr' ? 1.25 : 1;
        this.toss(this.crumb, e.x, e.y, {
          n: 9 * k,
          v: [80, 290],
          up: [120, 340],
          size: [2.6, 4.6 * k],
          life: [0.8, 1.7],
          colors: [GLASS, '#4a3852', L.hold],
        });
        this.toss(this.glint, e.x, e.y, {
          n: 5 * k,
          v: [70, 260],
          up: [120, 300],
          size: [2.4, 4.6],
          life: [0.6, 1.2],
          colors: [GLASS, HEAT],
        });
        this.beads.add(e.x, e.y, 2, 14, 56 * k, 8 * k, 0.32, L.hold);
        ripple(e.x, e.y, 10, 170 * k, 26, 6 * k, 0.5);
        F.hold(0.03);
        F.rock(2 * k, 0.2);
        break;
      }
      case 'open-land':
        if (this.loose || w.time - this.opened < 1) break;
        this.opened = w.time;
        ripple(s.x, s.y, 30, 1500, 80, 14, 2.2);
        F.rock(1.6, 0.8);
        break;
      case 'enter':
        this.puff(s.x, s.y, 10, 160, 30, undefined, LOOK[e.land]);
        break;
      case 'ending':
        for (let i = 0; i < 3; i++) ripple(s.x, s.y, 20, 1900, 130, 18 - i * 4, 5, i * 1.1, 1.4);
        break;
      default:
        break;
    }
  }

  private table(e: Extract<GameEvent, { type: 'part' }>, w: World): void {
    const part = w.parts.find((p) => p.id === e.id);
    const K = LOOK[part?.land ?? w.currentLand];
    const F = this.feel;
    const k = clamp(e.speed / 620, 0.35, 1.25);
    const n = angleOf(e.nx, e.ny);
    const x = part?.x ?? e.x;
    const y = part?.y ?? e.y;
    const r = part?.r ?? 40;
    const hot = Math.min(1, w.combo / 10);
    const going = angleOf(w.top.vx, w.top.vy);
    switch (e.kind) {
      // Pop: a fat ring jumps off it, crumbs kick out where you hit, lamps race away. The longer your run, the more of it.
      case 'bumper':
        this.beads.add(x, y, 2, r * 0.95, r * (1.45 + 0.3 * hot), 9 + 3 * hot, 0.3, IVORY);
        this.chase(x, y, r + 20, 2 + Math.round(hot * 2), hot > 0.6 ? IVORY : K.toyA, { every: 30 });
        this.toss(this.crumb, e.x, e.y, {
          n: (4 + 5 * hot) * k,
          dir: n,
          fan: 1.1,
          v: [70, 230],
          up: [110, 300],
          size: [2.2, 4.4],
          life: [0.6, 1.3],
          colors: [IVORY, K.accent, K.ridge],
          h: 26,
        });
        if (hot > 0.35)
          this.toss(this.glint, x, y, {
            n: 5 * hot,
            v: [60, 170],
            up: [240, 380],
            size: [2, 4],
            life: [0.7, 1.2],
            colors: [K.accent, IVORY],
            h: 50,
          });
        ripple(x, y, r * 0.8, r + 130 * k, 22, 5 * k, 0.5);
        F.kick(n, 1.5 * k);
        F.punch(0.0035 * k);
        F.hold(0.02);
        break;
      case 'sling':
        this.toss(this.crumb, e.x, e.y, {
          n: 5 * k,
          dir: n,
          fan: 0.6,
          v: [110, 320],
          size: [2, 3.6],
          life: [0.5, 1],
          colors: [IVORY, K.accent],
          h: 20,
        });
        this.puff(e.x, e.y, 5, 190, 6, n);
        this.line(e.x, e.y, n, 4, K.toyA);
        F.kick(n, 1.8 * k);
        break;
      case 'flipper':
        if (e.speed < 40) {
          this.puff(e.x, e.y, 4, 130, 6, n + Math.PI);
          break;
        }
        this.steel(e.x, e.y, 8 * k, n, 440, 0.5);
        this.puff(e.x, e.y, 6, 220, 8, n + Math.PI);
        this.line(e.x, e.y, n, 6, IVORY);
        ripple(e.x, e.y, 10, 190, 26, 6 * k, 0.5);
        F.kick(n, 3 * k);
        F.punch(-0.008 * k);
        F.hold(0.03);
        break;
      case 'spinner':
        this.steel(x, y, 5 + 5 * k, going, 380, 0.5);
        this.line(x, y, going, 3 + Math.round(3 * k), K.toyA);
        break;
      case 'drop':
        this.toss(this.crumb, x, y, {
          n: 4,
          dir: n + Math.PI,
          fan: 0.9,
          v: [50, 170],
          size: [2, 3.8],
          life: [0.5, 1],
          colors: [K.accent, IVORY],
        });
        this.puff(x, y, 5, 120, r * 0.8);
        ripple(x, y, 8, 110, 18, 4, 0.4);
        this.chase(x, y, r + 10, 1, K.toyA);
        F.kick(n, 0.9);
        break;
      case 'saucer': // in: lamps close round you. Out: a solenoid under the ground.
        if (e.speed < 800) {
          this.beads.add(x, y, 0, r * 1.5, r * 0.8, 7, 0.26, IVORY);
          this.chase(x, y, r + 14, 3, K.toyA, { back: true, every: 28 });
          ripple(x, y, r * 2.4, r, 24, -5, 0.36);
        } else {
          this.beads.add(x, y, 2, r * 0.7, r * 1.7, 11, 0.32, K.toyA);
          this.line(x, y, n, 7, IVORY);
          this.puff(x, y, 10, 240, 10, n + Math.PI);
          this.steel(x, y, 7, n, 460, 0.4);
          ripple(x, y, r, r + 190, 28, 8, 0.6);
          F.kick(n, 3.4);
          F.punch(-0.01);
        }
        break;
      case 'post':
        this.toss(this.crumb, e.x, e.y, {
          n: 3 * k,
          dir: n,
          fan: 1,
          v: [60, 180],
          size: [1.8, 3],
          life: [0.4, 0.8],
          colors: [IVORY],
        });
        F.kick(n, 0.7 * k);
        break;
      case 'wall':
        this.steel(e.x, e.y, 5 * k, going, 320, 0.4);
        F.kick(n, 0.7 * k);
        break;
      case 'lane':
        this.line(x, y, going, 4, IVORY);
        this.chase(x, y, r, 1, IVORY);
        break;
      case 'well':
        this.puff(e.x, e.y, 9, 200, 20, going + Math.PI);
        this.line(e.x, e.y, going, 5, K.toyA);
        break;
      case 'crystal': {
        const p = part?.power ?? 'push';
        this.toss(this.frag[p], x, y, {
          n: 9,
          v: [60, 230],
          up: [140, 340],
          size: [2.4, 4.6],
          life: [0.6, 1.3],
          colors: [POWER[p]],
          h: 26,
        });
        this.chase(x, y, 30, 2, POWER[p]);
        break;
      } // the catch itself does the rest
      case 'gate':
        this.puff(x, y, 7, 150, 14);
        this.steel(e.x, e.y, 5, undefined, 240);
        break;
    }
  }
  /** Dust and crumbs knocked off everything still standing. */
  private shed(h: Hold, n: number): void {
    const K = this.look(h);
    const live = h.cells.filter((c) => c.hp > 0);
    for (let i = 0; i < n && live.length; i++) {
      const c = pick(live);
      const p = c.kind === 'arc' ? pointAt(c, c.angle + span(-c.halfAngle, c.halfAngle), c.r) : c;
      const a = angleOf(p.x - h.x, p.y - h.y);
      this.toss(this.crumb, p.x, p.y, {
        n: 1,
        dir: a,
        fan: 0.6,
        v: [20, 110],
        up: [80, 220],
        size: [1.8, 4],
        life: [0.6, 1.2],
        colors: [K.hold, K.holdGlow, K.mid],
        h: 28,
      });
    }
  }
  private wall(e: Extract<GameEvent, { type: 'crack' | 'break' | 'regrow' }>, w: World): void {
    const h = w.holds.find((q) => q.id === e.holdId);
    if (!h) return;
    const c = h.cells[e.cell];
    const K = this.look(h);
    const F = this.feel;
    const a = e.angle;
    const p = e.power;
    const wide = c ? (c.kind === 'arc' ? c.r * c.halfAngle * 2 : c.r * 1.7) : 40;
    const deep = c ? (c.kind === 'arc' ? c.thickness : c.r * 1.6) : 30;
    if (e.type !== 'regrow') this.jackpot(e.x, e.y, w, K);
    if (e.type === 'regrow') {
      this.beads.add(e.x, e.y, 0, wide * 0.7, 12, 6, 0.34, K.hold);
      this.puff(e.x, e.y, 5, 70, 16, undefined, K);
      return;
    }
    if (e.type === 'crack') {
      this.toss(this.crumb, e.x, e.y, {
        n: 5,
        dir: a,
        fan: 1.1,
        v: [60, 210],
        up: [90, 240],
        size: [2.2, 4.4],
        life: [0.5, 1.1],
        colors: [K.hold, K.holdGlow],
        h: 24,
      });
      if (p)
        this.toss(this.frag[p], e.x, e.y, {
          n: 3,
          dir: a,
          fan: 1,
          v: [80, 240],
          size: [2, 3.8],
          life: [0.4, 0.9],
          colors: [POWER[p]],
          h: 34,
        });
      F.kick(a + Math.PI, 0.7);
      this.hitLanded(e.x, e.y);
      return;
    }
    // The slab comes apart in lumps the size it was, and the gem it held bursts into pieces of its own cut.
    const n = this.calm ? 2 : wide > 70 ? 5 : 4;
    for (let i = 0; i < n; i++) {
      const off = (i / (n - 1) - 0.5) * wide * 0.8;
      const v = span(70, 230);
      const d = a + span(-0.7, 0.7);
      this.lump.add(
        e.x + Math.cos(a) * off,
        18,
        e.y + Math.sin(a) * off,
        Math.sin(d) * v,
        span(130, 330),
        -Math.cos(d) * v,
        (wide / n) * span(1, 1.35),
        span(17, 25),
        deep * span(0.6, 0.95),
        span(1.2, 2),
        K.hold,
        'tumble',
        0,
        7,
      );
    }
    this.toss(this.crumb, e.x, e.y, {
      n: 7,
      dir: a,
      fan: 1.4,
      v: [60, 280],
      up: [100, 330],
      size: [2.2, 4.6],
      life: [0.7, 1.5],
      colors: [K.hold, K.holdGlow, K.mid],
      h: 22,
    });
    if (p) {
      this.toss(this.frag[p], e.x, e.y, {
        n: 11,
        v: [70, 300],
        up: [160, 400],
        size: [3, 7],
        life: [0.8, 1.7],
        colors: [POWER[p]],
        h: 36,
      });
      this.beads.add(e.x, e.y, 6, 12, 60, 8, 0.32, POWER[p]);
    }
    this.puff(e.x, e.y, 6, 170, 14, undefined, K);
    ripple(e.x, e.y, 10, 190, 28, 6, 0.55);
    F.hold(0.03);
    F.kick(a + Math.PI, 1.6);
    F.rock(1.8, 0.18, a);
    F.punch(0.006);
    this.hitLanded(e.x, e.y);
  }
  /** That was close. Small, quick and yours. */
  private phew(w: World): void {
    const s = w.top;
    this.chase(s.x, s.y, 36, 2, MINT, { every: 30, size: 5, life: 0.34 });
    this.steel(s.x, s.y, 7, angleOf(s.vx, s.vy) + Math.PI, 300, 0.7);
    this.feel.punch(0.005);
  }
  /** Three gems leaving at once. */
  private salvo(w: World): void {
    const s = w.top;
    this.volley = 1.4;
    this.landed = 0;
    ripple(s.x, s.y, 14, 260, 36, 9, 0.6);
    this.puff(s.x, s.y, 14, 300, 16, s.facing + Math.PI);
    this.chase(s.x, s.y, 36, 3, IVORY, { every: 26 });
    this.feel.kick(s.facing + Math.PI, 3);
    this.feel.punch(-0.016);
    this.feel.hold(0.045);
  }
  /** And the third of them landing. */
  private hitLanded(x: number, y: number): void {
    if (this.volley <= 0 || ++this.landed !== 3) return;
    this.volley = 0;
    const F = this.feel;
    F.hold(0.09);
    F.linger(0.34, 0.42);
    F.rock(5.5, 0.42);
    F.punch(0.03);
    ripple(x, y, 10, 620, 60, 17, 1.1);
    this.chase(x, y, 50, 4, IVORY, { gap: 32, life: 0.6 });
    for (const p of ['push', 'split', 'bore'] as const)
      this.toss(this.frag[p], x, y, {
        n: 7,
        v: [100, 380],
        up: [240, 480],
        size: [3, 6],
        life: [1, 1.9],
        colors: [POWER[p]],
        h: 30,
      });
  }

  /** You did that with your own body. Steel flies, the ground jumps, lamps run out both ways, and it hangs there a moment. */
  private jackpot(x: number, y: number, w: World, K: LandLook): void {
    if (!rammed(w, x, y)) return;
    const F = this.feel;
    this.steel(x, y, 22, undefined, 640);
    this.chase(x, y, 44, 4, IVORY, { gap: 34, life: 0.6, size: 7 });
    this.toss(this.glint, x, y, {
      n: 12,
      v: [120, 380],
      up: [240, 480],
      size: [3, 6],
      life: [0.9, 1.7],
      colors: [K.accent, IVORY, K.holdGlow],
      h: 26,
    });
    ripple(x, y, 12, 460, 50, 16, 0.9);
    F.hold(0.08);
    F.linger(0.24, 0.5);
    F.rock(5, 0.36);
    F.punch(0.026);
  }

  /** What a wind-up was for. */
  private unleash(e: Extract<GameEvent, { type: 'act' }>, w: World): void {
    const h = w.holds.find((q) => q.id === e.holdId);
    if (!h) return;
    const K = this.look(h);
    const F = this.feel;
    const near = clamp(1.3 - Math.hypot(e.x - w.top.x, e.y - w.top.y) / 900, 0.3, 1);
    const o = h.organ.r;
    const f = h.organ.facing;
    const fall = (x: number, y: number, k: number): void => {
      ripple(x, y, 14, 330 * k, 40, 13 * k, 0.8);
      this.puff(x, y, 14 * k, 340, 24, undefined, K);
      this.beads.add(x, y, 0, 24, 96 * k, 12 * k, 0.4, K.hold);
      this.toss(this.crumb, x, y, {
        n: 7 * k,
        v: [90, 280],
        up: [120, 340],
        size: [2.6, 5],
        life: [0.7, 1.4],
        colors: [K.hold, K.ridge],
        from: 24,
      });
      F.rock(4 * k * near, 0.32);
    };
    switch (e.act) {
      case 'inhale!':
      case 'draw!':
        ripple(
          h.x,
          h.y,
          h.reach * 0.85,
          o,
          90,
          e.act === 'draw!' ? -9 : -14,
          e.act === 'draw!' ? 0.5 : 1.1,
          0,
          1.4,
        );
        break; // the ground leans in
      case 'blow!':
        this.puff(h.x, h.y, 34, 620, o + 30, f, K);
        ripple(h.x, h.y, o, h.reach * 0.9, 80, 16, 1);
        F.rock(2.6 * near, 0.5, f);
        F.kick(f, 2.4 * near);
        break;
      case 'pulse!':
      case 'race!':
        ripple(h.x, h.y, o, h.reach, 64, 15, 1);
        this.shed(h, 10);
        F.rock(2.2 * near, 0.22);
        F.punch(0.006 * near);
        break;
      case 'shriek!':
      case 'fist!':
        ripple(h.x, h.y, o, h.reach, 60, 18, 0.9);
        ripple(h.x, h.y, o, h.reach * 0.7, 40, 10, 0.9, 0.12);
        this.shed(h, 18);
        this.puff(h.x, h.y, 24, 380, o + 40, undefined, K);
        F.rock(4.4 * near, 0.45);
        break;
      case 'yank!':
        ripple(e.x, e.y, 360, 24, 60, -18, 0.45, 0, 1.3);
        this.puff(e.x, e.y, 16, 90, 120, undefined, K);
        F.rock(3 * near, 0.3);
        break;
      case 'chew!':
        fall(h.x + Math.sin(f) * 120, h.y - Math.cos(f) * 120, 1.2);
        F.hold(0.05);
        break;
      case 'tap!':
      case 'sweep!':
      case 'reach!':
        fall(e.x, e.y, Math.hypot(e.x - h.x, e.y - h.y) > 40 ? 1 : 0.5);
        break;
      case 'fence!':
      case 'fling!':
      case 'spit!':
        ripple(e.x, e.y, 20, 320, 40, 9, 0.7);
        F.rock(2.4 * near, 0.26);
        break;
      case 'skip!':
        ripple(h.x, h.y, o * 2.4, o, 40, -8, 0.6);
        break;
      default:
        break; // aim, glare, prick, answer: what they let loose speaks for itself
    }
  }

  // ---- a Hold lets go ---------------------------------------------------------------
  private begin(h: Hold): void {
    const still = h.kind === 'still';
    this.loose = { h, still, step: 0, next: 0, wave: 0 };
    const F = this.feel;
    F.cap = still ? 4 : 17;
    this.lamps.length = 0;
    // The held breath: the last blow, and then everything leans inward and waits.
    if (still) {
      F.linger(3.2, 0.5);
      ripple(h.x, h.y, 900, 60, 160, -16, 1.7, 0, 1.2);
      return;
    }
    F.hold(0.15);
    F.linger(1.5, 0.36);
    F.rock(6, 0.3);
    F.punch(0.05);
    ripple(h.x, h.y, 620, 40, 110, -24, 0.62, 0, 1.4);
  }
  private letGo(q: Loosen, f: Frame, dt: number): void {
    const { h, still } = q;
    const K = this.look(h);
    const F = this.feel;
    const t = f.world.time - (h.freedAt ?? f.world.time);
    const T = still ? FREED.stillWave : FREED.wave;
    const burst = still ? 0.9 : 0.55;
    const lull = f.calm ? 0.5 : 1;
    this.flow.surge =
      t < burst
        ? { x: h.x, y: h.y, force: still ? 260 : 1100 }
        : t < T + 1.2
          ? { x: h.x, y: h.y, force: still ? -160 : -900 * (1 - (t - burst) / (T + 1.2 - burst)) }
          : undefined;
    // Everything it ever caught: ring after ring, a colour each, thrown up and hopping away for good.
    const rings = 5;
    const beat = still ? 0.42 : 0.085;
    while (q.step < rings && t >= burst + q.step * beat) {
      const i = q.step++;
      const p = POWERS[i % 5]!;
      const n = Math.round((9 + i * 2) * lull);
      const r = still ? 96 + i * 54 : h.organ.r * 0.5 + i * 14;
      const turn = i * 0.55;
      for (let j = 0; j < n; j++) {
        const a = turn + (j / n) * TAU;
        const o = pointAt(h, a, r);
        const z = span(16, 20);
        if (still)
          this.gem[p].add(
            o.x,
            6,
            o.y,
            Math.cos(a) * 40 + Math.sin(a) * 26,
            20,
            Math.sin(a) * 40 - Math.cos(a) * 26,
            z,
            z,
            z,
            span(4.6, 6.2),
            POWER[p],
            'rise',
            (j / n) * 0.25,
            2.2,
          );
        else {
          const v = 430 - i * 66 + span(-10, 10);
          this.gem[p].add(
            o.x,
            34,
            o.y,
            Math.sin(a) * v,
            400 + i * 34 + span(-14, 14),
            -Math.cos(a) * v,
            z,
            z,
            z,
            span(3.4, 4.8),
            POWER[p],
            'away',
            0,
            7,
          );
        }
      }
      this.chase(h.x, h.y, r + 60, still ? 2 : 1, still ? POWER[p] : K.holdGlow, {
        gap: 38,
        every: 46,
        life: still ? 1.2 : 0.7,
        size: 7,
      });
      if (still) {
        ripple(h.x, h.y, 60, 700, 90, 7, 2.2, 0, 1.5);
        continue;
      }
      if (!i) {
        this.unwrap(h, K);
        F.rock(15, 1.1);
        F.punch(-0.055);
        continue;
      }
      const o = pointAt(h, turn * 4.4, 90 + i * 26);
      this.toss(this.frag[p], o.x, o.y, {
        n: 5,
        v: [90, 420],
        up: [200, 520],
        size: [3, 6],
        life: [1.1, 2.2],
        colors: [POWER[p]],
        h: 30,
      });
      ripple(o.x, o.y, 10, 300, 44, 11, 0.8);
      F.rock(5, 0.3, turn * 4.4);
    }
    if (t >= T && !q.wave) {
      q.wave = 1;
      const life = still ? FREED.travel * 1.6 : FREED.travel;
      ripple(h.x, h.y, 0, FREED.reach, still ? 170 : 120, still ? 26 : 38, life, 0, 1.6);
      ripple(h.x, h.y, 0, FREED.reach * 0.86, still ? 120 : 70, still ? 12 : 16, life, 0.28, 1.6);
      if (!still) F.rock(8, 1);
    }
    if (q.wave && F.rate > 0) {
      // the wave throws up what lies in its way
      const r = freedWaveRadius(t, still);
      if (r > 60 && r < FREED.reach * 0.97)
        for (let i = 0; i < 4 * lull; i++) {
          const a = R() * TAU;
          const p = pointAt(h, a, r + 20);
          if (Math.hypot(p.x - f.visible.x, p.y - f.visible.y) > f.visible.r) continue;
          const v = 170;
          const z = span(3, 6.5);
          this.dust.add(
            p.x,
            8,
            p.y,
            Math.sin(a) * v,
            span(50, 130),
            -Math.cos(a) * v,
            z,
            z,
            z,
            span(0.8, 1.6),
            pick([K.glow, K.ridge, K.holdGlow]),
          );
          if (R() < 0.35) {
            const g = span(2, 5);
            this.glint.add(
              p.x,
              8,
              p.y,
              Math.sin(a) * 120,
              span(180, 330),
              -Math.cos(a) * 120,
              g,
              g,
              g,
              span(0.9, 1.7),
              pick([K.accent, IVORY]),
            );
          }
        }
    }
    if (t > T + 0.8 && (q.next -= dt) <= 0) {
      q.next = 0.16;
      const p = pointAt(f.visible, R() * TAU, Math.sqrt(R()) * f.visible.r * 0.7);
      this.glint.add(
        p.x,
        4,
        p.y,
        span(-14, 14),
        20,
        span(-14, 14),
        3,
        3,
        3,
        span(2.2, 3.6),
        pick([K.accent, K.glow, IVORY]),
        'rise',
        0,
        2,
      );
    } // then only motes, going up
    if (t > (still ? 9 : 5.4)) {
      this.loose = undefined;
      this.flow.surge = undefined;
      F.cap = 8;
    }
  }
  /** Its walls come off as whole lumps, wherever they still stood. */
  private unwrap(h: Hold, K: LandLook): void {
    const step = Math.max(1, Math.ceil(h.cells.length / 46));
    for (let i = 0; i < h.cells.length; i += step) {
      const c = h.cells[i]!;
      const p = c.kind === 'arc' ? pointAt(c, c.angle, c.r) : c;
      const a = angleOf(p.x - h.x, p.y - h.y);
      const v = span(170, 460);
      const z = c.kind === 'arc' ? Math.min(46, c.r * c.halfAngle * 1.3) : c.r * 1.2;
      this.lump.add(
        p.x,
        20,
        p.y,
        Math.sin(a) * v,
        span(200, 460),
        -Math.cos(a) * v,
        z,
        22,
        z * 0.7,
        span(1.7, 2.8),
        K.hold,
        'tumble',
        0,
        8,
      );
      if (c.power && i % 2 === 0)
        this.toss(this.frag[c.power], p.x, p.y, {
          n: 2,
          dir: a,
          fan: 0.6,
          v: [150, 480],
          up: [200, 480],
          size: [3, 6],
          life: [1.2, 2.3],
          colors: [POWER[c.power]],
          h: 30,
        });
    }
    this.toss(this.crumb, h.x, h.y, {
      n: 40,
      v: [120, 620],
      up: [160, 560],
      size: [3, 8],
      life: [1.2, 2.6],
      colors: [K.hold, K.holdGlow, K.ridge],
      from: h.organ.r * 0.8,
      h: 26,
    });
    this.puff(h.x, h.y, 60, 700, h.organ.r, undefined, K);
    this.toss(this.glint, h.x, h.y, {
      n: 16,
      v: [140, 620],
      up: [260, 620],
      size: [3, 7],
      life: [1.2, 2.2],
      colors: [K.accent, IVORY, K.holdGlow],
      from: h.organ.r * 0.6,
      h: 40,
    });
  }
}
