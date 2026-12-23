// Impact, and every warning. Effects here are things: crystal that tumbles and catches the light, rubber that bounces,
// dust that is dragged by whatever drags you, steel that sparks, and waves that run through the ground itself.
import type * as THREE from 'three';
import type { Vec } from '../../math/index.ts';
import { TAU, angleOf, pointAt, clamp } from '../../math/index.ts';
import type { GameEvent, Hold, Power, World } from '../../model/index.ts';
import { POWERS } from '../../model/index.ts';
import { NearMissWatch, rammed } from '../../sim/top/index.ts';
import type { LandLook } from '../../theme/index.ts';
import { LAND_LOOK, POWER_COLOR, ROLE_COLOR } from '../../theme/index.ts';
import { gemShape } from '../geometry/index.ts';
import type { Frame } from '../stage/index.ts';
import { Flow, current } from './currents.ts';
import type { Way } from './debris.ts';
import { R, DebrisPool, pick, span } from './debris.ts';
import { FREED, freedWaveRadius, startRipple, updateRipples, clearRipples } from '../ground/index.ts';
import { ImpactFeel } from './impact-feel.ts';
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
} from './marks.ts';
import { Warnings } from './warnings.ts';

const IVORY = ROLE_COLOR.ivory;
const MINT = ROLE_COLOR.mint;
const STEEL = '#f2f4f8';
const HEAT = ROLE_COLOR.heat;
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

export class Effects {
  private feel = new ImpactFeel();
  private near = new NearMissWatch();
  /** Read by the stage every frame, in ground units; punch is a share of the distance. */ shake =
    this.feel.shake;
  private crumb: DebrisPool;
  private lump: DebrisPool;
  private spark: DebrisPool;
  private dust: DebrisPool;
  private glint: DebrisPool;
  private frag: Record<Power, DebrisPool>;
  private gem: Record<Power, DebrisPool>;
  private solids: DebrisPool[];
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
  private L: LandLook = LAND_LOOK.suede;
  constructor(scene: THREE.Scene) {
    this.crumb = new DebrisPool(scene, crumb(), crumbs(), {
      cap: 240,
      bounce: 0.6,
      slide: 0.8,
      soft: 0.6,
      drag: 0.7,
      light: true,
      gravity: 760,
      big: 1.45,
    });
    this.lump = new DebrisPool(scene, lump(), crumbs(), {
      cap: 64,
      bounce: 0.42,
      slide: 0.6,
      soft: 0.35,
      drag: 0.5,
      gravity: 760,
      unit: LUMP,
    });
    this.spark = new DebrisPool(scene, filing(), sparks(), {
      cap: 130,
      bounce: 0.35,
      slide: 0.7,
      drag: 1.6,
      gravity: 520,
      shadow: false,
      big: 1.2,
    });
    this.dust = new DebrisPool(scene, tuft(), fluff(), {
      cap: 150,
      bounce: 0,
      slide: 0.9,
      drag: 3.6,
      gravity: 70,
      shadow: false,
      light: true,
      big: 1.35,
    });
    this.glint = new DebrisPool(scene, FRAGMENT.push(), shards('#ffffff', 0.1), {
      cap: 120,
      bounce: 0.42,
      slide: 0.7,
      drag: 0.6,
      gravity: 700,
      unit: CUT,
      big: 1.75,
    });
    const each = <T>(f: (p: Power) => T): Record<Power, T> =>
      Object.fromEntries(POWERS.map((power) => [power, f(power)])) as Record<Power, T>;
    this.frag = each(
      (power) =>
        new DebrisPool(scene, FRAGMENT[power](), shards(POWER_COLOR[power], 0.2), {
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
      (power) =>
        new DebrisPool(scene, gemShape(power), shards(POWER_COLOR[power], 0.15, 15), {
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
  reset(_world: World): void {
    this.feel.reset();
    this.near.reset();
    this.opened = -9;
    for (const s of this.solids) s.clear();
    this.beads.clear();
    this.lamps.length = 0;
    this.flow.reset();
    clearRipples();
    this.loose = undefined;
    this.volley = this.landed = this.run = 0;
  }
  /** 1 is full speed, 0 a hit stop. Called with real time before the game moves. */
  pace(dt: number, calm: boolean): number {
    return this.feel.pace(dt, calm);
  }

  update(frame: Frame, events: readonly GameEvent[]): void {
    const { world: world } = frame;
    this.calm = frame.calm;
    this.L = LAND_LOOK[world.currentLand];
    let thrown = 0;
    for (const event of events) {
      if (event.type === 'throw') thrown++;
      this.on(event, world);
    }
    if (thrown >= 3) this.salvo(world);
    if (this.near.check(world)) this.phew(world);
    // Pieces keep creeping through a held frame, so a stop reads as weight and not as a dropped frame.
    const dt = Math.min(0.05, frame.dt) * Math.max(0.08, this.feel.rate);
    this.volley = Math.max(0, this.volley - dt);
    updateRipples(dt);
    if (this.loose) this.letGo(this.loose, frame, dt);
    this.flow.update(frame, dt);
    const drawn =
      this.flow.wells.length > 0 ||
      world.holds.some(
        (hold) =>
          Math.abs(hold.pull) > 5 &&
          Math.hypot(hold.x - frame.visible.x, hold.y - frame.visible.y) < hold.reach + frame.visible.r,
      );
    const pull = drawn ? (p: Vec): Vec => current(world, p) : undefined;
    const travel = frame.calm ? 0.5 : 1;
    for (const s of this.solids) if (s.alive || s.mesh.visible) s.update(frame, dt, travel, pull);
    this.beads.update(dt);
    this.light(frame, dt);
    this.warn.update(frame);
    this.feel.update(frame.dt, frame.calm);
  }
  private light(frame: Frame, dt: number): void {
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
        frame.ground(s.x, s.y) + 0.4,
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
  private toss(s: DebrisPool, x: number, y: number, o: Toss): void {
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
  private look(hold: Hold): LandLook {
    return LAND_LOOK[hold.land];
  }

  private on(event: GameEvent, world: World): void {
    const top = world.top;
    const L = this.L;
    const F = this.feel;
    const hold = (id: string): Hold | undefined => world.holds.find((hold) => hold.id === id);
    const away = angleOf(top.vx, top.vy);
    switch (event.type) {
      // ---- the table ----
      case 'part':
        this.table(event, world);
        break;
      case 'bump': {
        const k = clamp(event.speed / 420, 0.15, 1.2);
        const a = angleOf(event.nx, event.ny);
        this.toss(this.crumb, event.x, event.y, {
          n: 1 + 4 * k,
          dir: a,
          fan: 1,
          v: [40, 70 + 150 * k],
          size: [2, 3.6],
          life: [0.5, 1],
          colors: [IVORY, L.ridge],
        });
        if (k > 0.4) this.puff(event.x, event.y, 4 * k, 110, 4, a);
        F.kick(a, 0.9 * k);
        if (k > 0.7) startRipple(event.x, event.y, 6, 110, 18, 2.4 * k, 0.4);
        break;
      }
      case 'combo': {
        if (event.count < 3) break;
        const k = Math.min(1, (event.count - 2) / 10);
        const c = event.count >= 9 ? IVORY : L.toyA;
        if (event.count % 2)
          this.chase(event.x, event.y, 36, 1 + Math.floor(k * 2.5), c, { every: 26 - 6 * k });
        this.toss(this.glint, event.x, event.y, {
          n: 1 + 7 * k,
          v: [60, 170 + 90 * k],
          up: [150, 300],
          size: [2, 3 + 2.4 * k],
          life: [0.6, 1.2],
          colors: [L.accent, IVORY],
          h: 24,
          vx: top.vx * 0.5,
          vy: top.vy * 0.5,
        });
        if (event.count % 5 === 0) {
          startRipple(event.x, event.y, 20, 300, 40, 7, 0.8);
          F.punch(0.008 + 0.006 * k);
        }
        break;
      }
      case 'bank-cleared':
        this.beads.add(event.x, event.y, 0, 30, 200, 15, 0.7, L.toyA);
        startRipple(event.x, event.y, 20, 520, 60, 11, 1.2);
        this.chase(event.x, event.y, 60, 5, IVORY, { gap: 30, life: 0.7, size: 6.5 });
        this.toss(this.glint, event.x, event.y, {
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
        this.puff(event.x, event.y, 9, 240, 12, event.angle + Math.PI);
        this.steel(event.x, event.y, 5, event.angle + Math.PI, 420, 0.35);
        startRipple(event.x, event.y, 8, 130, 20, 4, 0.45);
        F.kick(event.angle, -2.2);
        F.punch(-0.009);
        break;
      case 'let-go': {
        const k = clamp(event.speed / 420, 0.4, 1.3);
        this.steel(event.x, event.y, 12 * k, away + Math.PI, 420, 0.45);
        this.beads.add(event.x, event.y, 0, 12, 54 * k, 7, 0.32, MINT);
        this.puff(event.x, event.y, 6, 170, 14);
        startRipple(event.x, event.y, 10, 170 * k, 24, 5 * k, 0.55);
        F.kick(away, -2.4 * k);
        F.punch(-0.013 * k);
        break;
      }
      case 'latch': {
        const k = clamp(event.speed / 420, 0.3, 1.3);
        this.steel(event.x, event.y, 9 * k, away, 380, 0.3);
        this.steel(event.x, event.y, 5 * k, away + Math.PI, 220, 0.5);
        this.beads.add(event.x, event.y, 2, 46 * k, 14, 6, 0.2, IVORY);
        F.kick(away, 2.3 * k);
        F.rock(1.3 * k, 0.16, away);
        break;
      }
      case 'lane-change':
        this.steel(event.x, event.y, 4, away + Math.PI, 260);
        break;
      case 'no-surge':
        this.puff(top.x, top.y, 3, 70);
        break;
      case 'singing':
        this.steel(top.x, top.y, 12, undefined, 260);
        this.chase(top.x, top.y, 40, 1, IVORY);
        F.punch(0.006);
        break;
      // ---- catch, throw, wear: a catch gathers, everything else scatters ----
      case 'catch': {
        const hue = POWER_COLOR[event.power];
        this.run = event.hot ? Math.min(4, this.run + 1) : 0;
        const r = event.hot ? 74 + this.run * 6 : 44;
        const n = event.hot ? 11 + this.run * 2 : 5;
        const toward = angleOf(top.x - event.x, top.y - event.y) || 0;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU + R();
          const p = pointAt(top, a, r * span(0.8, 1.1));
          const v = r / 0.17;
          const z = span(2.2, event.hot ? 5 : 3.6);
          this.frag[event.power].add(
            p.x,
            span(14, 44),
            p.y,
            -Math.sin(a) * v + top.vx,
            60,
            Math.cos(a) * v + top.vy,
            z,
            z,
            z,
            0.19,
            hue,
          );
        }
        this.beads.add(
          event.x,
          event.y,
          12,
          r,
          16,
          event.hot ? 9 : 5,
          event.hot ? 0.24 : 0.18,
          event.hot ? hue : MINT,
        );
        if (!event.hot) {
          F.kick(toward, 0.8);
          break;
        }
        this.chase(top.x, top.y, 34, 2, hue, { back: true, every: 24, life: 0.34 });
        startRipple(top.x, top.y, 150, 20, 26, -7, 0.3);
        startRipple(top.x, top.y, 14, 190, 26, 6, 0.55, 0.12);
        this.toss(this.frag[event.power], top.x, top.y, {
          n: 6,
          v: [80, 230],
          up: [160, 330],
          size: [2, 4],
          life: [0.5, 1],
          colors: [hue],
          delay: 0.15,
          h: 26,
          vx: top.vx * 0.6,
          vy: top.vy * 0.6,
        });
        F.hold(0.045 + this.run * 0.006);
        F.punch(0.011 + this.run * 0.003);
        F.kick(toward, 2.2);
        break;
      }
      case 'throw': {
        const hue = POWER_COLOR[event.power];
        const k = (event.power === 'burst' ? 1.3 : event.power === 'mend' ? 0.7 : 1) * (event.hot ? 1.35 : 1);
        this.toss(this.frag[event.power], event.x, event.y, {
          n: 4 * k,
          dir: event.angle + Math.PI,
          fan: 0.8,
          v: [70, 220],
          size: [1.8, 3.6],
          life: [0.35, 0.8],
          colors: [hue],
          vx: top.vx,
          vy: top.vy,
        });
        this.puff(event.x, event.y, 5 * k, 200, 8, event.angle + Math.PI);
        this.beads.add(event.x, event.y, 10, 12, 34 * k, 6 * k, 0.22, hue);
        F.kick(event.angle + Math.PI, 1.9 * k);
        if (event.hot) F.rock(1.2, 0.14, event.angle);
        break;
      }
      case 'wear': {
        const hue = POWER_COLOR[event.power];
        this.beads.add(event.x, event.y, 14, 62, 26, 9, 0.3, hue);
        this.beads.add(event.x, event.y, 0, 22, 74, 6, 0.36, IVORY, 0.2);
        this.chase(top.x, top.y, 40, 2, hue, { back: true });
        this.toss(this.frag[event.power], event.x, event.y, {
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
        this.toss(this.frag[event.power], top.x, top.y, {
          n: 6,
          v: [30, 110],
          size: [2, 4.4],
          life: [0.7, 1.3],
          colors: [POWER_COLOR[event.power]],
          h: 24,
        });
        break;
      case 'blocked':
        this.toss(this.frag.push, event.x, event.y, {
          n: 13,
          v: [90, 300],
          up: [120, 330],
          size: [3, 6],
          life: [0.7, 1.4],
          colors: [POWER_COLOR.push],
          from: 24,
        });
        this.beads.add(event.x, event.y, 4, 26, 84, 10, 0.34, POWER_COLOR.push);
        startRipple(event.x, event.y, 20, 240, 32, 8, 0.6);
        F.hold(0.05);
        F.rock(3.4, 0.24);
        break;
      case 'hit': // spin comes off you as crumbs of your own rubber
        this.run = 0;
        this.toss(this.crumb, event.x, event.y, {
          n: 13,
          v: [90, 330],
          up: [100, 330],
          size: [2.6, 5.4],
          life: [0.8, 1.7],
          colors: [IVORY, IVORY, MINT],
        });
        this.steel(event.x, event.y, 13, undefined, 460);
        this.toss(this.glint, event.x, event.y, {
          n: 8,
          v: [80, 260],
          up: [100, 260],
          size: [2.6, 5],
          life: [0.6, 1.2],
          colors: [GLASS, GLASS, HEAT],
        });
        this.beads.add(event.x, event.y, 2, 20, 104, 8, 0.34, HEAT);
        startRipple(event.x, event.y, 14, 330, 38, 10, 0.7);
        F.hold(0.07);
        F.linger(0.3, 0.5);
        F.rock(6, 0.4, away);
        F.punch(0.02);
        break;
      case 'topple':
        this.run = 0;
        this.toss(this.crumb, event.x, event.y, {
          n: 24,
          v: [60, 380],
          up: [120, 420],
          size: [3, 6.4],
          life: [1.2, 2.6],
          colors: [IVORY, IVORY, MINT, STEEL],
        });
        this.steel(event.x, event.y, 20, undefined, 520);
        this.puff(event.x, event.y, 18, 260, 20);
        this.beads.add(event.x, event.y, 0, 20, 170, 13, 0.7, IVORY);
        startRipple(event.x, event.y, 14, 460, 50, 15, 1.1);
        startRipple(event.x, event.y, 10, 300, 34, 9, 1.1, 0.24);
        F.hold(0.1);
        F.linger(1, 0.32);
        F.rock(8, 0.6);
        F.punch(0.035);
        break;
      case 'reset':
        this.beads.add(event.x, event.y, 4, 100, 22, 9, 0.42, MINT);
        this.chase(event.x, event.y, 34, 4, MINT, { back: true, life: 0.5 });
        this.puff(event.x, event.y, 6, 90);
        break;
      // ---- Holds ----
      case 'wake': {
        const h = hold(event.holdId);
        if (!h) break;
        startRipple(h.x, h.y, h.organ.r, h.reach * 0.8, 70, 16, 1.3);
        startRipple(h.x, h.y, h.organ.r, h.reach * 0.6, 40, 8, 1.2, 0.18);
        this.shed(h, 16);
        this.puff(h.x, h.y, 22, 300, h.organ.r + 40, undefined, this.look(h));
        F.rock(3, 0.55);
        F.punch(0.014);
        break;
      }
      case 'fire': {
        if (event.power) {
          this.toss(this.frag[event.power], event.x, event.y, {
            n: 3,
            dir: event.angle,
            fan: 0.8,
            v: [70, 190],
            size: [1.8, 3.2],
            life: [0.3, 0.6],
            colors: [POWER_COLOR[event.power]],
          });
          this.puff(event.x, event.y, 3, 130, 6, event.angle);
          break;
        }
        const h = hold(event.holdId);
        this.toss(this.glint, event.x, event.y, {
          n: 7,
          dir: event.angle,
          fan: 0.6,
          v: [120, 380],
          size: [2.4, 4.6],
          life: [0.35, 0.8],
          colors: [GLASS, GLASS, HEAT],
        });
        this.steel(event.x, event.y, 8, event.angle, 620, 0.3);
        this.beads.add(event.x, event.y, 8, 12, 58, 9, 0.28, HEAT);
        startRipple(event.x, event.y, 10, 200, 28, 7, 0.5);
        if (h) this.puff(event.x, event.y, 7, 260, 10, event.angle, this.look(h));
        F.kick(event.angle, 3.2);
        F.rock(2.2, 0.2, event.angle);
        break;
      }
      case 'lock': {
        const h = hold(event.holdId);
        if (!h?.aim) break;
        this.beads.add(h.aim.from.x, h.aim.from.y, 14, 40, 14, 7, 0.16, ROLE_COLOR.warn);
        F.kick(h.aim.angle + Math.PI, 0.8);
        break;
      }
      case 'act':
        if (event.act === 'offer') {
          const h = hold(event.holdId);
          if (h) {
            startRipple(h.x, h.y, h.organ.r, 440, 90, 4, 2.6);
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
                POWER_COLOR.mend,
                'rise',
                i * 0.12,
                1.5,
              );
            }
          }
        } else if (event.act.endsWith('!')) this.unleash(event, world);
        break;
      case 'grab': {
        const h = hold(event.holdId);
        const c = h ? this.look(h).hold : HEAT;
        this.beads.add(event.x, event.y, 10, 80, 22, 13, 0.3, c);
        this.toss(this.crumb, event.x, event.y, {
          n: 9,
          v: [40, 180],
          size: [2.5, 5],
          life: [0.6, 1.2],
          colors: [c, IVORY],
        });
        startRipple(event.x, event.y, 170, 20, 34, -9, 0.4);
        F.hold(0.07);
        F.linger(0.22, 0.55);
        F.rock(3.4, 0.28);
        F.punch(0.022);
        break;
      }
      case 'fling':
        this.puff(event.x, event.y, 12, 280, 14, away + Math.PI);
        this.steel(event.x, event.y, 9, away + Math.PI, 480, 0.4);
        this.beads.add(event.x, event.y, 0, 16, 90, 10, 0.38, IVORY);
        startRipple(event.x, event.y, 12, 300, 36, 9, 0.7);
        F.kick(away, 5);
        F.punch(-0.024);
        F.rock(2.8, 0.26, away);
        break;
      case 'crack':
      case 'break':
      case 'regrow':
        this.wall(event, world);
        break;
      case 'organ-hit': {
        const h = hold(event.holdId);
        if (!h) break;
        const K = this.look(h);
        const a = angleOf(event.x - h.x, event.y - h.y);
        const k = clamp(0.8 + event.damage * 0.22, 1, 1.9) * (event.counter ? 1.3 : 1);
        // Jelly: big soft gobs that flatten where they fall.
        this.toss(this.crumb, event.x, event.y, {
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
        this.toss(this.glint, event.x, event.y, {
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
        this.beads.add(event.x, event.y, 16, 14, 74 * k, 7 * k, 0.3, K.hold);
        startRipple(h.x, h.y, h.organ.r * 0.8, h.organ.r + 330 * k, 46, 11 * k, 0.8);
        this.chase(h.x, h.y, h.organ.r + 40, event.counter ? 4 : 2, event.counter ? HEAT : K.holdGlow, {
          gap: 26,
          every: 38,
        });
        F.hold(0.05 + 0.014 * Math.min(3, event.damage) + (event.counter ? 0.03 : 0));
        F.kick(a + Math.PI, 3.6 * k);
        F.rock(3 * k, 0.3, a);
        F.punch(0.018 * k);
        this.hitLanded(event.x, event.y);
        this.jackpot(event.x, event.y, world, K);
        if (event.counter) {
          F.linger(0.36, 0.4);
          this.shed(h, 26);
          startRipple(h.x, h.y, h.organ.r, h.reach, 60, 14, 1, 0.1);
        }
        break;
      }
      case 'organ-shut': {
        const h = hold(event.holdId);
        const K = h ? this.look(h) : L;
        const a = h ? angleOf(event.x - h.x, event.y - h.y) : 0;
        this.toss(this.crumb, event.x, event.y, {
          n: 3,
          dir: a,
          fan: 1.2,
          v: [40, 130],
          size: [2, 3.6],
          life: [0.4, 0.8],
          colors: [K.hold, K.mid],
        });
        this.puff(event.x, event.y, 4, 90, 4, a, K);
        F.rock(1.2, 0.14, a + Math.PI / 2);
        break;
      } // a shrug: dull, nothing bright
      case 'phase': {
        const h = hold(event.holdId);
        if (!h) break;
        const K = this.look(h);
        if (h.kind === 'still' && event.phase >= 3) {
          startRipple(h.x, h.y, h.organ.r, h.reach, 140, 9, 3.4);
          this.puff(h.x, h.y, 16, 120, h.organ.r + 40, undefined, K);
          F.linger(1.2, 0.55);
          break;
        }
        /* it has nothing left to hold you with */ startRipple(h.x, h.y, h.organ.r, h.reach, 90, 22, 1.3);
        startRipple(h.x, h.y, h.organ.r, h.reach * 0.7, 44, 12, 1.1, 0.2);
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
        const h = hold(event.holdId);
        if (h) this.begin(h);
        break;
      }
      case 'blast':
        this.toss(this.frag.burst, event.x, event.y, {
          n: 16,
          v: [120, 430],
          up: [120, 400],
          size: [3, 6.5],
          life: [0.7, 1.5],
          colors: [POWER_COLOR.burst],
          from: event.r * 0.25,
        });
        this.puff(event.x, event.y, 22, 420, event.r * 0.4);
        this.beads.add(event.x, event.y, 0, event.r * 0.3, event.r * 1.2, 18, 0.42, POWER_COLOR.burst);
        startRipple(event.x, event.y, 10, event.r * 3.4, 48, 17, 0.9);
        this.chase(event.x, event.y, event.r * 0.5, 3, POWER_COLOR.burst, { gap: 34 });
        F.hold(0.045);
        F.rock(4.4, 0.36);
        F.punch(0.018);
        break;
      case 'ricochet':
        this.steel(event.x, event.y, 3, undefined, 260);
        break;
      case 'clear-glass':
        this.beads.add(event.x, event.y, 4, 20, event.r, 14, 0.36, POWER_COLOR.burst);
        startRipple(event.x, event.y, 14, event.r * 1.4, 40, 11, 0.6);
        this.toss(this.glint, event.x, event.y, {
          n: 12,
          v: [120, 330],
          size: [2.6, 5],
          life: [0.5, 1.1],
          colors: [GLASS],
          from: event.r * 0.4,
        });
        F.rock(2, 0.2);
        break;
      // ---- minions ----
      case 'minion-out':
        this.puff(event.x, event.y, 7, 150);
        this.toss(this.crumb, event.x, event.y, {
          n: 4,
          v: [40, 130],
          size: [2, 3.6],
          life: [0.5, 0.9],
          colors: [L.hold, GLASS],
        });
        break;
      case 'minion-hit':
        this.toss(this.crumb, event.x, event.y, {
          n: 5,
          dir: angleOf(top.x - event.x, top.y - event.y),
          fan: 1,
          v: [80, 240],
          size: [2.2, 4],
          life: [0.5, 0.9],
          colors: [GLASS, L.hold],
        });
        this.steel(event.x, event.y, 4, undefined, 280);
        F.hold(0.025);
        break;
      case 'minion-die': {
        const k = event.kind === 'lump' ? 1.7 : event.kind === 'burr' ? 1.25 : 1;
        this.toss(this.crumb, event.x, event.y, {
          n: 9 * k,
          v: [80, 290],
          up: [120, 340],
          size: [2.6, 4.6 * k],
          life: [0.8, 1.7],
          colors: [GLASS, '#4a3852', L.hold],
        });
        this.toss(this.glint, event.x, event.y, {
          n: 5 * k,
          v: [70, 260],
          up: [120, 300],
          size: [2.4, 4.6],
          life: [0.6, 1.2],
          colors: [GLASS, HEAT],
        });
        this.beads.add(event.x, event.y, 2, 14, 56 * k, 8 * k, 0.32, L.hold);
        startRipple(event.x, event.y, 10, 170 * k, 26, 6 * k, 0.5);
        F.hold(0.03);
        F.rock(2 * k, 0.2);
        break;
      }
      case 'open-land':
        if (this.loose || world.time - this.opened < 1) break;
        this.opened = world.time;
        startRipple(top.x, top.y, 30, 1500, 80, 14, 2.2);
        F.rock(1.6, 0.8);
        break;
      case 'enter':
        this.puff(top.x, top.y, 10, 160, 30, undefined, LAND_LOOK[event.land]);
        break;
      case 'ending':
        for (let i = 0; i < 3; i++) startRipple(top.x, top.y, 20, 1900, 130, 18 - i * 4, 5, i * 1.1, 1.4);
        break;
      default:
        break;
    }
  }

  private table(e: Extract<GameEvent, { type: 'part' }>, world: World): void {
    const part = world.parts.find((part) => part.id === e.id);
    const K = LAND_LOOK[part?.land ?? world.currentLand];
    const F = this.feel;
    const k = clamp(e.speed / 620, 0.35, 1.25);
    const n = angleOf(e.nx, e.ny);
    const x = part?.x ?? e.x;
    const y = part?.y ?? e.y;
    const r = part?.r ?? 40;
    const hot = Math.min(1, world.combo / 10);
    const going = angleOf(world.top.vx, world.top.vy);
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
        startRipple(x, y, r * 0.8, r + 130 * k, 22, 5 * k, 0.5);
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
        startRipple(e.x, e.y, 10, 190, 26, 6 * k, 0.5);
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
        startRipple(x, y, 8, 110, 18, 4, 0.4);
        this.chase(x, y, r + 10, 1, K.toyA);
        F.kick(n, 0.9);
        break;
      case 'saucer': // in: lamps close round you. Out: a solenoid under the ground.
        if (e.speed < 800) {
          this.beads.add(x, y, 0, r * 1.5, r * 0.8, 7, 0.26, IVORY);
          this.chase(x, y, r + 14, 3, K.toyA, { back: true, every: 28 });
          startRipple(x, y, r * 2.4, r, 24, -5, 0.36);
        } else {
          this.beads.add(x, y, 2, r * 0.7, r * 1.7, 11, 0.32, K.toyA);
          this.line(x, y, n, 7, IVORY);
          this.puff(x, y, 10, 240, 10, n + Math.PI);
          this.steel(x, y, 7, n, 460, 0.4);
          startRipple(x, y, r, r + 190, 28, 8, 0.6);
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
        const power = part?.power ?? 'push';
        this.toss(this.frag[power], x, y, {
          n: 9,
          v: [60, 230],
          up: [140, 340],
          size: [2.4, 4.6],
          life: [0.6, 1.3],
          colors: [POWER_COLOR[power]],
          h: 26,
        });
        this.chase(x, y, 30, 2, POWER_COLOR[power]);
        break;
      } // the catch itself does the rest
      case 'gate':
        this.puff(x, y, 7, 150, 14);
        this.steel(e.x, e.y, 5, undefined, 240);
        break;
    }
  }
  /** Dust and crumbs knocked off everything still standing. */
  private shed(hold: Hold, n: number): void {
    const K = this.look(hold);
    const live = hold.cells.filter((cell) => cell.hp > 0);
    for (let i = 0; i < n && live.length; i++) {
      const cell = pick(live);
      const p =
        cell.kind === 'arc'
          ? pointAt(cell, cell.angle + span(-cell.halfAngle, cell.halfAngle), cell.r)
          : cell;
      const a = angleOf(p.x - hold.x, p.y - hold.y);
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
  private wall(e: Extract<GameEvent, { type: 'crack' | 'break' | 'regrow' }>, world: World): void {
    const hold = world.holds.find((otherHold) => otherHold.id === e.holdId);
    if (!hold) return;
    const cell = hold.cells[e.cell];
    const K = this.look(hold);
    const F = this.feel;
    const a = e.angle;
    const power = e.power;
    const wide = cell ? (cell.kind === 'arc' ? cell.r * cell.halfAngle * 2 : cell.r * 1.7) : 40;
    const deep = cell ? (cell.kind === 'arc' ? cell.thickness : cell.r * 1.6) : 30;
    if (e.type !== 'regrow') this.jackpot(e.x, e.y, world, K);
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
      if (power)
        this.toss(this.frag[power], e.x, e.y, {
          n: 3,
          dir: a,
          fan: 1,
          v: [80, 240],
          size: [2, 3.8],
          life: [0.4, 0.9],
          colors: [POWER_COLOR[power]],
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
    if (power) {
      this.toss(this.frag[power], e.x, e.y, {
        n: 11,
        v: [70, 300],
        up: [160, 400],
        size: [3, 7],
        life: [0.8, 1.7],
        colors: [POWER_COLOR[power]],
        h: 36,
      });
      this.beads.add(e.x, e.y, 6, 12, 60, 8, 0.32, POWER_COLOR[power]);
    }
    this.puff(e.x, e.y, 6, 170, 14, undefined, K);
    startRipple(e.x, e.y, 10, 190, 28, 6, 0.55);
    F.hold(0.03);
    F.kick(a + Math.PI, 1.6);
    F.rock(1.8, 0.18, a);
    F.punch(0.006);
    this.hitLanded(e.x, e.y);
  }
  /** That was close. Small, quick and yours. */
  private phew(world: World): void {
    const top = world.top;
    this.chase(top.x, top.y, 36, 2, MINT, { every: 30, size: 5, life: 0.34 });
    this.steel(top.x, top.y, 7, angleOf(top.vx, top.vy) + Math.PI, 300, 0.7);
    this.feel.punch(0.005);
  }
  /** Three gems leaving at once. */
  private salvo(world: World): void {
    const top = world.top;
    this.volley = 1.4;
    this.landed = 0;
    startRipple(top.x, top.y, 14, 260, 36, 9, 0.6);
    this.puff(top.x, top.y, 14, 300, 16, top.facing + Math.PI);
    this.chase(top.x, top.y, 36, 3, IVORY, { every: 26 });
    this.feel.kick(top.facing + Math.PI, 3);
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
    startRipple(x, y, 10, 620, 60, 17, 1.1);
    this.chase(x, y, 50, 4, IVORY, { gap: 32, life: 0.6 });
    for (const p of ['push', 'split', 'bore'] as const)
      this.toss(this.frag[p], x, y, {
        n: 7,
        v: [100, 380],
        up: [240, 480],
        size: [3, 6],
        life: [1, 1.9],
        colors: [POWER_COLOR[p]],
        h: 30,
      });
  }

  /** You did that with your own body. Steel flies, the ground jumps, lamps run out both ways, and it hangs there a moment. */
  private jackpot(x: number, y: number, world: World, K: LandLook): void {
    if (!rammed(world, x, y)) return;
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
    startRipple(x, y, 12, 460, 50, 16, 0.9);
    F.hold(0.08);
    F.linger(0.24, 0.5);
    F.rock(5, 0.36);
    F.punch(0.026);
  }

  /** What a wind-up was for. */
  private unleash(e: Extract<GameEvent, { type: 'act' }>, world: World): void {
    const hold = world.holds.find((otherHold) => otherHold.id === e.holdId);
    if (!hold) return;
    const K = this.look(hold);
    const F = this.feel;
    const near = clamp(1.3 - Math.hypot(e.x - world.top.x, e.y - world.top.y) / 900, 0.3, 1);
    const o = hold.organ.r;
    const f = hold.organ.facing;
    const fall = (x: number, y: number, k: number): void => {
      startRipple(x, y, 14, 330 * k, 40, 13 * k, 0.8);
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
        startRipple(
          hold.x,
          hold.y,
          hold.reach * 0.85,
          o,
          90,
          e.act === 'draw!' ? -9 : -14,
          e.act === 'draw!' ? 0.5 : 1.1,
          0,
          1.4,
        );
        break; // the ground leans in
      case 'blow!':
        this.puff(hold.x, hold.y, 34, 620, o + 30, f, K);
        startRipple(hold.x, hold.y, o, hold.reach * 0.9, 80, 16, 1);
        F.rock(2.6 * near, 0.5, f);
        F.kick(f, 2.4 * near);
        break;
      case 'pulse!':
      case 'race!':
        startRipple(hold.x, hold.y, o, hold.reach, 64, 15, 1);
        this.shed(hold, 10);
        F.rock(2.2 * near, 0.22);
        F.punch(0.006 * near);
        break;
      case 'shriek!':
      case 'fist!':
        startRipple(hold.x, hold.y, o, hold.reach, 60, 18, 0.9);
        startRipple(hold.x, hold.y, o, hold.reach * 0.7, 40, 10, 0.9, 0.12);
        this.shed(hold, 18);
        this.puff(hold.x, hold.y, 24, 380, o + 40, undefined, K);
        F.rock(4.4 * near, 0.45);
        break;
      case 'yank!':
        startRipple(e.x, e.y, 360, 24, 60, -18, 0.45, 0, 1.3);
        this.puff(e.x, e.y, 16, 90, 120, undefined, K);
        F.rock(3 * near, 0.3);
        break;
      case 'chew!':
        fall(hold.x + Math.sin(f) * 120, hold.y - Math.cos(f) * 120, 1.2);
        F.hold(0.05);
        break;
      case 'tap!':
      case 'sweep!':
      case 'reach!':
        fall(e.x, e.y, Math.hypot(e.x - hold.x, e.y - hold.y) > 40 ? 1 : 0.5);
        break;
      case 'fence!':
      case 'fling!':
      case 'spit!':
        startRipple(e.x, e.y, 20, 320, 40, 9, 0.7);
        F.rock(2.4 * near, 0.26);
        break;
      case 'skip!':
        startRipple(hold.x, hold.y, o * 2.4, o, 40, -8, 0.6);
        break;
      default:
        break; // aim, glare, prick, answer: what they let loose speaks for itself
    }
  }

  // ---- a Hold lets go ---------------------------------------------------------------
  private begin(hold: Hold): void {
    const still = hold.kind === 'still';
    this.loose = { h: hold, still, step: 0, next: 0, wave: 0 };
    const F = this.feel;
    F.cap = still ? 4 : 17;
    this.lamps.length = 0;
    // The held breath: the last blow, and then everything leans inward and waits.
    if (still) {
      F.linger(3.2, 0.5);
      startRipple(hold.x, hold.y, 900, 60, 160, -16, 1.7, 0, 1.2);
      return;
    }
    F.hold(0.15);
    F.linger(1.5, 0.36);
    F.rock(6, 0.3);
    F.punch(0.05);
    startRipple(hold.x, hold.y, 620, 40, 110, -24, 0.62, 0, 1.4);
  }
  private letGo(q: Loosen, frame: Frame, dt: number): void {
    const { h: hold, still } = q;
    const K = this.look(hold);
    const F = this.feel;
    const t = frame.world.time - (hold.freedAt ?? frame.world.time);
    const T = still ? FREED.stillWave : FREED.wave;
    const burst = still ? 0.9 : 0.55;
    const lull = frame.calm ? 0.5 : 1;
    this.flow.surge =
      t < burst
        ? { x: hold.x, y: hold.y, force: still ? 260 : 1100 }
        : t < T + 1.2
          ? { x: hold.x, y: hold.y, force: still ? -160 : -900 * (1 - (t - burst) / (T + 1.2 - burst)) }
          : undefined;
    // Everything it ever caught: ring after ring, a colour each, thrown up and hopping away for good.
    const rings = 5;
    const beat = still ? 0.42 : 0.085;
    while (q.step < rings && t >= burst + q.step * beat) {
      const i = q.step++;
      const power = POWERS[i % 5]!;
      const n = Math.round((9 + i * 2) * lull);
      const r = still ? 96 + i * 54 : hold.organ.r * 0.5 + i * 14;
      const turn = i * 0.55;
      for (let j = 0; j < n; j++) {
        const a = turn + (j / n) * TAU;
        const o = pointAt(hold, a, r);
        const z = span(16, 20);
        if (still)
          this.gem[power].add(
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
            POWER_COLOR[power],
            'rise',
            (j / n) * 0.25,
            2.2,
          );
        else {
          const v = 430 - i * 66 + span(-10, 10);
          this.gem[power].add(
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
            POWER_COLOR[power],
            'away',
            0,
            7,
          );
        }
      }
      this.chase(hold.x, hold.y, r + 60, still ? 2 : 1, still ? POWER_COLOR[power] : K.holdGlow, {
        gap: 38,
        every: 46,
        life: still ? 1.2 : 0.7,
        size: 7,
      });
      if (still) {
        startRipple(hold.x, hold.y, 60, 700, 90, 7, 2.2, 0, 1.5);
        continue;
      }
      if (!i) {
        this.unwrap(hold, K);
        F.rock(15, 1.1);
        F.punch(-0.055);
        continue;
      }
      const o = pointAt(hold, turn * 4.4, 90 + i * 26);
      this.toss(this.frag[power], o.x, o.y, {
        n: 5,
        v: [90, 420],
        up: [200, 520],
        size: [3, 6],
        life: [1.1, 2.2],
        colors: [POWER_COLOR[power]],
        h: 30,
      });
      startRipple(o.x, o.y, 10, 300, 44, 11, 0.8);
      F.rock(5, 0.3, turn * 4.4);
    }
    if (t >= T && !q.wave) {
      q.wave = 1;
      const life = still ? FREED.travel * 1.6 : FREED.travel;
      startRipple(hold.x, hold.y, 0, FREED.reach, still ? 170 : 120, still ? 26 : 38, life, 0, 1.6);
      startRipple(hold.x, hold.y, 0, FREED.reach * 0.86, still ? 120 : 70, still ? 12 : 16, life, 0.28, 1.6);
      if (!still) F.rock(8, 1);
    }
    if (q.wave && F.rate > 0) {
      // the wave throws up what lies in its way
      const r = freedWaveRadius(t, still);
      if (r > 60 && r < FREED.reach * 0.97)
        for (let i = 0; i < 4 * lull; i++) {
          const a = R() * TAU;
          const p = pointAt(hold, a, r + 20);
          if (Math.hypot(p.x - frame.visible.x, p.y - frame.visible.y) > frame.visible.r) continue;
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
      const p = pointAt(frame.visible, R() * TAU, Math.sqrt(R()) * frame.visible.r * 0.7);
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
  private unwrap(hold: Hold, K: LandLook): void {
    const step = Math.max(1, Math.ceil(hold.cells.length / 46));
    for (let i = 0; i < hold.cells.length; i += step) {
      const cell = hold.cells[i]!;
      const p = cell.kind === 'arc' ? pointAt(cell, cell.angle, cell.r) : cell;
      const a = angleOf(p.x - hold.x, p.y - hold.y);
      const v = span(170, 460);
      const z = cell.kind === 'arc' ? Math.min(46, cell.r * cell.halfAngle * 1.3) : cell.r * 1.2;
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
      if (cell.power && i % 2 === 0)
        this.toss(this.frag[cell.power], p.x, p.y, {
          n: 2,
          dir: a,
          fan: 0.6,
          v: [150, 480],
          up: [200, 480],
          size: [3, 6],
          life: [1.2, 2.3],
          colors: [POWER_COLOR[cell.power]],
          h: 30,
        });
    }
    this.toss(this.crumb, hold.x, hold.y, {
      n: 40,
      v: [120, 620],
      up: [160, 560],
      size: [3, 8],
      life: [1.2, 2.6],
      colors: [K.hold, K.holdGlow, K.ridge],
      from: hold.organ.r * 0.8,
      h: 26,
    });
    this.puff(hold.x, hold.y, 60, 700, hold.organ.r, undefined, K);
    this.toss(this.glint, hold.x, hold.y, {
      n: 16,
      v: [140, 620],
      up: [260, 620],
      size: [3, 7],
      life: [1.2, 2.2],
      colors: [K.accent, IVORY, K.holdGlow],
      from: hold.organ.r * 0.6,
      h: 40,
    });
  }
}
