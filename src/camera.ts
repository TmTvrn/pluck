// OWNER: Cartographer. Frames the castle and the ship in a fight; leads and pulls back in flight.
import { clamp } from './types.ts';
import type { Camera, GameEvent, Vec, World } from './types.ts';
import { UNFOLDING, opening } from './sim/world.ts';

/** Half the view in world units at zoom 1. Mirrors the scale rule in view.ts. */
function half(): Vec { const g = globalThis as { innerWidth?: number; innerHeight?: number }; const W = g.innerWidth ?? 1280; const H = g.innerHeight ?? 800; const s = W < H ? W / 760 : Math.min(W / 1100, H / 800); return { x: W / 2 / s, y: H / 2 / s }; }
let quiet: MediaQueryList | undefined; const calm = (): boolean => { if (typeof matchMedia === 'undefined') return false; return (quiet ??= matchMedia('(prefers-reduced-motion: reduce)')).matches; };
const soft = (t: number): number => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

interface Shot { x: number; y: number; zoom: number; /** Spring rates: place and zoom. */ k: number; kz: number; }
interface Rig { vz: number; held?: { x: number; y: number; zoom: number; left: number }; }
const rigs = new WeakMap<Camera, Rig>();
const rigOf = (c: Camera): Rig => { let r = rigs.get(c); if (!r) rigs.set(c, r = { vz: 0 }); return r; };

/** Room for the title on one side, the castle on the other. */
function titleShot(w: World): Shot {
  const h = half(); const s = w.ship; let c: Vec = s; let near = 900; for (const q of w.castles) { const d = Math.hypot(q.x - s.x, q.y - s.y); if (d < near) { near = d; c = q; } }
  const tall = h.y > h.x; const zoom = tall ? 0.9 : 1.02; const sway = calm() ? 0 : 1; const t = w.since;
  return { x: c.x - (tall ? 0 : h.x * 0.42 / zoom) + Math.sin(t * 0.23) * 16 * sway, y: c.y - (tall ? h.y * 0.07 / zoom : 0) + Math.cos(t * 0.19) * 12 * sway, zoom, k: 1.2, kz: 1.2 };
}
class Box {
  x0 = Infinity; y0 = Infinity; x1 = -Infinity; y1 = -Infinity;
  add(p: Vec, rx: number, ry = rx): this { this.x0 = Math.min(this.x0, p.x - rx); this.x1 = Math.max(this.x1, p.x + rx); this.y0 = Math.min(this.y0, p.y - ry); this.y1 = Math.max(this.y1, p.y + ry); return this; }
  shot(least: number, k: number, kz: number): Shot { const h = half(); return { x: (this.x0 + this.x1) / 2, y: (this.y0 + this.y1) / 2, zoom: clamp(Math.min(h.x * 2 / (this.x1 - this.x0), h.y * 2 / (this.y1 - this.y0)), least, 1), k, kz }; }
}

function playShot(w: World): Shot {
  const s = w.ship; const h = half(); const least = Math.min(h.x, h.y); const speed = Math.hypot(s.vx, s.vy); const still = calm();
  // Riding or flying free: look where you are going, and see further the faster you go.
  const lead = (still ? 0.2 : s.mode === 'flight' ? 0.42 : 0.24) * Math.min(1, 520 / (speed || 1)); let x = s.x + s.vx * lead; let y = s.y + s.vy * lead; let zoom = 0.94 - (still ? 0.1 : 0.22 * soft((speed - 200) / 460));
  if (s.mode === 'groove') { const g = w.grooves.find((q) => q.id === s.groove); if (g && !g.castle) { x += (g.x - s.x) * 0.55; y += (g.y - s.y) * 0.55; zoom = 0.84; } }
  // Castles pull the frame toward themselves as you come near; two at once share it (the Twins).
  let sum = 0; let cx = 0; let cy = 0; let wall = 0; let most = 0;
  for (const c of w.castles) {
    const rim = c.grooves[c.grooves.length - 1]!; const k = soft((rim + 470 - Math.hypot(c.x - s.x, c.y - s.y)) / 400) * (c.shutAt === undefined ? 1 : 0.6); if (k <= 0) continue;
    sum += k; cx += c.x * k; cy += c.y * k; most = Math.max(most, k); wall = Math.max(wall, k * (c.rings[c.rings.length - 1]!.r + 46));
  }
  if (sum > 0) {
    cx /= sum; cy /= sum; const share = 0.46; const dx = s.x - cx; const dy = s.y - cy; const d = Math.hypot(dx, dy);
    const lean = still ? 0 : 0.17 * Math.min(1, 420 / (speed || 1)); const fx = cx + dx * share + s.vx * lean; const fy = cy + dy * share + s.vy * lean;
    const fz = clamp(Math.min(least / (d * (1 - share) + 150), least / (d * share + wall)) / (1 + 0.2 * Math.max(0, sum - most)), 0.68, 1.2);
    x += (fx - x) * most; y += (fy + (h.y > h.x ? -70 : 26) - y) * most; // words sit low on a wide screen and high on a tall one
    zoom += (fz - zoom) * most;
  }
  return { x, y, zoom, k: 5.2 - most, kz: 2.6 };
}

function shot(w: World, r: Rig): Shot {
  const s = w.ship;
  if (w.phase === 'title') return titleShot(w);
  if (w.phase === 'fallen') return { x: s.x, y: s.y, zoom: calm() ? 1 : 1.16, k: 3, kz: 2 };
  if (w.phase === 'ending') { const b = new Box(); for (const q of w.regions) b.add(q, q.r); return b.shot(0.09, 0.75, 0.75); }
  if (w.phase === 'unfolding' && w.since < UNFOLDING - 1.7) {
    if (calm()) return { x: s.x, y: s.y, zoom: 0.6, k: 1.5, kz: 1.5 };
    // Pull straight up off the table until the new country is in view, rather than racing across to it.
    const b = new Box().add(s, 500, 400); for (const q of opening(w)) b.add(q, q.r * 0.8); b.y1 += (b.y1 - b.y0) * 0.1; return b.shot(0.12, 2.3, 2.7);
  }
  if (r.held) return { x: r.held.x + (s.x - r.held.x) * 0.22, y: r.held.y + (s.y - r.held.y) * 0.22, zoom: r.held.zoom, k: 3, kz: 2 };
  const p = playShot(w); if (w.phase === 'unfolding') { p.k = 4.2; p.kz = 3; } return p;
}

export function makeCamera(w: World): Camera { const t = w.phase === 'title' ? titleShot(w) : playShot(w); return { x: t.x, y: t.y, zoom: t.zoom, vx: 0, vy: 0 }; }

export function updateCamera(c: Camera, w: World, events: readonly GameEvent[], dt: number): void {
  const r = rigOf(c);
  for (const e of events) {
    if (e.type === 'shut') { const k = w.castles.find((q) => q.id === e.castle); if (k) r.held = { x: k.x, y: k.y, zoom: k.id === 'great' ? 0.92 : 1.1, left: 2.7 }; }
    else if (e.type === 'latch' && !calm()) { c.vx += w.ship.vx * 0.1; c.vy += w.ship.vy * 0.1; } // the catch of the groove carries the eye on a little
    else if (e.type === 'respawn') { const t = playShot(w); Object.assign(c, { x: t.x, y: t.y, zoom: t.zoom * (calm() ? 1 : 0.92), vx: 0, vy: 0 }); r.vz = 0; delete r.held; } // cut while the page is folded shut
  }
  if (r.held && (r.held.left -= dt) <= 0) delete r.held;
  if (dt <= 0) return;
  const t = shot(w, r);
  // Critically damped springs, solved exactly so no frame rate can make them ring. Zoom moves in ratios.
  const spring = (at: number, v: number, to: number, k: number): [number, number] => { const e = Math.exp(-k * dt); const d = at - to; const j = (v + k * d) * dt; return [to + (d + j) * e, (v - k * j) * e]; };
  [c.x, c.vx] = spring(c.x, c.vx, t.x, t.k); [c.y, c.vy] = spring(c.y, c.vy, t.y, t.k);
  const [z, vz] = spring(Math.log(c.zoom), r.vz, Math.log(t.zoom), t.kz); c.zoom = Math.exp(z); r.vz = vz;
}
