// The colour script. One rule runs through all of it: song is warm, rest is
// cool. Every movement is built on its own harmony, and each night drains
// toward its resting colours as windows are answered.
export interface Palette {
  name: string;
  /** Sheets of land, horizon to meadow. */
  ground: [string, string, string, string, string];
  /** Stone while it sings (lit from within), its shaded face, and at rest. */
  stone: string; shade: string; rest: string;
  tree: string; ink: string;
  /** What this night's shadows are made of: never plain black. */
  shadow: string;
  /** Where the land drifts as the castle settles. */
  sleep: string; depth: number;
}

export const NIGHTS: Palette[] = [
  // Blue hour. Ultramarine against apricot: near-complements, the simplest and strongest pair.
  { name: 'blue hour', ground: ['#141c58', '#1b266c', '#24307e', '#2d3a8c', '#344296'], stone: '#ffd3a3', shade: '#d6917f', rest: '#8c9bd8', tree: '#141b55', ink: '#10143f', shadow: '#0c0f3d', sleep: '#0f1a4c', depth: 0.45 },
  // Deep water. Teal against brass and coral: a split complement, humid and close.
  { name: 'deep water', ground: ['#02232c', '#042f39', '#063c46', '#084852', '#09505a'], stone: '#ffdc94', shade: '#cf9258', rest: '#6fb0ae', tree: '#032830', ink: '#04222b', shadow: '#021c29', sleep: '#062c42', depth: 0.42 },
  // Midnight. Almost one hue, so the two lanterns and the notes have it to themselves.
  { name: 'midnight', ground: ['#0b0f2c', '#121739', '#1a2148', '#232c59', '#2b3667'], stone: '#ffe9cf', shade: '#b295c4', rest: '#6473b4', tree: '#080b22', ink: '#070a1f', shadow: '#050718', sleep: '#0a1030', depth: 0.4 },
  // Wine. Magenta-plum with peach stone: analogous and flushed, a ballroom gone on too long.
  { name: 'wine', ground: ['#300a30', '#410f3e', '#53174c', '#642058', '#702663'], stone: '#ffc6a4', shade: '#d3757c', rest: '#a67bb8', tree: '#28072a', ink: '#210622', shadow: '#1b0424', sleep: '#260c3e', depth: 0.42 },
  // Before dawn. The order of light turns over: for the first time the far hills are brighter than the meadow.
  { name: 'before dawn', ground: ['#ef7d62', '#c4587a', '#823f84', '#4f3585', '#3c2f7c'], stone: '#ffdcae', shade: '#dd9088', rest: '#9c8ed6', tree: '#3a1f63', ink: '#1a1245', shadow: '#1a0f45', sleep: '#2c2470', depth: 0.22 },
];
/** Morning: gold everywhere, and the shadows finally turn the colour the nights were. */
export const DAWN: Palette = { name: 'dawn', ground: ['#ff9468', '#ffad74', '#ffc487', '#ffd9a0', '#ffe9c0'], stone: '#fff6e4', shade: '#f0b594', rest: '#fff6e4', tree: '#2f8a8c', ink: '#5a3350', shadow: '#7a3a63', sleep: '#ffe9c0', depth: 0 };

/** The voices never change, so they can be learned once: low vermilion, middle marigold, high mint, and the castle's own cream. */
export const VOICE = ['#ff5a3a', '#ffb52b', '#86f2d2', '#fff1d0'] as const;
export const VOICE_DARK = ['#a32a35', '#b0691f', '#2f9a90', '#a08a72'] as const;
/** The same voices, deepened enough to be read on a morning page. */
export const VOICE_DAY = ['#ee4b32', '#e08a08', '#1f9a8c', '#7d3f68'] as const;
export const PAPER = '#fff1d0';

type RGB = [number, number, number];
export const rgb = (hex: string): RGB => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB;
const hex = (c: RGB): string => `#${c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`;
const lin = (v: number): number => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const gam = (v: number): number => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.max(0, v) ** (1 / 2.4) - 0.055);
export function oklab(color: string): RGB {
  const [r, g, b] = rgb(color).map(lin) as RGB;
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b); const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b); const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
/** Mixed in OKLab, so a warm fading to a cool passes through colour and not through grey mud. */
export function mix(a: string, b: string, t: number): string {
  if (t <= 0) return a; if (t >= 1) return b;
  const p = oklab(a); const q = oklab(b); return fromLab(p.map((v, i) => v + (q[i]! - v) * t) as RGB);
}
function fromLab([L, A, B]: RGB): string {
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3; const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3; const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return hex([gam(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), gam(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), gam(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)]);
}
/** Light falling on land: turns the hue the short way round and keeps its chroma, so gold on blue makes violet, not mud. */
export function tint(ground: string, light: string, t: number, lift = 0, far = Math.PI): string {
  const p = oklab(ground); const q = oklab(light); const hp = Math.atan2(p[2], p[1]); const cp = Math.hypot(p[1], p[2]); const cq = Math.hypot(q[1], q[2]);
  let d = Math.atan2(q[2], q[1]) - hp; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI;
  if (Math.abs(d) > far) d = 0; // too far round to mean anything: only brighten
  const h = hp + d * t; const c = cp + (Math.max(cp, cq) - cp) * t; const L = p[0] + (q[0] - p[0]) * t * 0.6 + lift; return fromLab([L, c * Math.cos(h), c * Math.sin(h)]);
}
export const distance = (a: string, b: string): number => { const p = oklab(a); const q = oklab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
export const fade = (color: string, alpha: number): string => { const [r, g, b] = rgb(color); return `rgba(${r},${g},${b},${alpha})`; };
/** The same night, settled. */
export const asleep = (p: Palette): Palette => ({ ...p, ground: p.ground.map((g) => mix(g, p.sleep, p.depth)) as Palette['ground'], tree: mix(p.tree, p.sleep, p.depth * 0.6) });
