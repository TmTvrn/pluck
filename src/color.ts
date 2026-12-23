// OWNER: Papermaker. Roles are locked; regions only change the ground.
import type { Power, RegionId } from './types.ts';
export const ROLE = { ship: '#fff6e0', shipAccent: '#3ff0c0', lethal: '#ff3347', warn: '#ffd23f', impact: '#ffffff' } as const;
export const POWER_COLOR: Record<Power, string> = { slug: '#ff8b3d', split: '#ff74b8', drill: '#4aa3ff', bomb: '#a873ff', mend: '#63dd6b' };
export interface Ground { far: string; back: string; mid: string; near: string; paper: string; paperShade: string; paperLit: string; ink: string; shadow: string; }
export const GROUND: Record<RegionId, Ground> = {
  harbor: { far: '#141a33', back: '#1b2342', mid: '#253056', near: '#33406b', paper: '#8d9cc4', paperShade: '#5d6c99', paperLit: '#bcc8e6', ink: '#0c1024', shadow: '#080b1a' },
  twins: { far: '#241427', back: '#321c36', mid: '#432748', near: '#57365c', paper: '#b494b4', paperShade: '#83627f', paperLit: '#dcc2d8', ink: '#170b19', shadow: '#0f0611' },
  belt: { far: '#261a14', back: '#35251c', mid: '#483426', near: '#5e4634', paper: '#bfa083', paperShade: '#8c7058', paperLit: '#e3cbb0', ink: '#18100b', shadow: '#0f0906' },
  loom: { far: '#10211e', back: '#182f2a', mid: '#234039', near: '#33554b', paper: '#8fb3a5', paperShade: '#628477', paperLit: '#bedacd', ink: '#081412', shadow: '#040c0a' },
  center: { far: '#0d0c10', back: '#17151c', mid: '#24212b', near: '#36323f', paper: '#a29bae', paperShade: '#6f697d', paperLit: '#d3cddb', ink: '#070609', shadow: '#030204' },
};
const rgb = (h: string): number[] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const mix = (a: string, b: string, t: number): string => { const p = rgb(a); const q = rgb(b); return `#${p.map((v, i) => Math.round(v + (q[i]! - v) * Math.min(1, Math.max(0, t))).toString(16).padStart(2, '0')).join('')}`; };
export const fade = (h: string, a: number): string => { const [r, g, b] = rgb(h); return `rgba(${r},${g},${b},${a})`; };
