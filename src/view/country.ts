// OWNER: Papermaker. What is cut and printed in each region. Five places, one hand:
// harbor is scallops and sails, twins mirror, the belt is torn, the loom is slits and stitches, the Crease is one great iris.
import { TAU, rng } from '../types.ts';
import type { Region, RegionId, Vec, World } from '../types.ts';
import { DAWN, GROUND, fade, mix } from '../color.ts';
import { torn } from './kit.ts';
import type { Paints, Sheet } from './sheets.ts';

type C = CanvasRenderingContext2D;
interface Spot extends Vec { r: number; }
/** The knife line each region uses round its wells. */
export function edge(c: C, id: RegionId, x: number, y: number, r: number, seed: number): void {
  c.beginPath(); const say = (a: number, d: number): void => c.lineTo(x + Math.sin(a) * d, y - Math.cos(a) * d);
  if (id === 'harbor') { const n = Math.max(7, Math.round(r / 17)); for (let i = 0; i <= n * 7; i++) { const a = i / (n * 7) * TAU; say(a, r + 11 * Math.abs(Math.sin(a * n / 2)) - 6); } }
  else if (id === 'twins') for (let i = 0; i <= 90; i++) { const a = i / 90 * TAU; say(a, r * (1 + 0.035 * Math.cos(a * 4))); }
  else if (id === 'belt') { const p = torn(r * 1.1, seed, Math.max(9, Math.round(r / 13)), 0.13); for (let i = 0; i < p.length; i += 2) c.lineTo(x + p[i]!, y + p[i + 1]!); }
  else if (id === 'loom') { const n = Math.max(12, Math.round(r / 7)); for (let i = 0; i < n * 2; i++) say(i / (n * 2) * TAU, r + (i % 2 ? 6 : -5)); }
  else for (let i = 0; i < 16; i++) say((i + 0.5) / 16 * TAU, r * (i % 2 ? 1.05 : 1.0));
  c.closePath();
}

/** One ornament, about s across, filled with whatever the context is set to: a hole in near paper, a piece in far paper. */
export function motif(c: C, id: RegionId, x: number, y: number, s: number, seed: number, flip = 1): void {
  const r = rng(seed * 31 + 5); c.save(); c.translate(x, y);
  if (id === 'harbor') {
    if (seed % 3 === 0) { c.beginPath(); c.moveTo(-4, -s * 0.5); c.lineTo(-4, s * 0.12); c.lineTo(-s * 0.36, s * 0.12); c.closePath(); c.fill(); c.beginPath(); c.moveTo(4, -s * 0.34); c.lineTo(s * 0.26, s * 0.12); c.lineTo(4, s * 0.12); c.closePath(); c.fill(); c.beginPath(); c.moveTo(-s * 0.4, s * 0.2); c.lineTo(s * 0.4, s * 0.2); c.quadraticCurveTo(s * 0.2, s * 0.42, 0, s * 0.4); c.quadraticCurveTo(-s * 0.25, s * 0.42, -s * 0.4, s * 0.2); c.fill(); }
    else for (let k = 0; k < 3; k++) { const w = s * (1 - k * 0.2); const y0 = (k - 1) * s * 0.24; const n = 4 - (k > 1 ? 1 : 0); const u = w / n; c.beginPath(); c.moveTo(-w / 2 + k * s * 0.1, y0); for (let i = 0; i < n; i++) c.arc(-w / 2 + k * s * 0.1 + u * (i + 0.5), y0, u / 2, Math.PI, 0); c.quadraticCurveTo(k * s * 0.1, y0 + s * 0.13, -w / 2 + k * s * 0.1, y0); c.fill(); }
  } else if (id === 'twins') { c.scale(flip, 1); c.rotate(-0.25); for (const k of [1, 0.52]) { c.beginPath(); c.arc(0, 0, s * 0.5 * k, -1.9, 1.9); c.arc(-s * 0.2 * k, 0, s * 0.42 * k, 1.75, -1.75, true); c.closePath(); c.fill(); } }
  else if (id === 'belt') { c.rotate(r() * TAU); const n = 2 + Math.floor(r() * 2); for (let k = 0; k < n; k++) { const w = s * (0.9 + r() * 0.7); const h = s * (0.09 + r() * 0.12); const y0 = (k - (n - 1) / 2) * s * 0.34; c.beginPath(); for (let i = 0; i <= 12; i++) { const t = i / 12; c.lineTo((t - 0.5) * w, y0 - h * Math.sin(t * Math.PI) * (0.5 + r() * 0.8)); } for (let i = 11; i > 0; i--) { const t = i / 12; c.lineTo((t - 0.5) * w, y0 + h * Math.sin(t * Math.PI) * (0.5 + r() * 0.8)); } c.closePath(); c.fill(); } }
  else if (id === 'loom') { c.rotate(seed % 2 ? Math.PI / 2 : 0); const n = 7; for (let i = 0; i < n; i++) { const off = (i % 2 ? 1 : -1) * s * 0.06; c.beginPath(); c.roundRect((i - (n - 1) / 2) * s / n - s * 0.025, -s * 0.42 + off, s * 0.05, s * 0.84, s * 0.025); c.fill(); } }
else { c.rotate(Math.atan2(x, -y)); for (const k of [-1, 0, 1]) { const l = s * (k ? 0.62 : 1); const q = k * s * 0.2; const y0 = k ? s * 0.12 : 0; c.beginPath(); c.moveTo(q, y0 - l); c.quadraticCurveTo(q + s * 0.09, y0 - l * 0.1, q, y0 + l * 0.7); c.quadraticCurveTo(q - s * 0.09, y0 - l * 0.1, q, y0 - l); c.fill(); } }
  c.restore();
}
const rose = (c: C, x: number, y: number, r: number): void => { c.beginPath(); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; const d = i % 2 ? r * 0.2 : i % 4 ? r * 0.55 : r; c.lineTo(x + Math.sin(a) * d, y - Math.cos(a) * d); } c.closePath(); };
const SERIF = '"Libre Caslon Text", Georgia, serif';

/** Corners of a region's sheet. Its flaps hinge on the straight edges between them. */
export const SIDES = 14;
export const corner = (r: Region, i: number): Vec => { const a = (i + 0.5) / SIDES * TAU; const d = (r.r + 34) / Math.cos(Math.PI / SIDES); return { x: Math.sin(a) * d, y: -Math.cos(a) * d }; };
/** How far an opened flap lies outside its hinge. */
export const flapLength = (r: Region, i: number): number => r.r * (0.1 + 0.035 * ((i * 5) % 3));

export interface Country { region: Region; sheets: Sheet[]; }
export function makeCountry(region: Region, w: World): Country {
  const { id } = region; const random = rng(id.length * 97 + region.r); const local = (v: Vec): Vec => ({ x: v.x - region.x, y: v.y - region.y });
  const castles = w.castles.filter((k) => region.castles.includes(k.id)).map((k) => ({ ...local(k), r: Math.max(...k.grooves) }));
  const spools: Spot[] = w.grooves.filter((g) => !g.castle && g.id.startsWith(`${id}:`)).map((g) => ({ ...local(g), r: g.r }));
  const taken: Spot[] = [...castles.map((k) => ({ ...k, r: k.r + 150 })), ...spools.map((s) => ({ ...s, r: s.r + 66 })), ...w.scraps.filter((s) => s.region === id).map((s) => ({ ...local(s), r: 40 }))];
  const free = (x: number, y: number, r: number): boolean => Math.hypot(x, y) + r < region.r - 10 && taken.every((t) => Math.hypot(t.x - x, t.y - y) > t.r + r);
  const find = (r: number, near = 0): Vec | undefined => { for (let n = 0; n < 160; n++) { const a = random() * TAU; const d = near + (region.r - near) * Math.sqrt(random()); const x = Math.sin(a) * d; const y = -Math.cos(a) * d; if (free(x, y, r)) { taken.push({ x, y, r }); return { x, y }; } } return undefined; };
  const compass = find(74, 500); const title = find(150, 480) ?? { x: 0, y: region.r * 0.8 };
  // Ornament cut right through the near sheet. The twins' come in mirrored pairs; the Crease's stand in rings, like the fibres of an iris.
  const cuts: { x: number; y: number; s: number; seed: number; flip: number }[] = [];
  if (id === 'center') { for (const [d, n, s] of [[668, 28, 100], [985, 40, 92]] as const) for (let i = 0; i < n; i++) { const a = i / n * TAU; const x = Math.sin(a) * d; const y = -Math.cos(a) * d; if (spools.every((q) => Math.hypot(q.x - x, q.y - y) > q.r + 96)) cuts.push({ x, y, s, seed: i, flip: 1 }); } }
  else for (let n = 0; n < 60 && cuts.length < 26; n++) { const s = 84 + random() * 90; const p = find(s * 0.62); if (!p) continue; const seed = Math.floor(random() * 999); cuts.push({ ...p, s, seed, flip: 1 }); if (id === 'twins' && free(-p.x, p.y, s * 0.6)) { taken.push({ x: -p.x, y: p.y, r: s * 0.6 }); cuts.push({ x: -p.x, y: p.y, s, seed, flip: -1 }); } }
  const marks: { x: number; y: number; a: number }[] = []; for (let i = 0; i < 90; i++) { const a = random() * TAU; const d = region.r * Math.sqrt(random()); const x = Math.sin(a) * d; const y = -Math.cos(a) * d; if (free(x, y, 18)) { marks.push({ x, y, a: random() * TAU }); taken.push({ x, y, r: 26 }); } }
  const near = (q: Vec, r: number, x: number, y: number, reach: number): boolean => Math.abs(q.x - x) < r + reach && Math.abs(q.y - y) < r + reach;
  const paints = (key: 'back' | 'mid' | 'near') => (day: boolean): Paints => { const g = day ? DAWN : GROUND[id]; const face = g[key]; return { face, side: mix(face, g.shadow, day ? 0.4 : 0.6), lit: mix(face, g.paperLit, day ? 0.75 : key === 'near' ? 0.42 : 0.3), shadow: g.shadow, dark: day ? 0.2 : 0.62, print: mix(face, day ? g.ink : g.paper, day ? 0.42 : 0.5), ink: mix(face, g.ink, day ? 0.25 : 0.45) }; };
  /** Wells cut round castles and spools; each deeper sheet's are smaller, so the ground steps down like a quarry. */
  const wells = (c: C, p: number, out: number, spool: number, x: number, y: number, reach: number): void => {
    c.globalCompositeOperation = 'destination-out';
    castles.forEach((k, i) => { const q = { x: k.x * p, y: k.y * p }; if (near(q, k.r + 200, x, y, reach)) { edge(c, id, q.x, q.y, k.r + out, i + 3); c.fill(); } });
    spools.forEach((k, i) => { const q = { x: k.x * p, y: k.y * p }; if (near(q, k.r + 90, x, y, reach)) { edge(c, id, q.x, q.y, k.r + spool, i + 20); c.fill(); } });
  };
  const top: Sheet = {
    key: `${id}a`, p: 1, x: region.x, y: region.y, reach: region.r * 1.09, fine: 1, fall: 20, thick: 3.2, paints: paints('near'),
    mask(c, x, y, reach) {
      c.beginPath(); for (let i = 0; i < SIDES; i++) { const a = corner(region, i); const b = corner(region, i + 1); if (id === 'belt') { const n = 16; for (let k = 0; k < n; k++) { const h = rng(i * 100 + k)(); const t = k / n; const m = 1 + (k ? (h - 0.6) * 0.035 : 0); c.lineTo((a.x + (b.x - a.x) * t) * m, (a.y + (b.y - a.y) * t) * m); } } else c.lineTo(a.x, a.y); } c.closePath(); c.fill();
      wells(c, 1, 112, 44, x, y, reach);
      for (const k of cuts) if (near(k, k.s, x, y, reach)) motif(c, id, k.x, k.y, k.s, k.seed, k.flip);
    },
    print(c, p, x, y, reach) {
      c.strokeStyle = p.print; c.fillStyle = p.print;
      // Contours echo each well outward and fade.
      castles.forEach((k, i) => { if (near(k, k.r + 260, x, y, reach)) for (let n = 0; n < 4; n++) { c.globalAlpha = 0.5 - n * 0.11; c.lineWidth = n ? 1.1 : 1.8; edge(c, id, k.x, k.y, k.r + 126 + n * n * 5 + n * 13, i + 3); c.stroke(); } });
      spools.forEach((k, i) => { if (near(k, k.r + 90, x, y, reach)) for (let n = 0; n < 2; n++) { c.globalAlpha = 0.42 - n * 0.18; c.lineWidth = 1.1; edge(c, id, k.x, k.y, k.r + 56 + n * 13, i + 20); c.stroke(); } });
      // Dotted routes to the neighbours.
      c.lineWidth = 3.4; c.setLineDash([0.1, 13]); c.globalAlpha = 0.6; for (const o of w.regions) if (o !== region) { const d = Math.hypot(o.x - region.x, o.y - region.y); if (d > 3300) continue; const ux = (o.x - region.x) / d; const uy = (o.y - region.y) / d; c.beginPath(); c.moveTo(ux * 420, uy * 420); c.quadraticCurveTo(ux * 740 - uy * 70, uy * 740 + ux * 70, ux * region.r * 1.2, uy * region.r * 1.2); c.stroke(); } c.setLineDash([]);
      // A rim of degrees, as on any chart, with references you could have used once.
      c.globalAlpha = 0.45; c.lineWidth = 1.4; for (let i = 0; i < SIDES; i++) { const a = corner(region, i); const b = corner(region, i + 1); c.beginPath(); c.moveTo(a.x * 0.972, a.y * 0.972); c.lineTo(b.x * 0.972, b.y * 0.972); for (let n = 1; n < 24; n++) { const t = n / 24; const l = n % 4 ? 0.982 : 0.99; const px = a.x + (b.x - a.x) * t; const py = a.y + (b.y - a.y) * t; c.moveTo(px * 0.972, py * 0.972); c.lineTo(px * l, py * l); } c.stroke(); const mx = (a.x + b.x) / 2 * 0.945; const my = (a.y + b.y) / 2 * 0.945; if (near({ x: mx, y: my }, 30, x, y, reach)) { c.font = `italic 19px ${SERIF}`; c.textAlign = 'center'; c.fillText('ABCDEFGHKLMNPQ'[i]!, mx, my + 6); } }
      if (compass && near(compass, 90, x, y, reach)) { c.globalAlpha = 0.7; c.lineWidth = 1.5; c.beginPath(); c.arc(compass.x, compass.y, 62, 0, TAU); c.moveTo(compass.x + 55, compass.y); c.arc(compass.x, compass.y, 55, 0, TAU); c.stroke(); rose(c, compass.x, compass.y, 70); c.fillStyle = p.ink; c.fill(); c.stroke(); rose(c, compass.x, compass.y, 30); c.fillStyle = p.print; c.fill(); }
      // The name, half rubbed out by whoever folded it.
      if (near(title, 260, x, y, reach)) { c.save(); c.translate(title.x, title.y); c.rotate(-0.06); c.globalAlpha = 0.62; c.fillStyle = p.print; c.font = `34px ${SERIF}`; c.textAlign = 'center'; c.letterSpacing = '9px'; c.fillText(region.name, 0, 0); c.letterSpacing = '0px'; c.lineWidth = 1.2; c.strokeStyle = p.print; c.beginPath(); c.moveTo(-120, 17); c.lineTo(120, 17); c.moveTo(-96, 22); c.lineTo(96, 22); c.stroke(); c.strokeStyle = p.face; const q = rng(region.r); for (let i = 0; i < 7; i++) { c.globalAlpha = 0.5; c.lineWidth = 7 + q() * 9; c.beginPath(); const sx = 10 + q() * 120; const sy = -26 + q() * 30; c.moveTo(sx, sy); c.lineTo(sx + 60 + q() * 50, sy - 10 + q() * 20); c.stroke(); } c.restore(); }
      // Small print, different in every country.
      c.strokeStyle = p.print; c.fillStyle = p.print; c.lineWidth = 1.6; c.globalAlpha = 0.5;
      for (const m of marks) { if (!near(m, 20, x, y, reach)) continue; c.beginPath(); if (id === 'harbor') { for (const k of [-9, 3]) { c.moveTo(m.x - 12, m.y + k); c.quadraticCurveTo(m.x - 6, m.y + k - 7, m.x, m.y + k); c.quadraticCurveTo(m.x + 6, m.y + k - 7, m.x + 12, m.y + k); } } else if (id === 'twins') { c.arc(m.x - 7, m.y, 3.5, 0, TAU); c.moveTo(m.x + 10.5, m.y); c.arc(m.x + 7, m.y, 3.5, 0, TAU); } else if (id === 'belt') { c.moveTo(m.x - 9, m.y + 6); c.lineTo(m.x, m.y - 8); c.lineTo(m.x + 9, m.y + 6); c.moveTo(m.x, m.y - 8); c.lineTo(m.x + 2, m.y + 6); } else if (id === 'loom') { for (let k = -1; k < 2; k++) { c.moveTo(m.x + k * 13 - 4, m.y - 4); c.lineTo(m.x + k * 13 + 4, m.y + 4); c.moveTo(m.x + k * 13 + 4, m.y - 4); c.lineTo(m.x + k * 13 - 4, m.y + 4); } } else { const d = Math.hypot(m.x, m.y) || 1; c.moveTo(m.x, m.y); c.lineTo(m.x + m.x / d * 26, m.y + m.y / d * 26); } c.stroke(); }
      // Fold lines: this country has been shut before.
      c.lineWidth = 1.3; for (let i = 0; i < SIDES; i += 2) { const a = corner(region, i); c.globalAlpha = 0.5; c.strokeStyle = p.ink; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(a.x * 0.3, a.y * 0.3); c.stroke(); c.globalAlpha = 0.3; c.strokeStyle = p.lit; c.beginPath(); c.moveTo(a.x + 1.5, a.y + 1.5); c.lineTo(a.x * 0.3 + 1.5, a.y * 0.3 + 1.5); c.stroke(); }
      c.globalAlpha = 1;
    },
  };
  const under = (key: string, p: number, tone: 'back' | 'mid', size: number, out: number, spool: number, fall: number): Sheet => ({
    key: id + key, p, x: region.x, y: region.y, reach: region.r * size + 20, fine: p * 0.95, fall, thick: 2.6, paints: paints(tone),
    mask(c, x, y, reach) { edge(c, id === 'belt' ? 'belt' : 'twins', 0, 0, region.r * size / 1.06, 9); c.fill(); wells(c, p, out, spool, x, y, reach); },
    print(c, q, x, y, reach) { c.strokeStyle = q.print; c.globalAlpha = 0.3; c.lineWidth = 1.2; castles.forEach((k, i) => { const v = { x: k.x * p, y: k.y * p }; if (near(v, k.r + 160, x, y, reach)) { edge(c, id, v.x, v.y, k.r + out + 14, i + 3); c.stroke(); } }); c.globalAlpha = 1; },
  });
  return { region, sheets: [under('c', 0.7, 'back', 0.72, -46, -30, 26), under('b', 0.85, 'mid', 0.9, 34, 12, 24), top] };
}

/** Beyond the maps: two far sheets with no colour of their own, so any country's air can shine through them. */
export function makeDeep(w: World): { sheets: Sheet[]; watchers: (Vec & { s: number; region: RegionId; seed: number })[] } {
  const place = (x: number, y: number, p: number): RegionId => { let best: RegionId = 'harbor'; let d = 1e9; for (const r of w.regions) { const q = Math.hypot(r.x * p - x, r.y * p - y); if (q < d) { d = q; best = r.id; } } return best; };
  const pale = (k: number) => (day: boolean): Paints => ({ face: fade(day ? '#ffffff' : '#9db4ff', (day ? 0.3 : 0.06) * k), side: fade('#0a0512', day ? 0.1 : 0.3), lit: fade(day ? '#ffffff' : '#b9c8ff', (day ? 0.4 : 0.12) * k), shadow: day ? '#a85a3c' : '#05030c', dark: day ? 0.18 : 0.5, print: fade('#ffffff', 0.12), ink: fade('#000000', 0.12) });
  const cells = (gap: number, x: number, y: number, reach: number, say: (i: number, j: number, r: () => number) => void): void => { for (let j = Math.floor((y - reach) / gap) - 1; j <= (y + reach) / gap + 1; j++) for (let i = Math.floor((x - reach) / gap) - 1; i <= (x + reach) / gap + 1; i++) say(i, j, rng(i * 7331 + j * 1913 + 11)); };
  const stars: Sheet = { key: 'stars', p: 0.2, x: 0, y: 0, reach: 1e9, fine: 0.72, fall: 3, thick: 1, glass: true, paints: (day) => ({ ...pale(1)(day), face: fade('#ffffff', day ? 0.5 : 0.16), lit: fade('#ffffff', day ? 0.3 : 0.12) }), mask(c, x, y, reach) {
    cells(300, x, y, reach, (i, j, r) => { const n = 4 + Math.floor(r() * 3); let px = (i + 0.2 + r() * 0.3) * 300; let py = (j + 0.2 + r() * 0.6) * 300; c.lineWidth = 0.9; c.beginPath(); c.moveTo(px, py); const pts: Vec[] = [{ x: px, y: py }]; for (let k = 1; k < n; k++) { px += 28 + r() * 44; py += (r() - 0.5) * 90; pts.push({ x: px, y: py }); c.lineTo(px, py); } if (r() < 0.6) c.stroke(); for (const p of pts) { rose(c, p.x, p.y, 4 + r() * 5); c.fill(); } for (let k = 0; k < 7; k++) { c.beginPath(); c.arc((i + r()) * 300, (j + r()) * 300, 0.8 + r() * 1.4, 0, TAU); c.fill(); } });
  } };
  const clouds: Sheet = { key: 'clouds', p: 0.45, x: 0, y: 0, reach: 1e9, fine: 0.66, fall: 24, thick: 2.4, glass: true, paints: pale(1), mask(c, x, y, reach) {
    cells(330, x, y, reach, (i, j, r) => { if (r() < 0.42) return; const px = (i + r()) * 330; const py = (j + r()) * 330; const id = place(px, py, 0.45); const s = 200 + r() * 150; const seed = Math.floor(r() * 99); const m = w.regions.find((q) => q.id === id)!; if (id === 'center') { c.save(); c.translate(m.x * 0.45, m.y * 0.45); motif(c, id, px - m.x * 0.45, py - m.y * 0.45, s, seed); c.restore(); } else motif(c, id, px, py, s, seed, px < m.x * 0.45 ? 1 : -1); });
  } };
  const watchers: ReturnType<typeof makeDeep>['watchers'] = []; const r = rng(404); for (let i = 0; i < 40; i++) { const x = (r() - 0.5) * 1500; const y = (r() - 0.5) * 1700; watchers.push({ x, y, s: 11 + r() * 15, region: place(x, y, 0.2), seed: i }); }
  return { sheets: [stars, clouds], watchers };
}
