// OWNER: Anatomist. Shots that are not yours, rings along the ground, minions, and what they do to the top.
import { TAU, angleOf, clamp, mod, shortestTurn } from '../types.ts';
import type { Hold, HoldKind, Minion, Shot, Top, World } from '../types.ts';
import { damageCell, mid, pullAt, sweepCircle, traceHold } from './holds/index.ts';
import { HARM } from './holds/common.ts';
import { makeNoise, strikeTop, windUp } from './top.ts';
import { BURRS } from './places.ts';

/** The part of the top that can be hurt: a good deal smaller than it looks. */
export const TOP_R = 19;
/** How big each minion is to touch. */
export const MINION_R = { mote: 15, burr: 22, lump: 24 } as const;
const MOTE = {
  warn: 0.5,
  accel: 230,
  speed: 185,
  turn: 2.1,
  turnAccel: 5.2,
  flankFrom: 140,
  flankCone: 0.87,
  flank: 0.73,
  life: 9,
  clear: 150,
};
const BURR = { sight: 380, warn: 0.55, swoop: 0.95, speed: 390, cruise: 66, orbit: 84, rest: 1.7, again: 45 };
const LUMP = {
  warn: 0.8,
  speed: 270,
  slowest: 90,
  drag: 0.24,
  accel: 230,
  turn: 2,
  life: 4.8,
  hp: 2,
  camp: 90,
  anchor: 1.9,
  cooldown: 5,
};
/** Motes a Hold keeps about it: how many at once and seconds between, by phase. */
const MOTES: Partial<Record<HoldKind, readonly (readonly [number, number] | undefined)[]>> = {
  looker: [undefined, undefined, [1, 12]],
  listener: [undefined, undefined, [1, 13]],
  gulper: [
    [1, 9],
    [1, 8],
    [2, 8],
  ],
  throb: [undefined, undefined, [1, 14]],
  still: [undefined, [1, 12], undefined, undefined],
};
/** Seconds of sitting still before it sends a lump. The Listener never does: sitting still is what it asks. */
const PATIENCE: Partial<Record<HoldKind, number>> = {
  looker: 6,
  gulper: 5.5,
  throb: 5.5,
  clutch: 5,
  still: 6,
};
const RING_BITE = 10;

interface Wit {
  cell: number;
  wait: number;
  spin: number;
  heading: number;
  post: number;
  x: number;
  y: number;
}
const wits = new WeakMap<Minion, Wit>();
interface Watch {
  moteIn: number[];
  burrIn: number[];
  ax: number;
  ay: number;
  camped: number;
  cool: number;
}
const watches = new WeakMap<World, Watch>();
const watchOf = (w: World): Watch => {
  let q = watches.get(w);
  if (!q) {
    q = {
      moteIn: w.holds.map(() => 5),
      burrIn: BURRS.map(() => 0),
      ax: w.top.x,
      ay: w.top.y,
      camped: 0,
      cool: 0,
    };
    watches.set(w, q);
  }
  return q;
};
const witOf = (d: Minion): Wit => {
  let q = wits.get(d);
  if (!q) {
    q = { cell: 0, wait: 1, spin: 0, heading: d.facing, post: -1, x: d.x, y: d.y };
    wits.set(d, q);
  }
  return q;
};
function add(
  w: World,
  kind: Minion['kind'],
  x: number,
  y: number,
  face: number,
  mode: Minion['mode'],
  wit: Partial<Wit>,
  home?: string,
): Minion {
  const d: Minion = {
    id: w.nextId++,
    kind,
    x,
    y,
    vx: 0,
    vy: 0,
    facing: face,
    hp: kind === 'lump' ? LUMP.hp : 1,
    age: 0,
    mode,
    flash: 0,
    ...(home ? { homeId: home } : {}),
  };
  wits.set(d, { cell: 0, wait: 1, spin: 0, heading: face, post: -1, x, y, ...wit });
  w.minions.push(d);
  return d;
}
const boring = (s: Top): boolean => s.worn?.power === 'bore' && s.worn.left > 0;
const touchable = (w: World): boolean =>
  w.phase === 'play' &&
  w.top.safeFor <= 0 &&
  w.top.mode !== 'down' &&
  w.top.mode !== 'held' &&
  !boring(w.top);

/** First minion a thrown shot meets. */
export function traceMinions(
  w: World,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  radius: number,
): { minion: Minion; t: number; x: number; y: number } | undefined {
  let best: Minion | undefined;
  let t = 2;
  for (const d of w.minions) {
    if (d.hp <= 0) continue;
    const q = sweepCircle(x0, y0, x1, y1, d.x, d.y, radius + MINION_R[d.kind]);
    if (q !== undefined && q < t) {
      t = q;
      best = d;
    }
  }
  return best && { minion: best, t, x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t };
}
/** vx, vy is the way the blow travels; it shoves whatever survives it. */
export function damageMinion(w: World, d: Minion, amount: number, vx = 0, vy = 0): void {
  if (d.hp <= 0) return;
  d.hp = Math.max(0, d.hp - amount);
  d.flash = 1;
  const v = Math.hypot(vx, vy) || 1;
  d.vx += (vx / v) * 260;
  d.vy += (vy / v) * 260;
  if (d.hp > 0) {
    d.age += 0.9;
    w.events.push({ type: 'minion-hit', kind: d.kind, x: d.x, y: d.y });
  } else w.events.push({ type: 'minion-die', kind: d.kind, x: d.x, y: d.y });
}
const crumple = (w: World, d: Minion): void => {
  d.hp = 0;
  w.events.push({ type: 'minion-die', kind: d.kind, x: d.x, y: d.y });
};

export function updateHostiles(w: World, dt: number): void {
  const playing = w.phase === 'play';
  for (const s of w.shots)
    if (!s.fromPlayer) {
      if (s.ring) moveRing(w, s, dt);
      else moveShot(w, s, dt);
    }
  const watch = watchOf(w);
  if (playing) {
    spawnMotes(w, watch, dt);
    spawnBurrs(w, watch, dt);
    anticamp(w, watch, dt);
  }
  for (const d of w.minions) if (d.hp > 0) moveMinion(w, d, dt, playing);
  if (w.shots.some((s) => s.age >= s.life)) w.shots = w.shots.filter((s) => s.age < s.life);
  if (w.minions.some((d) => d.hp <= 0)) w.minions = w.minions.filter((d) => d.hp > 0);
}
function moveShot(w: World, s: Shot, dt: number): void {
  if (s.age >= s.life) return;
  const x0 = s.x;
  const y0 = s.y;
  const own = w.holds.find((h) => h.id === s.firedBy);
  // A Hold that is breathing hard bends its own shots too.
  if (own && Math.abs(own.pull) > 200) {
    const a = pullAt(w, s);
    const k = (s.power ? 0.55 : 0.2) * dt;
    s.vx += a.x * k;
    s.vy += a.y * k;
  }
  s.x += s.vx * dt;
  s.y += s.vy * dt;
  s.age += dt;
  // Its own Hold lets it out. Anyone else's stops it, and glass cracks them.
  for (const h of w.holds) {
    if (h === own || h.freedAt !== undefined || Math.abs(s.x - h.x) > 420 || Math.abs(s.y - h.y) > 420)
      continue;
    const hit = traceHold(h, x0, y0, s.x, s.y, s.r);
    if (!hit) continue;
    s.age = s.life;
    w.events.push({ type: 'ricochet', x: hit.x, y: hit.y });
    if (!s.power && hit.kind === 'cell') damageCell(w, h, hit.cell, 1);
    return;
  }
  const t = w.top;
  if (!touchable(w)) return;
  if (sweepCircle(x0, y0, s.x, s.y, t.x, t.y, s.r + TOP_R) !== undefined) {
    s.age = s.life;
    const v = Math.hypot(s.vx, s.vy) || 1;
    const k = s.power ? 90 : 170;
    strikeTop(w, s.power ? HARM.crystal : HARM.glass, s.power ?? 'glass', (s.vx / v) * k, (s.vy / v) * k);
  }
}
/** Rings are cut by whatever big thing they pass, so shelter is something you can see. */
function moveRing(w: World, s: Shot, dt: number): void {
  const q = s.ring!;
  if (s.age >= s.life) return;
  const before = s.r;
  s.age += dt;
  s.r += q.speed * dt;
  if (s.r >= q.max) {
    s.age = s.life;
    return;
  }
  const own = w.holds.find((h) => h.id === s.firedBy);
  if (own && own.freedAt === undefined && q.gaps.length < 14)
    for (const c of own.cells) {
      if (c.hp <= 0 || (c.kind === 'gem' && c.r < 24)) continue;
      const p = c.kind === 'arc' ? mid(c) : c;
      const d = Math.hypot(p.x - s.x, p.y - s.y);
      if (d <= before - 4 || d > s.r) continue;
      const angle = angleOf(p.x - s.x, p.y - s.y);
      if (!q.gaps.some((g) => Math.abs(shortestTurn(g.angle, angle)) < 0.06))
        q.gaps.push({ angle, halfAngle: c.kind === 'arc' ? c.halfAngle : (c.r + 14) / d });
    }
  const t = w.top;
  if (!touchable(w) || t.surgeLeft > 0) return;
  const dx = t.x - s.x;
  const dy = t.y - s.y;
  const d = Math.hypot(dx, dy);
  if (d < before - RING_BITE || d > s.r + RING_BITE) return;
  const a = angleOf(dx, dy);
  if (q.gaps.some((g) => Math.abs(shortestTurn(g.angle, a)) < g.halfAngle + 4 / (d || 1))) {
    if (d <= s.r && d > before) windUp(w, 0.035);
    return;
  }
  strikeTop(w, HARM.ring, 'ring', (dx / (d || 1)) * 240, (dy / (d || 1)) * 240);
}

// ---- Minions --------------------------------------------------------------------------------
/** Would it be on top of you within a moment if it let go now? Then it waits. */
function safe(w: World, d: Minion, clear: number): boolean {
  const s = w.top;
  const x = d.x - s.x;
  const y = d.y - s.y;
  if (Math.hypot(x, y) < clear) return false;
  const vx = d.vx - s.vx;
  const vy = d.vy - s.vy;
  const t = clamp(-(x * vx + y * vy) / (vx * vx + vy * vy || 1), 0, 0.6);
  return Math.hypot(x + vx * t, y + vy * t) > 55;
}
const perch = (h: Hold, i: number): { x: number; y: number; a: number } => {
  const c = h.cells[i]!;
  const p = mid(c);
  const a = angleOf(p.x - h.x, p.y - h.y);
  const r = Math.hypot(p.x - h.x, p.y - h.y) + (c.kind === 'arc' ? c.thickness / 2 : c.r) + 12;
  return { x: h.x + Math.sin(a) * r, y: h.y - Math.cos(a) * r, a };
};
function spawnMotes(w: World, watch: Watch, dt: number): void {
  w.holds.forEach((h, i) => {
    const plan = h.awake && h.freedAt === undefined ? MOTES[h.kind]?.[h.organ.phase] : undefined;
    if (!plan || (watch.moteIn[i] = (watch.moteIn[i] ?? 4) - dt) > 0) return;
    let n = 0;
    for (const d of w.minions) if (d.kind === 'mote' && d.homeId === h.id) n++;
    if (n >= plan[0]) {
      watch.moteIn[i] = 1.5;
      return;
    }
    // On a living cell, well out, away from you.
    const away = angleOf(h.x - w.top.x, h.y - w.top.y);
    let best = -1;
    let low = Infinity;
    h.cells.forEach((c, k) => {
      if (c.hp <= 0) return;
      const p = mid(c);
      const off =
        Math.abs(shortestTurn(away, angleOf(p.x - h.x, p.y - h.y))) +
        h.random() * 1.6 -
        Math.hypot(p.x - h.x, p.y - h.y) / 60;
      if (off < low) {
        low = off;
        best = k;
      }
    });
    watch.moteIn[i] = plan[1];
    if (best < 0) return;
    const p = perch(h, best);
    const d = add(w, 'mote', p.x, p.y, p.a, 'docked', { cell: best, wait: 1.8 }, h.id);
    w.events.push({ type: 'minion-out', kind: 'mote', x: d.x, y: d.y });
  });
}
function spawnBurrs(w: World, watch: Watch, dt: number): void {
  for (let i = 0; i < BURRS.length; i++) {
    const k = BURRS[i]!;
    if (w.minions.some((d) => wits.get(d)?.post === i)) {
      watch.burrIn[i] = BURR.again;
      continue;
    } // counts down from when it went
    if ((watch.burrIn[i] = (watch.burrIn[i] ?? 0) - dt) > 0) continue;
    const land = w.lands.find((l) => l.id === k.land);
    if (!land || land.open < 1 || land.done) continue; // a land that moves again keeps no burrs
    const far = Math.hypot(k.x - w.top.x, k.y - w.top.y);
    if (far < 1000 || far > 2400) continue; // never out of thin air
    add(w, 'burr', k.x + BURR.orbit, k.y, Math.PI, 'patrol', { post: i, wait: 0, x: k.x, y: k.y });
  }
}
/** Sit still beside a waking Hold and it sends something you cannot sit still for. */
function anticamp(w: World, watch: Watch, dt: number): void {
  const s = w.top;
  const f = 1 - Math.exp(-dt / LUMP.anchor);
  const dx = s.x - watch.ax;
  const dy = s.y - watch.ay;
  const far = Math.hypot(dx, dy);
  const k = far > LUMP.camp * 2 ? 1 - (LUMP.camp * 2) / far : f;
  watch.ax += dx * k;
  watch.ay += dy * k;
  watch.cool = Math.max(0, watch.cool - dt);
  let h: Hold | undefined;
  let near = 700;
  for (const q of w.holds)
    if (q.awake && q.freedAt === undefined && PATIENCE[q.kind]) {
      const d = Math.hypot(q.x - s.x, q.y - s.y);
      if (d < near) {
        near = d;
        h = q;
      }
    }
  if (
    !h ||
    h.organ.stunLeft > 0 ||
    (h.kind === 'still' && h.organ.phase > 2) ||
    watch.cool > 0 ||
    far > LUMP.camp ||
    s.mode === 'held'
  ) {
    watch.camped = Math.max(0, watch.camped - dt * 1.5);
    return;
  }
  if ((watch.camped += dt) < PATIENCE[h.kind]! || w.minions.some((d) => d.kind === 'lump')) return;
  watch.camped = 0;
  watch.cool = LUMP.cooldown;
  const a = angleOf(s.x - h.x, s.y - h.y);
  const r = h.organ.r + 14;
  const d = add(
    w,
    'lump',
    h.x + Math.sin(a) * r,
    h.y - Math.cos(a) * r,
    a,
    'warning',
    { wait: LUMP.warn },
    h.id,
  );
  w.events.push({ type: 'minion-out', kind: 'lump', x: d.x, y: d.y });
}
function moveMinion(w: World, d: Minion, dt: number, playing: boolean): void {
  const q = witOf(d);
  const s = w.top;
  d.age += dt;
  d.flash = Math.max(0, d.flash - dt * 5);
  if (d.kind === 'mote') mote(w, d, q, dt, playing);
  else if (d.kind === 'burr') burr(w, d, q, dt, playing);
  else lump(w, d, q, dt, playing);
  if (d.hp <= 0 || !playing || d.mode === 'docked' || s.mode === 'held' || s.mode === 'down') return;
  const dx = s.x - d.x;
  const dy = s.y - d.y;
  const l = Math.hypot(dx, dy) || 1;
  if (l >= MINION_R[d.kind] + TOP_R + 4) return;
  // Hit one hard enough and it is only another thing to bounce off.
  if (s.surgeLeft > 0 || boring(s) || (s.mode === 'free' && Math.hypot(s.vx, s.vy) > 640)) {
    damageMinion(w, d, 3, -dx, -dy);
    windUp(w, 0.04);
    makeNoise(w, d.x, d.y, 0.4);
    return;
  }
  if (l < MINION_R[d.kind] + TOP_R && s.safeFor <= 0) {
    strikeTop(w, HARM.crystal, d.kind, (dx / l) * 180, (dy / l) * 180);
    crumple(w, d);
  }
}
function mote(w: World, d: Minion, q: Wit, dt: number, playing: boolean): void {
  const s = w.top;
  const h = w.holds.find((o) => o.id === d.homeId);
  if (d.mode === 'docked' || d.mode === 'warning') {
    if (!h || h.freedAt !== undefined) {
      crumple(w, d);
      return;
    }
    const p = perch(h, q.cell);
    d.vx = dt > 0 ? clamp((p.x - d.x) / dt, -300, 300) : 0;
    d.vy = dt > 0 ? clamp((p.y - d.y) / dt, -300, 300) : 0;
    d.x = p.x;
    d.y = p.y;
    d.facing = q.heading = mod(p.a, TAU);
    if (!playing) return;
    if (h.cells[q.cell]!.hp <= 0) {
      crumple(w, d);
      return;
    } // break the cell under it and it goes too
    q.wait -= dt;
    if (d.mode === 'docked') {
      if (q.wait <= MOTE.warn) d.mode = 'warning';
      return;
    }
    d.flash = clamp(1 - q.wait / MOTE.warn, 0, 1);
    if (q.wait <= 0) {
      if (!safe(w, d, MOTE.clear)) {
        d.mode = 'docked';
        q.wait = 0.95;
        d.flash = 0;
      } else {
        d.mode = 'hunting';
        d.age = 0;
        d.vx += Math.sin(p.a) * 100;
        d.vy -= Math.cos(p.a) * 100;
      }
    }
    return;
  }
  const dx = s.x - d.x;
  const dy = s.y - d.y;
  const dist = Math.hypot(dx, dy);
  let want = angleOf(dx, dy);
  // It arcs around the way you face instead of flying down it.
  if (dist > MOTE.flankFrom) {
    const cone = Math.max(0, 1 - Math.abs(shortestTurn(s.facing, angleOf(-dx, -dy))) / MOTE.flankCone);
    want += (d.id % 2 ? 1 : -1) * MOTE.flank * cone * Math.min(1, (dist - MOTE.flankFrom) / 60);
  }
  const err = shortestTurn(d.facing, want);
  const spin = Math.sign(err) * Math.min(MOTE.turn, Math.sqrt(2 * MOTE.turnAccel * Math.abs(err)));
  q.spin += clamp(spin - q.spin, -MOTE.turnAccel * dt, MOTE.turnAccel * dt);
  d.facing = mod(d.facing + q.spin * dt, TAU);
  const a = pullAt(w, d);
  d.vx += (Math.sin(d.facing) * MOTE.accel + a.x * 0.9) * dt;
  d.vy += (-Math.cos(d.facing) * MOTE.accel + a.y * 0.9) * dt;
  const v = Math.hypot(d.vx, d.vy);
  const cap = MOTE.speed + Math.min(260, Math.hypot(a.x, a.y) * 0.4);
  if (v > cap) {
    const k = 1 - (1 - cap / v) * Math.min(1, dt * 6);
    d.vx *= k;
    d.vy *= k;
  }
  d.x += d.vx * dt;
  d.y += d.vy * dt;
  if (d.age > MOTE.life || dist > 1300) crumple(w, d);
}
function burr(w: World, d: Minion, q: Wit, dt: number, playing: boolean): void {
  const s = w.top;
  const post = Math.hypot(d.x - q.x, d.y - q.y);
  const dx = s.x - d.x;
  const dy = s.y - d.y;
  const dist = Math.hypot(dx, dy);
  q.wait = Math.max(0, q.wait - dt);
  let vx: number;
  let vy: number;
  if (dist > 2600) {
    d.hp = 0;
    return;
  }
  if (d.mode === 'warning') {
    // it stops, turns to you, and bristles; the line is fixed for the last third
    if (q.wait > BURR.warn / 3)
      d.facing = mod(
        d.facing +
          clamp(shortestTurn(d.facing, angleOf(dx + s.vx * 0.35, dy + s.vy * 0.35)), -7 * dt, 7 * dt),
        TAU,
      );
    d.flash = 1 - q.wait / BURR.warn;
    vx = vy = 0;
    if (q.wait <= 0) {
      d.mode = 'hunting';
      q.wait = BURR.swoop;
      d.vx = Math.sin(d.facing) * BURR.speed;
      d.vy = -Math.cos(d.facing) * BURR.speed;
    }
  } else if (d.mode === 'hunting') {
    const k = 0.35 + (0.65 * q.wait) / BURR.swoop;
    vx = Math.sin(d.facing) * BURR.speed * k;
    vy = -Math.cos(d.facing) * BURR.speed * k;
    if (q.wait <= 0) {
      d.mode = 'patrol';
      q.wait = BURR.rest;
    }
  } else {
    const a = angleOf(d.x - q.x, d.y - q.y) + 0.6;
    const tx = q.x + Math.sin(a) * BURR.orbit - d.x;
    const ty = q.y - Math.cos(a) * BURR.orbit - d.y;
    const l = Math.hypot(tx, ty) || 1;
    const v = post > 180 ? BURR.cruise * 2 : BURR.cruise;
    vx = (tx / l) * v;
    vy = (ty / l) * v;
    if (d.vx || d.vy)
      d.facing = mod(d.facing + clamp(shortestTurn(d.facing, angleOf(d.vx, d.vy)), -3 * dt, 3 * dt), TAU);
    const riding = s.mode === 'rail' && w.rails.find((g) => g.id === s.railId)?.holdId !== undefined; // a Hold's rails belong to the Hold
    if (playing && !riding && q.wait <= 0 && dist < BURR.sight && post < 280 && s.safeFor <= 0) {
      d.mode = 'warning';
      q.wait = BURR.warn;
    }
  }
  const e = 1 - Math.exp(-dt * (d.mode === 'hunting' ? 14 : 5));
  d.vx += (vx - d.vx) * e;
  d.vy += (vy - d.vy) * e;
  d.x += d.vx * dt;
  d.y += d.vy * dt;
}
function lump(w: World, d: Minion, q: Wit, dt: number, playing: boolean): void {
  const s = w.top;
  const h = w.holds.find((o) => o.id === d.homeId);
  const want = angleOf(s.x - d.x, s.y - d.y);
  if (d.mode === 'warning') {
    if (!h || h.freedAt !== undefined || !playing) {
      crumple(w, d);
      return;
    }
    q.wait -= dt;
    d.flash = clamp(1 - q.wait / LUMP.warn, 0, 1);
    if (q.wait > 0.4)
      d.facing = mod(
        d.facing + clamp(shortestTurn(d.facing, angleOf(s.x - h.x, s.y - h.y)), -2.4 * dt, 2.4 * dt),
        TAU,
      );
    const r = h.organ.r + 14;
    d.x = h.x + Math.sin(d.facing) * r;
    d.y = h.y - Math.cos(d.facing) * r;
    if (q.wait <= 0) {
      d.mode = 'hunting';
      d.age = 0;
      d.vx = Math.sin(d.facing) * LUMP.speed;
      d.vy = -Math.cos(d.facing) * LUMP.speed;
    }
    return;
  }
  // It rolls through walls, tires as it goes, and can be shoved.
  d.facing = mod(d.facing + clamp(shortestTurn(d.facing, want), -LUMP.turn * dt, LUMP.turn * dt), TAU);
  const v = Math.max(LUMP.slowest, LUMP.speed * Math.exp(-LUMP.drag * d.age));
  const ax = Math.sin(d.facing) * v - d.vx;
  const ay = -Math.cos(d.facing) * v - d.vy;
  const l = Math.hypot(ax, ay) || 1;
  const k = Math.min(l, LUMP.accel * dt) / l;
  d.vx += ax * k;
  d.vy += ay * k;
  d.x += d.vx * dt;
  d.y += d.vy * dt;
  if (d.age > LUMP.life) crumple(w, d);
}
