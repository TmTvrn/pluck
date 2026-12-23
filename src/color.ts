// OWNER: Papermaker. Roles are locked; regions only change the ground.
import type { Power, RegionId } from './types.ts';
// Chosen in OKLab so that every pair stays apart in lightness as well as hue, also for the three common kinds of colour blindness (test/color.test.ts).
export const ROLE = { ship: '#fdf6e6', shipAccent: '#6ff0c4', lethal: '#fb1e3f', warn: '#ffdb3a', impact: '#ffffff' } as const;
export const POWER_COLOR: Record<Power, string> = { slug: '#ff8a0a', split: '#f994c8', drill: '#2f9cf2', bomb: '#9a55e8', mend: '#4bcf70' };
export interface Ground { far: string; back: string; mid: string; near: string; paper: string; paperShade: string; paperLit: string; ink: string; shadow: string; }

export type Lab = [number, number, number];
const clamp01 = (v: number): number => v < 0 ? 0 : v > 1 ? 1 : v;
export const rgb = (h: string): Lab => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const hex = (c: Lab): string => `#${c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`;
export const linear = (v: number): number => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
export const gamma = (v: number): number => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.max(0, v) ** (1 / 2.4) - 0.055);
const labs = new Map<string, Lab>();
export function oklab(color: string): Lab {
  const hit = labs.get(color); if (hit) return hit;
  const [r, g, b] = rgb(color).map(linear) as Lab;
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b); const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b); const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const out: Lab = [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
  if (labs.size > 4000) labs.clear(); labs.set(color, out); return out;
}
export function fromLab([L, A, B]: Lab): string {
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3; const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3; const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return hex([gamma(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), gamma(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), gamma(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)]);
}
const mixed = new Map<string, string>();
/** Mixed in OKLab, so a warm fading to a cool passes through colour and not through grey mud. Cached: painters may call it freely. */
export function mix(a: string, b: string, t: number): string {
  const n = Math.round(clamp01(t) * 200); if (n === 0 || a === b) return a; if (n === 200) return b;
  const key = a + b + n; const hit = mixed.get(key); if (hit) return hit;
  const p = oklab(a); const q = oklab(b); const k = n / 200; const out = fromLab([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k]);
  if (mixed.size > 6000) mixed.clear(); mixed.set(key, out); return out;
}
/** The same paper turned toward the light (+1) or away from it (-1). Shade goes cooler and lit goes warmer, as in real light; only the palest paper shades to a warm cream, never to grey. Cached. */
export function tone(color: string, shade: number): string {
  const n = Math.round(Math.min(1, Math.max(-1, shade)) * 24); if (!n) return color;
  const key = `${color}~${n}`; const hit = mixed.get(key); if (hit) return hit;
  const [L, A, B] = oklab(color); const k = n / 24; const out = k > 0 ? fromLab([L + (1 - L) * k * 0.6, A * (1 - k * 0.35), B * (1 - k * 0.35) + 0.012 * k]) : fromLab([L * (1 + k * 0.62), A * (1 + k * 0.25) - (L > 0.75 ? k * 0.03 * (L - 0.75) * 4 : 0), B * (1 + k * 0.25) + 0.022 * k * Math.min(1, (1 - L) * 2.4) - (L > 0.75 ? k * 0.09 * (L - 0.75) * 4 : 0)]);
  mixed.set(key, out); return out;
}
const faded = new Map<string, string>();
export const fade = (h: string, a: number): string => { const n = Math.round(clamp01(a) * 100); const key = h + n; let out = faded.get(key); if (!out) { const [r, g, b] = rgb(h); out = `rgba(${r},${g},${b},${n / 100})`; if (faded.size > 6000) faded.clear(); faded.set(key, out); } return out; };
/** Distance between two colours as seen: 0.02 is barely different, 0.1 is plainly another colour. */
export const distance = (a: string, b: string): number => { const p = oklab(a); const q = oklab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };

// ---- places --------------------------------------------------------------
/** Lightness 0..1, chroma (0 grey, 0.05 quiet, 0.2 vivid), hue in degrees. */
const lch = (l: number, c: number, h: number): string => fromLab([l, c * Math.cos(h * Math.PI / 180), c * Math.sin(h * Math.PI / 180)]);
/** One value ladder for every region, so greyscale always reads the same way: depth 0.17 to 0.36, walls about 0.55, actors above 0.6, ship 0.97.
 *  Regions only choose the hues: where the deep sits, where the near sheet sits, and what the lamp does to whatever stands up into it.
 *  Everywhere the far is cool and the near is warm: that is the one lamp, and it is what makes paper look deep. */
const place = (deep: number, near: number, lamp: number, c: number, lift = 0): Ground => {
  const h = (t: number): number => deep + (((near - deep + 540) % 360) - 180) * t;
  return { far: lch(0.175 + lift * 0.5, c * 0.86, h(0)), back: lch(0.225 + lift * 0.7, c, h(0.3)), mid: lch(0.285 + lift, c * 1.06, h(0.65)), near: lch(0.352 + lift, c, h(1)), paper: lch(0.61, 0.046, lamp), paperShade: lch(0.43, c * 0.5, h(1)), paperLit: lch(0.88, 0.05, lamp), ink: lch(0.135, c * 0.55, h(0)), shadow: lch(0.085, c * 0.4, h(0)) };
};
export const GROUND: Record<RegionId, Ground> = {
  harbor: place(284, 250, 62, 0.08), // blue hour: ultramarine water and bone-white harbor walls
  twins: place(306, 354, 40, 0.078), // dusk: violet falling into plum, lit by peach
  belt: place(48, 68, 72, 0.054), // late afternoon: umber in shadow, ochre dust, straw light
  loom: place(222, 160, 104, 0.05), // before rain: teal dark under moss, with lichen on the walls
  center: { ...place(295, 312, 85, 0.02, -0.035), paper: lch(0.61, 0.028, 58), paperShade: lch(0.42, 0.022, 40), paperLit: lch(0.9, 0.05, 78) }, // midnight: ash and bone, and one warm lamp
};
/** Morning, once the last Eye has shut. The ladder turns over: the deep is now the brightest thing. */
export const DAWN: Ground = { far: '#ffe9bd', back: '#fcd79a', mid: '#f3bf7c', near: '#e6a768', paper: '#fff3dc', paperShade: '#d79a72', paperLit: '#fffaf0', ink: '#5b3040', shadow: '#7a3f4a' };
const parts = Object.keys(DAWN) as (keyof Ground)[];
/** Turns a blended ground toward morning, in place. */
export function dawn(g: Ground, t: number): Ground { if (t > 0) for (const k of parts) g[k] = mix(g[k], DAWN[k], t); return g; }
