// Building the world, and its progress: lands, membranes, lamps, checkpoints, toppling, freeing.
import type { Vec } from '../../math/index.ts';
import { TAU, angleOf, pointAt, clamp, seededRandom } from '../../math/index.ts';
import type { GameEvent, Rail, Hold, Land, LandId, Part, Top, World } from '../../model/index.ts';
import { makeHolds, markFree, recoverHold } from '../holds/index.ts';
import {
  HOLD_SPECS,
  LAMP_SPECS,
  LAMP_JOBS,
  LAND_SPECS,
  PART_SPECS,
  ROADS,
  makeRails,
  landAt,
  outerRailRadius,
  distanceOutside,
} from '../layout/index.ts';
import { awardPoints, flipperInReach } from '../table/index.ts';
import { updateTop } from '../movement/index.ts';
import { addSpin, makeTop } from '../top/index.ts';

/** `at` and `time` are optional so an older save still loads. */
export interface Progress {
  freed: string[];
  score: number;
  at?: string;
  time?: number;
}

export const START_RAIL = 'looker:1';
/** Seconds from toppling to spinning again. */
export const TOPPLE_TIME = 1.15;
/** Seconds the world takes to wake when a Hold lets go. */
export const FREEING_TIME = 4.6;
/** When, within that, the camera has risen and the next lands begin to open. */
export const RISE_TIME = 1.5;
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
const extra = (world: World): Extra => extras.get(world)!;
const smooth = (t: number): number => {
  t = clamp(t, 0, 1);
  return t * t * (3 - 2 * t);
};

export const landById = (world: World, landId: LandId): Land =>
  world.lands.find((land) => land.id === landId)!;
export const railById = (world: World, id: string | undefined): Rail | undefined =>
  id === undefined ? undefined : world.rails.find((rail) => rail.id === id);
/** Lands swinging open in this freeing. */
export const openingLands = (world: World): Land[] => {
  const o = extra(world).opening;
  return world.lands.filter((land) => o.some((q) => q.id === land.id));
};
/** 0..1: how hard the top is leaning on closed land or the wilds. */
export const edgePress = (world: World): number => extras.get(world)?.press ?? 0;

// ---- Finding the way ------------------------------------------------------------------------
/** Roads from one land to another through open country, nearest first; each is an index into ROADS, negative (~i) when walked from b to a. */
export function routeTo(world: World, from: LandId, landId: LandId): number[] {
  const open = (id: LandId): boolean => landById(world, id).open >= 1 || id === landId;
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
    if (a === landId) break;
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
  return by.get(landId) ?? [];
}
/** The Hold to go to next: the nearest still holding, in open country. */
export function nextHold(world: World): Hold | undefined {
  let best: Hold | undefined;
  let near = Infinity;
  for (const hold of world.holds) {
    if (hold.freedAt !== undefined || landById(world, hold.land).open < 1) continue;
    const d = Math.hypot(hold.x - world.top.x, hold.y - world.top.y);
    if (d < near) {
      near = d;
      best = hold;
    }
  }
  return best;
}

// ---- Building -------------------------------------------------------------------------------
export function makeWorld(p: Progress = { freed: [], score: 0 }): World {
  const holds = makeHolds();
  for (const hold of holds) if (p.freed.includes(hold.id)) markFree(hold);
  const done = (landId: LandId): boolean =>
    holds.every((hold) => hold.land !== landId || hold.freedAt !== undefined);
  const lands: Land[] = LAND_SPECS.map((l) => ({
    id: l.id,
    x: l.x,
    y: l.y,
    r: l.r,
    holds: HOLD_SPECS.filter((spec) => spec.land === l.id).map((spec) => spec.id),
    open: l.after.every(done) ? 1 : 0,
    moving: done(l.id) ? 1 : 0,
    done: done(l.id),
  }));
  const grooves = makeRails();
  const start =
    grooves.find(
      (rail) => rail.id === p.at && !rail.spiral && lands.find((land) => land.id === rail.land)!.open === 1,
    ) ?? grooves.find((rail) => rail.id === START_RAIL)!;
  const parts: Part[] = PART_SPECS.map((part) => ({
    ...part,
    lit: 0,
    hitAt: -9,
    state:
      part.kind === 'well' ? 1 : part.kind === 'gate' ? lands.find((land) => land.id === part.land)!.open : 0,
  }));
  const world: World = {
    phase: 'title',
    time: p.time ?? 0,
    phaseTime: 0,
    top: makeTop(start, 2.4),
    holds,
    rails: grooves,
    shots: [],
    minions: [],
    parts,
    lamps: LAMP_SPECS.map((l) => ({ ...l, on: 0 })),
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
  for (const part of parts)
    if (part.bank && (part.kind === 'drop' || part.kind === 'lane')) {
      const all = drops.get(part.bank);
      if (all) all.push(part);
      else drops.set(part.bank, [part]);
    }
  extras.set(world, {
    seen: undefined,
    read: 0,
    opening: [],
    gates: parts.filter((part) => part.kind === 'gate' && part.bank?.startsWith('land:')),
    drops,
    flippers: new Map(parts.filter((part) => part.kind === 'flipper').map((part) => [part.id, part])),
    route: [],
    ahead: [],
    routeWait: 0,
    last: false,
    press: 0,
  });
  lamps(world);
  return world;
}
export const progressOf = (world: World): Progress => ({
  freed: world.holds.filter((hold) => hold.freedAt !== undefined).map((hold) => hold.id),
  score: world.score,
  at: world.checkpoint,
  time: Math.round(world.time),
});

// ---- Lamps ----------------------------------------------------------------------------------
const pulse = (u: number): number => {
  const f = u - Math.floor(u);
  return f < 0.12 ? f / 0.12 : Math.max(0, 1 - (f - 0.12) / 0.5);
};
/** Roads run toward the next Hold, the ring round a Hold says how ready it is, shots light up when a flipper is in reach, sets fill. */
function lamps(world: World): void {
  const e = extra(world);
  const t = world.time;
  if (--e.routeWait <= 0) {
    e.routeWait = 30;
    const goal = nextHold(world);
    e.route =
      goal && world.phase === 'play' && !goal.awake ? routeTo(world, world.currentLand, goal.land) : [];
    e.ahead = e.route.slice(0, 2);
  }
  const ready =
    world.top.mode === 'free' || world.top.mode === 'rail' ? flipperInReach(world)?.id : undefined;
  for (let i = 0; i < world.lamps.length; i++) {
    const lamp = world.lamps[i]!;
    const j = LAMP_JOBS[i]!;
    const land = landById(world, lamp.land);
    let on = 0;
    if ('road' in j) {
      const k = e.ahead.findIndex((r) => r === j.road || ~r === j.road);
      if (k >= 0) {
        const way = e.ahead[k]! < 0 ? -1 : 1;
        on = 0.12 + 0.88 * pulse(t * 1.15 - (way * j.along) / 470) * (k ? 0.45 : 1);
      } else on = land.done ? 0.2 + 0.16 * Math.sin(t * 1.3 - j.along / 160) : 0.04;
    } else if ('ring' in j) {
      const hold = world.holds.find((otherHold) => otherHold.id === j.ring)!;
      const organ = hold.organ;
      if (hold.freedAt !== undefined) on = 0.3 + 0.25 * Math.sin(t * 1.1 + j.turn * TAU * 3);
      else if (land.open < 1) on = 0;
      else if (!hold.awake) on = 0.1 + 0.6 * pulse(t * 0.45 - j.turn * 2);
      else if (organ.open > 0.35) on = 1;
      else
        on =
          organ.windUp > 0 && Math.abs(((j.turn - organ.facing / TAU + 1.5) % 1) - 0.5) < organ.windUp / 2
            ? 0.75
            : 0.08;
    } else if ('shot' in j) {
      const part = e.flippers.get(j.shot)!;
      on =
        j.shot === ready
          ? 0.35 + 0.65 * pulse(t * 3.2 - j.step * 0.28)
          : part.lit > 0.05
            ? part.lit
            : land.done
              ? 0.16
              : 0.07;
    } else {
      const all = e.drops.get(j.set)!;
      let n = 0;
      for (const part of all) n += part.state >= 1 ? 1 : 0;
      on = n === all.length ? pulse(t * 4 + j.index * 0.2) : j.index < n ? 1 : 0.08;
    }
    lamp.on += (clamp(on, 0, 1) - lamp.on) * 0.22;
  }
}

// ---- Edges ----------------------------------------------------------------------------------
/** Bend flight toward (nx, ny). depth 0 is a suggestion, 1 as far as it goes. Speed lost outward is kept sideways, so you curve along it. */
function turnBack(top: Top, nx: number, ny: number, depth: number, dt: number): void {
  const most = -760 * (1 - depth) ** 1.6;
  const vn = top.vx * nx + top.vy * ny;
  if (vn < most) {
    const take = most - vn;
    let tx = -ny;
    let ty = nx;
    if (top.vx * tx + top.vy * ty < 0) {
      tx = -tx;
      ty = -ty;
    }
    top.vx += nx * take + tx * take * 0.45;
    top.vy += ny * take + ty * take * 0.45;
  }
  const push = 900 * depth * depth * dt;
  top.vx += nx * push;
  top.vy += ny * push;
}
function edges(world: World, dt: number): void {
  const e = extra(world);
  const top = world.top;
  let press = 0;
  if (top.mode === 'free') {
    for (const land of world.lands) {
      if (land.open >= 1) continue;
      const dx = top.x - land.x;
      const dy = top.y - land.y;
      const d = Math.hypot(dx, dy) || 1;
      const r = land.r + BRINK;
      if (d >= r) continue;
      const nx = dx / d;
      const ny = dy / d;
      const out = Math.min(r - d, SHOVE);
      top.x += nx * out;
      top.y += ny * out;
      const vn = top.vx * nx + top.vy * ny;
      if (vn < 0) {
        top.vx -= nx * vn * 1.75;
        top.vy -= ny * vn * 1.75;
      }
      press = 1; // rubber gives it all back
    }
    const far = distanceOutside(top.x, top.y);
    if (far > EDGE) {
      const gx = distanceOutside(top.x + 4, top.y) - distanceOutside(top.x - 4, top.y);
      const gy = distanceOutside(top.x, top.y + 4) - distanceOutside(top.x, top.y - 4);
      const g = Math.hypot(gx, gy);
      const home = world.lands[0]!;
      const nx = g > 1 ? -gx / g : (home.x - top.x) / Math.hypot(top.x, top.y);
      const ny = g > 1 ? -gy / g : (home.y - top.y) / Math.hypot(top.x, top.y);
      const depth = clamp((far - EDGE) / EDGE_BAND, 0, 1);
      press = Math.max(press, depth);
      turnBack(top, nx, ny, depth, dt);
    }
  }
  e.press += (press - e.press) * Math.min(1, dt * 6);
}

// ---- Falling and coming back ----------------------------------------------------------------
const danger = (world: World, p: Vec): number => {
  let d = 600;
  for (const shot of world.shots)
    if (!shot.fromPlayer) d = Math.min(d, Math.hypot(shot.x - p.x, shot.y - p.y) - shot.r);
  for (const minion of world.minions)
    if (minion.mode !== 'docked') d = Math.min(d, Math.hypot(minion.x - p.x, minion.y - p.y));
  return d;
};
const freed = (world: World, id: string | undefined): boolean =>
  world.holds.some((hold) => hold.id === id && hold.freedAt !== undefined);
/** A rail with nobody holding on to it. */
const safe = (world: World, rail: Rail): boolean =>
  !rail.spiral && (!rail.holdId || freed(world, rail.holdId));
/** Coming in to fight, remember the nearest quiet rail of this land, so a topple never costs a journey. */
function anchor(world: World, hold: Hold): void {
  const rail = railById(world, world.checkpoint);
  if (rail && rail.land === hold.land) return;
  let best: Rail | undefined;
  let near = Infinity;
  for (const otherRail of world.rails) {
    if (otherRail.holdId || otherRail.spiral || otherRail.land !== hold.land) continue;
    const d = Math.hypot(otherRail.x - world.top.x, otherRail.y - world.top.y);
    if (d < near) {
      near = d;
      best = otherRail;
    }
  }
  if (best) world.checkpoint = best.id;
}
function reset(world: World): void {
  world.shots = world.shots.filter((shot) => shot.fromPlayer);
  world.minions = world.minions.filter((minion) => minion.mode === 'patrol' || minion.mode === 'docked');
  for (const hold of world.holds)
    if (hold.freedAt === undefined && (hold.awake || hold.organ.hp < hold.organ.maxHp))
      recoverHold(world, hold);
  const rail = railById(world, world.checkpoint) ?? railById(world, START_RAIL)!;
  const goal = nextHold(world);
  const want = goal
    ? goal.id === rail.holdId
      ? goal.organ.facing + Math.PI
      : angleOf(goal.x - rail.x, goal.y - rail.y)
    : Math.PI;
  let angle = want;
  let best = -Infinity;
  for (let i = 0; i < 24; i++) {
    const a = want + ((i % 2 ? 1 : -1) * Math.ceil(i / 2) * TAU) / 24;
    const score = Math.min(260, danger(world, pointAt(rail, a, rail.r))) - i * 3;
    if (score > best) {
      best = score;
      angle = a;
    }
  }
  world.top = { ...makeTop(rail, angle), spin: RESET_SPIN, safeFor: 2, totalTurn: world.top.totalTurn };
  world.combo = 0;
  world.currentLand = rail.land;
  world.phase = 'play';
  world.phaseTime = 0;
  world.events.push({ type: 'reset', x: world.top.x, y: world.top.y });
}

// ---- Letting go -----------------------------------------------------------------------------
function letGo(world: World, hold: Hold): void {
  const e = extra(world);
  const land = landById(world, hold.land);
  world.phase = 'freeing';
  world.phaseTime = 0;
  world.shots = world.shots.filter((shot) => shot.fromPlayer);
  world.minions = world.minions.filter(
    (minion) => minion.homeId !== hold.id && minion.mode !== 'hunting' && minion.mode !== 'warning',
  );
  if (world.top.mode === 'held') world.top.mode = 'free';
  world.top.fieldUp = false;
  addSpin(world, 0.4);
  land.done = land.holds.every((id) => freed(world, id));
  e.last = world.holds.every((otherHold) => otherHold.freedAt !== undefined);
  e.opening = LAND_SPECS.filter(
    (l) => landById(world, l.id).open === 0 && l.after.every((landId) => landById(world, landId).done),
  ).map((l, i) => ({ id: l.id, from: RISE_TIME + 0.15 + i * 0.32 }));
  const rail = railById(
    world,
    `${hold.id}:${world.rails.filter((otherRail) => otherRail.holdId === hold.id).length - 1}`,
  );
  if (rail) world.checkpoint = rail.id;
}
function freeing(world: World): void {
  const e = extra(world);
  world.shots = world.shots.filter((shot) => shot.fromPlayer);
  world.top.safeFor = Math.max(world.top.safeFor, 1);
  for (const land of world.lands)
    if (land.done && land.moving < 1)
      land.moving = Math.max(land.moving, smooth((world.phaseTime - 0.5) / (FREEING_TIME - 0.7)));
  for (const o of e.opening) {
    const land = landById(world, o.id);
    const t = (world.phaseTime - o.from) / 1.5;
    if (land.open === 0 && t > 0) world.events.push({ type: 'open-land', land: land.id });
    land.open = t <= 0 ? 0 : Math.max(0.001, smooth(t));
  }
  if (world.phaseTime < FREEING_TIME) return;
  for (const o of e.opening) landById(world, o.id).open = 1;
  for (const land of world.lands) if (land.done) land.moving = 1;
  e.opening = [];
  e.routeWait = 0;
  world.phase = e.last ? 'ending' : 'play';
  world.phaseTime = 0;
  if (e.last) {
    world.minions = [];
    world.events.push({ type: 'ending' });
  }
}

// ---- The tick -------------------------------------------------------------------------------
export function updateWorld(world: World, dt: number): void {
  const e = extra(world);
  const top = world.top;
  if (e.seen !== world.events) {
    e.seen = world.events;
    e.read = 0;
  }
  const upTo = world.events.length;
  let toppled = false;
  for (; e.read < upTo; e.read++) {
    const event = world.events[e.read]!;
    if (event.type === 'latch') {
      const rail = railById(world, event.railId);
      if (rail && safe(world, rail)) world.checkpoint = rail.id;
      else if (rail?.holdId) {
        const hold = world.holds.find((otherHold) => otherHold.id === rail.holdId)!;
        anchor(world, hold);
      }
    } else if (event.type === 'wake') {
      const hold = world.holds.find((otherHold) => otherHold.id === event.holdId);
      if (hold) anchor(world, hold);
    } else if (event.type === 'crack') awardPoints(world, PAY.crack, event.x, event.y);
    else if (event.type === 'break') awardPoints(world, PAY.break, event.x, event.y);
    else if (event.type === 'organ-hit')
      awardPoints(world, (event.counter ? PAY.counter : PAY.organ) * event.damage, event.x, event.y);
    else if (event.type === 'phase') {
      const hold = world.holds.find((otherHold) => otherHold.id === event.holdId)!;
      awardPoints(world, PAY.phase, hold.x, hold.y);
    } else if (event.type === 'minion-die') awardPoints(world, PAY.minion, event.x, event.y);
    else if (event.type === 'topple') toppled = true;
    else if (event.type === 'freed') {
      const hold = world.holds.find((otherHold) => otherHold.id === event.holdId)!;
      awardPoints(world, PAY.freed, hold.x, hold.y);
      letGo(world, hold);
    }
  }
  e.seen = world.events;
  for (const part of e.gates) {
    const o = landById(world, part.land).open;
    if (part.state !== o) part.state = o;
  }
  if (world.phase === 'play') {
    if (toppled || top.spin <= 0 || top.mode === 'down') {
      if (!toppled) world.events.push({ type: 'topple', x: top.x, y: top.y });
      top.mode = 'down';
      delete top.railId;
      top.spin = 0;
      top.fieldUp = false;
      world.combo = 0;
      world.phase = 'down';
      world.phaseTime = 0;
    } else {
      edges(world, dt);
      const here = landAt(top.x, top.y);
      if (here !== world.currentLand) {
        const land = landById(world, here);
        if (land.open >= 1 && Math.hypot(top.x - land.x, top.y - land.y) < land.r - 30) {
          world.currentLand = here;
          e.routeWait = 0;
          world.events.push({ type: 'enter', land: here });
        }
      }
    }
  } else if (world.phase === 'down') {
    top.wobble = 1;
    top.x += top.vx * dt;
    top.y += top.vy * dt;
    const k = Math.exp(-4 * dt);
    top.vx *= k;
    top.vy *= k;
    if (world.phaseTime >= TOPPLE_TIME) reset(world);
  } else if (world.phase === 'freeing') {
    freeing(world);
    updateTop(world, dt, HUM);
  } else if (world.phase === 'ending') {
    top.safeFor = 1;
    top.spin = Math.max(top.spin, 0.8);
    updateTop(world, dt, HUM);
    drive(world);
  } else if (world.phase === 'title') drive(world);
  lamps(world);
}
/** Nobody at the controls: round and round, unhurried. */
function drive(world: World): void {
  const top = world.top;
  const rail = railById(world, top.railId);
  if (top.mode === 'rail' && rail) {
    const want = 210 / rail.r;
    if (Math.abs(top.orbit) < want) top.orbit = want * (Math.sign(top.orbit) || 1);
  }
}
export const outerRailOf = (hold: Hold): number => {
  const spec = HOLD_SPECS.find((spec) => spec.id === hold.id);
  return spec ? outerRailRadius(spec) : 320;
};
