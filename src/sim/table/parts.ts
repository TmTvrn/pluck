// Bumpers, slings, flippers and the rest: how they move, and what they do to whatever hits them.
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
import type { Vec } from '../../math/index.ts';
import { angleOf, clamp, shortestTurn } from '../../math/index.ts';
import type { GameEvent, Part, PartKind, Shot, World } from '../../model/index.ts';
import { TOP_RADIUS, grabTimeLeft, grabTop, makeNoise, releaseTop, addSpin } from '../top/index.ts';

export const THIN = 7;
/** `tip` is how fast the end of any flipper travels: a longer one swings slower. */
export const FLIPPER = {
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
export const RETURN_AFTER = { drop: 9, lane: 2.5, crystal: 14 } as const;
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
const memoOf = (part: Part): Memo => {
  let m = memos.get(part);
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
    memos.set(part, m);
  }
  return m;
};
const comboAt = new WeakMap<World, number>();

// ---- Score ----------------------------------------------------------------------------------
/** What spin is worth: 1 to 5. */
export const spinMultiplier = (world: World): number => 1 + Math.floor(clamp(world.top.spin, 0, 1) * 4.2);
/** Pays points, multiplied by spin and by the running combo. Anyone may call it. */
export function awardPoints(world: World, points: number, x: number, y: number): number {
  const n = Math.round((points * spinMultiplier(world) * (1 + Math.min(world.combo, 20) * 0.25)) / 10) * 10;
  world.score += n;
  world.events.push({ type: 'score', points: n, x, y });
  return n;
}
function link(world: World, x: number, y: number): void {
  world.combo++;
  comboAt.set(world, world.time);
  if (world.combo >= 2) world.events.push({ type: 'combo', count: world.combo, x, y });
  if (world.combo % 3 === 0) world.top.surgeCooldown = 0;
}
/** Everything a hit means apart from the bounce. `solo` hits (a shot of yours) score but do not extend the combo. */
function ring(
  world: World,
  part: Part,
  x: number,
  y: number,
  nx: number,
  ny: number,
  speed: number,
  loud: number,
  solo = false,
): void {
  part.lit = 1;
  part.hitAt = world.time;
  world.events.push({ type: 'part', kind: part.kind, id: part.id, x, y, nx, ny, speed });
  if (!solo) link(world, x, y);
  const pay = POINTS[part.kind] ?? 0;
  if (pay) awardPoints(world, pay, x, y);
  if (loud > 0) makeNoise(world, x, y, loud);
  const wind = (WINDS[part.kind] ?? 0) * (solo ? 0.6 : 1 + Math.min(world.combo, 10) * 0.08);
  if (wind) addSpin(world, wind);
}

// ---- Shapes ---------------------------------------------------------------------------------
const isSegment = (part: Part): boolean =>
  part.kind === 'sling' || part.kind === 'wall' || part.kind === 'gate' || part.kind === 'flipper';
const thickOf = (part: Part): number => (part.r > 0 ? part.r : THIN);
/** Seconds a flipper takes to come up. */
const upOf = (part: Part): number =>
  (FLIPPER.swing * Math.hypot(part.x2 - part.x, part.y2 - part.y)) / FLIPPER.tip;
/** Where the far end of a flipper is now. */
export function flipperTip(part: Part): Vec {
  const a = (part.side ?? 1) * FLIPPER.swing * part.state;
  const dx = part.x2 - part.x;
  const dy = part.y2 - part.y;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return { x: part.x + dx * c - dy * s, y: part.y + dx * s + dy * c };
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
function solid(part: Part, dx: number, dy: number): boolean {
  switch (part.kind) {
    case 'bumper':
    case 'sling':
    case 'post':
    case 'wall':
    case 'flipper':
      return true;
    case 'drop':
      return part.state < 1;
    case 'gate':
      return part.bank
        ? part.state < 1
        : (dx * (part.y2 - part.y) - dy * (part.x2 - part.x)) * (part.side ?? 1) <= 0;
    default:
      return false;
  }
}
/** The first solid part a moving circle meets. The answer is reused: read it before asking again. */
export function traceParts(
  world: World,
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
  for (const part of world.parts) {
    if (
      (only && part.kind !== only) ||
      (part.kind === 'flipper' &&
        part.state &&
        radius >= TOP_RADIUS / 2 &&
        memos.get(part)?.spent &&
        swinging(part))
    )
      continue;
    if (isSegment(part)) {
      const k = thickOf(part);
      if (part.kind === 'flipper') {
        const e = part.state ? flipperTip(part) : undefined;
        ex = e ? e.x : part.x2;
        ey = e ? e.y : part.y2;
      } else {
        ex = part.x2;
        ey = part.y2;
      }
      if (
        Math.max(part.x, ex) + k < lx ||
        Math.min(part.x, ex) - k > hx ||
        Math.max(part.y, ey) + k < ly ||
        Math.min(part.y, ey) - k > hy ||
        !solid(part, dx, dy)
      )
        continue;
      sweepCapsule(part.x, part.y, ex, ey, x0, y0, dx, dy, radius + k);
    } else {
      if (
        part.x + part.r < lx ||
        part.x - part.r > hx ||
        part.y + part.r < ly ||
        part.y - part.r > hy ||
        !solid(part, dx, dy)
      )
        continue;
      sweepCircle(x0 - part.x, y0 - part.y, dx, dy, radius + part.r);
    }
    if (bt < best) {
      best = bt;
      found.part = part;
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
export function pushOutOfParts(
  world: World,
  v: Vec,
  radius: number,
  hit?: (p: Part, nx: number, ny: number) => void,
  only?: PartKind,
): boolean {
  let moved = false;
  for (const part of world.parts) {
    if (only && part.kind !== only) continue;
    if (
      !isSegment(part) &&
      (Math.abs(part.x - v.x) > part.r + radius || Math.abs(part.y - v.y) > part.r + radius)
    )
      continue;
    if (part.kind === 'gate' && !part.bank) continue;
    if (!solid(part, 0, 0)) continue;
    let qx = part.x;
    let qy = part.y;
    const seg = isSegment(part);
    const R = radius + (seg ? thickOf(part) : part.r);
    if (seg) {
      const e = part.kind === 'flipper' ? flipperTip(part) : undefined;
      const ux = (e ? e.x : part.x2) - part.x;
      const uy = (e ? e.y : part.y2) - part.y;
      const k = clamp(((v.x - part.x) * ux + (v.y - part.y) * uy) / (ux * ux + uy * uy || 1), 0, 1);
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
    hit?.(part, nx, ny);
  }
  return moved;
}

// ---- Bounces --------------------------------------------------------------------------------
/** Changes the velocity of something that has just met a part, as that part would. `kick` is false for what should only reflect. */
function deflect(
  world: World,
  part: Part,
  v: { vx: number; vy: number },
  nx: number,
  ny: number,
  x: number,
  y: number,
  kick: boolean,
): number {
  const into = -(v.vx * nx + v.vy * ny);
  const fresh = world.time - part.hitAt > (part.kind === 'sling' ? SLING.rearm : BUMPER.rearm);
  const set = (out: number): void => {
    v.vx += nx * (out + into);
    v.vy += ny * (out + into);
  };
  switch (part.kind) {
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
      const o = memoOf(part).omega;
      const sx = -(y - part.y) * o;
      const sy = (x - part.x) * o;
      const lift = sx * nx + sy * ny;
      const closing = into + lift;
      if (closing <= 0 || (kick && memoOf(part).spent && lift > 0)) return into;
      if (lift > 60) {
        set(clamp(lift + closing * FLIPPER.live, FLIPPER.least, FLIPPER.most));
        if (kick) memoOf(part).spent = true;
      } else set(into * FLIPPER.rest);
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
export function strikeByTop(world: World, part: Part, nx: number, ny: number, x: number, y: number): number {
  const top = world.top;
  const since = world.time - part.hitAt;
  const into = deflect(world, part, top, nx, ny, x, y, true);
  const lift = part.kind === 'flipper' && memoOf(part).omega !== 0;
  if (part.kind === 'drop') {
    fell(world, part);
    ring(world, part, x, y, nx, ny, into, HARD.drop!);
    settle(world, part);
    return into;
  }
  // Something you lean on or slide along must not chatter.
  const again = part.kind === 'wall' || part.kind === 'gate' ? 0.35 : 0.09;
  if (since < again || (into < 45 && !lift && part.kind !== 'bumper')) {
    part.hitAt = part.kind === 'wall' ? world.time : part.hitAt;
    return into;
  }
  if (
    part.kind === 'wall' ||
    part.kind === 'gate' ||
    part.kind === 'post' ||
    (part.kind === 'flipper' && !lift) ||
    (part.kind === 'sling' && into <= SLING.trigger)
  ) {
    part.lit = Math.max(part.lit, clamp(into / 600, 0.2, 0.8));
    part.hitAt = world.time;
    world.events.push({ type: 'part', kind: part.kind, id: part.id, x, y, nx, ny, speed: into });
    if (into > 250) makeNoise(world, x, y, HARD[part.kind]!);
    return into;
  }
  ring(world, part, x, y, nx, ny, Math.max(into, Math.hypot(top.vx, top.vy)), HARD[part.kind] ?? 0.3);
  return into;
}
/** One of your shots has met a part. Bumpers and slings hand it one more point of strength, once. Returns false if the shot is finished. */
export function strikeByShot(
  world: World,
  shot: Shot,
  part: Part,
  nx: number,
  ny: number,
  x: number,
  y: number,
): boolean {
  const v = Math.hypot(shot.vx, shot.vy) || 1;
  const into = deflect(world, part, shot, nx, ny, x, y, false);
  if (part.kind === 'drop') fell(world, part);
  const lively = part.kind === 'bumper' || part.kind === 'sling';
  if (world.time - part.hitAt > 0.05) {
    if (part.kind === 'wall' || part.kind === 'gate' || part.kind === 'post' || part.kind === 'flipper') {
      part.lit = Math.max(part.lit, 0.4);
      part.hitAt = world.time;
      world.events.push({ type: 'ricochet', x, y });
    } else ring(world, part, x, y, nx, ny, into, HARD[part.kind] ?? 0.2, true);
  }
  if (part.kind === 'drop') settle(world, part);
  // A shot never dies of a bounce, only of time and distance.
  const to = Math.hypot(shot.vx, shot.vy) || 1;
  const keep = lively ? v : v * 0.92;
  shot.vx *= keep / to;
  shot.vy *= keep / to;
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
export function rollOver(world: World, x0: number, y0: number, x1: number, y1: number): void {
  const top = world.top;
  for (const part of world.parts) {
    if (part.kind !== 'lane' && part.kind !== 'spinner' && part.kind !== 'crystal' && part.kind !== 'saucer')
      continue;
    const reach = part.r + TOP_RADIUS;
    if (Math.abs(part.x - x1) > reach + 30 || Math.abs(part.y - y1) > reach + 30) continue;
    const d = near(part, x0, y0, x1, y1);
    const v = Math.hypot(top.vx, top.vy);
    const m = memoOf(part);
    const nx = v > 1 ? top.vx / v : 0;
    const ny = v > 1 ? top.vy / v : -1;
    if (part.kind === 'lane') {
      if (d > Math.max(10, part.r) + 6 || part.state === 1) continue;
      part.state = 1;
      m.back = part.bank ? Infinity : world.time + RETURN_AFTER.lane;
      ring(world, part, part.x, part.y, nx, ny, v, 0.1);
      settle(world, part);
    } else if (part.kind === 'crystal') {
      if (d > reach || part.state === 1 || !part.power || top.held.length >= 3) continue;
      part.state = 1;
      m.back = part.bank ? Infinity : world.time + RETURN_AFTER.crystal;
      top.held.push({ power: part.power, hot: false });
      ring(world, part, part.x, part.y, nx, ny, v, 0.1);
      world.events.push({
        type: 'catch',
        power: part.power,
        hot: false,
        count: top.held.length,
        x: part.x,
        y: part.y,
      });
      if (top.held.length === 3) world.events.push({ type: 'field-full' });
    } else if (part.kind === 'spinner') {
      if (d > part.r + 6) {
        m.near = false;
        continue;
      }
      if (m.near) continue;
      m.near = true;
      const way = part.state < 0 ? -1 : 1;
      part.state = way * clamp(Math.abs(part.state) * 0.5 + v / 14, 14, 62);
      ring(world, part, part.x, part.y, nx, ny, v, 0.3);
      if (top.mode === 'free' && v > 80) {
        top.vx += nx * 70;
        top.vy += ny * 70;
      }
    } else {
      if (top.mode !== 'free' || d > part.r * 0.85 || world.time < m.rest || m.holding) continue;
      if (v > SAUCER.takes) {
        if (world.time - part.hitAt > 0.3) {
          part.hitAt = world.time;
          part.lit = 0.4;
          top.vx += (part.x - top.x) * 1.5;
          top.vy += (part.y - top.y) * 1.5;
        }
        continue;
      } // too fast: it rattles the rim and goes on
      grabTop(world, SAUCER.holds);
      m.holding = true;
      part.state = SAUCER.holds;
      ring(world, part, part.x, part.y, nx, ny, v, 0.2);
      return;
    }
  }
}
function fell(world: World, part: Part): void {
  part.state = 1;
  memoOf(part).back = part.bank ? Infinity : world.time + RETURN_AFTER.drop;
}
/** Has that finished its set? Then it pays, opens its gates, brings back its crystals, and begins again later. */
function settle(world: World, part: Part): void {
  if (!part.bank) return;
  const all = world.parts.filter(
    (otherPart) => otherPart.bank === part.bank && (otherPart.kind === 'drop' || otherPart.kind === 'lane'),
  );
  if (all.some((otherPart) => otherPart.state < 1)) return;
  let x = 0;
  let y = 0;
  for (const otherPart of all) {
    x += otherPart.x / all.length;
    y += otherPart.y / all.length;
    otherPart.lit = 1;
    memoOf(otherPart).back = world.time + RETURN_AFTER[otherPart.kind as 'drop' | 'lane'];
  }
  for (const otherPart of world.parts)
    if (otherPart.bank === part.bank) {
      if (otherPart.kind === 'gate' && otherPart.state < 1) {
        otherPart.state = 1;
        otherPart.lit = 1;
        otherPart.hitAt = world.time;
      } else if (otherPart.kind === 'crystal') {
        otherPart.state = 0;
        otherPart.lit = 1;
      }
    }
  world.events.push({ type: 'bank-cleared', bank: part.bank, x, y });
  awardPoints(world, POINTS.set!, x, y);
  addSpin(world, 0.14);
  makeNoise(world, x, y, 0.9);
}

// ---- Flippers and wells ---------------------------------------------------------------------
/** Where the top is, seen from a flipper: true if swinging now would send it somewhere. */
function reached(part: Part, x: number, y: number): boolean {
  const len = Math.hypot(part.x2 - part.x, part.y2 - part.y);
  const d = Math.hypot(x - part.x, y - part.y);
  if (d > len + TOP_RADIUS + 8 || d < 14) return false;
  const ahead =
    shortestTurn(angleOf(part.x2 - part.x, part.y2 - part.y), angleOf(x - part.x, y - part.y)) *
    (part.side ?? 1);
  const wide = Math.asin(Math.min(1, (TOP_RADIUS + thickOf(part)) / d));
  return ahead > -0.12 && ahead < FLIPPER.swing + wide * 0.85;
}
/** Down, or nearly, and not already on its way up. */
const ready = (part: Part): boolean => part.state < 0.3 && !swinging(part);
/** Would Z swing a flipper just now? For prompts, bots and lamps. */
export function flipperInReach(world: World): Part | undefined {
  const top = world.top;
  if (top.mode !== 'free' && top.mode !== 'rail') return undefined;
  return world.parts.find(
    (part) =>
      part.kind === 'flipper' &&
      Math.abs(part.x - top.x) < 260 &&
      Math.abs(part.y - top.y) < 260 &&
      ready(part) &&
      (reached(part, top.x, top.y) || reached(part, top.x + top.vx * 0.07, top.y + top.vy * 0.07)),
  );
}
/** Swings whatever flippers have the top in reach. False if none do. */
export function swingFlipper(world: World): boolean {
  const first = flipperInReach(world);
  if (!first) return false;
  const top = world.top;
  for (const part of world.parts)
    if (
      part === first ||
      (part.kind === 'flipper' &&
        ready(part) &&
        Math.hypot(part.x - top.x, part.y - top.y) < 320 &&
        reached(part, top.x, top.y))
    ) {
      memoOf(part).omega = ((part.side ?? 1) * FLIPPER.swing) / upOf(part);
      memoOf(part).spent = false;
      part.lit = 1;
      const e = flipperTip(part);
      world.events.push({
        type: 'part',
        kind: 'flipper',
        id: part.id,
        x: e.x,
        y: e.y,
        nx: 0,
        ny: 0,
        speed: 0,
      });
    }
  return true;
}
export const swinging = (part: Part): boolean =>
  (memos.get(part)?.omega ?? 0) !== 0 && memos.get(part)!.omega * (part.side ?? 1) > 0;
/** How hard something pulls at distance d when it pulls `strength` at half its reach. Never so hard near the middle that you cannot leave. */
export const falloff = (d: number, reach: number): number => {
  const u = d / reach;
  return u >= 1 ? 0 : Math.min(1.25, 2 * (1 - u)) * Math.min(1, u / 0.12);
};
/** Acceleration at a point from every well. Adds into `out`. */
export function addWellPull(world: World, x: number, y: number, out: Vec): void {
  for (const part of world.parts)
    if (part.kind === 'well') {
      const dx = part.x - x;
      const dy = part.y - y;
      const d = Math.hypot(dx, dy);
      if (d >= part.r || d < 1e-3) continue;
      const a = ((Math.abs(part.state) <= 3 ? part.state * WELL.pull : part.state) * falloff(d, part.r)) / d;
      out.x += dx * a;
      out.y += dy * a;
    }
}
function whip(world: World, part: Part): void {
  const top = world.top;
  const m = memoOf(part);
  const dx = top.x - part.x;
  const dy = top.y - part.y;
  const d = Math.hypot(dx, dy);
  if (d >= part.r || top.mode !== 'free') {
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
  const v = Math.hypot(top.vx, top.vy);
  part.lit = Math.max(part.lit, 0.35 * (1 - d / part.r));
  if (
    Math.abs(m.swept) > WELL.sweep &&
    d > part.r * 0.55 &&
    (top.vx * dx + top.vy * dy) / d > v * 0.55 &&
    world.time - part.hitAt > 1 &&
    v > 120
  ) {
    top.vx += (top.vx / v) * WELL.throws;
    top.vy += (top.vy / v) * WELL.throws;
    ring(world, part, top.x, top.y, top.vx / v, top.vy / v, v + WELL.throws, 0.3);
    m.swept = 0;
  }
}

// ---- Each tick ------------------------------------------------------------------------------
export function updateParts(world: World, dt: number): void {
  const top = world.top;
  if (world.combo > 0 && world.time - (comboAt.get(world) ?? world.time) > COMBO_FOR) world.combo = 0;
  for (const part of world.parts) {
    part.lit = Math.max(0, part.lit - dt * 2.5);
    switch (part.kind) {
      case 'flipper': {
        const m = memoOf(part);
        if (m.omega && m.omega * (part.side ?? 1) > 0) {
          part.state = Math.min(1, part.state + dt / upOf(part));
          if (part.state >= 1) {
            m.omega = 0;
            m.stay = FLIPPER.stay;
          }
        } else if (m.stay > 0) m.stay -= dt;
        else if (part.state > 0) {
          part.state = Math.max(0, part.state - dt / FLIPPER.down);
          m.omega = part.state > 0 ? (-(part.side ?? 1) * FLIPPER.swing) / FLIPPER.down : 0;
        } else m.omega = 0;
        break;
      }
      case 'spinner': {
        if (!part.state) break;
        const m = memoOf(part);
        m.turns += Math.abs(part.state) * dt;
        if (m.turns > Math.PI * 2) {
          m.turns -= Math.PI * 2;
          awardPoints(world, POINTS.turn!, part.x, part.y);
        }
        part.state *= Math.exp(-dt * 0.9);
        if (Math.abs(part.state) < 0.5) part.state = 0;
        break;
      }
      case 'drop':
      case 'lane':
        if (
          part.state === 1 &&
          world.time >= memoOf(part).back &&
          Math.hypot(top.x - part.x, top.y - part.y) > part.r + TOP_RADIUS + 6
        ) {
          part.state = 0;
          part.lit = 0.5;
        }
        break;
      case 'crystal':
        if (
          part.state === 1 &&
          world.time >= (memos.get(part)?.back ?? Infinity) &&
          Math.hypot(top.x - part.x, top.y - part.y) > 160
        ) {
          part.state = 0;
          part.lit = 1;
        }
        break;
      case 'well':
        whip(world, part);
        break;
      case 'saucer': {
        const m = memos.get(part);
        if (!m?.holding) {
          part.state = 0;
          break;
        }
        if (top.mode !== 'held' || Math.hypot(top.x - part.x, top.y - part.y) > part.r + 40) {
          m.holding = false;
          part.state = 0;
          break;
        }
        const k = 1 - Math.exp(-dt * 16);
        top.x += (part.x - top.x) * k;
        top.y += (part.y - top.y) * k;
        part.state = Math.max(0, grabTimeLeft(world));
        part.lit = Math.max(part.lit, 1 - part.state / SAUCER.holds);
        if (part.state <= 0) {
          m.holding = false;
          m.rest = world.time + SAUCER.rests;
          const nx = Math.sin(part.angle);
          const ny = -Math.cos(part.angle);
          releaseTop(world, nx * SAUCER.fires, ny * SAUCER.fires);
          part.lit = 1;
          part.hitAt = world.time;
          const event: GameEvent = {
            type: 'part',
            kind: 'saucer',
            id: part.id,
            x: part.x,
            y: part.y,
            nx,
            ny,
            speed: SAUCER.fires,
          };
          world.events.push(event);
          makeNoise(world, part.x, part.y, 0.8);
        }
        break;
      }
    }
  }
}
