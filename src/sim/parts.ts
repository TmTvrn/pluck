// OWNER: Mechanic. Bumpers, slings, flippers and the rest: how they move, and what they do to whatever hits them.
//
// How a part is read (for whoever places or draws them):
//   Segments (sling, rail, gate, flipper) are capsules from x,y to x2,y2 with half thickness r (0 means THIN).
//   flipper  x,y is the pivot, x2,y2 the tip at rest; it swings FLIP.swing radians clockwise when side is 1, the other way when -1. Draw it to flipperTip(p).
//   gate     with a `set`: a wall until that set is done, then open for good. Without: one-way, letting through whatever crosses to the
//            left of x,y -> x2,y2 (side 1) or to its right (side -1). state 1 is open.
//   drop     state 1 is down. Its set pays when all are down, and stands up again after a while.   lane  the same, rolled over.
//   saucer   state is the seconds it will still hold you; it fires toward `angle`.   spinner  state is rad/s for the drawing; `angle` is never changed.
//   well     r is how far it reaches, state its pull in units/s² at r / 2 (3 or less is read as a multiple of WELL.pull).
//   crystal  state 1 is taken. With a `set`, it comes back when that set is done; without, after a while.
// Every hit sends 'part' and sets lit = 1 and at = time. A flipper also sends one with speed 0 when it swings.
import { angleOf, clamp, shortestTurn } from '../types.ts';
import type { GameEvent, Part, PartKind, Shot, Vec, World } from '../types.ts';
import { BODY, grabTimeLeft, grabTop, makeNoise, releaseTop, windUp } from './top.ts';

export const THIN = 7;
/** `tip` is how fast the end of any flipper travels: a longer one swings slower. */
export const FLIP = {
  swing: 1,
  tip: 900,
  stay: 0.1,
  down: 0.24,
  /** Bounce of a swinging and a resting flipper. */ live: 0.22,
  rest: 0.35,
  least: 430,
  most: 1100,
} as const;
export const BUMPER = { least: 600, add: 210, most: 980, rearm: 0.1 } as const;
export const SLING = { trigger: 130, least: 540, add: 260, most: 960, rearm: 0.1 } as const;
export const SAUCER = { takes: 560, holds: 0.75, fires: 860, rests: 1.3 } as const;
export const WELL = {
  pull: 460,
  /** Turn round one this far and it throws you on. */ sweep: 1.1,
  throws: 190,
} as const;
export const RETURNS = { drop: 9, lane: 2.5, crystal: 14 } as const;
/** Points before combo and spin multiply them. */
export const POINTS: Partial<Record<PartKind | 'turn' | 'set' | 'hot', number>> = {
  bumper: 100,
  sling: 50,
  flipper: 50,
  spinner: 100,
  turn: 10,
  drop: 250,
  saucer: 500,
  lane: 100,
  post: 10,
  crystal: 100,
  well: 200,
  set: 2500,
  hot: 250,
};
/** What a hit winds onto your spin, before windUp's own curve. */
const WINDS: Partial<Record<PartKind, number>> = {
  bumper: 0.036,
  sling: 0.022,
  flipper: 0.03,
  spinner: 0.03,
  drop: 0.03,
  saucer: 0.06,
  lane: 0.012,
  well: 0.05,
};
const COMBO_FOR = 3.2;

/** What the contract does not need to know. */
interface Memo {
  omega: number;
  /** This swing has already thrown the top: one stroke, one blow. */ spent: boolean;
  stay: number;
  back: number;
  turns: number;
  rest: number;
  holding: boolean;
  swept: number;
  bearing: number;
  near: boolean;
}
const memos = new WeakMap<Part, Memo>();
const memoOf = (p: Part): Memo => {
  let m = memos.get(p);
  if (!m) {
    m = {
      omega: 0,
      spent: false,
      stay: 0,
      back: 0,
      turns: 0,
      rest: 0,
      holding: false,
      swept: 0,
      bearing: 0,
      near: false,
    };
    memos.set(p, m);
  }
  return m;
};
const comboAt = new WeakMap<World, number>();

// ---- Score ----------------------------------------------------------------------------------
/** What spin is worth: 1 to 5. */
export const spinMultiplier = (w: World): number => 1 + Math.floor(clamp(w.top.spin, 0, 1) * 4.2);
/** Pays points, multiplied by spin and by the running combo. Anyone may call it. */
export function award(w: World, points: number, x: number, y: number): number {
  const n = Math.round((points * spinMultiplier(w) * (1 + Math.min(w.combo, 20) * 0.25)) / 10) * 10;
  w.score += n;
  w.events.push({ type: 'score', points: n, x, y });
  return n;
}
function link(w: World, x: number, y: number): void {
  w.combo++;
  comboAt.set(w, w.time);
  if (w.combo >= 2) w.events.push({ type: 'combo', count: w.combo, x, y });
  if (w.combo % 3 === 0) w.top.surgeCooldown = 0;
}
/** Everything a hit means apart from the bounce. `solo` hits (a shot of yours) score but do not extend the combo. */
function ring(
  w: World,
  p: Part,
  x: number,
  y: number,
  nx: number,
  ny: number,
  speed: number,
  loud: number,
  solo = false,
): void {
  p.lit = 1;
  p.hitAt = w.time;
  w.events.push({ type: 'part', kind: p.kind, id: p.id, x, y, nx, ny, speed });
  if (!solo) link(w, x, y);
  const pay = POINTS[p.kind] ?? 0;
  if (pay) award(w, pay, x, y);
  if (loud > 0) makeNoise(w, x, y, loud);
  const wind = (WINDS[p.kind] ?? 0) * (solo ? 0.6 : 1 + Math.min(w.combo, 10) * 0.08);
  if (wind) windUp(w, wind);
}

// ---- Shapes ---------------------------------------------------------------------------------
const isSegment = (p: Part): boolean =>
  p.kind === 'sling' || p.kind === 'wall' || p.kind === 'gate' || p.kind === 'flipper';
const thickOf = (p: Part): number => (p.r > 0 ? p.r : THIN);
/** Seconds a flipper takes to come up. */
const upOf = (p: Part): number => (FLIP.swing * Math.hypot(p.x2 - p.x, p.y2 - p.y)) / FLIP.tip;
/** Where the far end of a flipper is now. */
export function flipperTip(p: Part): Vec {
  const a = (p.side ?? 1) * FLIP.swing * p.state;
  const dx = p.x2 - p.x;
  const dy = p.y2 - p.y;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return { x: p.x + dx * c - dy * s, y: p.y + dx * s + dy * c };
}
/** One touch between a moving circle and a part. t is 0..1 along the move, n points from the part to the circle. */
export interface Touch {
  part: Part | undefined;
  t: number;
  nx: number;
  ny: number;
  x: number;
  y: number;
}
const found: Touch = { part: undefined, t: 0, nx: 0, ny: 0, x: 0, y: 0 };
let bt = 2;
let bnx = 0;
let bny = 0;
let ex = 0;
let ey = 0;
function sweepCircle(px: number, py: number, dx: number, dy: number, R: number): void {
  const c = px * px + py * py - R * R;
  const b = px * dx + py * dy;
  if (b >= 0) return;
  if (c <= 0) {
    const l = Math.hypot(px, py) || 1e-6;
    if (bt > 0) {
      bt = 0;
      bnx = px / l;
      bny = py / l;
    }
    return;
  }
  const a = dx * dx + dy * dy;
  const h = b * b - a * c;
  if (h < 0) return;
  const t = (-b - Math.sqrt(h)) / a;
  if (t < bt) {
    bt = t;
    bnx = (px + dx * t) / R;
    bny = (py + dy * t) / R;
  }
}
function sweepCapsule(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  x: number,
  y: number,
  dx: number,
  dy: number,
  R: number,
): void {
  const ux = bx - ax;
  const uy = by - ay;
  const len = Math.hypot(ux, uy) || 1e-6;
  const tx = ux / len;
  const ty = uy / len;
  const px = x - ax;
  const py = y - ay;
  const along = px * tx + py * ty;
  const off = -px * ty + py * tx;
  const side = off < 0 ? -1 : 1;
  const toward = (-dx * ty + dy * tx) * side;
  const depth = Math.abs(off) - R;
  if (along >= 0 && along <= len && depth <= 0) {
    if (toward < 0 && bt > 0) {
      bt = 0;
      bnx = -ty * side;
      bny = tx * side;
    }
    return;
  }
  if (toward < 0 && depth >= 0) {
    const t = depth / -toward;
    const k = along + (dx * tx + dy * ty) * t;
    if (k >= 0 && k <= len) {
      if (t < bt) {
        bt = t;
        bnx = -ty * side;
        bny = tx * side;
      }
      return;
    }
  }
  sweepCircle(px, py, dx, dy, R);
  sweepCircle(x - bx, y - by, dx, dy, R);
}
/** Is this in the way of something moving like that? */
function solid(p: Part, dx: number, dy: number): boolean {
  switch (p.kind) {
    case 'bumper':
    case 'sling':
    case 'post':
    case 'wall':
    case 'flipper':
      return true;
    case 'drop':
      return p.state < 1;
    case 'gate':
      return p.bank ? p.state < 1 : (dx * (p.y2 - p.y) - dy * (p.x2 - p.x)) * (p.side ?? 1) <= 0;
    default:
      return false;
  }
}
/** The first solid part a moving circle meets. The answer is reused: read it before asking again. */
export function traceParts(
  w: World,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  radius: number,
  only?: PartKind,
): Touch | undefined {
  const dx = x1 - x0;
  const dy = y1 - y0;
  bt = 2;
  let best = 2;
  found.part = undefined;
  const lx = Math.min(x0, x1) - radius;
  const hx = Math.max(x0, x1) + radius;
  const ly = Math.min(y0, y1) - radius;
  const hy = Math.max(y0, y1) + radius;
  for (const p of w.parts) {
    if (
      (only && p.kind !== only) ||
      (p.kind === 'flipper' && p.state && radius >= BODY / 2 && memos.get(p)?.spent && swinging(p))
    )
      continue;
    if (isSegment(p)) {
      const k = thickOf(p);
      if (p.kind === 'flipper') {
        const e = p.state ? flipperTip(p) : undefined;
        ex = e ? e.x : p.x2;
        ey = e ? e.y : p.y2;
      } else {
        ex = p.x2;
        ey = p.y2;
      }
      if (
        Math.max(p.x, ex) + k < lx ||
        Math.min(p.x, ex) - k > hx ||
        Math.max(p.y, ey) + k < ly ||
        Math.min(p.y, ey) - k > hy ||
        !solid(p, dx, dy)
      )
        continue;
      sweepCapsule(p.x, p.y, ex, ey, x0, y0, dx, dy, radius + k);
    } else {
      if (p.x + p.r < lx || p.x - p.r > hx || p.y + p.r < ly || p.y - p.r > hy || !solid(p, dx, dy)) continue;
      sweepCircle(x0 - p.x, y0 - p.y, dx, dy, radius + p.r);
    }
    if (bt < best) {
      best = bt;
      found.part = p;
    }
  }
  if (!found.part || best > 1) return undefined;
  found.t = best;
  found.nx = bnx;
  found.ny = bny;
  found.x = x0 + dx * best - bnx * radius;
  found.y = y0 + dy * best - bny * radius;
  return found;
}
/** Moves a circle out of any part that has come to overlap it (a flipper swung, a target stood up). True if it moved. */
export function pushOut(
  w: World,
  v: Vec,
  radius: number,
  hit?: (p: Part, nx: number, ny: number) => void,
  only?: PartKind,
): boolean {
  let moved = false;
  for (const p of w.parts) {
    if (only && p.kind !== only) continue;
    if (!isSegment(p) && (Math.abs(p.x - v.x) > p.r + radius || Math.abs(p.y - v.y) > p.r + radius)) continue;
    if (p.kind === 'gate' && !p.bank) continue;
    if (!solid(p, 0, 0)) continue;
    let qx = p.x;
    let qy = p.y;
    const seg = isSegment(p);
    const R = radius + (seg ? thickOf(p) : p.r);
    if (seg) {
      const e = p.kind === 'flipper' ? flipperTip(p) : undefined;
      const ux = (e ? e.x : p.x2) - p.x;
      const uy = (e ? e.y : p.y2) - p.y;
      const k = clamp(((v.x - p.x) * ux + (v.y - p.y) * uy) / (ux * ux + uy * uy || 1), 0, 1);
      qx += ux * k;
      qy += uy * k;
    }
    const dx = v.x - qx;
    const dy = v.y - qy;
    const d = Math.hypot(dx, dy);
    if (d >= R - 1e-3) continue;
    const nx = d > 1e-6 ? dx / d : 0;
    const ny = d > 1e-6 ? dy / d : -1;
    v.x = qx + nx * (R + 0.01);
    v.y = qy + ny * (R + 0.01);
    moved = true;
    hit?.(p, nx, ny);
  }
  return moved;
}

// ---- Bounces --------------------------------------------------------------------------------
/** Changes the velocity of something that has just met a part, as that part would. `kick` is false for what should only reflect. */
function deflect(
  w: World,
  p: Part,
  v: { vx: number; vy: number },
  nx: number,
  ny: number,
  x: number,
  y: number,
  kick: boolean,
): number {
  const into = -(v.vx * nx + v.vy * ny);
  const fresh = w.time - p.hitAt > (p.kind === 'sling' ? SLING.rearm : BUMPER.rearm);
  const set = (out: number): void => {
    v.vx += nx * (out + into);
    v.vy += ny * (out + into);
  };
  switch (p.kind) {
    case 'bumper':
      set(
        kick && fresh
          ? clamp(into * 0.85 + BUMPER.add, BUMPER.least, BUMPER.most)
          : Math.max(120, into * 0.7),
      );
      break;
    case 'sling':
      set(
        kick && fresh && into > SLING.trigger
          ? clamp(into * 0.75 + SLING.add, SLING.least, SLING.most)
          : into * 0.6,
      );
      break;
    case 'flipper': {
      const o = memoOf(p).omega;
      const sx = -(y - p.y) * o;
      const sy = (x - p.x) * o;
      const lift = sx * nx + sy * ny;
      const closing = into + lift;
      if (closing <= 0 || (kick && memoOf(p).spent && lift > 0)) return into;
      if (lift > 60) {
        set(clamp(lift + closing * FLIP.live, FLIP.least, FLIP.most));
        if (kick) memoOf(p).spent = true;
      } else set(into * FLIP.rest);
      break;
    }
    case 'wall': {
      // Steel: a glancing touch becomes a slide at the same speed; a square one rings and springs back.
      const v0 = Math.hypot(v.vx, v.vy) || 1;
      if (into / v0 < 0.6) {
        const tx = -ny;
        const ty = nx;
        const t = v.vx * tx + v.vy * ty;
        const out = Math.min(30, into * 0.1);
        const run = Math.sign(t || 1) * Math.sqrt(Math.max(0, v0 * v0 - out * out));
        v.vx = tx * run + nx * out;
        v.vy = ty * run + ny * out;
      } else set(into * 0.55);
      break;
    }
    case 'post':
      set(Math.max(60, into * 0.88));
      break;
    case 'drop':
      set(Math.max(90, into * 0.55));
      break;
    default:
      set(Math.max(40, into * 0.75)); // a gate is a soft skin, and gives most of it back
  }
  return into;
}
const HARD: Partial<Record<PartKind, number>> = {
  bumper: 0.8,
  sling: 0.5,
  flipper: 0.8,
  drop: 0.45,
  post: 0.2,
  wall: 0.15,
  gate: 0.2,
};
/** The top has met a part: bounce it, ring the part. Returns how hard they met. */
export function strikeByTop(w: World, p: Part, nx: number, ny: number, x: number, y: number): number {
  const s = w.top;
  const since = w.time - p.hitAt;
  const into = deflect(w, p, s, nx, ny, x, y, true);
  const lift = p.kind === 'flipper' && memoOf(p).omega !== 0;
  if (p.kind === 'drop') {
    fell(w, p);
    ring(w, p, x, y, nx, ny, into, HARD.drop!);
    settle(w, p);
    return into;
  }
  // Something you lean on or slide along must not chatter.
  const again = p.kind === 'wall' || p.kind === 'gate' ? 0.35 : 0.09;
  if (since < again || (into < 45 && !lift && p.kind !== 'bumper')) {
    p.hitAt = p.kind === 'wall' ? w.time : p.hitAt;
    return into;
  }
  if (
    p.kind === 'wall' ||
    p.kind === 'gate' ||
    p.kind === 'post' ||
    (p.kind === 'flipper' && !lift) ||
    (p.kind === 'sling' && into <= SLING.trigger)
  ) {
    p.lit = Math.max(p.lit, clamp(into / 600, 0.2, 0.8));
    p.hitAt = w.time;
    w.events.push({ type: 'part', kind: p.kind, id: p.id, x, y, nx, ny, speed: into });
    if (into > 250) makeNoise(w, x, y, HARD[p.kind]!);
    return into;
  }
  ring(w, p, x, y, nx, ny, Math.max(into, Math.hypot(s.vx, s.vy)), HARD[p.kind] ?? 0.3);
  return into;
}
/** One of your shots has met a part. Bumpers and slings hand it one more point of strength, once. Returns false if the shot is finished. */
export function strikeByShot(
  w: World,
  q: Shot,
  p: Part,
  nx: number,
  ny: number,
  x: number,
  y: number,
): boolean {
  const v = Math.hypot(q.vx, q.vy) || 1;
  const into = deflect(w, p, q, nx, ny, x, y, false);
  if (p.kind === 'drop') fell(w, p);
  const lively = p.kind === 'bumper' || p.kind === 'sling';
  if (w.time - p.hitAt > 0.05) {
    if (p.kind === 'wall' || p.kind === 'gate' || p.kind === 'post' || p.kind === 'flipper') {
      p.lit = Math.max(p.lit, 0.4);
      p.hitAt = w.time;
      w.events.push({ type: 'ricochet', x, y });
    } else ring(w, p, x, y, nx, ny, into, HARD[p.kind] ?? 0.2, true);
  }
  if (p.kind === 'drop') settle(w, p);
  // A shot never dies of a bounce, only of time and distance.
  const to = Math.hypot(q.vx, q.vy) || 1;
  const keep = lively ? v : v * 0.92;
  q.vx *= keep / to;
  q.vy *= keep / to;
  return true;
}

// ---- Touching without stopping --------------------------------------------------------------
const near = (p: Vec, x0: number, y0: number, x1: number, y1: number): number => {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const k = clamp(((p.x - x0) * dx + (p.y - y0) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return Math.hypot(p.x - x0 - dx * k, p.y - y0 - dy * k);
};
/** The top has moved from one point to another in a straight line: what did it roll over? */
export function rollOver(w: World, x0: number, y0: number, x1: number, y1: number): void {
  const s = w.top;
  for (const p of w.parts) {
    if (p.kind !== 'lane' && p.kind !== 'spinner' && p.kind !== 'crystal' && p.kind !== 'saucer') continue;
    const reach = p.r + BODY;
    if (Math.abs(p.x - x1) > reach + 30 || Math.abs(p.y - y1) > reach + 30) continue;
    const d = near(p, x0, y0, x1, y1);
    const v = Math.hypot(s.vx, s.vy);
    const m = memoOf(p);
    const nx = v > 1 ? s.vx / v : 0;
    const ny = v > 1 ? s.vy / v : -1;
    if (p.kind === 'lane') {
      if (d > Math.max(10, p.r) + 6 || p.state === 1) continue;
      p.state = 1;
      m.back = p.bank ? Infinity : w.time + RETURNS.lane;
      ring(w, p, p.x, p.y, nx, ny, v, 0.1);
      settle(w, p);
    } else if (p.kind === 'crystal') {
      if (d > reach || p.state === 1 || !p.power || s.held.length >= 3) continue;
      p.state = 1;
      m.back = p.bank ? Infinity : w.time + RETURNS.crystal;
      s.held.push({ power: p.power, hot: false });
      ring(w, p, p.x, p.y, nx, ny, v, 0.1);
      w.events.push({ type: 'catch', power: p.power, hot: false, count: s.held.length, x: p.x, y: p.y });
      if (s.held.length === 3) w.events.push({ type: 'field-full' });
    } else if (p.kind === 'spinner') {
      if (d > p.r + 6) {
        m.near = false;
        continue;
      }
      if (m.near) continue;
      m.near = true;
      const way = p.state < 0 ? -1 : 1;
      p.state = way * clamp(Math.abs(p.state) * 0.5 + v / 14, 14, 62);
      ring(w, p, p.x, p.y, nx, ny, v, 0.3);
      if (s.mode === 'free' && v > 80) {
        s.vx += nx * 70;
        s.vy += ny * 70;
      }
    } else {
      if (s.mode !== 'free' || d > p.r * 0.85 || w.time < m.rest || m.holding) continue;
      if (v > SAUCER.takes) {
        if (w.time - p.hitAt > 0.3) {
          p.hitAt = w.time;
          p.lit = 0.4;
          s.vx += (p.x - s.x) * 1.5;
          s.vy += (p.y - s.y) * 1.5;
        }
        continue;
      } // too fast: it rattles the rim and goes on
      grabTop(w, SAUCER.holds);
      m.holding = true;
      p.state = SAUCER.holds;
      ring(w, p, p.x, p.y, nx, ny, v, 0.2);
      return;
    }
  }
}
function fell(w: World, p: Part): void {
  p.state = 1;
  memoOf(p).back = p.bank ? Infinity : w.time + RETURNS.drop;
}
/** Has that finished its set? Then it pays, opens its gates, brings back its crystals, and begins again later. */
function settle(w: World, p: Part): void {
  if (!p.bank) return;
  const all = w.parts.filter((q) => q.bank === p.bank && (q.kind === 'drop' || q.kind === 'lane'));
  if (all.some((q) => q.state < 1)) return;
  let x = 0;
  let y = 0;
  for (const q of all) {
    x += q.x / all.length;
    y += q.y / all.length;
    q.lit = 1;
    memoOf(q).back = w.time + RETURNS[q.kind as 'drop' | 'lane'];
  }
  for (const q of w.parts)
    if (q.bank === p.bank) {
      if (q.kind === 'gate' && q.state < 1) {
        q.state = 1;
        q.lit = 1;
        q.hitAt = w.time;
      } else if (q.kind === 'crystal') {
        q.state = 0;
        q.lit = 1;
      }
    }
  w.events.push({ type: 'bank-cleared', bank: p.bank, x, y });
  award(w, POINTS.set!, x, y);
  windUp(w, 0.14);
  makeNoise(w, x, y, 0.9);
}

// ---- Flippers and wells ---------------------------------------------------------------------
/** Where the top is, seen from a flipper: true if swinging now would send it somewhere. */
function reached(p: Part, x: number, y: number): boolean {
  const len = Math.hypot(p.x2 - p.x, p.y2 - p.y);
  const d = Math.hypot(x - p.x, y - p.y);
  if (d > len + BODY + 8 || d < 14) return false;
  const ahead = shortestTurn(angleOf(p.x2 - p.x, p.y2 - p.y), angleOf(x - p.x, y - p.y)) * (p.side ?? 1);
  const wide = Math.asin(Math.min(1, (BODY + thickOf(p)) / d));
  return ahead > -0.12 && ahead < FLIP.swing + wide * 0.85;
}
/** Down, or nearly, and not already on its way up. */
const ready = (p: Part): boolean => p.state < 0.3 && !swinging(p);
/** Would Z swing a flipper just now? For prompts, bots and lamps. */
export function flipperInReach(w: World): Part | undefined {
  const s = w.top;
  if (s.mode !== 'free' && s.mode !== 'rail') return undefined;
  return w.parts.find(
    (p) =>
      p.kind === 'flipper' &&
      Math.abs(p.x - s.x) < 260 &&
      Math.abs(p.y - s.y) < 260 &&
      ready(p) &&
      (reached(p, s.x, s.y) || reached(p, s.x + s.vx * 0.07, s.y + s.vy * 0.07)),
  );
}
/** Swings whatever flippers have the top in reach. False if none do. */
export function flip(w: World): boolean {
  const first = flipperInReach(w);
  if (!first) return false;
  const s = w.top;
  for (const p of w.parts)
    if (
      p === first ||
      (p.kind === 'flipper' && ready(p) && Math.hypot(p.x - s.x, p.y - s.y) < 320 && reached(p, s.x, s.y))
    ) {
      memoOf(p).omega = ((p.side ?? 1) * FLIP.swing) / upOf(p);
      memoOf(p).spent = false;
      p.lit = 1;
      const e = flipperTip(p);
      w.events.push({ type: 'part', kind: 'flipper', id: p.id, x: e.x, y: e.y, nx: 0, ny: 0, speed: 0 });
    }
  return true;
}
export const swinging = (p: Part): boolean =>
  (memos.get(p)?.omega ?? 0) !== 0 && memos.get(p)!.omega * (p.side ?? 1) > 0;
/** How hard something pulls at distance d when it pulls `strength` at half its reach. Never so hard near the middle that you cannot leave. */
export const falloff = (d: number, reach: number): number => {
  const u = d / reach;
  return u >= 1 ? 0 : Math.min(1.25, 2 * (1 - u)) * Math.min(1, u / 0.12);
};
/** Acceleration at a point from every well. Adds into `out`. */
export function wellsAt(w: World, x: number, y: number, out: Vec): void {
  for (const p of w.parts)
    if (p.kind === 'well') {
      const dx = p.x - x;
      const dy = p.y - y;
      const d = Math.hypot(dx, dy);
      if (d >= p.r || d < 1e-3) continue;
      const a = ((Math.abs(p.state) <= 3 ? p.state * WELL.pull : p.state) * falloff(d, p.r)) / d;
      out.x += dx * a;
      out.y += dy * a;
    }
}
function whip(w: World, p: Part): void {
  const s = w.top;
  const m = memoOf(p);
  const dx = s.x - p.x;
  const dy = s.y - p.y;
  const d = Math.hypot(dx, dy);
  if (d >= p.r || s.mode !== 'free') {
    m.near = false;
    m.swept = 0;
    return;
  }
  const a = angleOf(dx, dy);
  if (!m.near) {
    m.near = true;
    m.swept = 0;
    m.bearing = a;
  }
  m.swept += shortestTurn(m.bearing, a);
  m.bearing = a;
  const v = Math.hypot(s.vx, s.vy);
  p.lit = Math.max(p.lit, 0.35 * (1 - d / p.r));
  if (
    Math.abs(m.swept) > WELL.sweep &&
    d > p.r * 0.55 &&
    (s.vx * dx + s.vy * dy) / d > v * 0.55 &&
    w.time - p.hitAt > 1 &&
    v > 120
  ) {
    s.vx += (s.vx / v) * WELL.throws;
    s.vy += (s.vy / v) * WELL.throws;
    ring(w, p, s.x, s.y, s.vx / v, s.vy / v, v + WELL.throws, 0.3);
    m.swept = 0;
  }
}

// ---- Each tick ------------------------------------------------------------------------------
export function updateParts(w: World, dt: number): void {
  const s = w.top;
  if (w.combo > 0 && w.time - (comboAt.get(w) ?? w.time) > COMBO_FOR) w.combo = 0;
  for (const p of w.parts) {
    p.lit = Math.max(0, p.lit - dt * 2.5);
    switch (p.kind) {
      case 'flipper': {
        const m = memoOf(p);
        if (m.omega && m.omega * (p.side ?? 1) > 0) {
          p.state = Math.min(1, p.state + dt / upOf(p));
          if (p.state >= 1) {
            m.omega = 0;
            m.stay = FLIP.stay;
          }
        } else if (m.stay > 0) m.stay -= dt;
        else if (p.state > 0) {
          p.state = Math.max(0, p.state - dt / FLIP.down);
          m.omega = p.state > 0 ? (-(p.side ?? 1) * FLIP.swing) / FLIP.down : 0;
        } else m.omega = 0;
        break;
      }
      case 'spinner': {
        if (!p.state) break;
        const m = memoOf(p);
        m.turns += Math.abs(p.state) * dt;
        if (m.turns > Math.PI * 2) {
          m.turns -= Math.PI * 2;
          award(w, POINTS.turn!, p.x, p.y);
        }
        p.state *= Math.exp(-dt * 0.9);
        if (Math.abs(p.state) < 0.5) p.state = 0;
        break;
      }
      case 'drop':
      case 'lane':
        if (p.state === 1 && w.time >= memoOf(p).back && Math.hypot(s.x - p.x, s.y - p.y) > p.r + BODY + 6) {
          p.state = 0;
          p.lit = 0.5;
        }
        break;
      case 'crystal':
        if (
          p.state === 1 &&
          w.time >= (memos.get(p)?.back ?? Infinity) &&
          Math.hypot(s.x - p.x, s.y - p.y) > 160
        ) {
          p.state = 0;
          p.lit = 1;
        }
        break;
      case 'well':
        whip(w, p);
        break;
      case 'saucer': {
        const m = memos.get(p);
        if (!m?.holding) {
          p.state = 0;
          break;
        }
        if (s.mode !== 'held' || Math.hypot(s.x - p.x, s.y - p.y) > p.r + 40) {
          m.holding = false;
          p.state = 0;
          break;
        }
        const k = 1 - Math.exp(-dt * 16);
        s.x += (p.x - s.x) * k;
        s.y += (p.y - s.y) * k;
        p.state = Math.max(0, grabTimeLeft(w));
        p.lit = Math.max(p.lit, 1 - p.state / SAUCER.holds);
        if (p.state <= 0) {
          m.holding = false;
          m.rest = w.time + SAUCER.rests;
          const nx = Math.sin(p.angle);
          const ny = -Math.cos(p.angle);
          releaseTop(w, nx * SAUCER.fires, ny * SAUCER.fires);
          p.lit = 1;
          p.hitAt = w.time;
          const e: GameEvent = {
            type: 'part',
            kind: 'saucer',
            id: p.id,
            x: p.x,
            y: p.y,
            nx,
            ny,
            speed: SAUCER.fires,
          };
          w.events.push(e);
          makeNoise(w, p.x, p.y, 0.8);
        }
        break;
      }
    }
  }
}
