// Every kind of debris there is, and the ways it is thrown.
import type * as THREE from 'three';
import { TAU } from '../../../../math/index.ts';
import type { Power } from '../../../model/index.ts';
import { POWERS } from '../../../model/index.ts';
import type { LandLook } from '../../../theme/index.ts';
import { POWER_COLOR } from '../../../theme/index.ts';
import { gemShape } from '../../geometry/index.ts';
import type { Frame } from '../../stage/index.ts';
import { BRIGHT_STEEL } from './colors.ts';
import { crystalStuff, flockStuff, hotSteelStuff, rubberStuff } from './debris-materials.ts';
import type { DebrisHabits, Motion, Pull } from './debris-pool.ts';
import { DebrisPool } from './debris-pool.ts';
import {
  FRAGMENT_SHAPE,
  FRAGMENT_SIZE,
  LUMP_SIZE,
  crumbShape,
  filingShape,
  lumpShape,
  tuftShape,
} from './debris-shapes.ts';
import type { Range } from './random.ts';
import { between, chance, pick } from './random.ts';

/** A handful, and how it is thrown. Speeds are in units per second, times in seconds. */
export interface Spray {
  count: number;
  /** Heading of the middle of the fan, 0 up the screen. Without it they fly all round. */
  direction?: number;
  /** Half the width of the fan, in radians. */
  fan?: number;
  speed: Range;
  lift?: Range;
  size: Range;
  life: Range;
  colors: readonly string[];
  /** How far from the middle they start. */
  startRadius?: number;
  /** How far above the ground they start. */
  height?: number;
  /** Speed all of them share: that of whatever threw them. */
  carriedBy?: { vx: number; vy: number };
  delay?: number;
  motion?: Motion;
  spin?: number;
}

/** A spray of fragments: the colour follows from the power. */
export type Shatter = Omit<Spray, 'colors'>;

export interface DustPuff {
  count: number;
  speed: number;
  startRadius?: number;
  /** Without it the dust goes all round. */
  direction?: number;
}

export interface SteelSpray {
  count: number;
  speed: number;
  /** Without it the sparks fly all round. */
  direction?: number;
  fan?: number;
}

const CRYSTAL_HABITS = { bounce: 0.42, slide: 0.7, drag: 0.6, gravity: 700, enlarge: 1.75 } as const;
const GEM_SIZE = 15;
/** Share of every handful that is thrown when motion is reduced. */
const CALM_SHARE = 0.45;

export class Debris {
  /** Rubber crumbs, soft and springy. */
  readonly crumbs: DebrisPool;
  /** Whole pieces of a Hold's wall. */
  readonly lumps: DebrisPool;
  /** Steel filings. */
  readonly sparks: DebrisPool;
  /** Flock and dust. */
  readonly tufts: DebrisPool;
  /** Glass and bright splinters, in any colour. */
  readonly glints: DebrisPool;
  /** What each crystal bursts into. */
  readonly fragments: Record<Power, DebrisPool>;
  /** Whole crystals. */
  readonly gems: Record<Power, DebrisPool>;
  isCalm = false;
  private readonly pools: readonly DebrisPool[];

  constructor(scene: THREE.Scene) {
    const pool = (shape: THREE.BufferGeometry, stuff: THREE.Material, habits: DebrisHabits): DebrisPool =>
      new DebrisPool(scene, shape, stuff, habits);
    this.crumbs = pool(crumbShape(), rubberStuff(), {
      capacity: 240,
      bounce: 0.6,
      slide: 0.8,
      softness: 0.6,
      drag: 0.7,
      isLight: true,
      gravity: 760,
      enlarge: 1.45,
    });
    this.lumps = pool(lumpShape(), rubberStuff(), {
      capacity: 64,
      bounce: 0.42,
      slide: 0.6,
      softness: 0.35,
      drag: 0.5,
      gravity: 760,
      shapeSize: LUMP_SIZE,
    });
    this.sparks = pool(filingShape(), hotSteelStuff(), {
      capacity: 130,
      bounce: 0.35,
      slide: 0.7,
      drag: 1.6,
      gravity: 520,
      castsShadow: false,
      enlarge: 1.2,
    });
    this.tufts = pool(tuftShape(), flockStuff(), {
      capacity: 150,
      bounce: 0,
      slide: 0.9,
      drag: 3.6,
      gravity: 70,
      castsShadow: false,
      isLight: true,
      enlarge: 1.35,
    });
    this.glints = pool(FRAGMENT_SHAPE.push(), crystalStuff('#ffffff', 0.1), {
      ...CRYSTAL_HABITS,
      capacity: 120,
      shapeSize: FRAGMENT_SIZE,
    });
    this.fragments = forEachPower((power) =>
      pool(FRAGMENT_SHAPE[power](), crystalStuff(POWER_COLOR[power], 0.2), {
        ...CRYSTAL_HABITS,
        capacity: 44,
        shapeSize: FRAGMENT_SIZE,
      }),
    );
    this.gems = forEachPower((power) =>
      pool(gemShape(power), crystalStuff(POWER_COLOR[power], 0.15, GEM_SIZE), {
        capacity: 26,
        bounce: 0.5,
        slide: 1,
        drag: 0.05,
        gravity: 620,
        shapeSize: GEM_SIZE,
      }),
    );
    this.pools = [
      this.crumbs,
      this.lumps,
      this.sparks,
      this.tufts,
      this.glints,
      ...Object.values(this.fragments),
      ...Object.values(this.gems),
    ];
  }

  clear(): void {
    for (const pool of this.pools) pool.clear();
  }

  update(frame: Frame, dt: number, pull?: Pull): void {
    const travel = frame.calm ? 0.5 : 1;
    for (const pool of this.pools) pool.update(frame, dt, travel, pull);
  }

  spray(pool: DebrisPool, x: number, y: number, spray: Spray): void {
    const { direction, fan = 0.8, lift = [60, 220], startRadius = 6, height = 14, delay = 0 } = spray;
    const { vx, vy } = spray.carriedBy ?? { vx: 0, vy: 0 };
    const count = Math.round(spray.count * (this.isCalm ? CALM_SHARE : 1));
    for (let i = 0; i < count; i++) {
      const angle =
        direction === undefined
          ? ((i + chance()) / count) * TAU
          : direction + (chance() + chance() - 1) * fan;
      const speed = between(...spray.speed);
      const size = between(...spray.size);
      pool.add(
        x + Math.sin(angle) * startRadius,
        height,
        y - Math.cos(angle) * startRadius,
        Math.sin(angle) * speed + vx,
        between(...lift),
        -Math.cos(angle) * speed + vy,
        size,
        size,
        size,
        between(...spray.life),
        pick(spray.colors),
        spray.motion,
        delay,
        spray.spin,
      );
    }
  }

  /** Fragments of one crystal. */
  shatter(power: Power, x: number, y: number, shatter: Shatter): void {
    this.spray(this.fragments[power], x, y, { ...shatter, colors: [POWER_COLOR[power]] });
  }

  /** Flock and dust kicked up low and wide; it hangs, then lies down. */
  puff(x: number, y: number, land: LandLook, puff: DustPuff): void {
    this.spray(this.tufts, x, y, {
      count: puff.count,
      direction: puff.direction,
      speed: [puff.speed * 0.4, puff.speed],
      lift: [10, 46],
      size: [2.6, 6],
      life: [0.5, 1.2],
      colors: [land.ridge, land.mid, land.glow],
      startRadius: puff.startRadius ?? 10,
      height: 5,
      spin: 3,
    });
  }

  /** Steel on steel. */
  strikeSparks(x: number, y: number, { count, speed, direction, fan = 0.5 }: SteelSpray): void {
    this.spray(this.sparks, x, y, {
      count,
      direction,
      fan,
      speed: [speed * 0.35, speed],
      lift: [40, 190],
      size: [4, 7.5],
      life: [0.22, 0.6],
      colors: [BRIGHT_STEEL, '#ffe2c0'],
      motion: 'dart',
      height: 16,
    });
  }
}

const forEachPower = <T>(make: (power: Power) => T): Record<Power, T> =>
  Object.fromEntries(POWERS.map((power) => [power, make(power)])) as Record<Power, T>;
