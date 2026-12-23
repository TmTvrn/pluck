// The field, the five powers, and everything you throw.
import type { Vec } from '../../math/index.ts';
import { angleOf, clamp, shortestTurn } from '../../math/index.ts';
import type { Held, Hold, Intent, Minion, Power, Shot, HoldImpact, Top, World } from '../../model/index.ts';
import { damageCell, damageOrgan, mid, stunOrgan, traceHold, traceHolds } from '../holds/index.ts';
import { MINION_RADIUS, damageMinion, traceMinions } from '../hostiles/index.ts';
import { POINTS, awardPoints, strikeByShot, traceParts } from '../table/index.ts';
import {
  TOP_RADIUS,
  holdInReach,
  kickBack,
  launchTop,
  leanDirection,
  makeNoise,
  isPiercing,
  isSinging,
  addSpin,
} from '../top/index.ts';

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
const pocketOf = (top: Top): Pocket => {
  let p = pockets.get(top);
  if (!p) {
    p = { held: false, want: false, rest: 0, toss: 0, next: 0, wear: 0, caught: false };
    pockets.set(top, p);
  }
  return p;
};
/** What a shot has already been given: a bumper strengthens it once, and only so many bounces are worth following. */
interface Flight {
  fed: boolean;
  bounces: number;
}
const flights = new WeakMap<Shot, Flight>();
const flightOf = (shot: Shot): Flight => {
  let f = flights.get(shot);
  if (!f) {
    f = { fed: false, bounces: 0 };
    flights.set(shot, f);
  }
  return f;
};

export function updatePowers(world: World, dt: number, intent: Intent): void {
  const top = world.top;
  const p = pocketOf(top);
  if (top.mode === 'down') {
    p.toss = 0;
    p.want = false;
    p.held = intent.field;
    return;
  }
  p.rest = Math.max(0, p.rest - dt);
  p.next = Math.max(0, p.next - dt);
  p.wear = intent.wear ? 0.15 : Math.max(0, p.wear - dt);
  if (intent.field && !p.held) p.want = true;
  if (!intent.field && p.held) {
    p.toss = top.held.length;
    p.next = 0;
  }
  if (!intent.field) p.want = false;
  p.held = intent.field;
  if (top.fieldUp && (!intent.field || top.breath <= 0)) {
    top.fieldUp = false;
    top.fieldTime = 0;
    p.rest = p.caught ? 0 : FIELD.rest;
    world.events.push({ type: 'field-close' });
  }
  // Out of breath with X still down: what you carry stays in hand, but nothing new is caught until you press again.
  if (p.want && !top.fieldUp && top.breath > FIELD.least) {
    p.want = false;
    p.caught = false;
    top.fieldUp = true;
    top.fieldTime = 0;
    top.breath -= FIELD.open;
    world.events.push({ type: 'field-open' });
  }
  if (top.fieldUp) {
    top.fieldTime += dt;
    top.breath = Math.max(0, top.breath - dt / (top.held.length ? FIELD.carrying : FIELD.breath));
    gather(world, top, p);
  } else if (p.rest <= 0) top.breath = Math.min(1, top.breath + dt / FIELD.recover);
  if (p.toss > 0 && p.next <= 0) {
    const h = top.held.shift();
    p.toss = h ? p.toss - 1 : 0;
    p.next = FIELD.gap;
    if (h) hurl(world, top, h);
  }
  if (p.wear > 0 && top.held.length) {
    p.wear = 0;
    wear(world, top, top.held.pop()!);
    p.toss = Math.min(p.toss, top.held.length);
  }
  wearing(world, top, dt);
}

/** Any crystal that touches the field is yours. Black glass passes straight through. */
function gather(world: World, top: Top, p: Pocket): void {
  for (let n = world.shots.length - 1; n >= 0 && top.held.length < FIELD.capacity; n--) {
    const shot = world.shots[n]!;
    if (
      shot.fromPlayer ||
      !shot.power ||
      shot.ring ||
      Math.hypot(shot.x - top.x, shot.y - top.y) > FIELD.reach + shot.r
    )
      continue;
    const hot = top.fieldTime <= FIELD.hot;
    world.shots.splice(n, 1);
    top.held.push({ power: shot.power, hot });
    p.caught = true;
    top.breath = Math.min(1, top.breath + (hot ? 0.45 : 0.2));
    if (hot) {
      addSpin(world, 0.075);
      awardPoints(world, POINTS.hot!, shot.x, shot.y);
    }
    world.events.push({
      type: 'catch',
      power: shot.power,
      hot,
      count: top.held.length,
      x: shot.x,
      y: shot.y,
    });
    if (top.held.length === FIELD.capacity) world.events.push({ type: 'field-full' });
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
function hurl(world: World, top: Top, h: Held): void {
  const a = aimThrow(world, top);
  const loud = isSinging(world);
  const v = (h.hot ? THROW.hot : THROW.speed) * (loud ? 1.12 : 1);
  const x = top.x + Math.sin(a) * TOP_RADIUS;
  const y = top.y - Math.cos(a) * TOP_RADIUS;
  // A singing top puts one more point into whatever counts them, and a bigger blast into a burst.
  world.shots.push({
    id: world.nextId++,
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
  top.recoil = 1;
  kickBack(top, a, 260);
  makeNoise(world, top.x, top.y, 0.35);
  world.events.push({ type: 'throw', power: h.power, hot: h.hot, x, y, angle: a });
}
/** Riding, or hands off the arrows: at the Hold. Otherwise the arrows aim, and a target nearly in line finishes the job. */
export function aimThrow(world: World, top: Top = world.top): number {
  const hold = holdInReach(world);
  const arrows = leanDirection(top);
  if (hold && (top.mode === 'rail' || !arrows)) return angleOf(hold.x - top.x, hold.y - top.y);
  const want = top.mode !== 'rail' && arrows ? angleOf(arrows.x, arrows.y) : top.facing;
  let best = want;
  let least = Infinity;
  const offer = (x: number, y: number, bias: number): void => {
    const dx = x - top.x;
    const dy = y - top.y;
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
  for (const minion of world.minions)
    if (minion.mode !== 'docked' && minion.hp > 0) offer(minion.x, minion.y, 0);
  for (const otherHold of world.holds) {
    if (
      otherHold.freedAt !== undefined ||
      Math.hypot(otherHold.x - top.x, otherHold.y - top.y) > THROW.reach + 300
    )
      continue;
    offer(
      otherHold.x,
      otherHold.y,
      traceHold(otherHold, top.x, top.y, otherHold.x, otherHold.y, 11)?.kind === 'organ' ? -340 : 60,
    );
    for (const cell of otherHold.cells)
      if (cell.hp > 0) {
        const m = mid(cell);
        offer(m.x, m.y, 40);
      }
  }
  for (const part of world.parts) if (part.kind === 'drop' && part.state < 1) offer(part.x, part.y, 120);
  return best;
}

/** Moves shots with mine === true and resolves what they hit. */
export function updateThrown(world: World, dt: number): void {
  let made: Shot[] | undefined;
  let spent = false;
  const add = (shot: Shot): void => {
    (made ??= []).push(shot);
  };
  for (const shot of world.shots) {
    if (!shot.fromPlayer) continue;
    if (!fly(world, shot, dt, add)) {
      shot.life = -1;
      spent = true;
    }
  }
  if (spent) world.shots = world.shots.filter((shot) => !shot.fromPlayer || shot.life >= 0);
  if (made) for (const shot of made) world.shots.push(shot);
}
type Add = (q: Shot) => void;
/** Returns false once it is spent. */
function fly(world: World, shot: Shot, dt: number, add: Add): boolean {
  shot.age += dt;
  if (shot.age >= shot.life) return false;
  // Splinters are thrown up off the wall and fall back on to the cells beside it.
  if (shot.splinter && shot.firedBy) {
    const hold = world.holds.find((otherHold) => otherHold.id === shot.firedBy);
    if (hold) {
      const dx = hold.x - shot.x;
      const dy = hold.y - shot.y;
      const d = Math.hypot(dx, dy) || 1;
      shot.vx += (dx / d) * 1150 * dt;
      shot.vy += (dy / d) * 1150 * dt;
    }
  }
  let left = 1;
  for (let n = 0; n < 8 && left > 1e-6; n++) {
    const x0 = shot.x;
    const y0 = shot.y;
    const x1 = x0 + shot.vx * dt * left;
    const y1 = y0 + shot.vy * dt * left;
    const wall =
      shot.power === 'mend' ? organOnly(world, shot, x1, y1) : traceHolds(world, x0, y0, x1, y1, shot.r);
    const minion = traceMinions(world, x0, y0, x1, y1, shot.r);
    const part = traceParts(world, x0, y0, x1, y1, shot.r);
    const t = Math.min(wall ? wall.t : 2, minion ? minion.t : 2, part ? part.t : 2);
    if (t > 1) {
      shot.x = x1;
      shot.y = y1;
      return true;
    }
    shot.x = x0 + (x1 - x0) * t;
    shot.y = y0 + (y1 - y0) * t;
    left *= 1 - t;
    if (part?.part && part.t <= t) {
      if (!ricochet(world, shot, part.part, part.nx, part.ny, part.x, part.y)) return false;
    } else if (minion && minion.t <= t) {
      if (!strikeMinion(world, shot, minion.minion, minion, add)) return false;
    } else if (!strike(world, shot, wall!, add)) return false;
  }
  return true;
}
/** A bank shot. The first bumper or sling hands it one more point of strength and turns it, a little, toward a Hold it was nearly aimed at. */
function ricochet(
  world: World,
  shot: Shot,
  part: Parameters<typeof strikeByShot>[2],
  nx: number,
  ny: number,
  x: number,
  y: number,
): boolean {
  if (shot.power === 'burst' && part.kind !== 'bumper' && part.kind !== 'sling') {
    blast(world, { x, y }, shot);
    return false;
  }
  const f = flightOf(shot);
  shot.x += nx * 0.05;
  shot.y += ny * 0.05;
  const lively = part.kind === 'bumper' || part.kind === 'sling';
  strikeByShot(world, shot, part, nx, ny, x, y);
  if (++f.bounces > 6) return false;
  if (!lively || shot.splinter) return true;
  if (!f.fed) {
    f.fed = true;
    shot.strength++;
    shot.vx *= 1.15;
    shot.vy *= 1.15;
    shot.life = Math.max(shot.life, shot.age + 0.9);
  }
  const v = Math.hypot(shot.vx, shot.vy);
  const a = angleOf(shot.vx, shot.vy);
  let to = 0;
  let least = 0.85;
  for (const hold of world.holds) {
    if (
      hold.freedAt !== undefined ||
      !hold.awake ||
      Math.hypot(hold.x - shot.x, hold.y - shot.y) > THROW.reach
    )
      continue;
    const off = shortestTurn(a, angleOf(hold.x - shot.x, hold.y - shot.y));
    if (Math.abs(off) < least) {
      least = Math.abs(off);
      to = off;
    }
  }
  const b = a + clamp(to, -0.6, 0.6);
  shot.vx = Math.sin(b) * v;
  shot.vy = -Math.cos(b) * v;
  return true;
}
/** Mending slips between the cells: it is not there to break anything. */
function organOnly(world: World, shot: Shot, x1: number, y1: number): HoldImpact | undefined {
  for (const hold of world.holds) {
    if (hold.freedAt !== undefined || Math.abs(hold.x - shot.x) > 260 || Math.abs(hold.y - shot.y) > 260)
      continue;
    const hit = traceHold(hold, shot.x, shot.y, x1, y1, shot.r, true);
    if (hit) return hit;
  }
  return undefined;
}
/** Hurts an organ, and winds you up if it told. */
function wound(world: World, hold: Hold, amount: number, x: number, y: number): void {
  const hp = hold.organ.hp;
  damageOrgan(world, hold, amount, x, y);
  if (hold.organ.hp < hp) addSpin(world, 0.07 + 0.03 * Math.min(3, hp - hold.organ.hp));
}
function strike(world: World, shot: Shot, hit: HoldImpact, add: Add): boolean {
  const hold = hit.hold;
  const power = shot.power;
  makeNoise(world, hit.x, hit.y, 0.6);
  if (power === 'burst') {
    blast(world, hit, shot, hit);
    return false;
  }
  if (hit.kind === 'organ') {
    if (power === 'mend') {
      stunOrgan(world, hold, (shot.hot ? MENDS.stunHot : MENDS.stun) + (shot.strength > 1 ? 0.6 : 0));
      return false;
    }
    wound(world, hold, shot.hot ? 2 : 1, hit.x, hit.y);
    if (power === 'split' && !shot.splinter) shatter(world, shot, hit, undefined, add);
    return false;
  }
  // A splinter chips. Everything else goes through one cell for each point of strength it has.
  if (shot.splinter) {
    damageCell(world, hold, hit.cell, shot.strength);
    world.events.push({ type: 'ricochet', x: hit.x, y: hit.y });
    return false;
  }
  if (power === 'split') {
    damageCell(world, hold, hit.cell, 1 + Number(shot.strength > 1));
    shatter(world, shot, hit, hold.id, add);
    return false;
  }
  damageCell(world, hold, hit.cell, 2);
  if ((hold.cells[hit.cell]?.hp ?? 0) > 0) return false;
  shot.strength--;
  return shot.strength > 0;
}
/** One generation only: splinters never split. Reflected off the face they struck. */
function shatter(
  world: World,
  shot: Shot,
  hit: Vec & { nx: number; ny: number },
  from: string | undefined,
  add: Add,
): void {
  const v = Math.hypot(shot.vx, shot.vy) || 1;
  const dx = shot.vx / v;
  const dy = shot.vy / v;
  const dot = dx * hit.nx + dy * hit.ny;
  const normal = angleOf(hit.nx, hit.ny);
  const mirror = dot < 0 ? angleOf(dx - 2 * dot * hit.nx, dy - 2 * dot * hit.ny) : normal;
  const tilt = clamp(shortestTurn(normal, mirror), -0.35, 0.35);
  for (let n = 0; n < THROW.splinters; n++) {
    const k = n - (THROW.splinters - 1) / 2;
    const a = normal + tilt + k * (from ? 0.82 : 0.62);
    const speed = from ? (k ? 310 : 220) : 500;
    add({
      id: world.nextId++,
      x: hit.x + hit.nx * 9,
      y: hit.y + hit.ny * 9,
      vx: Math.sin(a) * speed,
      vy: -Math.cos(a) * speed,
      r: 7,
      power: 'split',
      fromPlayer: true,
      hot: shot.hot,
      strength: shot.hot ? 2 : 1,
      age: 0,
      life: from ? THROW.splinterLife : 0.36,
      splinter: true,
      ...(from ? { firedBy: from } : {}),
    });
  }
}
function blast(world: World, p: Vec, shot: Shot, struck?: HoldImpact): void {
  const R = (shot.hot ? BLAST.hot : BLAST.r) * (shot.strength > 1 ? 1.18 : 1);
  const top = world.top;
  world.events.push({ type: 'blast', x: p.x, y: p.y, r: R });
  makeNoise(world, p.x, p.y, 1);
  if (struck?.kind === 'cell') damageCell(world, struck.hold, struck.cell, 2);
  for (const hold of world.holds) {
    if (hold.freedAt !== undefined) continue;
    const d = Math.hypot(p.x - hold.x, p.y - hold.y);
    if (d > R + 520) continue;
    hold.cells.forEach((cell, n) => {
      if (cell.hp <= 0) return;
      const m = mid(cell);
      if (Math.hypot(m.x - p.x, m.y - p.y) <= R + (cell.kind === 'gem' ? cell.r * 0.5 : 0))
        damageCell(world, hold, n, 2);
    });
    // An organ behind standing cells is shielded; one the blast can see is not.
    if (d - hold.organ.r <= R * 0.55 || (struck?.kind === 'organ' && struck.hold === hold))
      wound(
        world,
        hold,
        shot.hot ? 2 : 1,
        hold.x + ((p.x - hold.x) / (d || 1)) * hold.organ.r,
        hold.y + ((p.y - hold.y) / (d || 1)) * hold.organ.r,
      );
  }
  for (const part of world.parts)
    if (part.kind === 'drop' && part.state < 1 && Math.hypot(part.x - p.x, part.y - p.y) < R)
      strikeByShot(world, { ...shot }, part, 0, -1, part.x, part.y);
  sweep(world, p, R + 28, 2, 420);
  const dx = top.x - p.x;
  const dy = top.y - p.y;
  const far = Math.hypot(dx, dy) || 1;
  if (far < BLAST.close) {
    const k = BLAST.fling * (1.15 - (0.5 * far) / BLAST.close);
    if (!launchTop(world, (dx / far) * k, (dy / far) * k)) kickBack(top, angleOf(-dx, -dy), 260);
  }
}
function sweep(world: World, p: Vec, R: number, amount: number, force: number): void {
  for (const minion of world.minions) {
    const dx = minion.x - p.x;
    const dy = minion.y - p.y;
    const far = Math.hypot(dx, dy) || 1;
    if (minion.hp <= 0 || minion.mode === 'docked' || far > R + MINION_RADIUS[minion.kind]) continue;
    const k = force * (1 - (0.5 * far) / R);
    damageMinion(world, minion, amount, (dx / far) * k, (dy / far) * k);
  }
}
function strikeMinion(world: World, shot: Shot, minion: Minion, hit: Vec, add: Add): boolean {
  if (shot.power === 'burst') {
    blast(world, hit, shot);
    return false;
  }
  const v = Math.hypot(shot.vx, shot.vy) || 1;
  const nx = shot.x - minion.x;
  const ny = shot.y - minion.y;
  const l = Math.hypot(nx, ny) || 1;
  damageMinion(
    world,
    minion,
    shot.splinter || shot.power === 'mend' ? 1 : shot.hot ? 3 : 2,
    (shot.vx / v) * 90,
    (shot.vy / v) * 90,
  );
  addSpin(world, 0.02);
  if (shot.power === 'split' && !shot.splinter)
    shatter(world, shot, { x: hit.x, y: hit.y, nx: nx / l, ny: ny / l }, undefined, add);
  // Only what is left standing stops a bore; it goes on through the rest.
  return (shot.power === 'bore' || shot.power === 'push') && --shot.strength > 0 && minion.hp <= 0;
}

// ---- Wearing --------------------------------------------------------------------------------
function wear(world: World, top: Top, h: Held): void {
  if (top.worn) world.events.push({ type: 'worn-out', power: top.worn.power });
  top.worn = undefined;
  const left = WORN[h.power] * (h.hot ? 1.5 : 1);
  if (left > 0) top.worn = { power: h.power, left };
  world.events.push({ type: 'wear', power: h.power, x: top.x, y: top.y });
  if (h.power === 'mend') {
    addSpin(world, MENDS.spin * (h.hot ? 1.3 : 1));
    top.breath = 1;
    top.surgeCooldown = 0;
  } else if (h.power === 'burst') {
    const R = h.hot ? CLEAR * 1.35 : CLEAR;
    world.shots = world.shots.filter(
      (shot) =>
        shot.fromPlayer ||
        (shot.ring
          ? Math.abs(Math.hypot(shot.x - top.x, shot.y - top.y) - shot.r) > R
          : Math.hypot(shot.x - top.x, shot.y - top.y) > R),
    );
    sweep(world, top, R, 1, 380);
    makeNoise(world, top.x, top.y, 1);
    world.events.push({ type: 'clear-glass', x: top.x, y: top.y, r: R });
  } else if (h.power === 'bore' && top.mode === 'free') {
    const a = leanDirection(top);
    const f = a ? angleOf(a.x, a.y) : top.facing;
    top.vx = Math.sin(f) * 940;
    top.vy = -Math.cos(f) * 940;
  }
}
/** Where the two worn blades are, for whoever draws them. */
export const bladesOf = (world: World): Vec[] =>
  world.top.worn?.power === 'split'
    ? [0, Math.PI].map((k) => ({
        x: world.top.x + Math.sin(world.time * BLADES.turn + k) * BLADES.r,
        y: world.top.y - Math.cos(world.time * BLADES.turn + k) * BLADES.r,
      }))
    : [];
const cut = new WeakMap<Minion, number>();
function slice(world: World, p: Vec, reach: number, amount: number, push: number): void {
  for (const minion of world.minions) {
    if (
      minion.hp <= 0 ||
      minion.mode === 'docked' ||
      Math.hypot(minion.x - p.x, minion.y - p.y) > reach + MINION_RADIUS[minion.kind] ||
      world.time - (cut.get(minion) ?? -9) < 0.3
    )
      continue;
    cut.set(minion, world.time);
    const a = angleOf(minion.x - world.top.x, minion.y - world.top.y);
    damageMinion(world, minion, amount, Math.sin(a) * push, -Math.cos(a) * push);
  }
}
/** Cells a worn blade or a boring dash has cut lately, so one pass is one cut. */
const carved = new WeakMap<object, number>();
function carve(world: World, p: Vec, reach: number, amount: number, again: number): void {
  for (const hold of world.holds) {
    if (hold.freedAt !== undefined || Math.hypot(hold.x - p.x, hold.y - p.y) > 420) continue;
    hold.cells.forEach((cell, n) => {
      if (cell.hp <= 0 || world.time - (carved.get(cell) ?? -9) < again) return;
      const m = mid(cell);
      if (Math.hypot(m.x - p.x, m.y - p.y) > reach + (cell.kind === 'gem' ? cell.r : cell.thickness / 2 + 6))
        return;
      carved.set(cell, world.time);
      damageCell(world, hold, n, amount);
    });
  }
}
/** A dash straight through an open organ is a blow like any other. */
function lance(world: World, top: Top): void {
  for (const hold of world.holds) {
    const organ = hold.organ;
    if (
      hold.freedAt !== undefined ||
      (organ.open <= 0.35 && organ.stunLeft <= 0) ||
      Math.hypot(hold.x - top.x, hold.y - top.y) > organ.r + TOP_RADIUS ||
      world.time - (carved.get(organ) ?? -9) < 1
    )
      continue;
    carved.set(organ, world.time);
    wound(world, hold, 2, top.x, top.y);
  }
}
function wearing(world: World, top: Top, dt: number): void {
  const q = top.worn;
  if (!q) return;
  q.left -= dt;
  if (q.left <= 0) {
    top.worn = undefined;
    world.events.push({ type: 'worn-out', power: q.power });
    return;
  }
  if (isPiercing(top)) {
    slice(world, top, 34, 3, 200);
    carve(world, top, TOP_RADIUS, 2, 0.5);
    lance(world, top);
  } else if (q.power === 'split')
    for (const b of bladesOf(world)) {
      slice(world, b, BLADES.size, 1, 160);
      carve(world, b, BLADES.size, 1, 0.55);
      // Blades cut glass out of the air. Crystals they leave alone: those are for catching.
      for (let n = world.shots.length - 1; n >= 0; n--) {
        const shot = world.shots[n]!;
        if (
          !shot.fromPlayer &&
          !shot.power &&
          !shot.ring &&
          Math.hypot(shot.x - b.x, shot.y - b.y) < BLADES.size + shot.r
        ) {
          world.shots.splice(n, 1);
          world.events.push({ type: 'ricochet', x: shot.x, y: shot.y });
        }
      }
    }
}
