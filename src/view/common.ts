// Shared, dependency-free pieces of the view layer: constants, colour tuples,
// tiny draw helpers and the narrow contracts that let view modules cooperate
// without reaching into each other's state. Keep this file small: anything
// only one module needs belongs in that module.
import { CONFIG, PALETTE, TAU } from '../config';
import type { Game, Ring } from '../game';
import type { WarpGrid } from '../grid';
import type { Spark } from '../threats';

export const FONT = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
export const RING_COLORS = [PALETTE.shieldOuter, PALETTE.shieldMiddle, PALETTE.shieldInner];
// Neon tints injected into the warp grid by impulses.
export const GRID_CYAN: [number, number, number] = [102, 227, 255];
export const GRID_ORANGE: [number, number, number] = [255, 165, 70];
export const GRID_MAGENTA: [number, number, number] = [217, 107, 255];
export const GRID_RED: [number, number, number] = [255, 95, 70];
// Shared constant arrays so hot draw loops allocate nothing.
export const SIDES = [-1, 1] as const;
export const NO_DASH: number[] = [];

/** Seeded cosmetic random stream. The simulation keeps its own seeded stream. */
export function mulberry(seed: number): () => number {
  return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/**
 * Read-only presentation clock shared by every view module. Renderer owns the
 * only writable reference and advances it at the start of each update.
 */
export interface ViewClock { readonly time: number; }
/**
 * Widescreen composition. The arena keeps logical x 0..arena.width; on wide
 * viewports the canvas also covers `side` logical units left (x < 0) and right
 * (x > arena.width) of it, for designed side panels. 0 on narrow viewports.
 */
export interface ViewLayout { readonly side: number; }

/** The part of the warp grid other modules may use: radial impulses only. */
export type GridImpulse = Pick<WarpGrid, 'impulse'>;

/**
 * Per-entity overlay slots. EntitiesView calls these at fixed points while it
 * draws, in that entity's local space, so cues attached to an entity layer
 * exactly between it and the next entity. TelegraphsView implements them.
 */
export interface EntityOverlays {
  /**
   * Castle space (origin at the core), inside the ring-energy additive
   * ('lighter') pass, right after ring `ring`'s travelling energy bands.
   * `angle` is the ring's interpolated rotation.
   */
  drawRingOverlay(game: Game, ring: Ring, angle: number, index: number): void;
  /**
   * Core space (origin at the core, inside its jitter/squash transform), after
   * the core body, before the cannon. Only while the castle is live (not
   * during reconstruction). globalAlpha may be left modified.
   */
  drawCoreOverlay(game: Game): void;
  /** Spark-local space (translated and rotated to the spark), after each wrapped copy's silhouette. */
  drawSparkOverlay(spark: Spark, reducedMotion: boolean): void;
  /** Arena space, after each visible wrapped copy of the ship at (x, y). */
  drawShipOverlay(x: number, y: number, game: Game, reducedMotion: boolean): void;
}

const fonts = new Map<number, string>();
/** Interned font strings for the fixed HUD sizes (animated float sizes are built ad hoc). */
export function font(size: number, weight: number): string {
  if (!Number.isInteger(size)) return `${weight} ${size}px ${FONT}`;
  const key = weight * 4096 + size;
  let value = fonts.get(key);
  if (value === undefined) { value = `${weight} ${size}px ${FONT}`; fonts.set(key, value); }
  return value;
}

export function text(c: CanvasRenderingContext2D, value: string, x: number, y: number, color: string = PALETTE.text, size = 16, weight = 400): void {
  c.font = font(size, weight);
  c.fillStyle = color; c.fillText(value, x, y);
}

/** Stroke the current path, optionally over a wide translucent glow pass. */
export function stroke(c: CanvasRenderingContext2D, color: string, width: number = CONFIG.feedback.silhouetteStroke, glow = true): void {
  c.strokeStyle = color;
  if (glow) {
    const alpha = c.globalAlpha;
    c.globalAlpha = alpha * CONFIG.feedback.glowOpacity;
    c.lineWidth = CONFIG.feedback.glowWidth; c.stroke(); c.globalAlpha = alpha;
  }
  c.lineWidth = width; c.stroke();
}

/** Trace a closed warbly contour using harmonic perturbations around a circle. */
export function traceWarble(c: CanvasRenderingContext2D, radius: number, seed: number, time: number, amp: number): void {
  const steps = 20;
  c.beginPath();
  for (let i = 0; i <= steps; i++) {
    const theta = (i / steps) * TAU;
    const r = radius + amp * (Math.sin(theta * 3 + time * 8 + seed) * 0.65 + Math.cos(theta * 5 - time * 11 + seed * 1.7) * 0.35);
    const px = Math.cos(theta) * r; const py = Math.sin(theta) * r;
    if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
  }
  c.closePath();
}
