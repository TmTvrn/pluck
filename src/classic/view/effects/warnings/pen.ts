// The hand that draws warnings: lit plastic pieces, and the few figures every warning is made of.
// Warnings part round the top, so you are never hidden by your own warning.
import type * as THREE from 'three';
import type { Vec } from '../../../../math/index.ts';
import { TAU, clamp, pointAt, shortestTurn } from '../../../../math/index.ts';
import { ROLE_COLOR } from '../../../theme/index.ts';
import type { Frame } from '../../stage/index.ts';
import { LAMP_SHAPE, LampPool } from '../pieces/index.ts';

export const WARN = ROLE_COLOR.warn;
export const HEAT = ROLE_COLOR.heat;
/** A lamp that has not come on yet. */
export const DARK = '#3a2412';
const SAFE = ROLE_COLOR.mint;
const SAFE_DARK = '#123a30';

/** Units between arrows in a row. */
export const ARROW_SPACING = 27;
/** The camera distance at which warnings are drawn at their own size. Further back they grow, up to a limit. */
const USUAL_CAMERA_DISTANCE = 1050;
const MOST_ENLARGED = 1.45;

export interface Arrow {
  width: number;
  length: number;
  isLit: boolean;
  /** While lit. */
  color?: string;
  darkColor?: string;
  glow?: number;
  /** Left out when the top is nearer than this. */
  clearance?: number;
}

/** An opening in a ring: its middle, and half its width. */
export interface Gap {
  angle: number;
  halfWidth: number;
}

export class WarningPen {
  readonly arrows: LampPool;
  readonly bars: LampPool;
  /** Sixths of a ring. */
  readonly teeth: LampPool;
  readonly claws: LampPool;
  readonly splinters: LampPool;
  readonly plates: LampPool;
  frame!: Frame;
  /** 1 close by, more when the camera is far back. */
  enlarge = 1;
  private readonly pools: readonly LampPool[];

  constructor(scene: THREE.Object3D) {
    // The order of these is the order they are drawn in.
    this.arrows = new LampPool(scene, LAMP_SHAPE.chevron(), 150);
    this.bars = new LampPool(scene, LAMP_SHAPE.bar(), 260);
    this.teeth = new LampPool(scene, LAMP_SHAPE.tooth(), 48);
    this.claws = new LampPool(scene, LAMP_SHAPE.claw(), 8, true);
    this.splinters = new LampPool(scene, LAMP_SHAPE.splinter(), 8, true);
    this.plates = new LampPool(scene, LAMP_SHAPE.plate(), 90);
    this.pools = [this.arrows, this.bars, this.teeth, this.claws, this.splinters, this.plates];
  }

  begin(frame: Frame): void {
    this.frame = frame;
    this.enlarge = clamp(frame.camera.distance / USUAL_CAMERA_DISTANCE, 1, MOST_ENLARGED);
    for (const pool of this.pools) pool.begin();
  }

  end(): void {
    for (const pool of this.pools) pool.end();
  }

  isInSight(place: Vec, margin: number): boolean {
    const { visible } = this.frame;
    return Math.hypot(place.x - visible.x, place.y - visible.y) < visible.r + margin;
  }

  isClearOfTop(place: Vec, clearance: number): boolean {
    const { top } = this.frame.world;
    return Math.hypot(place.x - top.x, place.y - top.y) > clearance;
  }

  groundAt(place: Vec): number {
    return this.frame.ground(place.x, place.y);
  }

  /** One lamp of a row, pointing the way it is going to happen. */
  arrow(place: Vec, direction: number, arrow: Arrow): void {
    const { width, length, isLit, color = WARN, darkColor = DARK, glow = 0.9, clearance = 40 } = arrow;
    if (!this.isClearOfTop(place, clearance)) return;
    this.arrows.put(
      place.x,
      this.groundAt(place),
      place.y,
      direction,
      width,
      1.1,
      length,
      isLit ? color : darkColor,
      isLit ? glow : 0,
    );
  }

  /** A ring of lamps round a place, lighting in turn: when it closes, that place is struck. */
  strikeZone(centre: Vec, radius: number, progress: number): void {
    const count = Math.max(10, Math.round((radius * TAU) / 34));
    const drawnRadius = radius * (1.12 - 0.12 * easeOut(progress * 2));
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * TAU;
      const place = pointAt(centre, angle, drawnRadius);
      if (!this.isClearOfTop(place, 34)) continue;
      const isLit = i < progress * count;
      this.bars.put(
        place.x,
        this.groundAt(place) + 1,
        place.y,
        angle + Math.PI / 2,
        10.5 * this.enlarge,
        9,
        ((TAU * drawnRadius) / count) * 0.74,
        isLit ? lampColor(progress) : DARK,
        isLit ? 0.95 : 0,
      );
    }
  }

  /** Where a pulse is about to run, and the ways through it: mint arrows, `arrowsFrom` units out, mean go here. */
  pulseRing(centre: Vec, radius: number, progress: number, gaps: readonly Gap[], arrowsFrom: number): void {
    const count = Math.round((radius * TAU) / 24);
    const swell = progress * progress;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * TAU;
      if (gaps.some((gap) => Math.abs(shortestTurn(gap.angle, angle)) < gap.halfWidth)) continue;
      const place = pointAt(centre, angle, radius);
      if (!this.isClearOfTop(place, 32)) continue;
      this.bars.put(
        place.x,
        this.groundAt(place) + 1 + 9 * swell,
        place.y,
        angle + Math.PI / 2,
        9 + 7 * progress,
        8 + 20 * swell,
        25,
        progress > 0.8 ? HEAT : WARN,
        0.25 + 0.8 * progress,
      );
    }
    for (const { angle } of gaps)
      for (let i = 0; i < 4; i++)
        this.arrow(pointAt(centre, angle, arrowsFrom + i * 26), angle, {
          width: 1.05,
          length: 1.05,
          isLit: i < progress * 4.2,
          color: SAFE,
          darkColor: SAFE_DARK,
          clearance: 0,
        });
  }

  /** Four claws closing round a place. `tightness` runs from 0 to 1. */
  brackets(centre: Vec, tightness: number, isHot: boolean): void {
    const radius = (62 - 26 * tightness) * 1.2;
    const ground = this.groundAt(centre);
    for (let i = 0; i < 4; i++) {
      const angle = Math.PI / 4 + (i * Math.PI) / 2;
      const { x, y } = pointAt(centre, angle, radius);
      const color = isHot ? HEAT : WARN;
      this.claws.put(x, ground + 2, y, (i * Math.PI) / 2, 4.6, 5, 4.6, color, isHot ? 1 : 0.7);
    }
  }
}

/** Lit lamps turn red-hot just before it happens. */
export const lampColor = (progress: number): string => (progress > 0.82 ? HEAT : WARN);

export const clamp01 = (value: number): number => clamp(value, 0, 1);

/** Quick at first, then settling. Values outside 0..1 are clamped. */
export const easeOut = (t: number): number => 1 - (1 - clamp01(t)) ** 3;
