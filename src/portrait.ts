// OWNER: Cartographer. Small drawn faces for the dialogue slip: one eye each, cut from the same papers as the castle it sits in.
import { GROUND, ROLE, tone } from './color.ts';
import type { Ground } from './color.ts';
import type { RegionId } from './types.ts';
import { TAU, clamp } from './types.ts';

export type Mood = 'calm' | 'angry' | 'tired' | 'shut';
interface Face { region: RegionId; /** Half width and half height of the opening, as a share of the square. */ w: number; h: number; tilt: number; iris: number; pupil: number; /** How far the lid rests down, 0..1. */ lid: number; /** Resting gaze. */ look: number; }
const FACES: Record<string, Face> = {
  blink: { region: 'harbor', w: 0.33, h: 0.31, tilt: 0, iris: 0.2, pupil: 0.125, lid: 0.02, look: 0 },
  left: { region: 'twins', w: 0.36, h: 0.2, tilt: -0.2, iris: 0.165, pupil: 0.075, lid: 0.14, look: 0.8 },
  right: { region: 'twins', w: 0.36, h: 0.2, tilt: 0.2, iris: 0.165, pupil: 0.075, lid: 0.14, look: -0.8 },
  squint: { region: 'belt', w: 0.37, h: 0.2, tilt: 0.04, iris: 0.16, pupil: 0.06, lid: 0.56, look: 0.15 },
  sleepless: { region: 'loom', w: 0.33, h: 0.25, tilt: 0, iris: 0.185, pupil: 0.045, lid: 0.26, look: 0 },
  great: { region: 'center', w: 0.41, h: 0.3, tilt: 0, iris: 0.24, pupil: 0.09, lid: 0.06, look: 0 },
};
export const regionOf = (who: string): RegionId => FACES[who]?.region ?? 'center';

/** An eye-shaped hole: two arcs meeting at the corners. */
function almond(c: CanvasRenderingContext2D, w: number, h: number, dy = 0): void { c.beginPath(); c.moveTo(-w, dy); c.quadraticCurveTo(0, dy - h * 2, w, dy); c.quadraticCurveTo(0, dy + h * 2, -w, dy); c.closePath(); }
const shape = (c: CanvasRenderingContext2D, who: string, f: Face, grow = 0): void => { if (who === 'blink') { c.beginPath(); c.ellipse(0, 0, f.w + grow, f.h + grow, 0, 0, TAU); } else almond(c, f.w + grow * 1.5, f.h + grow); };

/** t is seconds; talk is 0..1 while words are still arriving. */
export function drawFace(canvas: HTMLCanvasElement, who: string, mood: Mood, t: number, talk: number, calm: boolean): void {
  const c = canvas.getContext('2d'); if (!c) return; const S = canvas.width; c.setTransform(S, 0, 0, S, 0, 0); c.lineJoin = c.lineCap = 'round';
  if (who === 'scrap') { scrap(c); return; }
  const f = FACES[who] ?? FACES.great!; const g = GROUND[f.region]; const beat = calm ? 0 : t;
  c.fillStyle = g.back; c.fillRect(0, 0, 1, 1); c.translate(0.5, 0.53);
  frill(c, who, g);
  c.rotate(f.tilt);
  c.save(); c.translate(0.02, 0.035); shape(c, who, f, 0.05); c.fillStyle = g.shadow; c.globalAlpha = 0.5; c.fill(); c.restore();
  shape(c, who, f, 0.05); c.fillStyle = g.paper; c.fill();
  shape(c, who, f); c.save(); c.fillStyle = mood === 'shut' ? g.paperShade : g.paperLit; c.fill(); c.clip();
  if (mood !== 'shut') {
    // Quick darts for the nervous one, slow drift for the rest; everyone glances while they talk.
    const nervous = who === 'blink' ? 1 : 0; const dart = Math.floor(beat * (nervous ? 2.6 : 0.7)); const r = Math.sin(dart * 12.9898) * 43758.5453; const jit = (r - Math.floor(r)) * 2 - 1;
    const x = (f.look + jit * (nervous ? 0.45 : 0.22)) * (f.w - f.iris) * 0.9; const y = (who === 'squint' ? 0.05 : 0.01) + Math.sin(dart * 7.1) * 0.012;
    c.save(); c.translate(x, y); iris(c, who, f, g, beat); c.restore();
  }
  // The lid is a sheet of paper that slides down over the hole.
  const every = who === 'blink' ? 2.3 : who === 'sleepless' ? 9 : 4.1; const phase = beat % every; const wink = !calm && phase < 0.16 ? Math.sin(phase / 0.16 * Math.PI) : 0;
  const rest = clamp(f.lid + (mood === 'tired' ? 0.3 : 0) + (mood === 'angry' ? 0.12 : 0) - talk * 0.07 * (0.5 + 0.5 * Math.sin(beat * 19)), 0, who === 'squint' ? 0.6 : 0.9); const lid = mood === 'shut' ? 1.15 : rest + (1.1 - rest) * wink; const slant = mood === 'angry' ? 0.13 : mood === 'tired' ? -0.07 : 0; const side = who === 'left' ? -1 : 1;
  const top = -f.h - 0.06; const down = top + (f.h * 2 + 0.06) * lid; c.fillStyle = g.shadow; c.globalAlpha = 0.35; lidPath(c, top, down + 0.035, slant * side); c.fill(); c.globalAlpha = 1; c.fillStyle = tone(g.paper, -0.12); lidPath(c, top, down, slant * side); c.fill(); c.strokeStyle = g.paperLit; c.lineWidth = 0.014; c.stroke();
  if (who === 'squint' && mood !== 'shut') { c.fillStyle = tone(g.paper, -0.2); c.beginPath(); c.moveTo(-0.5, 0.5); c.lineTo(-0.5, f.h * 0.42); c.quadraticCurveTo(0, f.h * 0.72, 0.5, f.h * 0.4); c.lineTo(0.5, 0.5); c.fill(); }
  c.restore();
  if (mood === 'shut') { c.strokeStyle = g.ink; c.lineWidth = 0.022; c.beginPath(); c.moveTo(-f.w, 0.01); c.quadraticCurveTo(0, f.h * 1.15, f.w, 0.01); c.stroke(); for (let i = -2; i <= 2; i++) { const x = i * f.w * 0.36; const y = f.h * 0.57 * (1 - (i / 2.6) ** 2); c.beginPath(); c.moveTo(x, y); c.lineTo(x * 1.16, y + 0.075); c.stroke(); } }
  brow(c, who, f, g, mood, talk * Math.sin(beat * 9) * 0.008);
}
function lidPath(c: CanvasRenderingContext2D, top: number, down: number, slant: number): void { c.beginPath(); c.moveTo(-0.6, top - 0.2); c.lineTo(0.6, top - 0.2); c.lineTo(0.6, down - slant); c.quadraticCurveTo(0, down + 0.05, -0.6, down + slant); c.closePath(); }
function iris(c: CanvasRenderingContext2D, who: string, f: Face, g: Ground, t: number): void {
  const disc = (r: number, color: string): void => { c.fillStyle = color; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill(); };
  disc(f.iris + 0.02, g.near); disc(f.iris, g.paperShade);
  if (who === 'sleepless') { for (let i = 3; i > 0; i--) disc(f.iris * i / 3.4, i % 2 ? g.near : g.paper); }
  else { const n = who === 'great' ? 18 : 10; c.fillStyle = who === 'great' ? g.paper : tone(g.paperShade, 0.25); for (let i = 0; i < n; i++) { const a = i * TAU / n + (who === 'great' ? t * 0.12 : 0); const h = Math.PI / n * 0.56; c.beginPath(); c.moveTo(Math.sin(a - h) * f.iris * 0.96, -Math.cos(a - h) * f.iris * 0.96); c.lineTo(Math.sin(a + h) * f.iris * 0.96, -Math.cos(a + h) * f.iris * 0.96); c.lineTo(0, 0); c.fill(); } }
  disc(f.pupil * (1 + 0.05 * Math.sin(t * 2.1)), g.ink); c.fillStyle = g.paperLit; c.beginPath(); c.arc(-f.pupil * 0.4, -f.pupil * 0.45, Math.max(0.016, f.pupil * 0.26), 0, TAU); c.fill();
}
/** What each one wears round the eye. */
function frill(c: CanvasRenderingContext2D, who: string, g: Ground): void {
  if (who === 'great') { for (let i = 0; i < 28; i++) { const a = i * TAU / 28; const b = a + TAU / 56; const e = a + TAU / 28; c.fillStyle = i % 2 ? g.mid : g.near; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.sin(a) * 0.62, -Math.cos(a) * 0.55); c.lineTo(Math.sin(b) * 0.7, -Math.cos(b) * 0.62); c.lineTo(Math.sin(e) * 0.62, -Math.cos(e) * 0.55); c.fill(); } return; }
  c.fillStyle = g.mid; c.beginPath();
  if (who === 'left' || who === 'right') { const s = who === 'left' ? 1 : -1; c.moveTo(-0.5 * s, -0.53); c.lineTo(0.36 * s, -0.53); c.lineTo(0.47 * s, 0.47); c.lineTo(-0.5 * s, 0.47); c.fill(); c.strokeStyle = g.near; c.lineWidth = 0.02; c.beginPath(); c.moveTo(0.36 * s, -0.53); c.lineTo(0.47 * s, 0.47); c.stroke(); return; }
  if (who === 'squint') { c.moveTo(-0.5, 0.47); c.lineTo(-0.5, -0.05); c.lineTo(-0.3, -0.36); c.lineTo(0.05, -0.28); c.lineTo(0.3, -0.42); c.lineTo(0.5, -0.1); c.lineTo(0.5, 0.47); c.fill(); return; }
  if (who === 'sleepless') { for (let i = 3; i > 0; i--) { c.fillStyle = i % 2 ? g.mid : g.back; c.beginPath(); c.arc(0, 0.02, 0.17 + i * 0.125, 0, TAU); c.fill(); } return; }
  c.arc(0, 0, 0.44, 0, TAU); c.fill();
}
function brow(c: CanvasRenderingContext2D, who: string, f: Face, g: Ground, mood: Mood, bob: number): void {
  c.save(); c.translate(0, -f.h - 0.085 + bob - (mood === 'angry' ? -0.035 : 0)); const lean = (mood === 'angry' ? 0.16 : mood === 'tired' ? -0.14 : 0) * (who === 'left' ? 1 : -1);
  if (who === 'blink') { c.strokeStyle = g.paperLit; c.lineWidth = 0.034; for (const x of [-0.14, 0, 0.14]) { c.beginPath(); c.moveTo(x, 0.02 + Math.abs(x) * 0.25); c.lineTo(x * 1.45, -0.055 + Math.abs(x) * 0.2 + (mood === 'angry' ? 0.02 : 0)); c.stroke(); } }
  else if (who === 'squint') { c.rotate(lean + 0.03); c.fillStyle = g.paperLit; c.beginPath(); c.moveTo(-0.36, 0.05); c.lineTo(-0.3, -0.07); c.lineTo(-0.08, -0.055); c.lineTo(0.02, -0.085); c.lineTo(0.34, -0.02); c.lineTo(0.38, 0.06); c.lineTo(0, 0.045); c.closePath(); c.fill(); }
  else if (who === 'sleepless') { c.translate(0, f.h * 2 + 0.16); c.strokeStyle = g.paperShade; c.lineWidth = 0.022; for (const k of [0, 1]) { c.beginPath(); c.moveTo(-0.2 + k * 0.05, k * 0.05 - 0.03); c.quadraticCurveTo(0, 0.05 + k * 0.05, 0.2 - k * 0.05, k * 0.05 - 0.03); c.stroke(); } }
  else if (who !== 'great') { c.rotate(lean); c.fillStyle = g.paperLit; c.beginPath(); const s = who === 'left' ? 1 : -1; c.moveTo(-0.3 * s, 0.03); c.quadraticCurveTo(0, -0.09, 0.27 * s, -0.02); c.quadraticCurveTo(0, -0.03, -0.3 * s, 0.03); c.fill(); }
  c.restore();
}
/** A torn piece of map, in the ship's own ivory. */
function scrap(c: CanvasRenderingContext2D): void {
  const g = GROUND.harbor; c.fillStyle = g.back; c.fillRect(0, 0, 1, 1); const edge = (dx: number, dy: number): void => { c.beginPath(); for (const [x, y] of [[0.2, 0.16], [0.52, 0.12], [0.62, 0.17], [0.84, 0.15], [0.8, 0.4], [0.86, 0.52], [0.8, 0.84], [0.55, 0.8], [0.4, 0.87], [0.17, 0.82], [0.21, 0.55], [0.14, 0.42]] as const) c.lineTo(x + dx, y + dy); c.closePath(); };
  edge(0.03, 0.045); c.fillStyle = g.shadow; c.fill(); edge(0, 0); c.fillStyle = ROLE.ship; c.fill(); c.save(); c.clip(); c.fillStyle = tone(ROLE.ship, -0.16); c.beginPath(); c.moveTo(0.5, 0); c.lineTo(1, 0); c.lineTo(1, 1); c.lineTo(0.44, 1); c.fill();
  c.strokeStyle = g.near; c.lineWidth = 0.022; c.beginPath(); c.arc(0.36, 0.36, 0.1, 0, TAU); c.moveTo(0.36, 0.46); c.bezierCurveTo(0.34, 0.62, 0.56, 0.5, 0.6, 0.66); c.bezierCurveTo(0.64, 0.76, 0.8, 0.7, 0.9, 0.74); c.stroke(); c.restore();
}
