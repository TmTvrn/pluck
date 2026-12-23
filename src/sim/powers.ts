// OWNER: Mechanic. The field, the five powers, and everything you throw.
import { angleOf, clamp, shortestTurn } from '../types.ts';
import type { Held, Hold, Intent, Minion, Power, Shot, HoldImpact, Top, Vec, World } from '../types.ts';
import { damageCell, damageOrgan, mid, stunOrgan, traceHold, traceHolds } from './holds/index.ts';
import { MINION_R, damageMinion, traceMinions } from './hostiles.ts';
import { POINTS, award, strikeByShot, traceParts } from './parts.ts';
import {
  BODY,
  holdInReach,
  kickBack,
  launchTop,
  leaning,
  makeNoise,
  isPiercing,
  isSinging,
  windUp,
} from './top.ts';

export const FIELD = {
  /** From the top's centre. */ reach: 48,
  hot: 0.14,
  capacity: 3,
  /** Seconds of breath, empty-handed and carrying. */ breath: 1.2,
  carrying: 2.4,
  recover: 0.85,
  rest: 0.22,
  open: 0.1,
  least: 0.14,
  gap: 0.07,
} as const;
export const THROW = {
  speed: 700,
  hot: 910,
  life: 1.5,
  assist: (38 * Math.PI) / 180,
  reach: 760,
  splinters: 3,
  splinterLife: 0.95,
} as const;
/** `close`: how near a free top must be to be flung by its own burst, and how fast. */
export const BLAST = { r: 98, hot: 136, close: 150, fling: 560 } as const;
/** Seconds each lasts when worn; hot ones half as long again. */
export const WORN: Record<Power, number> = { push: 30, split: 7, bore: 0.42, burst: 0, mend: 0 };
export const BLADES = { r: 54, turn: 5.4, size: 15 } as const;
export const MENDS = { spin: 0.3, stun: 1.7, stunHot: 2.6 } as const;
const CLEAR = 230;

interface Pocket {
  held: boolean;
  /** X has been pressed and the field has yet to answer. */ want: boolean;
  rest: number;
  toss: number;
  next: number;
  wear: number;
  caught: boolean;
}
const pockets = new WeakMap<Top, Pocket>();
const pocketOf = (s: Top): Pocket => {
  let p = pockets.get(s);
  if (!p) {
    p = { held: false, want: false, rest: 0, toss: 0, next: 0, wear: 0, caught: false };
    pockets.set(s, p);
  }
  return p;
};
/** What a shot has already been given: a bumper strengthens it once, and only so many bounces are worth following. */
interface Flight {
  fed: boolean;
  bounces: number;
}
const flights = new WeakMap<Shot, Flight>();
const flightOf = (q: Shot): Flight => {
  let f = flights.get(q);
  if (!f) {
    f = { fed: false, bounces: 0 };
    flights.set(q, f);
  }
  return f;
};

export function updatePowers(w: World, dt: number, i: Intent): void {
  const s = w.top;
  const p = pocketOf(s);
  if (s.mode === 'down') {
    p.toss = 0;
    p.want = false;
    p.held = i.field;
    return;
  }
  p.rest = Math.max(0, p.rest - dt);
  p.next = Math.max(0, p.next - dt);
  p.wear = i.wear ? 0.15 : Math.max(0, p.wear - dt);
  if (i.field && !p.held) p.want = true;
  if (!i.field && p.held) {
    p.toss = s.held.length;
    p.next = 0;
  }
  if (!i.field) p.want = false;
  p.held = i.field;
  if (s.fieldUp && (!i.field || s.breath <= 0)) {
    s.fieldUp = false;
    s.fieldTime = 0;
    p.rest = p.caught ? 0 : FIELD.rest;
    w.events.push({ type: 'field-close' });
  }
  // Out of breath with X still down: what you carry stays in hand, but nothing new is caught until you press again.
  if (p.want && !s.fieldUp && s.breath > FIELD.least) {
    p.want = false;
    p.caught = false;
    s.fieldUp = true;
    s.fieldTime = 0;
    s.breath -= FIELD.open;
    w.events.push({ type: 'field-open' });
  }
  if (s.fieldUp) {
    s.fieldTime += dt;
    s.breath = Math.max(0, s.breath - dt / (s.held.length ? FIELD.carrying : FIELD.breath));
    gather(w, s, p);
  } else if (p.rest <= 0) s.breath = Math.min(1, s.breath + dt / FIELD.recover);
  if (p.toss > 0 && p.next <= 0) {
    const h = s.held.shift();
    p.toss = h ? p.toss - 1 : 0;
    p.next = FIELD.gap;
    if (h) hurl(w, s, h);
  }
  if (p.wear > 0 && s.held.length) {
    p.wear = 0;
    wear(w, s, s.held.pop()!);
    p.toss = Math.min(p.toss, s.held.length);
  }
  wearing(w, s, dt);
}

/** Any crystal that touches the field is yours. Black glass passes straight through. */
function gather(w: World, s: Top, p: Pocket): void {
  for (let n = w.shots.length - 1; n >= 0 && s.held.length < FIELD.capacity; n--) {
    const q = w.shots[n]!;
    if (q.fromPlayer || !q.power || q.ring || Math.hypot(q.x - s.x, q.y - s.y) > FIELD.reach + q.r) continue;
    const hot = s.fieldTime <= FIELD.hot;
    w.shots.splice(n, 1);
    s.held.push({ power: q.power, hot });
    p.caught = true;
    s.breath = Math.min(1, s.breath + (hot ? 0.45 : 0.2));
    if (hot) {
      windUp(w, 0.075);
      award(w, POINTS.hot!, q.x, q.y);
    }
    w.events.push({ type: 'catch', power: q.power, hot, count: s.held.length, x: q.x, y: q.y });
    if (s.held.length === FIELD.capacity) w.events.push({ type: 'field-full' });
  }
}

// ---- Throwing -------------------------------------------------------------------------------
const STRENGTH: Record<Power, [number, number]> = {
  push: [1, 2],
  split: [1, 1],
  bore: [3, 5],
  burst: [1, 1],
  mend: [1, 1],
};
const SIZE: Record<Power, number> = { push: 12, split: 11, bore: 10, burst: 14, mend: 12 };
function hurl(w: World, s: Top, h: Held): void {
  const a = aimThrow(w, s);
  const loud = isSinging(w);
  const v = (h.hot ? THROW.hot : THROW.speed) * (loud ? 1.12 : 1);
  const x = s.x + Math.sin(a) * BODY;
  const y = s.y - Math.cos(a) * BODY;
  // A singing top puts one more point into whatever counts them, and a bigger blast into a burst.
  w.shots.push({
    id: w.nextId++,
    x,
    y,
    vx: Math.sin(a) * v,
    vy: -Math.cos(a) * v,
    r: SIZE[h.power],
    power: h.power,
    fromPlayer: true,
    hot: h.hot,
    strength: STRENGTH[h.power][h.hot ? 1 : 0] + (loud ? 1 : 0),
    age: 0,
    life: THROW.life,
  });
  s.recoil = 1;
  kickBack(s, a, 260);
  makeNoise(w, s.x, s.y, 0.35);
  w.events.push({ type: 'throw', power: h.power, hot: h.hot, x, y, angle: a });
}
/** Riding, or hands off the arrows: at the Hold. Otherwise the arrows aim, and a target nearly in line finishes the job. */
export function aimThrow(w: World, s: Top = w.top): number {
  const c = holdInReach(w);
  const arrows = leaning(s);
  if (c && (s.mode === 'rail' || !arrows)) return angleOf(c.x - s.x, c.y - s.y);
  const want = s.mode !== 'rail' && arrows ? angleOf(arrows.x, arrows.y) : s.facing;
  let best = want;
  let least = Infinity;
  const offer = (x: number, y: number, bias: number): void => {
    const dx = x - s.x;
    const dy = y - s.y;
    const d = Math.hypot(dx, dy);
    if (d > THROW.reach || d < 1) return;
    const a = angleOf(dx, dy);
    const off = Math.abs(shortestTurn(want, a));
    if (off > THROW.assist) return;
    const cost = off * 300 + d + bias;
    if (cost < least) {
      least = cost;
      best = a;
    }
  };
  for (const d of w.minions) if (d.mode !== 'docked' && d.hp > 0) offer(d.x, d.y, 0);
  for (const h of w.holds) {
    if (h.freedAt !== undefined || Math.hypot(h.x - s.x, h.y - s.y) > THROW.reach + 300) continue;
    offer(h.x, h.y, traceHold(h, s.x, s.y, h.x, h.y, 11)?.kind === 'organ' ? -340 : 60);
    for (const q of h.cells)
      if (q.hp > 0) {
        const m = mid(q);
        offer(m.x, m.y, 40);
      }
  }
  for (const p of w.parts) if (p.kind === 'drop' && p.state < 1) offer(p.x, p.y, 120);
  return best;
}

/** Moves shots with mine === true and resolves what they hit. */
export function updateThrown(w: World, dt: number): void {
  let made: Shot[] | undefined;
  let spent = false;
  const add = (q: Shot): void => {
    (made ??= []).push(q);
  };
  for (const q of w.shots) {
    if (!q.fromPlayer) continue;
    if (!fly(w, q, dt, add)) {
      q.life = -1;
      spent = true;
    }
  }
  if (spent) w.shots = w.shots.filter((q) => !q.fromPlayer || q.life >= 0);
  if (made) for (const q of made) w.shots.push(q);
}
type Add = (q: Shot) => void;
/** Returns false once it is spent. */
function fly(w: World, q: Shot, dt: number, add: Add): boolean {
  q.age += dt;
  if (q.age >= q.life) return false;
  // Splinters are thrown up off the wall and fall back on to the cells beside it.
  if (q.splinter && q.firedBy) {
    const c = w.holds.find((k) => k.id === q.firedBy);
    if (c) {
      const dx = c.x - q.x;
      const dy = c.y - q.y;
      const d = Math.hypot(dx, dy) || 1;
      q.vx += (dx / d) * 1150 * dt;
      q.vy += (dy / d) * 1150 * dt;
    }
  }
  let left = 1;
  for (let n = 0; n < 8 && left > 1e-6; n++) {
    const x0 = q.x;
    const y0 = q.y;
    const x1 = x0 + q.vx * dt * left;
    const y1 = y0 + q.vy * dt * left;
    const wall = q.power === 'mend' ? organOnly(w, q, x1, y1) : traceHolds(w, x0, y0, x1, y1, q.r);
    const minion = traceMinions(w, x0, y0, x1, y1, q.r);
    const part = traceParts(w, x0, y0, x1, y1, q.r);
    const t = Math.min(wall ? wall.t : 2, minion ? minion.t : 2, part ? part.t : 2);
    if (t > 1) {
      q.x = x1;
      q.y = y1;
      return true;
    }
    q.x = x0 + (x1 - x0) * t;
    q.y = y0 + (y1 - y0) * t;
    left *= 1 - t;
    if (part?.part && part.t <= t) {
      if (!ricochet(w, q, part.part, part.nx, part.ny, part.x, part.y)) return false;
    } else if (minion && minion.t <= t) {
      if (!strikeMinion(w, q, minion.minion, minion, add)) return false;
    } else if (!strike(w, q, wall!, add)) return false;
  }
  return true;
}
/** A bank shot. The first bumper or sling hands it one more point of strength and turns it, a little, toward a Hold it was nearly aimed at. */
function ricochet(
  w: World,
  q: Shot,
  p: Parameters<typeof strikeByShot>[2],
  nx: number,
  ny: number,
  x: number,
  y: number,
): boolean {
  if (q.power === 'burst' && p.kind !== 'bumper' && p.kind !== 'sling') {
    blast(w, { x, y }, q);
    return false;
  }
  const f = flightOf(q);
  q.x += nx * 0.05;
  q.y += ny * 0.05;
  const lively = p.kind === 'bumper' || p.kind === 'sling';
  strikeByShot(w, q, p, nx, ny, x, y);
  if (++f.bounces > 6) return false;
  if (!lively || q.splinter) return true;
  if (!f.fed) {
    f.fed = true;
    q.strength++;
    q.vx *= 1.15;
    q.vy *= 1.15;
    q.life = Math.max(q.life, q.age + 0.9);
  }
  const v = Math.hypot(q.vx, q.vy);
  const a = angleOf(q.vx, q.vy);
  let to = 0;
  let least = 0.85;
  for (const h of w.holds) {
    if (h.freedAt !== undefined || !h.awake || Math.hypot(h.x - q.x, h.y - q.y) > THROW.reach) continue;
    const off = shortestTurn(a, angleOf(h.x - q.x, h.y - q.y));
    if (Math.abs(off) < least) {
      least = Math.abs(off);
      to = off;
    }
  }
  const b = a + clamp(to, -0.6, 0.6);
  q.vx = Math.sin(b) * v;
  q.vy = -Math.cos(b) * v;
  return true;
}
/** Mending slips between the cells: it is not there to break anything. */
function organOnly(w: World, q: Shot, x1: number, y1: number): HoldImpact | undefined {
  for (const h of w.holds) {
    if (h.freedAt !== undefined || Math.abs(h.x - q.x) > 260 || Math.abs(h.y - q.y) > 260) continue;
    const hit = traceHold(h, q.x, q.y, x1, y1, q.r, true);
    if (hit) return hit;
  }
  return undefined;
}
/** Hurts an organ, and winds you up if it told. */
function wound(w: World, h: Hold, amount: number, x: number, y: number): void {
  const hp = h.organ.hp;
  damageOrgan(w, h, amount, x, y);
  if (h.organ.hp < hp) windUp(w, 0.07 + 0.03 * Math.min(3, hp - h.organ.hp));
}
function strike(w: World, q: Shot, hit: HoldImpact, add: Add): boolean {
  const h = hit.hold;
  const power = q.power;
  makeNoise(w, hit.x, hit.y, 0.6);
  if (power === 'burst') {
    blast(w, hit, q, hit);
    return false;
  }
  if (hit.kind === 'organ') {
    if (power === 'mend') {
      stunOrgan(w, h, (q.hot ? MENDS.stunHot : MENDS.stun) + (q.strength > 1 ? 0.6 : 0));
      return false;
    }
    wound(w, h, q.hot ? 2 : 1, hit.x, hit.y);
    if (power === 'split' && !q.splinter) shatter(w, q, hit, undefined, add);
    return false;
  }
  // A splinter chips. Everything else goes through one cell for each point of strength it has.
  if (q.splinter) {
    damageCell(w, h, hit.cell, q.strength);
    w.events.push({ type: 'ricochet', x: hit.x, y: hit.y });
    return false;
  }
  if (power === 'split') {
    damageCell(w, h, hit.cell, 1 + Number(q.strength > 1));
    shatter(w, q, hit, h.id, add);
    return false;
  }
  damageCell(w, h, hit.cell, 2);
  if ((h.cells[hit.cell]?.hp ?? 0) > 0) return false;
  q.strength--;
  return q.strength > 0;
}
/** One generation only: splinters never split. Reflected off the face they struck. */
function shatter(
  w: World,
  q: Shot,
  hit: Vec & { nx: number; ny: number },
  from: string | undefined,
  add: Add,
): void {
  const v = Math.hypot(q.vx, q.vy) || 1;
  const dx = q.vx / v;
  const dy = q.vy / v;
  const dot = dx * hit.nx + dy * hit.ny;
  const normal = angleOf(hit.nx, hit.ny);
  const mirror = dot < 0 ? angleOf(dx - 2 * dot * hit.nx, dy - 2 * dot * hit.ny) : normal;
  const tilt = clamp(shortestTurn(normal, mirror), -0.35, 0.35);
  for (let n = 0; n < THROW.splinters; n++) {
    const k = n - (THROW.splinters - 1) / 2;
    const a = normal + tilt + k * (from ? 0.82 : 0.62);
    const speed = from ? (k ? 310 : 220) : 500;
    add({
      id: w.nextId++,
      x: hit.x + hit.nx * 9,
      y: hit.y + hit.ny * 9,
      vx: Math.sin(a) * speed,
      vy: -Math.cos(a) * speed,
      r: 7,
      power: 'split',
      fromPlayer: true,
      hot: q.hot,
      strength: q.hot ? 2 : 1,
      age: 0,
      life: from ? THROW.splinterLife : 0.36,
      splinter: true,
      ...(from ? { firedBy: from } : {}),
    });
  }
}
function blast(w: World, p: Vec, q: Shot, struck?: HoldImpact): void {
  const R = (q.hot ? BLAST.hot : BLAST.r) * (q.strength > 1 ? 1.18 : 1);
  const s = w.top;
  w.events.push({ type: 'blast', x: p.x, y: p.y, r: R });
  makeNoise(w, p.x, p.y, 1);
  if (struck?.kind === 'cell') damageCell(w, struck.hold, struck.cell, 2);
  for (const h of w.holds) {
    if (h.freedAt !== undefined) continue;
    const d = Math.hypot(p.x - h.x, p.y - h.y);
    if (d > R + 520) continue;
    h.cells.forEach((c, n) => {
      if (c.hp <= 0) return;
      const m = mid(c);
      if (Math.hypot(m.x - p.x, m.y - p.y) <= R + (c.kind === 'gem' ? c.r * 0.5 : 0)) damageCell(w, h, n, 2);
    });
    // An organ behind standing cells is shielded; one the blast can see is not.
    if (d - h.organ.r <= R * 0.55 || (struck?.kind === 'organ' && struck.hold === h))
      wound(
        w,
        h,
        q.hot ? 2 : 1,
        h.x + ((p.x - h.x) / (d || 1)) * h.organ.r,
        h.y + ((p.y - h.y) / (d || 1)) * h.organ.r,
      );
  }
  for (const t of w.parts)
    if (t.kind === 'drop' && t.state < 1 && Math.hypot(t.x - p.x, t.y - p.y) < R)
      strikeByShot(w, { ...q }, t, 0, -1, t.x, t.y);
  sweep(w, p, R + 28, 2, 420);
  const dx = s.x - p.x;
  const dy = s.y - p.y;
  const far = Math.hypot(dx, dy) || 1;
  if (far < BLAST.close) {
    const k = BLAST.fling * (1.15 - (0.5 * far) / BLAST.close);
    if (!launchTop(w, (dx / far) * k, (dy / far) * k)) kickBack(s, angleOf(-dx, -dy), 260);
  }
}
function sweep(w: World, p: Vec, R: number, amount: number, force: number): void {
  for (const d of w.minions) {
    const dx = d.x - p.x;
    const dy = d.y - p.y;
    const far = Math.hypot(dx, dy) || 1;
    if (d.hp <= 0 || d.mode === 'docked' || far > R + MINION_R[d.kind]) continue;
    const k = force * (1 - (0.5 * far) / R);
    damageMinion(w, d, amount, (dx / far) * k, (dy / far) * k);
  }
}
function strikeMinion(w: World, q: Shot, d: Minion, hit: Vec, add: Add): boolean {
  if (q.power === 'burst') {
    blast(w, hit, q);
    return false;
  }
  const v = Math.hypot(q.vx, q.vy) || 1;
  const nx = q.x - d.x;
  const ny = q.y - d.y;
  const l = Math.hypot(nx, ny) || 1;
  damageMinion(w, d, q.splinter || q.power === 'mend' ? 1 : q.hot ? 3 : 2, (q.vx / v) * 90, (q.vy / v) * 90);
  windUp(w, 0.02);
  if (q.power === 'split' && !q.splinter)
    shatter(w, q, { x: hit.x, y: hit.y, nx: nx / l, ny: ny / l }, undefined, add);
  // Only what is left standing stops a bore; it goes on through the rest.
  return (q.power === 'bore' || q.power === 'push') && --q.strength > 0 && d.hp <= 0;
}

// ---- Wearing --------------------------------------------------------------------------------
function wear(w: World, s: Top, h: Held): void {
  if (s.worn) w.events.push({ type: 'worn-out', power: s.worn.power });
  s.worn = undefined;
  const left = WORN[h.power] * (h.hot ? 1.5 : 1);
  if (left > 0) s.worn = { power: h.power, left };
  w.events.push({ type: 'wear', power: h.power, x: s.x, y: s.y });
  if (h.power === 'mend') {
    windUp(w, MENDS.spin * (h.hot ? 1.3 : 1));
    s.breath = 1;
    s.surgeCooldown = 0;
  } else if (h.power === 'burst') {
    const R = h.hot ? CLEAR * 1.35 : CLEAR;
    w.shots = w.shots.filter(
      (q) =>
        q.fromPlayer ||
        (q.ring
          ? Math.abs(Math.hypot(q.x - s.x, q.y - s.y) - q.r) > R
          : Math.hypot(q.x - s.x, q.y - s.y) > R),
    );
    sweep(w, s, R, 1, 380);
    makeNoise(w, s.x, s.y, 1);
    w.events.push({ type: 'clear-glass', x: s.x, y: s.y, r: R });
  } else if (h.power === 'bore' && s.mode === 'free') {
    const a = leaning(s);
    const f = a ? angleOf(a.x, a.y) : s.facing;
    s.vx = Math.sin(f) * 940;
    s.vy = -Math.cos(f) * 940;
  }
}
/** Where the two worn blades are, for whoever draws them. */
export const bladesOf = (w: World): Vec[] =>
  w.top.worn?.power === 'split'
    ? [0, Math.PI].map((k) => ({
        x: w.top.x + Math.sin(w.time * BLADES.turn + k) * BLADES.r,
        y: w.top.y - Math.cos(w.time * BLADES.turn + k) * BLADES.r,
      }))
    : [];
const cut = new WeakMap<Minion, number>();
function slice(w: World, p: Vec, reach: number, amount: number, push: number): void {
  for (const d of w.minions) {
    if (
      d.hp <= 0 ||
      d.mode === 'docked' ||
      Math.hypot(d.x - p.x, d.y - p.y) > reach + MINION_R[d.kind] ||
      w.time - (cut.get(d) ?? -9) < 0.3
    )
      continue;
    cut.set(d, w.time);
    const a = angleOf(d.x - w.top.x, d.y - w.top.y);
    damageMinion(w, d, amount, Math.sin(a) * push, -Math.cos(a) * push);
  }
}
/** Cells a worn blade or a boring dash has cut lately, so one pass is one cut. */
const carved = new WeakMap<object, number>();
function carve(w: World, p: Vec, reach: number, amount: number, again: number): void {
  for (const h of w.holds) {
    if (h.freedAt !== undefined || Math.hypot(h.x - p.x, h.y - p.y) > 420) continue;
    h.cells.forEach((c, n) => {
      if (c.hp <= 0 || w.time - (carved.get(c) ?? -9) < again) return;
      const m = mid(c);
      if (Math.hypot(m.x - p.x, m.y - p.y) > reach + (c.kind === 'gem' ? c.r : c.thickness / 2 + 6)) return;
      carved.set(c, w.time);
      damageCell(w, h, n, amount);
    });
  }
}
/** A dash straight through an open organ is a blow like any other. */
function lance(w: World, s: Top): void {
  for (const h of w.holds) {
    const o = h.organ;
    if (
      h.freedAt !== undefined ||
      (o.open <= 0.35 && o.stunLeft <= 0) ||
      Math.hypot(h.x - s.x, h.y - s.y) > o.r + BODY ||
      w.time - (carved.get(o) ?? -9) < 1
    )
      continue;
    carved.set(o, w.time);
    wound(w, h, 2, s.x, s.y);
  }
}
function wearing(w: World, s: Top, dt: number): void {
  const q = s.worn;
  if (!q) return;
  q.left -= dt;
  if (q.left <= 0) {
    s.worn = undefined;
    w.events.push({ type: 'worn-out', power: q.power });
    return;
  }
  if (isPiercing(s)) {
    slice(w, s, 34, 3, 200);
    carve(w, s, BODY, 2, 0.5);
    lance(w, s);
  } else if (q.power === 'split')
    for (const b of bladesOf(w)) {
      slice(w, b, BLADES.size, 1, 160);
      carve(w, b, BLADES.size, 1, 0.55);
      // Blades cut glass out of the air. Crystals they leave alone: those are for catching.
      for (let n = w.shots.length - 1; n >= 0; n--) {
        const k = w.shots[n]!;
        if (!k.fromPlayer && !k.power && !k.ring && Math.hypot(k.x - b.x, k.y - b.y) < BLADES.size + k.r) {
          w.shots.splice(n, 1);
          w.events.push({ type: 'ricochet', x: k.x, y: k.y });
        }
      }
    }
}
