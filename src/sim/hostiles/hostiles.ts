// Shots that are not yours, rings along the ground, minions, and what they do to the top.
import { TAU, angleOf, clamp, mod, shortestTurn } from '../../math/index.ts';
import type { Hold, HoldKind, Minion, Shot, Top, World } from '../../model/index.ts';
import { damageCell, mid, pullAt, sweepCircle, traceHold, DAMAGE } from '../holds/index.ts';
import { BURR_POSTS } from '../layout/index.ts';
import { makeNoise, strikeTop, addSpin } from '../top/index.ts';

/** The part of the top that can be hurt: a good deal smaller than it looks. */
export const TOP_HIT_RADIUS = 19;
/** How big each minion is to touch. */
export const MINION_RADIUS = { mote: 15, burr: 22, lump: 24 } as const;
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
const watchOf = (world: World): Watch => {
  let q = watches.get(world);
  if (!q) {
    q = {
      moteIn: world.holds.map(() => 5),
      burrIn: BURR_POSTS.map(() => 0),
      ax: world.top.x,
      ay: world.top.y,
      camped: 0,
      cool: 0,
    };
    watches.set(world, q);
  }
  return q;
};
const witOf = (minion: Minion): Wit => {
  let q = wits.get(minion);
  if (!q) {
    q = { cell: 0, wait: 1, spin: 0, heading: minion.facing, post: -1, x: minion.x, y: minion.y };
    wits.set(minion, q);
  }
  return q;
};
function add(
  world: World,
  kind: Minion['kind'],
  x: number,
  y: number,
  face: number,
  mode: Minion['mode'],
  wit: Partial<Wit>,
  home?: string,
): Minion {
  const minion: Minion = {
    id: world.nextId++,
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
  wits.set(minion, { cell: 0, wait: 1, spin: 0, heading: face, post: -1, x, y, ...wit });
  world.minions.push(minion);
  return minion;
}
const boring = (top: Top): boolean => top.worn?.power === 'bore' && top.worn.left > 0;
const touchable = (world: World): boolean =>
  world.phase === 'play' &&
  world.top.safeFor <= 0 &&
  world.top.mode !== 'down' &&
  world.top.mode !== 'held' &&
  !boring(world.top);

/** First minion a thrown shot meets. */
export function traceMinions(
  world: World,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  radius: number,
): { minion: Minion; t: number; x: number; y: number } | undefined {
  let best: Minion | undefined;
  let t = 2;
  for (const minion of world.minions) {
    if (minion.hp <= 0) continue;
    const q = sweepCircle(x0, y0, x1, y1, minion.x, minion.y, radius + MINION_RADIUS[minion.kind]);
    if (q !== undefined && q < t) {
      t = q;
      best = minion;
    }
  }
  return best && { minion: best, t, x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t };
}
/** vx, vy is the way the blow travels; it shoves whatever survives it. */
export function damageMinion(world: World, minion: Minion, amount: number, vx = 0, vy = 0): void {
  if (minion.hp <= 0) return;
  minion.hp = Math.max(0, minion.hp - amount);
  minion.flash = 1;
  const v = Math.hypot(vx, vy) || 1;
  minion.vx += (vx / v) * 260;
  minion.vy += (vy / v) * 260;
  if (minion.hp > 0) {
    minion.age += 0.9;
    world.events.push({ type: 'minion-hit', kind: minion.kind, x: minion.x, y: minion.y });
  } else world.events.push({ type: 'minion-die', kind: minion.kind, x: minion.x, y: minion.y });
}
const crumple = (world: World, minion: Minion): void => {
  minion.hp = 0;
  world.events.push({ type: 'minion-die', kind: minion.kind, x: minion.x, y: minion.y });
};

export function updateHostiles(world: World, dt: number): void {
  const playing = world.phase === 'play';
  for (const shot of world.shots)
    if (!shot.fromPlayer) {
      if (shot.ring) moveRing(world, shot, dt);
      else moveShot(world, shot, dt);
    }
  const watch = watchOf(world);
  if (playing) {
    spawnMotes(world, watch, dt);
    spawnBurrs(world, watch, dt);
    anticamp(world, watch, dt);
  }
  for (const minion of world.minions) if (minion.hp > 0) moveMinion(world, minion, dt, playing);
  if (world.shots.some((shot) => shot.age >= shot.life))
    world.shots = world.shots.filter((shot) => shot.age < shot.life);
  if (world.minions.some((minion) => minion.hp <= 0))
    world.minions = world.minions.filter((minion) => minion.hp > 0);
}
function moveShot(world: World, shot: Shot, dt: number): void {
  if (shot.age >= shot.life) return;
  const x0 = shot.x;
  const y0 = shot.y;
  const own = world.holds.find((hold) => hold.id === shot.firedBy);
  // A Hold that is breathing hard bends its own shots too.
  if (own && Math.abs(own.pull) > 200) {
    const a = pullAt(world, shot);
    const k = (shot.power ? 0.55 : 0.2) * dt;
    shot.vx += a.x * k;
    shot.vy += a.y * k;
  }
  shot.x += shot.vx * dt;
  shot.y += shot.vy * dt;
  shot.age += dt;
  // Its own Hold lets it out. Anyone else's stops it, and glass cracks them.
  for (const hold of world.holds) {
    if (
      hold === own ||
      hold.freedAt !== undefined ||
      Math.abs(shot.x - hold.x) > 420 ||
      Math.abs(shot.y - hold.y) > 420
    )
      continue;
    const hit = traceHold(hold, x0, y0, shot.x, shot.y, shot.r);
    if (!hit) continue;
    shot.age = shot.life;
    world.events.push({ type: 'ricochet', x: hit.x, y: hit.y });
    if (!shot.power && hit.kind === 'cell') damageCell(world, hold, hit.cell, 1);
    return;
  }
  const top = world.top;
  if (!touchable(world)) return;
  if (sweepCircle(x0, y0, shot.x, shot.y, top.x, top.y, shot.r + TOP_HIT_RADIUS) !== undefined) {
    shot.age = shot.life;
    const v = Math.hypot(shot.vx, shot.vy) || 1;
    const k = shot.power ? 90 : 170;
    strikeTop(
      world,
      shot.power ? DAMAGE.crystal : DAMAGE.glass,
      shot.power ?? 'glass',
      (shot.vx / v) * k,
      (shot.vy / v) * k,
    );
  }
}
/** Rings are cut by whatever big thing they pass, so shelter is something you can see. */
function moveRing(world: World, shot: Shot, dt: number): void {
  const q = shot.ring!;
  if (shot.age >= shot.life) return;
  const before = shot.r;
  shot.age += dt;
  shot.r += q.speed * dt;
  if (shot.r >= q.max) {
    shot.age = shot.life;
    return;
  }
  const own = world.holds.find((hold) => hold.id === shot.firedBy);
  if (own && own.freedAt === undefined && q.gaps.length < 14)
    for (const cell of own.cells) {
      if (cell.hp <= 0 || (cell.kind === 'gem' && cell.r < 24)) continue;
      const p = cell.kind === 'arc' ? mid(cell) : cell;
      const d = Math.hypot(p.x - shot.x, p.y - shot.y);
      if (d <= before - 4 || d > shot.r) continue;
      const angle = angleOf(p.x - shot.x, p.y - shot.y);
      if (!q.gaps.some((g) => Math.abs(shortestTurn(g.angle, angle)) < 0.06))
        q.gaps.push({ angle, halfAngle: cell.kind === 'arc' ? cell.halfAngle : (cell.r + 14) / d });
    }
  const top = world.top;
  if (!touchable(world) || top.surgeLeft > 0) return;
  const dx = top.x - shot.x;
  const dy = top.y - shot.y;
  const d = Math.hypot(dx, dy);
  if (d < before - RING_BITE || d > shot.r + RING_BITE) return;
  const a = angleOf(dx, dy);
  if (q.gaps.some((g) => Math.abs(shortestTurn(g.angle, a)) < g.halfAngle + 4 / (d || 1))) {
    if (d <= shot.r && d > before) addSpin(world, 0.035);
    return;
  }
  strikeTop(world, DAMAGE.ring, 'ring', (dx / (d || 1)) * 240, (dy / (d || 1)) * 240);
}

// ---- Minions --------------------------------------------------------------------------------
/** Would it be on top of you within a moment if it let go now? Then it waits. */
function safe(world: World, minion: Minion, clear: number): boolean {
  const top = world.top;
  const x = minion.x - top.x;
  const y = minion.y - top.y;
  if (Math.hypot(x, y) < clear) return false;
  const vx = minion.vx - top.vx;
  const vy = minion.vy - top.vy;
  const t = clamp(-(x * vx + y * vy) / (vx * vx + vy * vy || 1), 0, 0.6);
  return Math.hypot(x + vx * t, y + vy * t) > 55;
}
const perch = (hold: Hold, i: number): { x: number; y: number; a: number } => {
  const cell = hold.cells[i]!;
  const p = mid(cell);
  const a = angleOf(p.x - hold.x, p.y - hold.y);
  const r = Math.hypot(p.x - hold.x, p.y - hold.y) + (cell.kind === 'arc' ? cell.thickness / 2 : cell.r) + 12;
  return { x: hold.x + Math.sin(a) * r, y: hold.y - Math.cos(a) * r, a };
};
function spawnMotes(world: World, watch: Watch, dt: number): void {
  world.holds.forEach((hold, i) => {
    const plan = hold.awake && hold.freedAt === undefined ? MOTES[hold.kind]?.[hold.organ.phase] : undefined;
    if (!plan || (watch.moteIn[i] = (watch.moteIn[i] ?? 4) - dt) > 0) return;
    let n = 0;
    for (const minion of world.minions) if (minion.kind === 'mote' && minion.homeId === hold.id) n++;
    if (n >= plan[0]) {
      watch.moteIn[i] = 1.5;
      return;
    }
    // On a living cell, well out, away from you.
    const away = angleOf(hold.x - world.top.x, hold.y - world.top.y);
    let best = -1;
    let low = Infinity;
    hold.cells.forEach((cell, k) => {
      if (cell.hp <= 0) return;
      const p = mid(cell);
      const off =
        Math.abs(shortestTurn(away, angleOf(p.x - hold.x, p.y - hold.y))) +
        hold.random() * 1.6 -
        Math.hypot(p.x - hold.x, p.y - hold.y) / 60;
      if (off < low) {
        low = off;
        best = k;
      }
    });
    watch.moteIn[i] = plan[1];
    if (best < 0) return;
    const p = perch(hold, best);
    const d = add(world, 'mote', p.x, p.y, p.a, 'docked', { cell: best, wait: 1.8 }, hold.id);
    world.events.push({ type: 'minion-out', kind: 'mote', x: d.x, y: d.y });
  });
}
function spawnBurrs(world: World, watch: Watch, dt: number): void {
  for (let i = 0; i < BURR_POSTS.length; i++) {
    const k = BURR_POSTS[i]!;
    if (world.minions.some((minion) => wits.get(minion)?.post === i)) {
      watch.burrIn[i] = BURR.again;
      continue;
    } // counts down from when it went
    if ((watch.burrIn[i] = (watch.burrIn[i] ?? 0) - dt) > 0) continue;
    const land = world.lands.find((land) => land.id === k.land);
    if (!land || land.open < 1 || land.done) continue; // a land that moves again keeps no burrs
    const far = Math.hypot(k.x - world.top.x, k.y - world.top.y);
    if (far < 1000 || far > 2400) continue; // never out of thin air
    add(world, 'burr', k.x + BURR.orbit, k.y, Math.PI, 'patrol', { post: i, wait: 0, x: k.x, y: k.y });
  }
}
/** Sit still beside a waking Hold and it sends something you cannot sit still for. */
function anticamp(world: World, watch: Watch, dt: number): void {
  const top = world.top;
  const f = 1 - Math.exp(-dt / LUMP.anchor);
  const dx = top.x - watch.ax;
  const dy = top.y - watch.ay;
  const far = Math.hypot(dx, dy);
  const k = far > LUMP.camp * 2 ? 1 - (LUMP.camp * 2) / far : f;
  watch.ax += dx * k;
  watch.ay += dy * k;
  watch.cool = Math.max(0, watch.cool - dt);
  let hold: Hold | undefined;
  let near = 700;
  for (const otherHold of world.holds)
    if (otherHold.awake && otherHold.freedAt === undefined && PATIENCE[otherHold.kind]) {
      const d = Math.hypot(otherHold.x - top.x, otherHold.y - top.y);
      if (d < near) {
        near = d;
        hold = otherHold;
      }
    }
  if (
    !hold ||
    hold.organ.stunLeft > 0 ||
    (hold.kind === 'still' && hold.organ.phase > 2) ||
    watch.cool > 0 ||
    far > LUMP.camp ||
    top.mode === 'held'
  ) {
    watch.camped = Math.max(0, watch.camped - dt * 1.5);
    return;
  }
  if ((watch.camped += dt) < PATIENCE[hold.kind]! || world.minions.some((minion) => minion.kind === 'lump'))
    return;
  watch.camped = 0;
  watch.cool = LUMP.cooldown;
  const a = angleOf(top.x - hold.x, top.y - hold.y);
  const r = hold.organ.r + 14;
  const d = add(
    world,
    'lump',
    hold.x + Math.sin(a) * r,
    hold.y - Math.cos(a) * r,
    a,
    'warning',
    { wait: LUMP.warn },
    hold.id,
  );
  world.events.push({ type: 'minion-out', kind: 'lump', x: d.x, y: d.y });
}
function moveMinion(world: World, minion: Minion, dt: number, playing: boolean): void {
  const q = witOf(minion);
  const top = world.top;
  minion.age += dt;
  minion.flash = Math.max(0, minion.flash - dt * 5);
  if (minion.kind === 'mote') mote(world, minion, q, dt, playing);
  else if (minion.kind === 'burr') burr(world, minion, q, dt, playing);
  else lump(world, minion, q, dt, playing);
  if (minion.hp <= 0 || !playing || minion.mode === 'docked' || top.mode === 'held' || top.mode === 'down')
    return;
  const dx = top.x - minion.x;
  const dy = top.y - minion.y;
  const l = Math.hypot(dx, dy) || 1;
  if (l >= MINION_RADIUS[minion.kind] + TOP_HIT_RADIUS + 4) return;
  // Hit one hard enough and it is only another thing to bounce off.
  if (top.surgeLeft > 0 || boring(top) || (top.mode === 'free' && Math.hypot(top.vx, top.vy) > 640)) {
    damageMinion(world, minion, 3, -dx, -dy);
    addSpin(world, 0.04);
    makeNoise(world, minion.x, minion.y, 0.4);
    return;
  }
  if (l < MINION_RADIUS[minion.kind] + TOP_HIT_RADIUS && top.safeFor <= 0) {
    strikeTop(world, DAMAGE.crystal, minion.kind, (dx / l) * 180, (dy / l) * 180);
    crumple(world, minion);
  }
}
function mote(world: World, minion: Minion, q: Wit, dt: number, playing: boolean): void {
  const top = world.top;
  const hold = world.holds.find((otherHold) => otherHold.id === minion.homeId);
  if (minion.mode === 'docked' || minion.mode === 'warning') {
    if (!hold || hold.freedAt !== undefined) {
      crumple(world, minion);
      return;
    }
    const p = perch(hold, q.cell);
    minion.vx = dt > 0 ? clamp((p.x - minion.x) / dt, -300, 300) : 0;
    minion.vy = dt > 0 ? clamp((p.y - minion.y) / dt, -300, 300) : 0;
    minion.x = p.x;
    minion.y = p.y;
    minion.facing = q.heading = mod(p.a, TAU);
    if (!playing) return;
    if (hold.cells[q.cell]!.hp <= 0) {
      crumple(world, minion);
      return;
    } // break the cell under it and it goes too
    q.wait -= dt;
    if (minion.mode === 'docked') {
      if (q.wait <= MOTE.warn) minion.mode = 'warning';
      return;
    }
    minion.flash = clamp(1 - q.wait / MOTE.warn, 0, 1);
    if (q.wait <= 0) {
      if (!safe(world, minion, MOTE.clear)) {
        minion.mode = 'docked';
        q.wait = 0.95;
        minion.flash = 0;
      } else {
        minion.mode = 'hunting';
        minion.age = 0;
        minion.vx += Math.sin(p.a) * 100;
        minion.vy -= Math.cos(p.a) * 100;
      }
    }
    return;
  }
  const dx = top.x - minion.x;
  const dy = top.y - minion.y;
  const dist = Math.hypot(dx, dy);
  let want = angleOf(dx, dy);
  // It arcs around the way you face instead of flying down it.
  if (dist > MOTE.flankFrom) {
    const cone = Math.max(0, 1 - Math.abs(shortestTurn(top.facing, angleOf(-dx, -dy))) / MOTE.flankCone);
    want += (minion.id % 2 ? 1 : -1) * MOTE.flank * cone * Math.min(1, (dist - MOTE.flankFrom) / 60);
  }
  const err = shortestTurn(minion.facing, want);
  const spin = Math.sign(err) * Math.min(MOTE.turn, Math.sqrt(2 * MOTE.turnAccel * Math.abs(err)));
  q.spin += clamp(spin - q.spin, -MOTE.turnAccel * dt, MOTE.turnAccel * dt);
  minion.facing = mod(minion.facing + q.spin * dt, TAU);
  const a = pullAt(world, minion);
  minion.vx += (Math.sin(minion.facing) * MOTE.accel + a.x * 0.9) * dt;
  minion.vy += (-Math.cos(minion.facing) * MOTE.accel + a.y * 0.9) * dt;
  const v = Math.hypot(minion.vx, minion.vy);
  const cap = MOTE.speed + Math.min(260, Math.hypot(a.x, a.y) * 0.4);
  if (v > cap) {
    const k = 1 - (1 - cap / v) * Math.min(1, dt * 6);
    minion.vx *= k;
    minion.vy *= k;
  }
  minion.x += minion.vx * dt;
  minion.y += minion.vy * dt;
  if (minion.age > MOTE.life || dist > 1300) crumple(world, minion);
}
function burr(world: World, minion: Minion, q: Wit, dt: number, playing: boolean): void {
  const top = world.top;
  const post = Math.hypot(minion.x - q.x, minion.y - q.y);
  const dx = top.x - minion.x;
  const dy = top.y - minion.y;
  const dist = Math.hypot(dx, dy);
  q.wait = Math.max(0, q.wait - dt);
  let vx: number;
  let vy: number;
  if (dist > 2600) {
    minion.hp = 0;
    return;
  }
  if (minion.mode === 'warning') {
    // it stops, turns to you, and bristles; the line is fixed for the last third
    if (q.wait > BURR.warn / 3)
      minion.facing = mod(
        minion.facing +
          clamp(
            shortestTurn(minion.facing, angleOf(dx + top.vx * 0.35, dy + top.vy * 0.35)),
            -7 * dt,
            7 * dt,
          ),
        TAU,
      );
    minion.flash = 1 - q.wait / BURR.warn;
    vx = vy = 0;
    if (q.wait <= 0) {
      minion.mode = 'hunting';
      q.wait = BURR.swoop;
      minion.vx = Math.sin(minion.facing) * BURR.speed;
      minion.vy = -Math.cos(minion.facing) * BURR.speed;
    }
  } else if (minion.mode === 'hunting') {
    const k = 0.35 + (0.65 * q.wait) / BURR.swoop;
    vx = Math.sin(minion.facing) * BURR.speed * k;
    vy = -Math.cos(minion.facing) * BURR.speed * k;
    if (q.wait <= 0) {
      minion.mode = 'patrol';
      q.wait = BURR.rest;
    }
  } else {
    const a = angleOf(minion.x - q.x, minion.y - q.y) + 0.6;
    const tx = q.x + Math.sin(a) * BURR.orbit - minion.x;
    const ty = q.y - Math.cos(a) * BURR.orbit - minion.y;
    const l = Math.hypot(tx, ty) || 1;
    const v = post > 180 ? BURR.cruise * 2 : BURR.cruise;
    vx = (tx / l) * v;
    vy = (ty / l) * v;
    if (minion.vx || minion.vy)
      minion.facing = mod(
        minion.facing + clamp(shortestTurn(minion.facing, angleOf(minion.vx, minion.vy)), -3 * dt, 3 * dt),
        TAU,
      );
    const riding =
      top.mode === 'rail' && world.rails.find((rail) => rail.id === top.railId)?.holdId !== undefined; // a Hold's rails belong to the Hold
    if (playing && !riding && q.wait <= 0 && dist < BURR.sight && post < 280 && top.safeFor <= 0) {
      minion.mode = 'warning';
      q.wait = BURR.warn;
    }
  }
  const e = 1 - Math.exp(-dt * (minion.mode === 'hunting' ? 14 : 5));
  minion.vx += (vx - minion.vx) * e;
  minion.vy += (vy - minion.vy) * e;
  minion.x += minion.vx * dt;
  minion.y += minion.vy * dt;
}
function lump(world: World, minion: Minion, q: Wit, dt: number, playing: boolean): void {
  const top = world.top;
  const hold = world.holds.find((otherHold) => otherHold.id === minion.homeId);
  const want = angleOf(top.x - minion.x, top.y - minion.y);
  if (minion.mode === 'warning') {
    if (!hold || hold.freedAt !== undefined || !playing) {
      crumple(world, minion);
      return;
    }
    q.wait -= dt;
    minion.flash = clamp(1 - q.wait / LUMP.warn, 0, 1);
    if (q.wait > 0.4)
      minion.facing = mod(
        minion.facing +
          clamp(shortestTurn(minion.facing, angleOf(top.x - hold.x, top.y - hold.y)), -2.4 * dt, 2.4 * dt),
        TAU,
      );
    const r = hold.organ.r + 14;
    minion.x = hold.x + Math.sin(minion.facing) * r;
    minion.y = hold.y - Math.cos(minion.facing) * r;
    if (q.wait <= 0) {
      minion.mode = 'hunting';
      minion.age = 0;
      minion.vx = Math.sin(minion.facing) * LUMP.speed;
      minion.vy = -Math.cos(minion.facing) * LUMP.speed;
    }
    return;
  }
  // It rolls through walls, tires as it goes, and can be shoved.
  minion.facing = mod(
    minion.facing + clamp(shortestTurn(minion.facing, want), -LUMP.turn * dt, LUMP.turn * dt),
    TAU,
  );
  const v = Math.max(LUMP.slowest, LUMP.speed * Math.exp(-LUMP.drag * minion.age));
  const ax = Math.sin(minion.facing) * v - minion.vx;
  const ay = -Math.cos(minion.facing) * v - minion.vy;
  const l = Math.hypot(ax, ay) || 1;
  const k = Math.min(l, LUMP.accel * dt) / l;
  minion.vx += ax * k;
  minion.vy += ay * k;
  minion.x += minion.vx * dt;
  minion.y += minion.vy * dt;
  if (minion.age > LUMP.life) crumple(world, minion);
}
