// OWNER: Guide. Building the world, and its progress: lands, membranes, lamps, checkpoints, toppling, freeing.
import { TAU, angleOf, pointAt, clamp, seededRandom } from '../types.ts';
import type { GameEvent, Rail, Hold, Land, LandId, Part, Top, Vec, World } from '../types.ts';
import { makeHolds, markFree, recoverHold } from './holds/index.ts';
import { award, flipperInReach } from './parts.ts';
import {
  HOLDS,
  LAMPS,
  LAMP_JOBS,
  LANDS,
  PARTS,
  ROADS,
  allGrooves,
  landAt,
  outerRail,
  outside,
} from './places.ts';
import { makeTop, updateTop, windUp } from './top.ts';

/** `at` and `time` are optional so an older save still loads. */
export interface Progress {
  freed: string[];
  score: number;
  at?: string;
  time?: number;
}

export const START = 'looker:1';
/** Seconds from toppling to spinning again. */
export const DOWN = 1.15;
/** Seconds the world takes to wake when a Hold lets go. */
export const FREEING = 4.6;
/** When, within that, the camera has risen and the next lands begin to open. */
export const RISE = 1.5;
/** What a reset gives back. */
export const RESET_SPIN = 0.6;
/** Closed land turns you back this far outside its own edge, even where no membrane is drawn. */
const BRINK = 18;
/** A tick never moves you further than this to put you right. */
const SHOVE = 9;
/** The wilds begin to turn you back here, and are a wall this much further on. */
const EDGE = 36;
const EDGE_BAND = 250;
const HUM = { x: 0, y: 0, field: false, surge: false, wear: false };
/** What Holds pay. Table furniture pays for itself in parts.ts. */
const PAY = {
  crack: 20,
  break: 150,
  organ: 400,
  counter: 1200,
  phase: 2500,
  freed: 15000,
  minion: 200,
} as const;

/** What the world remembers that no other module needs. */
interface Extra {
  seen: GameEvent[] | undefined;
  read: number;
  opening: { id: LandId; from: number }[];
  gates: Part[];
  drops: Map<string, Part[]>;
  flippers: Map<string, Part>;
  route: number[];
  ahead: number[];
  routeWait: number;
  last: boolean;
  press: number;
}
const extras = new WeakMap<World, Extra>();
const extra = (w: World): Extra => extras.get(w)!;
const smooth = (t: number): number => {
  t = clamp(t, 0, 1);
  return t * t * (3 - 2 * t);
};

export const landById = (w: World, id: LandId): Land => w.lands.find((l) => l.id === id)!;
export const railById = (w: World, id: string | undefined): Rail | undefined =>
  id === undefined ? undefined : w.rails.find((g) => g.id === id);
/** Lands swinging open in this freeing. */
export const opening = (w: World): Land[] => {
  const o = extra(w).opening;
  return w.lands.filter((l) => o.some((q) => q.id === l.id));
};
/** 0..1: how hard the top is leaning on closed land or the wilds. */
export const edgePress = (w: World): number => extras.get(w)?.press ?? 0;

// ---- Finding the way ------------------------------------------------------------------------
/** Roads from one land to another through open country, nearest first; each is an index into ROADS, negative (~i) when walked from b to a. */
export function routeTo(w: World, from: LandId, to: LandId): number[] {
  const open = (id: LandId): boolean => landById(w, id).open >= 1 || id === to;
  const cost = new Map<LandId, number>([[from, 0]]);
  const by = new Map<LandId, number[]>([[from, []]]);
  const todo = new Set<LandId>([from]);
  while (todo.size) {
    let a: LandId = from;
    let best = Infinity;
    for (const id of todo)
      if (cost.get(id)! < best) {
        best = cost.get(id)!;
        a = id;
      }
    todo.delete(a);
    if (a === to) break;
    ROADS.forEach((r, i) => {
      const back = r.b === a;
      if (!back && r.a !== a) return;
      const b = back ? r.a : r.b;
      if (!open(b)) return;
      let long = 0;
      for (let k = 1; k < r.points.length; k++)
        long += Math.hypot(r.points[k]!.x - r.points[k - 1]!.x, r.points[k]!.y - r.points[k - 1]!.y);
      const c = best + long;
      if (c < (cost.get(b) ?? Infinity)) {
        cost.set(b, c);
        by.set(b, [...by.get(a)!, back ? ~i : i]);
        todo.add(b);
      }
    });
  }
  return by.get(to) ?? [];
}
/** The Hold to go to next: the nearest still holding, in open country. */
export function nextHold(w: World): Hold | undefined {
  let best: Hold | undefined;
  let near = Infinity;
  for (const h of w.holds) {
    if (h.freedAt !== undefined || landById(w, h.land).open < 1) continue;
    const d = Math.hypot(h.x - w.top.x, h.y - w.top.y);
    if (d < near) {
      near = d;
      best = h;
    }
  }
  return best;
}

// ---- Building -------------------------------------------------------------------------------
export function makeWorld(p: Progress = { freed: [], score: 0 }): World {
  const holds = makeHolds();
  for (const h of holds) if (p.freed.includes(h.id)) markFree(h);
  const done = (id: LandId): boolean => holds.every((h) => h.land !== id || h.freedAt !== undefined);
  const lands: Land[] = LANDS.map((l) => ({
    id: l.id,
    x: l.x,
    y: l.y,
    r: l.r,
    holds: HOLDS.filter((h) => h.land === l.id).map((h) => h.id),
    open: l.after.every(done) ? 1 : 0,
    moving: done(l.id) ? 1 : 0,
    done: done(l.id),
  }));
  const grooves = allGrooves();
  const start =
    grooves.find((g) => g.id === p.at && !g.spiral && lands.find((l) => l.id === g.land)!.open === 1) ??
    grooves.find((g) => g.id === START)!;
  const parts: Part[] = PARTS.map((q) => ({
    ...q,
    lit: 0,
    hitAt: -9,
    state: q.kind === 'well' ? 1 : q.kind === 'gate' ? lands.find((l) => l.id === q.land)!.open : 0,
  }));
  const w: World = {
    phase: 'title',
    time: p.time ?? 0,
    phaseTime: 0,
    top: makeTop(start, 2.4),
    holds,
    rails: grooves,
    shots: [],
    minions: [],
    parts,
    lamps: LAMPS.map((l) => ({ ...l, on: 0 })),
    lands,
    currentLand: start.land,
    checkpoint: start.id,
    score: p.score,
    combo: 0,
    noise: { x: 0, y: 0, loud: 0, at: -9 },
    events: [],
    nextId: 1,
    random: seededRandom(1977),
  };
  const drops = new Map<string, Part[]>();
  for (const q of parts)
    if (q.bank && (q.kind === 'drop' || q.kind === 'lane')) {
      const all = drops.get(q.bank);
      if (all) all.push(q);
      else drops.set(q.bank, [q]);
    }
  extras.set(w, {
    seen: undefined,
    read: 0,
    opening: [],
    gates: parts.filter((q) => q.kind === 'gate' && q.bank?.startsWith('land:')),
    drops,
    flippers: new Map(parts.filter((q) => q.kind === 'flipper').map((q) => [q.id, q])),
    route: [],
    ahead: [],
    routeWait: 0,
    last: false,
    press: 0,
  });
  lamps(w);
  return w;
}
export const progressOf = (w: World): Progress => ({
  freed: w.holds.filter((h) => h.freedAt !== undefined).map((h) => h.id),
  score: w.score,
  at: w.checkpoint,
  time: Math.round(w.time),
});

// ---- Lamps ----------------------------------------------------------------------------------
const pulse = (u: number): number => {
  const f = u - Math.floor(u);
  return f < 0.12 ? f / 0.12 : Math.max(0, 1 - (f - 0.12) / 0.5);
};
/** Roads run toward the next Hold, the ring round a Hold says how ready it is, shots light up when a flipper is in reach, sets fill. */
function lamps(w: World): void {
  const e = extra(w);
  const t = w.time;
  if (--e.routeWait <= 0) {
    e.routeWait = 30;
    const goal = nextHold(w);
    e.route = goal && w.phase === 'play' && !goal.awake ? routeTo(w, w.currentLand, goal.land) : [];
    e.ahead = e.route.slice(0, 2);
  }
  const ready = w.top.mode === 'free' || w.top.mode === 'rail' ? flipperInReach(w)?.id : undefined;
  for (let i = 0; i < w.lamps.length; i++) {
    const l = w.lamps[i]!;
    const j = LAMP_JOBS[i]!;
    const land = landById(w, l.land);
    let on = 0;
    if ('road' in j) {
      const k = e.ahead.findIndex((r) => r === j.road || ~r === j.road);
      if (k >= 0) {
        const way = e.ahead[k]! < 0 ? -1 : 1;
        on = 0.12 + 0.88 * pulse(t * 1.15 - (way * j.along) / 470) * (k ? 0.45 : 1);
      } else on = land.done ? 0.2 + 0.16 * Math.sin(t * 1.3 - j.along / 160) : 0.04;
    } else if ('ring' in j) {
      const h = w.holds.find((q) => q.id === j.ring)!;
      const o = h.organ;
      if (h.freedAt !== undefined) on = 0.3 + 0.25 * Math.sin(t * 1.1 + j.turn * TAU * 3);
      else if (land.open < 1) on = 0;
      else if (!h.awake) on = 0.1 + 0.6 * pulse(t * 0.45 - j.turn * 2);
      else if (o.open > 0.35) on = 1;
      else
        on =
          o.windUp > 0 && Math.abs(((j.turn - o.facing / TAU + 1.5) % 1) - 0.5) < o.windUp / 2 ? 0.75 : 0.08;
    } else if ('shot' in j) {
      const f = e.flippers.get(j.shot)!;
      on =
        j.shot === ready
          ? 0.35 + 0.65 * pulse(t * 3.2 - j.step * 0.28)
          : f.lit > 0.05
            ? f.lit
            : land.done
              ? 0.16
              : 0.07;
    } else {
      const all = e.drops.get(j.set)!;
      let n = 0;
      for (const p of all) n += p.state >= 1 ? 1 : 0;
      on = n === all.length ? pulse(t * 4 + j.index * 0.2) : j.index < n ? 1 : 0.08;
    }
    l.on += (clamp(on, 0, 1) - l.on) * 0.22;
  }
}

// ---- Edges ----------------------------------------------------------------------------------
/** Bend flight toward (nx, ny). depth 0 is a suggestion, 1 as far as it goes. Speed lost outward is kept sideways, so you curve along it. */
function turnBack(s: Top, nx: number, ny: number, depth: number, dt: number): void {
  const most = -760 * (1 - depth) ** 1.6;
  const vn = s.vx * nx + s.vy * ny;
  if (vn < most) {
    const take = most - vn;
    let tx = -ny;
    let ty = nx;
    if (s.vx * tx + s.vy * ty < 0) {
      tx = -tx;
      ty = -ty;
    }
    s.vx += nx * take + tx * take * 0.45;
    s.vy += ny * take + ty * take * 0.45;
  }
  const push = 900 * depth * depth * dt;
  s.vx += nx * push;
  s.vy += ny * push;
}
function edges(w: World, dt: number): void {
  const e = extra(w);
  const s = w.top;
  let press = 0;
  if (s.mode === 'free') {
    for (const l of w.lands) {
      if (l.open >= 1) continue;
      const dx = s.x - l.x;
      const dy = s.y - l.y;
      const d = Math.hypot(dx, dy) || 1;
      const r = l.r + BRINK;
      if (d >= r) continue;
      const nx = dx / d;
      const ny = dy / d;
      const out = Math.min(r - d, SHOVE);
      s.x += nx * out;
      s.y += ny * out;
      const vn = s.vx * nx + s.vy * ny;
      if (vn < 0) {
        s.vx -= nx * vn * 1.75;
        s.vy -= ny * vn * 1.75;
      }
      press = 1; // rubber gives it all back
    }
    const far = outside(s.x, s.y);
    if (far > EDGE) {
      const gx = outside(s.x + 4, s.y) - outside(s.x - 4, s.y);
      const gy = outside(s.x, s.y + 4) - outside(s.x, s.y - 4);
      const g = Math.hypot(gx, gy);
      const home = w.lands[0]!;
      const nx = g > 1 ? -gx / g : (home.x - s.x) / Math.hypot(s.x, s.y);
      const ny = g > 1 ? -gy / g : (home.y - s.y) / Math.hypot(s.x, s.y);
      const depth = clamp((far - EDGE) / EDGE_BAND, 0, 1);
      press = Math.max(press, depth);
      turnBack(s, nx, ny, depth, dt);
    }
  }
  e.press += (press - e.press) * Math.min(1, dt * 6);
}

// ---- Falling and coming back ----------------------------------------------------------------
const danger = (w: World, p: Vec): number => {
  let d = 600;
  for (const s of w.shots) if (!s.fromPlayer) d = Math.min(d, Math.hypot(s.x - p.x, s.y - p.y) - s.r);
  for (const m of w.minions) if (m.mode !== 'docked') d = Math.min(d, Math.hypot(m.x - p.x, m.y - p.y));
  return d;
};
const freed = (w: World, id: string | undefined): boolean =>
  w.holds.some((h) => h.id === id && h.freedAt !== undefined);
/** A rail with nobody holding on to it. */
const safe = (w: World, g: Rail): boolean => !g.spiral && (!g.holdId || freed(w, g.holdId));
/** Coming in to fight, remember the nearest quiet rail of this land, so a topple never costs a journey. */
function anchor(w: World, h: Hold): void {
  const g = railById(w, w.checkpoint);
  if (g && g.land === h.land) return;
  let best: Rail | undefined;
  let near = Infinity;
  for (const q of w.rails) {
    if (q.holdId || q.spiral || q.land !== h.land) continue;
    const d = Math.hypot(q.x - w.top.x, q.y - w.top.y);
    if (d < near) {
      near = d;
      best = q;
    }
  }
  if (best) w.checkpoint = best.id;
}
function reset(w: World): void {
  w.shots = w.shots.filter((s) => s.fromPlayer);
  w.minions = w.minions.filter((m) => m.mode === 'patrol' || m.mode === 'docked');
  for (const h of w.holds)
    if (h.freedAt === undefined && (h.awake || h.organ.hp < h.organ.maxHp)) recoverHold(w, h);
  const g = railById(w, w.checkpoint) ?? railById(w, START)!;
  const goal = nextHold(w);
  const want = goal
    ? goal.id === g.holdId
      ? goal.organ.facing + Math.PI
      : angleOf(goal.x - g.x, goal.y - g.y)
    : Math.PI;
  let angle = want;
  let best = -Infinity;
  for (let i = 0; i < 24; i++) {
    const a = want + ((i % 2 ? 1 : -1) * Math.ceil(i / 2) * TAU) / 24;
    const score = Math.min(260, danger(w, pointAt(g, a, g.r))) - i * 3;
    if (score > best) {
      best = score;
      angle = a;
    }
  }
  w.top = { ...makeTop(g, angle), spin: RESET_SPIN, safeFor: 2, totalTurn: w.top.totalTurn };
  w.combo = 0;
  w.currentLand = g.land;
  w.phase = 'play';
  w.phaseTime = 0;
  w.events.push({ type: 'reset', x: w.top.x, y: w.top.y });
}

// ---- Letting go -----------------------------------------------------------------------------
function letGo(w: World, h: Hold): void {
  const e = extra(w);
  const land = landById(w, h.land);
  w.phase = 'freeing';
  w.phaseTime = 0;
  w.shots = w.shots.filter((q) => q.fromPlayer);
  w.minions = w.minions.filter((m) => m.homeId !== h.id && m.mode !== 'hunting' && m.mode !== 'warning');
  if (w.top.mode === 'held') w.top.mode = 'free';
  w.top.fieldUp = false;
  windUp(w, 0.4);
  land.done = land.holds.every((id) => freed(w, id));
  e.last = w.holds.every((q) => q.freedAt !== undefined);
  e.opening = LANDS.filter(
    (l) => landById(w, l.id).open === 0 && l.after.every((id) => landById(w, id).done),
  ).map((l, i) => ({ id: l.id, from: RISE + 0.15 + i * 0.32 }));
  const g = railById(w, `${h.id}:${w.rails.filter((q) => q.holdId === h.id).length - 1}`);
  if (g) w.checkpoint = g.id;
}
function freeing(w: World): void {
  const e = extra(w);
  w.shots = w.shots.filter((q) => q.fromPlayer);
  w.top.safeFor = Math.max(w.top.safeFor, 1);
  for (const l of w.lands)
    if (l.done && l.moving < 1) l.moving = Math.max(l.moving, smooth((w.phaseTime - 0.5) / (FREEING - 0.7)));
  for (const o of e.opening) {
    const l = landById(w, o.id);
    const t = (w.phaseTime - o.from) / 1.5;
    if (l.open === 0 && t > 0) w.events.push({ type: 'open-land', land: l.id });
    l.open = t <= 0 ? 0 : Math.max(0.001, smooth(t));
  }
  if (w.phaseTime < FREEING) return;
  for (const o of e.opening) landById(w, o.id).open = 1;
  for (const l of w.lands) if (l.done) l.moving = 1;
  e.opening = [];
  e.routeWait = 0;
  w.phase = e.last ? 'ending' : 'play';
  w.phaseTime = 0;
  if (e.last) {
    w.minions = [];
    w.events.push({ type: 'ending' });
  }
}

// ---- The tick -------------------------------------------------------------------------------
export function updateWorld(w: World, dt: number): void {
  const e = extra(w);
  const s = w.top;
  if (e.seen !== w.events) {
    e.seen = w.events;
    e.read = 0;
  }
  const upTo = w.events.length;
  let toppled = false;
  for (; e.read < upTo; e.read++) {
    const v = w.events[e.read]!;
    if (v.type === 'latch') {
      const g = railById(w, v.railId);
      if (g && safe(w, g)) w.checkpoint = g.id;
      else if (g?.holdId) {
        const h = w.holds.find((q) => q.id === g.holdId)!;
        anchor(w, h);
      }
    } else if (v.type === 'wake') {
      const h = w.holds.find((q) => q.id === v.holdId);
      if (h) anchor(w, h);
    } else if (v.type === 'crack') award(w, PAY.crack, v.x, v.y);
    else if (v.type === 'break') award(w, PAY.break, v.x, v.y);
    else if (v.type === 'organ-hit') award(w, (v.counter ? PAY.counter : PAY.organ) * v.damage, v.x, v.y);
    else if (v.type === 'phase') {
      const h = w.holds.find((q) => q.id === v.holdId)!;
      award(w, PAY.phase, h.x, h.y);
    } else if (v.type === 'minion-die') award(w, PAY.minion, v.x, v.y);
    else if (v.type === 'topple') toppled = true;
    else if (v.type === 'freed') {
      const h = w.holds.find((q) => q.id === v.holdId)!;
      award(w, PAY.freed, h.x, h.y);
      letGo(w, h);
    }
  }
  e.seen = w.events;
  for (const g of e.gates) {
    const o = landById(w, g.land).open;
    if (g.state !== o) g.state = o;
  }
  if (w.phase === 'play') {
    if (toppled || s.spin <= 0 || s.mode === 'down') {
      if (!toppled) w.events.push({ type: 'topple', x: s.x, y: s.y });
      s.mode = 'down';
      delete s.railId;
      s.spin = 0;
      s.fieldUp = false;
      w.combo = 0;
      w.phase = 'down';
      w.phaseTime = 0;
    } else {
      edges(w, dt);
      const here = landAt(s.x, s.y);
      if (here !== w.currentLand) {
        const l = landById(w, here);
        if (l.open >= 1 && Math.hypot(s.x - l.x, s.y - l.y) < l.r - 30) {
          w.currentLand = here;
          e.routeWait = 0;
          w.events.push({ type: 'enter', land: here });
        }
      }
    }
  } else if (w.phase === 'down') {
    s.wobble = 1;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    const k = Math.exp(-4 * dt);
    s.vx *= k;
    s.vy *= k;
    if (w.phaseTime >= DOWN) reset(w);
  } else if (w.phase === 'freeing') {
    freeing(w);
    updateTop(w, dt, HUM);
  } else if (w.phase === 'ending') {
    s.safeFor = 1;
    s.spin = Math.max(s.spin, 0.8);
    updateTop(w, dt, HUM);
    drive(w);
  } else if (w.phase === 'title') drive(w);
  lamps(w);
}
/** Nobody at the controls: round and round, unhurried. */
function drive(w: World): void {
  const s = w.top;
  const g = railById(w, s.railId);
  if (s.mode === 'rail' && g) {
    const want = 210 / g.r;
    if (Math.abs(s.orbit) < want) s.orbit = want * (Math.sign(s.orbit) || 1);
  }
}
export const outerOf = (h: Hold): number => {
  const spec = HOLDS.find((q) => q.id === h.id);
  return spec ? outerRail(spec) : 320;
};
