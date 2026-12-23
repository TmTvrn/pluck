// OWNER: Maker. How things feel, baked once into one stack of tiling textures.
// Red and green hold the slope, blue the height, alpha how open the surface is to the light.
import * as THREE from 'three';
export type Feel = 'rubber' | 'flock' | 'ribbed' | 'pores' | 'weave' | 'plaster' | 'glaze' | 'hide';
export const FEEL_ID: Record<Feel, number> = {
  rubber: 0,
  flock: 1,
  ribbed: 2,
  pores: 3,
  weave: 4,
  plaster: 5,
  glaze: 6,
  hide: 7,
};
/** One tile covers this many texture units; world size is TILE / scale. */
export const TILE = 24;
const SIZE = 256;
const hash = (x: number, y: number, s: number): number => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const wrap = (a: number, n: number): number => ((a % n) + n) % n;
/** Value noise that repeats every nx, ny cells across the unit square. */
function vn(u: number, v: number, nx: number, ny: number, s: number): number {
  const x = u * nx;
  const y = v * ny;
  const i = Math.floor(x);
  const j = Math.floor(y);
  let f = x - i;
  let g = y - j;
  f = f * f * (3 - 2 * f);
  g = g * g * (3 - 2 * g);
  const a = hash(wrap(i, nx), wrap(j, ny), s);
  const b = hash(wrap(i + 1, nx), wrap(j, ny), s);
  const c = hash(wrap(i, nx), wrap(j + 1, ny), s);
  const d = hash(wrap(i + 1, nx), wrap(j + 1, ny), s);
  return (a + (b - a) * f) * (1 - g) + (c + (d - c) * f) * g;
}
/** Distances to the nearest and second nearest of n by n scattered points, in cells. */
const near = [0, 0];
function cells(u: number, v: number, n: number, s: number, jitter = 1): number[] {
  const x = u * n;
  const y = v * n;
  const i = Math.floor(x);
  const j = Math.floor(y);
  let a = 9;
  let b = 9;
  for (let q = -1; q <= 1; q++)
    for (let p = -1; p <= 1; p++) {
      const ci = wrap(i + p, n);
      const cj = wrap(j + q, n);
      const dx = i + p + 0.5 + (hash(ci, cj, s) - 0.5) * jitter - x;
      const dy = j + q + 0.5 + (hash(ci, cj, s + 7) - 0.5) * jitter - y;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d < a) {
        b = a;
        a = d;
      } else if (d < b) b = d;
    }
  near[0] = a;
  near[1] = b;
  return near;
}
const ss = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const S2 = Math.PI * 2;
const SURFACE: Record<
  Feel,
  { h: (u: number, v: number) => number; /** Relief, in tile widths. */ deep: number }
> = {
  rubber: {
    deep: 0.006,
    h: (u, v) => {
      const c = cells(u, v, 40, 3)[0]!;
      return 0.62 * ss(0.75, 0.15, c) + 0.38 * vn(u, v, 7, 7, 5);
    },
  },
  flock: {
    deep: 0.013,
    h: (u, v) => {
      const w = 0.05 * Math.sin(S2 * (v + 0.3 * Math.sin(S2 * u)));
      const m = ss(0.3, 0.7, vn(u, v, 4, 4, 11));
      const a = vn(u + v + w, v - u, 38, 84, 12);
      const b = vn(u * 2 + v + w, v - u, 70, 62, 13);
      return 0.36 * (a * m + b * (1 - m)) + 0.26 * vn(u, v, 110, 110, 14) + 0.38 * vn(u + w, v, 4, 4, 15);
    },
  },
  ribbed: {
    deep: 0.03,
    h: (u, v) => {
      const q = v * 7 + 0.1 * Math.sin(S2 * u);
      const s = Math.abs(Math.sin(Math.PI * q));
      return 0.93 * (1 - (1 - s) ** 2.4) + 0.07 * vn(u, v, 60, 60, 21);
    },
  },
  pores: {
    deep: 0.034,
    h: (u, v) => {
      const w = 0.012 * (vn(u, v, 12, 12, 33) - 0.5);
      const a = cells(u + w, v, 9, 31, 0.85)[0]!;
      const b = cells(u, v + w, 21, 32)[0]!;
      const r = 0.3 + 0.14 * vn(u, v, 9, 9, 35);
      return 0.7 * ss(r * 0.35, r + 0.06, a) + 0.22 * ss(0.12, 0.4, b) + 0.08 * vn(u, v, 50, 50, 34);
    },
  },
  weave: {
    deep: 0.03,
    h: (u, v) => {
      const n = 8;
      const x = u * n;
      const y = v * n;
      const over = (Math.floor(x) + Math.floor(y)) % 2 === 0;
      const a = Math.sin(Math.PI * (x % 1)) ** 0.55;
      const b = Math.sin(Math.PI * (y % 1)) ** 0.55;
      const strand = over ? Math.abs(Math.sin(Math.PI * x * 5)) : Math.abs(Math.sin(Math.PI * y * 5));
      return Math.max(
        0,
        (over ? a * (0.62 + 0.38 * b) : b * (0.62 + 0.38 * a)) * 0.86 + 0.14 * strand - 0.02,
      );
    },
  },
  plaster: {
    deep: 0.016,
    h: (u, v) => {
      const pit = ss(0.06, 0.2, cells(u, v, 13, 41)[0]!);
      return (
        0.3 * vn(u, v, 6, 5, 42) +
        0.24 * vn(u + 0.03 * Math.sin(S2 * v), v, 5, 34, 43) +
        0.2 * vn(u, v, 40, 40, 44) +
        0.26 * pit
      );
    },
  },
  glaze: { deep: 0.004, h: (u, v) => 0.7 * vn(u, v, 5, 5, 51) + 0.3 * vn(u, v, 11, 11, 52) },
  hide: {
    deep: 0.026,
    h: (u, v) => {
      const w = 0.02 * (vn(u, v, 8, 8, 63) - 0.5);
      const c = cells(u + w, v - w, 11, 61);
      const crack = ss(0.02, 0.26, c[1]! - c[0]!);
      const f = cells(u, v, 34, 62);
      return 0.66 * crack + 0.16 * (1 - Math.min(1, c[0]!)) + 0.18 * ss(0, 0.3, f[1]! - f[0]!);
    },
  },
};
let stack: THREE.DataArrayTexture | undefined;
/** The stack, one layer per feel. Baked on first use. */
export function feels(): THREE.DataArrayTexture {
  if (stack) return stack;
  const N = SIZE;
  const d = new Uint8Array(N * N * 4 * 8);
  const h = new Float32Array(N * N);
  for (const [name, id] of Object.entries(FEEL_ID) as [Feel, number][]) {
    const { h: f, deep } = SURFACE[name];
    let sum = 0;
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) sum += h[j * N + i] = f((i + 0.5) / N, (j + 0.5) / N);
    const mean = sum / (N * N);
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const at = (a: number, b: number): number => h[wrap(j + b, N) * N + wrap(i + a, N)]!;
        const k = (N / 2) * deep;
        const o = (id * N * N + j * N + i) * 4;
        const me = at(0, 0);
        const wide =
          (at(6, 0) + at(-6, 0) + at(0, 6) + at(0, -6) + at(4, 4) + at(-4, 4) + at(4, -4) + at(-4, -4)) / 8;
        d[o] = 127.5 + 127.5 * Math.max(-1, Math.min(1, (at(1, 0) - at(-1, 0)) * k));
        d[o + 1] = 127.5 + 127.5 * Math.max(-1, Math.min(1, (at(0, 1) - at(0, -1)) * k));
        d[o + 2] = 255 * Math.max(0, Math.min(1, 0.5 + me - mean));
        d[o + 3] = 255 * Math.max(0, Math.min(1, 0.7 + (me - wide) * 1.6));
      }
  }
  const t = (stack = new THREE.DataArrayTexture(d, N, N, 8));
  t.format = THREE.RGBAFormat;
  t.type = THREE.UnsignedByteType;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}
