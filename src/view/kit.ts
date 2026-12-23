// OWNER: Papermaker. The shared language of paper: one light, one way to cut, one way to fold.
// Everything here works in world space and the game's angles (0 up, clockwise).
import { TAU, rng } from '../types.ts';
import type { Camera, GameEvent, Power, Vec, World } from '../types.ts';
import { POWER_COLOR, ROLE, fade, tone } from '../color.ts';
import type { Ground } from '../color.ts';
/** Handed to every painter. World-space unless it says otherwise. */
export interface Frame { c: CanvasRenderingContext2D; w: World; cam: Camera; /** Ground colours blended for where the camera is. */ g: Ground; t: number; dt: number; /** Visible world rectangle. */ view: { x0: number; y0: number; x1: number; y1: number }; calm: boolean; px: number; }
export type Painter = { update(f: Frame, events: readonly GameEvent[]): void };

// ---- light and height ----------------------------------------------------
/** Unit vector toward the one lamp: up and to the left. Shadows fall the other way. */
export const LIGHT = { x: -0.55, y: -0.835 } as const;
/** How far a face h tall slides away from the middle of the screen, per unit of distance. This is all the perspective there is. */
export const LEAN = 0.0013;
/** And how far it stands up the screen, as if the table were tipped a little toward you. */
export const TIP = 0.3;
/** Where the top of something h tall appears when its foot is at x, y. Shifts as the camera moves, so walls show their sides. */
export const lift = (f: Frame, x: number, y: number, h: number): Vec => ({ x: x + (x - f.cam.x) * h * LEAN, y: y + (y - f.cam.y) * h * LEAN - h * TIP });
/** Where its shadow falls on the sheet below. */
export const cast = (x: number, y: number, h: number): Vec => ({ x: x - LIGHT.x * h * 0.62, y: y - LIGHT.y * h * 0.62 });
export const inView = (f: Frame, x: number, y: number, r: number): boolean => x + r > f.view.x0 && x - r < f.view.x1 && y + r > f.view.y0 && y - r < f.view.y1;

// ---- curves --------------------------------------------------------------
export const clamp01 = (v: number): number => v < 0 ? 0 : v > 1 ? 1 : v;
export const smooth = (v: number): number => { const t = clamp01(v); return t * t * (3 - 2 * t); };
/** Overshoot and settle: how paper lands. 0 at 0, about 1 from 1 on. */
export const spring = (t: number): number => t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.exp(-6 * t) * Math.cos(9.5 * t);

// ---- paths ---------------------------------------------------------------
/** Adds an arc in game angles. */
export const arc = (c: CanvasRenderingContext2D, x: number, y: number, r: number, a0: number, a1: number): void => c.arc(x, y, Math.max(0, r), a0 - Math.PI / 2, a1 - Math.PI / 2, a1 < a0);
/** A piece of ring, as a new path. half is half its width in radians. */
export function slab(c: CanvasRenderingContext2D, x: number, y: number, r: number, thick: number, a: number, half: number): void { c.beginPath(); arc(c, x, y, r + thick / 2, a - half, a + half); arc(c, x, y, r - thick / 2, a + half, a - half); c.closePath(); }
/** A closed polygon from flat [x, y, x, y...] points, as a new path. */
export function poly(c: CanvasRenderingContext2D, p: ArrayLike<number>, dx = 0, dy = 0): void { c.beginPath(); for (let i = 0; i < p.length; i += 2) c.lineTo(p[i]! + dx, p[i + 1]! + dy); c.closePath(); }
/** Points for a torn scrap about r across, the same every time for a seed. */
export function torn(r: number, seed: number, points = 14, rough = 0.22): number[] { const random = rng(seed * 7919 + 13); const out: number[] = []; for (let i = 0; i < points; i++) { const a = (i + random() * 0.6) / points * TAU; const d = r * (1 - rough * random()); out.push(Math.sin(a) * d, -Math.cos(a) * d); } return out; }
/** Continues the current path from x0,y0 to x1,y1 along a torn edge. */
export function tear(c: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, seed: number, rough = 5, step = 11): void { const random = rng(seed * 104729 + 7); const d = Math.hypot(x1 - x0, y1 - y0) || 1; const n = Math.max(2, Math.round(d / step)); const nx = -(y1 - y0) / d; const ny = (x1 - x0) / d; for (let i = 0; i <= n; i++) { const t = i / n; const k = i === 0 || i === n ? 0 : (random() - 0.5) * 2 * rough; c.lineTo(x0 + (x1 - x0) * t + nx * k, y0 + (y1 - y0) * t + ny * k); } }

// ---- cut paper: a flat shape with thickness ------------------------------
export interface Cut { x: number; y: number; /** Turn, in game angles. */ a?: number; scale?: number; /** Thickness: how tall the side edge is. */ h?: number; /** Height it floats above the sheet: moves the shadow away. */ z?: number; color: string; /** 0 hides the shadow. */ shadow?: number; /** 0 hides the lit edge. */ rim?: number; alpha?: number; }
const world = (p: ArrayLike<number>, o: Cut): number[] => { const s = o.scale ?? 1; const a = o.a ?? 0; const cs = Math.cos(a) * s; const sn = Math.sin(a) * s; const out = new Array<number>(p.length); for (let i = 0; i < p.length; i += 2) { const x = p[i]!; const y = p[i + 1]!; out[i] = o.x + x * cs - y * sn; out[i + 1] = o.y + x * sn + y * cs; } return out; };
/** Draws a polygon (points clockwise, about 0,0, nose up) as thick cut paper: hard shadow, shaded sides, face, lit rim. */
export function cut(f: Frame, points: ArrayLike<number>, o: Cut): void {
  const { c } = f; const h = o.h ?? 6; const z = o.z ?? 0; const p = world(points, o); const n = p.length;
  if (o.alpha !== undefined) c.globalAlpha = o.alpha;
  if (o.shadow !== 0) { const s = cast(0, 0, h + z); c.fillStyle = fade(f.g.shadow, (o.shadow ?? 0.5)); poly(c, p, s.x, s.y); c.fill(); }
  const top = new Array<number>(n); for (let i = 0; i < n; i += 2) { const q = lift(f, p[i]!, p[i + 1]!, h + z); top[i] = q.x; top[i + 1] = q.y; if (z) { const b = lift(f, p[i]!, p[i + 1]!, z); p[i] = b.x; p[i + 1] = b.y; } }
  for (let i = 0; i < n; i += 2) { // each side is its own facet, turned to or from the lamp
    const j = (i + 2) % n; const ex = p[j]! - p[i]!; const ey = p[j + 1]! - p[i + 1]!; const d = Math.hypot(ex, ey) || 1; const lit = (ey * LIGHT.x - ex * LIGHT.y) / d;
    c.fillStyle = tone(o.color, -0.5 + lit * 0.3); c.beginPath(); c.moveTo(p[i]!, p[i + 1]!); c.lineTo(p[j]!, p[j + 1]!); c.lineTo(top[j]!, top[j + 1]!); c.lineTo(top[i]!, top[i + 1]!); c.closePath(); c.fill();
  }
  c.fillStyle = o.color; poly(c, top); c.fill();
  if (o.rim !== 0) { c.strokeStyle = tone(o.color, o.rim ?? 0.55); c.lineWidth = Math.max(1.1, f.px); c.beginPath(); let on = false; for (let i = 0; i < n; i += 2) { const j = (i + 2) % n; const ex = top[j]! - top[i]!; const ey = top[j + 1]! - top[i + 1]!; if (ey * LIGHT.x - ex * LIGHT.y > 0.15 * Math.hypot(ex, ey)) { if (!on) c.moveTo(top[i]!, top[i + 1]!); c.lineTo(top[j]!, top[j + 1]!); on = true; } else on = false; } c.stroke(); }
  if (o.alpha !== undefined) c.globalAlpha = 1;
}

// ---- folded paper: facets with real corners ------------------------------
/** Corners as [x, y, height] with the nose up, and faces as clockwise lists of corners, back to front. An optional colour index per face. */
export interface Folded { v: readonly (readonly [number, number, number])[]; f: readonly (readonly number[])[]; tint?: readonly number[]; }
export interface FoldPose { x: number; y: number; a?: number; scale?: number; /** Radians: tips the right side down, for banking. */ roll?: number; /** Radians: tips the nose up. */ pitch?: number; z?: number; /** One colour, or several picked by the model's tint list. */ color: string | readonly string[]; shadow?: number; /** Draw creases between facets. */ crease?: boolean; alpha?: number; }
/** Draws a folded model: every facet is shaded by how it faces the lamp, so it glints as it turns. */
export function folded(f: Frame, m: Folded, o: FoldPose): void {
  const { c } = f; const s = o.scale ?? 1; const a = o.a ?? 0; const cs = Math.cos(a); const sn = Math.sin(a); const cr = Math.cos(o.roll ?? 0); const sr = Math.sin(o.roll ?? 0); const cp = Math.cos(o.pitch ?? 0); const sp = Math.sin(o.pitch ?? 0); const z = o.z ?? 0; const n = m.v.length;
  const w = new Float64Array(n * 3); const t = new Float64Array(n * 2);
  for (let i = 0; i < n; i++) { const [x0, y0, h0] = m.v[i]!; const x1 = x0 * cr + h0 * sr; let h = h0 * cr - x0 * sr; const y1 = y0 * cp + h * sp; h = h * cp - y0 * sp; w[i * 3] = o.x + (x1 * cs - y1 * sn) * s; w[i * 3 + 1] = o.y + (x1 * sn + y1 * cs) * s; w[i * 3 + 2] = h * s; const q = lift(f, w[i * 3]!, w[i * 3 + 1]!, z + h * s); t[i * 2] = q.x; t[i * 2 + 1] = q.y; }
  if (o.alpha !== undefined) c.globalAlpha = o.alpha;
  if (o.shadow !== 0) { c.fillStyle = fade(f.g.shadow, o.shadow ?? 0.5); c.beginPath(); for (const q of m.f) { q.forEach((i, k) => { const p = cast(w[i * 3]!, w[i * 3 + 1]!, z + 4 + w[i * 3 + 2]!); if (k) c.lineTo(p.x, p.y); else c.moveTo(p.x, p.y); }); c.closePath(); } c.fill('nonzero'); }
  for (let k = 0; k < m.f.length; k++) {
    const q = m.f[k]!; const i = q[0]! * 3; const j = q[1]! * 3; const l = q[2]! * 3; const ax = w[j]! - w[i]!; const ay = w[j + 1]! - w[i + 1]!; const az = w[j + 2]! - w[i + 2]!; const bx = w[l]! - w[i]!; const by = w[l + 1]! - w[i + 1]!; const bz = w[l + 2]! - w[i + 2]!;
    let nx = ay * bz - az * by; let ny = az * bx - ax * bz; let nz = ax * by - ay * bx; const d = Math.hypot(nx, ny, nz) || 1; if (nz < 0) { nx = -nx; ny = -ny; nz = -nz; } // two-sided paper
    const lit = (nx * LIGHT.x + ny * LIGHT.y) / d; const color = typeof o.color === 'string' ? o.color : o.color[m.tint?.[k] ?? 0]!;
    c.fillStyle = tone(color, lit > 0 ? lit * 0.6 : lit * 0.95); c.beginPath(); for (const e of q) c.lineTo(t[e * 2]!, t[e * 2 + 1]!); c.closePath(); c.fill();
    c.strokeStyle = o.crease === false ? c.fillStyle : tone(color, lit > 0 ? 0.6 : -0.12); c.lineWidth = Math.max(0.7, f.px * 0.8); c.stroke(); // closes hairline gaps and lights the crease
  }
  if (o.alpha !== undefined) c.globalAlpha = 1;
}

// ---- the five powers -----------------------------------------------------
const ring = (n: number, r: (i: number) => number, turn = 0): number[] => Array.from({ length: n * 2 }, (_, k) => { const i = k >> 1; const a = i / n * TAU + turn; return k % 2 ? -Math.cos(a) * r(i) : Math.sin(a) * r(i); });
/** The locked silhouettes, about one unit tall each way, nose up, clockwise. Pass one to cut() with a scale. */
export const POWER_SHAPE: Record<Power, readonly number[]> = {
  slug: [-0.5, -0.92, 0.5, -0.92, 0.72, -0.7, 0.72, 0.7, 0.5, 0.92, -0.5, 0.92, -0.72, 0.7, -0.72, -0.7],
  split: ring(6, (i) => i % 2 ? 0.34 : 1.12),
  drill: [0, -1.25, 0.62, 0.12, 0.24, 0.02, 0.24, 1.05, 0, 0.82, -0.24, 1.05, -0.24, 0.02, -0.62, 0.12],
  bomb: [0, -0.3, ...ring(20, () => 0.95, 0.42).slice(0, 34), -0.387, -0.868].slice(0, 38),
  mend: [0, -1.05, 0.34, -0.78, 0.34, -0.34, 0.78, -0.34, 1.05, 0, 0.78, 0.34, 0.34, 0.34, 0.34, 0.78, 0, 1.05, -0.34, 0.78, -0.34, 0.34, -0.78, 0.34, -1.05, 0, -0.78, -0.34, -0.34, -0.34, -0.34, -0.78],
};
/** Traces a power's silhouette as a new path about 0,0. size is its half-height; the nose points up. */
export function powerPath(c: CanvasRenderingContext2D, power: Power, size: number): void { const p = POWER_SHAPE[power]; c.beginPath(); for (let i = 0; i < p.length; i += 2) c.lineTo(p[i]! * size, p[i + 1]! * size); c.closePath(); }
export interface PowerPose { a?: number; h?: number; z?: number; hot?: boolean; color?: string; shadow?: number; alpha?: number; }
/** A power as a thick little paper piece, with the fold that belongs to it. Hot ones carry a white core. */
export function drawPower(f: Frame, power: Power, x: number, y: number, size: number, o: PowerPose = {}): void {
  const color = o.color ?? POWER_COLOR[power]; const h = o.h ?? size * 0.45; const z = o.z ?? 0; const a = o.a ?? 0; const { c } = f;
  cut(f, POWER_SHAPE[power], { x, y, a, scale: size, h, z, color, ...(o.shadow === undefined ? {} : { shadow: o.shadow }), ...(o.alpha === undefined ? {} : { alpha: o.alpha }) });
  const q = lift(f, x, y, h + z); c.save(); if (o.alpha !== undefined) c.globalAlpha = o.alpha; c.translate(q.x, q.y); c.rotate(a); c.strokeStyle = tone(color, -0.42); c.lineWidth = Math.max(1, size * 0.11); c.beginPath();
  if (power === 'slug') { c.moveTo(-0.34 * size, -0.3 * size); c.lineTo(0.34 * size, -0.3 * size); c.moveTo(-0.34 * size, 0.3 * size); c.lineTo(0.34 * size, 0.3 * size); }
  else if (power === 'split') for (let i = 0; i < 3; i++) { const b = i / 3 * TAU; c.moveTo(0, 0); c.lineTo(Math.sin(b) * size * 0.62, -Math.cos(b) * size * 0.62); }
  else if (power === 'drill') { c.moveTo(0, -0.85 * size); c.lineTo(0, 0.6 * size); }
  else if (power === 'bomb') arc(c, 0, 0, 0.55 * size, 0.7, TAU - 0.7);
  else { c.moveTo(0, -0.62 * size); c.lineTo(0, 0.62 * size); c.moveTo(-0.62 * size, 0); c.lineTo(0.62 * size, 0); }
  c.stroke(); if (o.hot) { c.fillStyle = ROLE.impact; c.beginPath(); c.arc(0, 0, size * 0.26, 0, TAU); c.fill(); } c.restore();
}

// ---- grain ---------------------------------------------------------------
let speckle: HTMLCanvasElement | undefined;
/** Lays paper fibre over a canvas that is being painted once and kept. Do not call every frame. */
export function grain(c: CanvasRenderingContext2D, strength = 1): void {
  if (!speckle) { const n = 256; speckle = document.createElement('canvas'); speckle.width = speckle.height = n; const s = speckle.getContext('2d')!; const d = s.createImageData(n, n); const r = rng(77); for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = r() < 0.5 ? 0 : 255; d.data[i + 3] = r() * 13; } s.putImageData(d, 0, 0); for (let i = 0; i < 90; i++) { s.strokeStyle = i % 2 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.07)'; s.lineWidth = 0.7; const x = r() * n; const y = r() * n; const a = r() * TAU; s.beginPath(); s.moveTo(x, y); s.quadraticCurveTo(x + Math.sin(a) * 7, y + Math.cos(a) * 7, x + Math.sin(a + 0.7) * 15, y + Math.cos(a + 0.7) * 15); s.stroke(); } }
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = strength; c.globalCompositeOperation = 'source-atop'; c.fillStyle = c.createPattern(speckle, 'repeat')!; c.fillRect(0, 0, c.canvas.width, c.canvas.height); c.restore();
}
