// OWNER: Cartographer. The map itself, drawn small: folds, countries, Eyes open or shut, scraps found, and one torn corner.
import { GROUND, ROLE, mix, tone } from './color.ts';
import { LANDS, SPOOLS } from './sim/places.ts';
import { TAU } from './types.ts';
import type { Region, RegionId, World } from './types.ts';

const BOX = { x: -3080, y: -3820, w: 6420, h: 7020 }; const PAPER = ROLE.ship; const INK = '#1d2140';
export const SHEET_RATIO = BOX.w / BOX.h;
/** Where each name is written: beside its country, clear of its neighbors. */
const LABEL: Record<RegionId, [number, number]> = { harbor: [-1890, 520], twins: [-1800, -3010], belt: [2080, -2880], loom: [-1560, 2040], center: [1760, -3560] };
const COLS = 4; const ROWS = 3;
/** The corner the ship was folded from, as a torn line across the bottom right. Shares of the sheet. */
const TEAR = [[1, 0.8], [0.965, 0.815], [0.95, 0.84], [0.915, 0.85], [0.9, 0.885], [0.868, 0.9], [0.86, 0.935], [0.825, 0.955], [0.82, 1]] as const;
export function sheetPath(c: CanvasRenderingContext2D, W: number, H: number): void { c.beginPath(); c.moveTo(0, 0); c.lineTo(W, 0); for (const [x, y] of TEAR) c.lineTo(x * W, y * H); c.lineTo(0, H); c.closePath(); }

/** `beyond` 0..1 lifts the next sheet into view behind the torn corner, for the ending. */
export function drawSheet(canvas: HTMLCanvasElement, w: World, t: number, beyond = 0): void {
  const c = canvas.getContext('2d'); if (!c) return; const W = canvas.width; const H = canvas.height; const k = W / BOX.w; const px = W / 560; const X = (x: number): number => (x - BOX.x) * k; const Y = (y: number): number => (y - BOX.y) * k;
  c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H); c.lineCap = c.lineJoin = 'round';
  if (beyond > 0) next(c, W, H, beyond, px);
  c.save(); c.translate(5 * px, 7 * px); sheetPath(c, W - 6 * px, H - 8 * px); c.fillStyle = 'rgba(8,8,24,.45)'; c.fill(); c.restore();
  c.save(); sheetPath(c, W - 6 * px, H - 8 * px); c.fillStyle = PAPER; c.fill(); c.clip();
  // Folds: each panel leans to or from the lamp, which is all the shading a map needs.
  for (let i = 0; i < COLS; i++) for (let j = 0; j < ROWS; j++) if ((i + j) % 2) { c.fillStyle = 'rgba(60,50,70,.07)'; c.fillRect(i * W / COLS, j * H / ROWS, W / COLS, H / ROWS); }
  for (const r of w.regions) country(c, w, r, X(r.x), Y(r.y), r.r * k, px);
  c.strokeStyle = 'rgba(60,50,70,.22)'; c.lineWidth = px; c.beginPath(); for (let i = 1; i < COLS; i++) { c.moveTo(i * W / COLS, 0); c.lineTo(i * W / COLS, H); } for (let j = 1; j < ROWS; j++) { c.moveTo(0, j * H / ROWS); c.lineTo(W, j * H / ROWS); } c.stroke();
  for (const q of w.castles) { const r = w.regions.find((p) => p.id === q.region)!; if (r.open > 0.5) eye(c, X(q.x), Y(q.y), (q.id === 'great' ? 26 : 19) * px, q.shutAt !== undefined, px); }
  for (const s of w.scraps) if (s.got) { c.save(); c.translate(X(s.x), Y(s.y)); c.rotate(0.4); c.fillStyle = INK; c.fillRect(-4.5 * px, -4.5 * px, 9 * px, 9 * px); c.fillStyle = ROLE.shipAccent; c.fillRect(-3 * px, -3 * px, 6 * px, 6 * px); c.restore(); }
  c.restore();
  if (w.phase !== 'ending') { // you are here
    const s = w.ship; const pulse = 1 + 0.12 * Math.sin(t * 4); c.save(); c.translate(X(s.x), Y(s.y)); c.strokeStyle = INK; c.lineWidth = 1.6 * px; c.beginPath(); c.arc(0, 0, 13 * px * pulse, 0, TAU); c.stroke(); c.rotate(s.face); c.scale(px, px); dart(c); c.fillStyle = ROLE.shipAccent; c.fill(); c.lineWidth = 1.8; c.stroke(); c.restore();
  }
}
const dart = (c: CanvasRenderingContext2D): void => { c.beginPath(); c.moveTo(0, -9); c.lineTo(6.5, 7); c.lineTo(0, 3.5); c.lineTo(-6.5, 7); c.closePath(); };
function country(c: CanvasRenderingContext2D, w: World, r: Region, x: number, y: number, R: number, px: number): void {
  const g = GROUND[r.id]; const land = mix(PAPER, tone(g.near, 0.35), 0.46); const open = r.open;
  if (open < 1) { // folded shut: a pleat you can see but not read
    c.save(); c.globalAlpha = 1 - open; c.beginPath(); c.arc(x, y, R * 0.8, 0, TAU); c.clip(); const n = 11; for (let i = 0; i < n; i++) { const a = -R + i * 2 * R / n; c.fillStyle = i % 2 ? mix(PAPER, g.near, 0.34) : mix(PAPER, g.near, 0.17); c.beginPath(); c.moveTo(x + a, y - R); c.lineTo(x + a + 2 * R / n, y - R); c.lineTo(x + a + 2 * R / n - R * 0.16, y + R); c.lineTo(x + a - R * 0.16, y + R); c.fill(); } c.restore();
  }
  if (open <= 0) return;
  c.save(); c.globalAlpha = open; c.fillStyle = land; c.beginPath(); c.arc(x, y, R * (0.8 + 0.2 * open), 0, TAU); c.fill(); c.strokeStyle = mix(land, INK, 0.28); c.lineWidth = px; c.stroke();
  const at = (v: number, o: number, m: number): number => m + (v - o) * R / r.r; c.strokeStyle = mix(land, INK, 0.45); c.lineWidth = 1.1 * px;
  for (const s of SPOOLS) if (s.region === r.id) { c.beginPath(); c.arc(at(s.x, r.x, x), at(s.y, r.y, y), s.r * R / r.r, 0, TAU); c.stroke(); }
  for (const q of w.castles) if (q.region === r.id) { c.beginPath(); c.arc(at(q.x, r.x, x), at(q.y, r.y, y), q.grooves[q.grooves.length - 1]! * R / r.r, 0, TAU); c.stroke(); }
  const dpr = Math.min(2, globalThis.devicePixelRatio || 1); const size = Math.max(17 * px, 15 * dpr); const small = Math.max(14 * px, 14 * dpr); const [lx, ly] = LABEL[r.id]; const got = w.scraps.filter((s) => s.region === r.id && s.got).length; const all = w.scraps.filter((s) => s.region === r.id).length; const tx = (lx - BOX.x) * R / r.r; const ty = (ly - BOX.y) * R / r.r;
  c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `italic ${size}px "Libre Caslon Text", serif`; c.fillText(LANDS.find((l) => l.id === r.id)!.name, tx, ty); c.font = `${small}px "Libre Caslon Text", serif`; c.globalAlpha = open * 0.85; c.fillText(`${got} of ${all} scraps`, tx, ty + size * 1.12); c.restore();
}
function eye(c: CanvasRenderingContext2D, x: number, y: number, r: number, shut: boolean, px: number): void {
  c.save(); c.translate(x, y); c.strokeStyle = INK; c.lineWidth = 2 * px; c.beginPath(); c.moveTo(-r, 0);
  if (shut) { c.quadraticCurveTo(0, r * 0.95, r, 0); for (const i of [-1, 0, 1]) { c.moveTo(i * r * 0.5, r * (0.47 - Math.abs(i) * 0.1)); c.lineTo(i * r * 0.62, r * (0.8 - Math.abs(i) * 0.12)); } c.stroke(); }
  else { c.quadraticCurveTo(0, -r * 1.25, r, 0); c.quadraticCurveTo(0, r * 1.25, -r, 0); c.fillStyle = '#ffffff'; c.fill(); c.stroke(); c.fillStyle = INK; c.beginPath(); c.arc(0, 0, r * 0.36, 0, TAU); c.fill(); }
  c.restore();
}
/** The next sheet: another map, another hand, and somebody small already on their way across the gap. */
function next(c: CanvasRenderingContext2D, W: number, H: number, k: number, px: number): void {
  const e = 1 - (1 - k) ** 3; c.save(); c.translate((1 - e) * W * 0.16, (1 - e) * H * 0.16); c.fillStyle = '#7fb9a6'; c.fillRect(W * 0.7, H * 0.72, W * 0.3, H * 0.28); c.fillStyle = '#8fc7b3'; c.beginPath(); c.moveTo(W * 0.86, H * 0.72); c.lineTo(W, H * 0.72); c.lineTo(W, H); c.lineTo(W * 0.9, H); c.fill();
  c.strokeStyle = '#22483f'; c.lineWidth = 1.4 * px; for (const [x, y, r] of [[0.965, 0.9, 0.022], [0.915, 0.955, 0.03], [0.985, 0.985, 0.035]] as const) { c.beginPath(); c.arc(x * W, y * H, r * W, 0, TAU); c.stroke(); } c.restore();
  if (e > 0.5) { const f = (e - 0.5) * 2; c.save(); c.translate(W * (0.89 + 0.055 * f), H * (0.9 + 0.03 * f)); c.rotate(2.2); c.scale(px * 1.5, px * 1.5); dart(c); c.fillStyle = PAPER; c.fill(); c.strokeStyle = INK; c.lineWidth = 1.4; c.stroke(); c.restore(); }
}
