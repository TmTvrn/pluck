// The shape of the land, as arithmetic. groundAt is the truth everybody stands on;
// relief is what the surface looks like it does, and is felt even where the ground is truly flat.
import { TAU } from '../../math/index.ts';
import type { LandId } from '../../model/index.ts';
import {
  WELL_DISH,
  HOLD_SPECS,
  LAND_SPECS,
  PART_SPECS,
  flatness,
  outerRailRadius,
  distanceOutside,
} from '../../sim/layout/index.ts';
export const LAND_IDS: readonly LandId[] = LAND_SPECS.map((l) => l.id);
const h2 = (x: number, y: number, s: number): number => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** Smooth noise, 0..1. */
export function valueNoise(x: number, y: number, s: number): number {
  const i = Math.floor(x);
  const j = Math.floor(y);
  let f = x - i;
  let g = y - j;
  f = f * f * (3 - 2 * f);
  g = g * g * (3 - 2 * g);
  const a = h2(i, j, s);
  const c = h2(i, j + 1, s);
  return (a + (h2(i + 1, j, s) - a) * f) * (1 - g) + (c + (h2(i + 1, j + 1, s) - c) * f) * g;
}
const cell = { a: 0, b: 0, id: 0 };
function cells(x: number, y: number, s: number): typeof cell {
  const i = Math.floor(x);
  const j = Math.floor(y);
  let a = 9;
  let b = 9;
  for (let q = -1; q <= 1; q++)
    for (let p = -1; p <= 1; p++) {
      const dx = i + p + 0.12 + 0.76 * h2(i + p, j + q, s) - x;
      const dy = j + q + 0.12 + 0.76 * h2(i + p, j + q, s + 9) - y;
      const d = Math.hypot(dx, dy);
      if (d < a) {
        b = a;
        a = d;
        cell.id = h2(i + p, j + q, s + 21);
      } else if (d < b) b = d;
    }
  cell.a = a;
  cell.b = b;
  return cell;
}
export const smoothBetween = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** What the surface does at a point: h is relief about -1..1; pick is a field that crosses 0.5 at the edge of the ridge colour, `crisp` how wide that edge is; vein a second colour, 0..1; ax, ay which way the grain runs. */
export interface Relief {
  h: number;
  pick: number;
  crisp: number;
  vein: number;
  ax: number;
  ay: number;
  /** Extra shadow where one thing lies over another. */ shade: number;
}
export const makeRelief = (): Relief => ({ h: 0, pick: 0, crisp: 0.5, vein: 0, ax: 1, ay: 0, shade: 0 });
type Shape = (x: number, y: number, o: Relief) => void;
/** Wind-combed dunes: a long gentle back and a quick lee. */
const suede: Shape = (x, y, o) => {
  const w = (valueNoise(x / 620, y / 620, 1) - 0.5) * 7 + (valueNoise(x / 260, y / 260, 2) - 0.5) * 1.5;
  const p = (x / 190) * 0.55 + (y / 190) * 0.95 + w;
  const t = p / 6.2832 - Math.floor(p / 6.2832);
  const s = t < 0.72 ? smoothBetween(0, 1, t / 0.72) : 1 - smoothBetween(0, 1, (t - 0.72) / 0.28);
  const big = valueNoise(x / 900 + 7, y / 900, 3);
  o.h = (s * 1.5 - 0.7) * (0.45 + big * 0.7);
  o.pick = smoothBetween(0.5, 1, s) * smoothBetween(0.42, 0.72, big);
  o.crisp = 0.5;
  o.vein = 0;
  o.ax = 1;
  o.ay = 0;
};
/** Folds that wind inward, like the inside of something that listens. ax carries the wander, so the ribs can follow. */
const gill: Shape = (x, y, o) => {
  const r = Math.hypot(x, y);
  const a = Math.atan2(y, x);
  const w = (valueNoise(x / 420, y / 420, 11) - 0.5) * 5;
  const p = r / 74 + a * 2 + w;
  const s = 0.5 + 0.5 * Math.cos(p);
  const rise = smoothBetween(0.42, 0.72, valueNoise(x / 700 + 3, y / 700, 12));
  o.h = (s ** 0.62 * 1.25 - 0.75) * (0.2 + 0.85 * rise);
  const off = Math.abs(((((p + Math.PI) % TAU) + TAU) % TAU) - Math.PI);
  o.pick = 0.5 + (0.5 * smoothBetween(0.36, 0.62, valueNoise(x / 700 + 3, y / 700, 12)) - 0.08 - off) * 1.6;
  o.crisp = 0.05;
  o.vein = smoothBetween(0.55, 0.95, s) * (0.2 + 0.5 * rise);
  o.ax = w;
  o.ay = 0;
};
/** Terraces of foam with round lips, and blisters gathered along them. */
const pith: Shape = (x, y, o) => {
  const n = valueNoise(x / 700, y / 700, 21) * 0.7 + valueNoise(x / 250, y / 250, 22) * 0.3;
  const q = n * 6;
  const k = Math.floor(q);
  const f = q - k;
  const lip = smoothBetween(0, 0.3, f);
  const herd = valueNoise(x / 520 + 4, y / 520, 24);
  let blister = -9;
  const X = x / 210;
  const Y = y / 210;
  const i = Math.floor(X);
  const j = Math.floor(Y);
  if (herd > 0.5)
    for (let b = -1; b <= 1; b++)
      for (let a = -1; a <= 1; a++) {
        const r = 0.12 + 0.34 * h2(i + a, j + b, 25) * smoothBetween(0.5, 0.7, herd);
        if (h2(i + a, j + b, 26) < 0.35) continue;
        const d = Math.hypot(
          i + a + 0.15 + 0.7 * h2(i + a, j + b, 23) - X,
          j + b + 0.15 + 0.7 * h2(i + a, j + b, 27) - Y,
        );
        blister = Math.max(blister, 1 - d / r);
      }
  const dome = Math.sqrt(Math.max(0, blister * (2 - blister)));
  o.h = (k + lip - 3) * 0.42 + (blister > 0 ? dome * 0.75 : 0);
  o.pick = Math.max(0.5 + (q - 4.15) * 0.55, 0.5 + blister * 0.8);
  o.crisp = 0.2;
  o.vein = Math.max(0, 1 - Math.abs(f - 0.05) / 0.2) * 0.8;
  o.shade = blister > -0.5 && blister < 0 ? 0.35 * (1 + blister * 2) : 0;
  o.ax = 1;
  o.ay = 0;
};
/** Lacquered lobes, with a reef of bone in the creases. */
const marrow: Shape = (x, y, o) => {
  const wx = x + (valueNoise(x / 300, y / 300, 31) - 0.5) * 160;
  const wy = y + (valueNoise(x / 300 + 9, y / 300, 32) - 0.5) * 160;
  const c = cells(wx / 330, wy / 330, 33);
  const e = c.b - c.a;
  const lobe = smoothBetween(0, 0.6, Math.sqrt(e * e + 0.016) - 0.126);
  const reef = smoothBetween(0.58, 0.78, valueNoise(x / 760 + 5, y / 760, 34));
  o.pick = 0.5 + (0.17 * reef - 0.03 - e) * 6;
  o.crisp = 0.07;
  const bone = smoothBetween(-0.3, 1.3, o.pick);
  o.h = lobe * 1.15 - 0.75 + bone * 0.8;
  o.vein = smoothBetween(0.5, 1, lobe) * 0.8;
  o.ax = 1;
  o.ay = 0;
};
/** Straps pulled over slate, passing over and under each other. */
const DIRS = [0.35, 1.5, 2.62].map((a) => ({ c: Math.cos(a), s: Math.sin(a) }));
const tendon: Shape = (x, y, o) => {
  o.h = -0.55 + 0.16 * valueNoise(x / 150, y / 150, 41);
  o.pick = 0;
  o.crisp = 0.05;
  o.vein = 0;
  o.ax = 1;
  o.ay = 0;
  let top = -9;
  let field = 0;
  let lip = -1;
  let lipZ = -9;
  for (let i = 0; i < 3; i++) {
    const { c, s } = DIRS[i]!;
    const u = x * c + y * s;
    const v = -x * s + y * c + (valueNoise(u / 520, i * 7.7, 42) - 0.5) * 260;
    const n = Math.floor(v / 620);
    const m = (v / 620 - n - 0.5) * 620;
    const half = 34 + 26 * h2(n, i, 43);
    if (h2(n, i, 44) < 0.42) continue;
    const inside = half - Math.abs(m);
    if (inside < -40) continue;
    field = Math.max(field, Math.min(1.3, 0.5 + inside / 34));
    const over = Math.sin(u / 240 + n * 2.1 + i * 2.1);
    const z = inside > 0 ? 1 + over : inside / 40 - 1.2;
    if (inside <= 0 && inside > -26) {
      const zz = 1 + over;
      if (zz > lipZ) {
        lipZ = zz;
        lip = 1 + inside / 26;
      }
    }
    if (z > top) {
      top = z;
      const body = Math.sqrt(Math.max(0, 1 - Math.min(1, Math.abs(m) / half) ** 4));
      o.h = inside > 0 ? -0.5 + body * (1.15 + over * 0.28) : -0.55;
      o.ax = c;
      o.ay = s;
    }
  }
  o.pick = field;
  if (top > 0 && lipZ > top) o.shade = lip * 0.62;
};
/** Where each freed land pours back into the last one: borders in turns clockwise from up, and whose ground lies after each. They stand the way they really lie, and wind a little toward the middle. */
const POUR: readonly (readonly [number, number])[] = [
  [0, 2],
  [0.32, 4],
  [0.444, 0],
  [0.556, 3],
  [0.68, 1],
];
export const castEdge = { edge: 0 };
/** Whose cast lies at a point, measured from the middle of the last land. How far the seam is goes in castEdge. */
export function castLandAt(x: number, y: number): number {
  const r = Math.hypot(x, y);
  let t =
    Math.atan2(x, -y) / TAU + (1400 - r) / 6500 + 0.012 * Math.sin(r / 150 + 1) + 0.006 * Math.sin(r / 61);
  t -= Math.floor(t);
  let n = 1;
  let e = 1;
  for (const [b, l] of POUR) {
    if (t >= b) n = l;
    const d = Math.abs(t - b);
    e = Math.min(e, d, 1 - d);
  }
  castEdge.edge = e * TAU * r;
  return n;
}
export const CAST_GLSL = /* glsl */ `int castAt(vec2 p,out float edge){float r=length(p);float t=fract(atan(p.x,-p.y)/6.28318+(1400.-r)/6500.+.012*sin(r/150.+1.)+.006*sin(r/61.));int n=1;float e=1.;${POUR.map(([b, l]) => `{float d=abs(t-${b.toFixed(4)});if(t>=${b.toFixed(4)})n=${l};e=min(e,min(d,1.-d));}`).join('')}edge=e*6.28318*r;return n;}`;
const five = [suede, gill, pith, marrow, tendon] as const;
const plaster: Shape = (x, y, o) => {
  five[castLandAt(x, y)]!(x, y, o);
  const k = smoothBetween(15, 110, castEdge.edge);
  o.h *= k;
  o.pick *= Math.min(1, k * 1.4);
  o.vein *= k;
  o.shade *= k;
};
const SHAPES: Record<LandId, Shape> = { suede, gill, pith, marrow, tendon, plaster };
const AMP: Record<LandId, number> = { suede: 58, gill: 20, pith: 24, marrow: 34, tendon: 17, plaster: 38 };

/** Index of the nearest land, and in `edge` how far the seam to the next one is. */
export const near2 = { edge: 0 };
export function nearest(X: number, Y: number): number {
  const x = X + 46 * Math.sin(Y / 290) + 20 * Math.sin(Y / 113);
  const y = Y + 46 * Math.sin(X / 270) + 20 * Math.sin(X / 127);
  let a = 1e9;
  let b = 1e9;
  let n = 0;
  for (let i = 0; i < LAND_SPECS.length; i++) {
    const l = LAND_SPECS[i]!;
    const d = Math.hypot(x - l.x, y - l.y) - l.r;
    if (d < a) {
      b = a;
      a = d;
      n = i;
    } else if (d < b) b = d;
  }
  near2.edge = (b - a) / 2;
  return n;
}
/** Fills `o` and returns the relief in units. Quiet round each Hold and across seams. */
export function reliefAt(x: number, y: number, n: number, edge: number, o: Relief): number {
  const l = LAND_SPECS[n]!;
  o.shade = 0;
  SHAPES[l.id](x - l.x, y - l.y, o);
  let k = smoothBetween(0, 70, edge);
  for (const spec of HOLD_SPECS)
    if (spec.land === l.id) {
      const r = outerRailRadius(spec);
      k *= smoothBetween(r - 20, r + 230, Math.hypot(x - spec.x, y - spec.y));
    }
  o.pick *= Math.min(1, k * 1.4);
  o.vein *= k;
  return o.h * AMP[l.id] * k;
}
const WELLS = PART_SPECS.filter((part) => part.kind === 'well').map((part) => ({
  x: part.x,
  y: part.y,
  r: part.r * WELL_DISH,
}));
export const DISH_DEPTH = 0.72;
/** How deep a dish is, `t` of the way from rim (1) to middle (0), as a share of its radius. */
export const dishDepthAt = (t: number): number => {
  const q = 1 - Math.min(1, t);
  return -DISH_DEPTH * q * q * (1.6 - 0.6 * q);
};
/** Wild height: rises out of the play area in this land's own manner. */
function wild(x: number, y: number, k: number): number {
  const n = nearest(x, y);
  const o = scratch;
  const landId = LAND_IDS[n]!;
  const relief = reliefAt(x, y, n, near2.edge, o);
  const far = Math.max(0, distanceOutside(x, y));
  const rise = smoothBetween(0, 420, far) * 95 + smoothBetween(300, 1300, far) * 190;
  const lump = valueNoise(x / 430, y / 430, 61);
  return k * (relief * WILD[landId] + rise * (0.35 + 1.1 * lump) + 12);
}
const WILD: Record<LandId, number> = {
  suede: 2.1,
  gill: 3.6,
  pith: 3.2,
  marrow: 2.6,
  tendon: 2.8,
  plaster: 2.6,
};
const scratch = makeRelief();
/** The one true ground height. 0 wherever play happens, except in the dish of a well. Pure, so anything may ask. */
export function groundAt(x: number, y: number): number {
  for (const w of WELLS) {
    const dx = x - w.x;
    const dy = y - w.y;
    const d = dx * dx + dy * dy;
    if (d < w.r * w.r) return dishDepthAt(Math.sqrt(d) / w.r) * w.r;
  }
  const k = 1 - flatness(x, y);
  return k <= 0 ? 0 : wild(x, y, k);
}
export { WELLS };
