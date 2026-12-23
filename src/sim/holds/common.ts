// OWNER: Anatomist. The grammar every Hold speaks: sleep and waking, wind-ups, swelling cells, aimed glass, damage, letting go.
import { TAU, angleOf, pointAt, clamp, mod, seededRandom, shortestTurn } from '../../types.ts';
import type { Cell, Hold, HoldKind, Joint, LandId, Power, Shot, Vec, World } from '../../types.ts';
import { BODY, grabTop, isPiercing, releaseTop } from '../top.ts';
import { clearTo, extent } from './geometry.ts';

/** Seconds a cell swells before it fires. */
export const CHARGE = 0.55;
export const GLASS = { speed: 430, r: 9, spread: (13 * Math.PI) / 180, gap: 0.17 } as const;
export const CRYSTAL_R = 13;
/** What each kind of harm takes from spin. */
export const HARM = {
  crystal: 0.13,
  glass: 0.16,
  ring: 0.11,
  blow: 0.11,
  swallow: 0.16,
  fling: 0.1,
} as const;
const LEAD = 0.65;
const COUNTER = 1.6;
const HOSTILE_CAP = 44;
const WAKE = 620;
const LEAVE = 820;
const AWAY = 5;

/** What one kind of Hold adds to the grammar. */
export interface Kind {
  hp: number;
  organ: number;
  /** Pull is felt within this far. */ reach: number;
  /** hp at which each later phase begins, descending. */ phases: readonly number[];
  /** Seconds between one broken cell growing back by itself, per phase. 0: never. */ mend: readonly number[];
  /** Cells and joints, once. */ build(h: Hold): void;
  /** Puts every cell and joint where `mind` says it is. */ pose(h: Hold, dt: number): void;
  /** Awake, playing, not stunned. */ think(w: World, h: Hold, dt: number): void;
  /** Always, before pose: easing toward wants, idling while asleep. */ drift?(
    w: World,
    h: Hold,
    dt: number,
  ): void;
  /** Every dropped attack goes through here: stuns, phases, sleep, freedom. */ cancel?(
    w: World,
    h: Hold,
  ): void;
  /** The cell this one hangs from: it cannot grow back before that has. */ needs?(
    i: number,
  ): number | undefined;
  broke?(w: World, h: Hold, cell: number): void;
  phase?(w: World, h: Hold, phase: number): void;
  shut?(w: World, h: Hold, x: number, y: number): void;
  /** How the pull at a point differs from plain radial fading. */ grip?(h: Hold, p: Vec, d: number): number;
  /** A second pull, toward somewhere other than the organ. */ tug?(h: Hold, p: Vec): Vec | undefined;
  /** Green, given to it. True if that is all it needed. */ soothed?(h: Hold): boolean;
  /** Words: waking, each phase, hurt with a cell broken, freed. */ words: {
    wake: string;
    phases: readonly string[];
    free: string;
    idle: readonly string[];
  };
}
export const KINDS = {} as Record<HoldKind, Kind>;

// ---- Making ---------------------------------------------------------------------------------
export const ease = (v: number, to: number, rate: number, dt: number): number =>
  v + (to - v) * (1 - Math.exp(-rate * dt));
export const toward = (v: number, to: number, step: number): number => v + clamp(to - v, -step, step);
export const turnBy = (a: number, to: number, step: number): number =>
  mod(a + clamp(shortestTurn(a, to), -step, step), TAU);
const blank = { angle: 0, charge: 0, reload: 0, changedAt: -9 };
export const makeArcCell = (
  h: Hold,
  group: number,
  index: number,
  r: number,
  thick: number,
  half: number,
  hp: number,
  power?: Power,
): Cell => ({
  kind: 'arc',
  x: h.x,
  y: h.y,
  r,
  thickness: thick,
  halfAngle: half,
  group,
  index,
  hp,
  maxHp: hp,
  ...(power ? { power } : {}),
  ...blank,
});
export const makeGemCell = (
  h: Hold,
  group: number,
  index: number,
  r: number,
  hp: number,
  power?: Power,
): Cell => ({
  kind: 'gem',
  x: h.x,
  y: h.y,
  r,
  thickness: 0,
  halfAngle: 0,
  group,
  index,
  hp,
  maxHp: hp,
  ...(power ? { power } : {}),
  ...blank,
});
export const makeJoint = (h: Hold, r = 0): Joint => ({ x: h.x, y: h.y, r, angle: 0, value: 0 });
export function makeHold(spec: { id: string; kind: HoldKind; land: LandId } & Vec, seed = 1): Hold {
  const k = KINDS[spec.kind];
  const h: Hold = {
    id: spec.id,
    kind: spec.kind,
    land: spec.land,
    x: spec.x,
    y: spec.y,
    organ: {
      r: k.organ,
      hp: k.hp,
      maxHp: k.hp,
      phase: 0,
      facing: Math.PI,
      open: 0,
      stunLeft: 0,
      hurt: 0,
      mood: 'still',
      windUp: 0,
      beat: 0,
    },
    cells: [],
    joints: [],
    pull: 0,
    reach: k.reach,
    awake: false,
    random: seededRandom(seed),
    memory: {
      t: 0,
      going: 0,
      rest: 1.5,
      step: 0,
      want: 0,
      away: 0,
      met: 0,
      burst: 0,
      burstIn: 0,
      burstAt: 0,
      lead: 0,
      lock: 0,
      quiet: 0,
      mend: 6,
      fed: 0,
      idle: 9,
    },
  };
  k.build(h);
  k.pose(h, 0);
  h.memory.extent = extent(h);
  return h;
}
export const cellCentre = (c: Cell): Vec =>
  c.kind === 'arc' ? pointAt(c, c.angle, c.r) : { x: c.x, y: c.y };

// ---- Speaking -------------------------------------------------------------------------------
export function say(w: World, h: Hold, word: string): void {
  if (w.time - (h.memory.said ?? -9) < 1.2) return;
  h.memory.said = w.time;
  w.events.push({ type: 'word', holdId: h.id, word, x: h.x, y: h.y });
}

// ---- Acts: a wind-up everyone can see, then the thing itself --------------------------------
/** Starts winding up. 'act' is said now with the plain name, and again with a '!' when it lets rip. */
export function begin(w: World, h: Hold, act: string, wind: number, p: Vec = h): void {
  const m = h.memory;
  h.organ.act = act;
  h.organ.windUp = 0.001;
  m.windFor = wind;
  m.t = 0;
  m.going = 0;
  w.events.push({ type: 'act', holdId: h.id, act, x: p.x, y: p.y });
}
/** Moves the act on. 'go' once, on the tick the wind-up ends. */
export function run(w: World, h: Hold, dt: number, p: Vec = h): 'idle' | 'winding' | 'go' | 'going' {
  const m = h.memory;
  const o = h.organ;
  if (!o.act) return 'idle';
  m.t! += dt;
  if (m.going) return 'going';
  if (m.t! < m.windFor!) {
    o.windUp = clamp(m.t! / m.windFor!, 0.001, 0.999);
    return 'winding';
  }
  m.t = 0;
  m.going = 1;
  o.windUp = 0;
  w.events.push({ type: 'act', holdId: h.id, act: o.act + '!', x: p.x, y: p.y });
  return 'go';
}
export function finish(h: Hold, rest: number): void {
  delete h.organ.act;
  h.organ.windUp = 0;
  h.memory.going = 0;
  h.memory.t = 0;
  h.memory.rest = rest;
}
export function cancel(w: World, h: Hold): void {
  delete h.organ.act;
  delete h.aim;
  h.organ.windUp = 0;
  h.memory.going = 0;
  h.memory.t = 0;
  h.memory.burst = 0;
  drop(w, h);
  for (const c of h.cells) c.charge = 0;
  KINDS[h.kind].cancel?.(w, h);
}

// ---- Crystals -------------------------------------------------------------------------------
/** Where the top will roughly be: along its rail if it rides one, straight on if it is loose. */
export function target(w: World, flight: number): Vec {
  const s = w.top;
  const t = Math.min(0.9, flight) * LEAD;
  const g = s.mode === 'rail' ? w.rails.find((q) => q.id === s.railId) : undefined;
  if (g && !g.spiral) return pointAt(g, s.angle + s.orbit * t, g.r);
  return { x: s.x + s.vx * t, y: s.y + s.vy * t };
}
export const isCrystal = (c: Cell): boolean => c.hp > 0 && c.power !== undefined;
/** Asks the `n` best cells to swell. `cost` says how badly each is placed; anything over 9 is out. */
export function swell(w: World, h: Hold, n: number, cost: (c: Cell, i: number) => number): number {
  const found: { i: number; d: number }[] = [];
  h.cells.forEach((c, i) => {
    if (!isCrystal(c) || c.charge > 0 || c.reload > 0) return;
    const d = cost(c, i) + h.random() * 0.2;
    if (d < 9) found.push({ i, d });
  });
  found.sort((a, b) => a.d - b.d);
  for (const f of found.slice(0, n)) {
    const c = h.cells[f.i]!;
    c.charge = 0.001;
    w.events.push({ type: 'charge', holdId: h.id, cell: f.i, power: c.power! });
  }
  return Math.min(n, found.length);
}
/** Cells near an angle seen from the organ, as they will be when they have swelled. */
export const near =
  (h: Hold, angle: number, wide: number) =>
  (c: Cell): number => {
    const p = cellCentre(c);
    const d = Math.abs(shortestTurn(angle, angleOf(p.x - h.x, p.y - h.y)));
    return d < wide ? d : 99;
  };
/** Swelling goes on through anything but a stun. Those that finish together arrive together. */
export function swelling(w: World, h: Hold, dt: number, speed: number): void {
  let ripe: number[] | undefined;
  h.cells.forEach((c, i) => {
    if (c.charge > 0 && c.hp > 0 && (c.charge = Math.min(1, c.charge + dt / CHARGE)) >= 1)
      (ripe ??= []).push(i);
  });
  if (!ripe) return;
  const left = h.cells.reduce((n, c) => n + Number(isCrystal(c)), 0);
  const s = w.top;
  const from = ripe.map((i) => {
    const c = h.cells[i]!;
    c.charge = 0;
    c.reload = left <= 4 ? 1.8 : 3.2;
    const p = cellCentre(c);
    const a = angleOf(p.x - h.x, p.y - h.y);
    const o = (c.kind === 'arc' ? c.thickness / 2 : c.r) * 0.6;
    return { x: p.x + Math.sin(a) * o, y: p.y - Math.cos(a) * o, power: c.power!, side: 0 };
  });
  const flight = Math.max(
    0.2,
    from.reduce((n, p) => n + Math.hypot(s.x - p.x, s.y - p.y), 0) / from.length / speed,
  );
  const aim = target(w, flight);
  const out = angleOf(aim.x - h.x, aim.y - h.y);
  for (const p of from) p.side = shortestTurn(out, angleOf(p.x - h.x, p.y - h.y));
  from.sort((a, b) => a.side - b.side);
  from.forEach((p, k) => {
    const side = (k - (from.length - 1) / 2) * 34;
    const to = { x: aim.x + Math.cos(out) * side, y: aim.y + Math.sin(out) * side };
    lob(w, h, p, p.power, to, clamp(Math.hypot(to.x - p.x, to.y - p.y) / flight, speed * 0.7, speed * 1.35));
  });
  h.memory.fed = 0;
}
/** Sends a crystal, never back across the Hold: at most 55 degrees off straight out. */
export function lob(w: World, h: Hold, p: Vec, power: Power, to: Vec, speed: number): void {
  const out = angleOf(p.x - h.x, p.y - h.y);
  const angle = mod(out + clamp(shortestTurn(out, angleOf(to.x - p.x, to.y - p.y)), -0.96, 0.96), TAU);
  shoot(w, h, p.x, p.y, angle, speed, power);
  w.events.push({ type: 'fire', holdId: h.id, power, x: p.x, y: p.y, angle });
}
const SPIT: readonly Power[] = ['push', 'burst', 'push', 'bore', 'split'];
/** Nothing left in the walls? The organ coughs one up itself. A Hold you have stripped still feeds you. */
export function cough(w: World, h: Hold, speed: number, angle = h.organ.facing): void {
  const p = pointAt(h, angle, h.organ.r + 10);
  h.memory.coughs = (h.memory.coughs ?? 0) + 1;
  lob(w, h, p, SPIT[h.memory.coughs % SPIT.length]!, target(w, 0.9), speed);
  h.memory.fed = 0;
}
/** The promise: however it is feeling, something you can catch comes within `most` seconds. */
export function feed(
  w: World,
  h: Hold,
  dt: number,
  most: number,
  speed: number,
  cost: (c: Cell, i: number) => number,
): void {
  if ((h.memory.fed! += dt) < most || h.cells.some((c) => c.charge > 0)) return;
  if (!swell(w, h, 1, cost) && !swell(w, h, 1, near(h, bearing(w, h), 1.7))) {
    if (h.organ.act && !h.memory.going) return;
    cough(w, h, speed, bearing(w, h));
  }
  h.memory.fed = Math.min(h.memory.fed!, most - CHARGE - 0.1);
}
export function shoot(
  w: World,
  h: Hold,
  x: number,
  y: number,
  angle: number,
  speed: number,
  power?: Power,
  life = 900,
): Shot | undefined {
  let n = 0;
  for (const s of w.shots) if (!s.fromPlayer) n++;
  if (n >= HOSTILE_CAP) return undefined;
  const s: Shot = {
    id: w.nextId++,
    x,
    y,
    vx: Math.sin(angle) * speed,
    vy: -Math.cos(angle) * speed,
    r: power ? CRYSTAL_R : GLASS.r,
    fromPlayer: false,
    hot: false,
    strength: 1,
    age: 0,
    life: life / speed,
    firedBy: h.id,
    ...(power ? { power } : {}),
  };
  w.shots.push(s);
  return s;
}
// ---- Black glass ----------------------------------------------------------------------------
export function glass(w: World, h: Hold, angle: number, from?: Vec, speed: number = GLASS.speed): void {
  const p = from ?? pointAt(h, angle, h.organ.r + 10);
  shoot(w, h, p.x, p.y, angle, speed);
  w.events.push({ type: 'fire', holdId: h.id, x: p.x, y: p.y, angle });
}
/** Looks along `from`..top until `lock`, then freezes, then fires. The line is on `h.aim` for everyone to see. */
export function takeAim(
  w: World,
  h: Hold,
  total: number,
  lock: number,
  pattern: 'single' | 'burst' | 'spread',
): void {
  h.aim = { angle: h.organ.facing, elapsed: 0, lock: total - lock, total, pattern, from: { x: h.x, y: h.y } };
  h.organ.act = 'aim';
  h.memory.windFor = total;
  h.organ.windUp = 0.001;
  w.events.push({ type: 'aim', holdId: h.id }, { type: 'act', holdId: h.id, act: 'aim', x: h.x, y: h.y });
}
/** True on the tick it is over. */
export function aiming(w: World, h: Hold, dt: number, gaze: number): boolean {
  const a = h.aim;
  const m = h.memory;
  if (!a) {
    if (m.burst! > 0 && (m.burstIn! -= dt) <= 0) {
      m.burst!--;
      m.burstIn = GLASS.gap;
      glass(w, h, m.burstAt!);
      return m.burst === 0;
    }
    return false;
  }
  const s = w.top;
  const before = a.elapsed;
  a.elapsed += dt;
  h.organ.windUp = clamp(a.elapsed / a.total, 0.001, 0.999);
  if (before < a.lock) {
    const flight = Math.min(0.85, Math.max(0, Math.hypot(s.x - h.x, s.y - h.y) - h.organ.r) / GLASS.speed);
    h.organ.facing = turnBy(
      h.organ.facing,
      angleOf(s.x + s.vx * flight * LEAD - h.x, s.y + s.vy * flight * LEAD - h.y),
      gaze * dt,
    );
    a.angle = h.organ.facing;
    if (a.elapsed >= a.lock) w.events.push({ type: 'lock', holdId: h.id });
  }
  a.from.x = h.x + Math.sin(a.angle) * h.organ.r;
  a.from.y = h.y - Math.cos(a.angle) * h.organ.r;
  if (a.elapsed < a.total) return false;
  delete h.aim;
  delete h.organ.act;
  h.organ.windUp = 0;
  glass(w, h, a.angle);
  w.events.push({ type: 'act', holdId: h.id, act: 'aim!', x: a.from.x, y: a.from.y });
  if (a.pattern === 'spread') {
    glass(w, h, a.angle - GLASS.spread);
    glass(w, h, a.angle + GLASS.spread);
  } else if (a.pattern === 'burst') {
    m.burst = 1;
    m.burstIn = GLASS.gap;
    m.burstAt = a.angle;
    return false;
  }
  return true;
}
// ---- Rings ----------------------------------------------------------------------------------
export function sendRing(
  w: World,
  h: Hold,
  p: Vec,
  speed: number,
  max: number,
  gaps: { angle: number; halfAngle: number }[],
  from = 40,
): void {
  w.shots.push({
    id: w.nextId++,
    x: p.x,
    y: p.y,
    vx: 0,
    vy: 0,
    r: from,
    fromPlayer: false,
    hot: false,
    strength: 1,
    age: 0,
    life: (max - from) / speed + 0.1,
    firedBy: h.id,
    ring: { speed, max, gaps },
  });
}

// ---- Living ---------------------------------------------------------------------------------
export const bearing = (w: World, h: Hold): number => angleOf(w.top.x - h.x, w.top.y - h.y);
export const range = (w: World, h: Hold): number => Math.hypot(w.top.x - h.x, w.top.y - h.y);
export function wake(w: World, h: Hold): void {
  if (h.awake || h.freedAt !== undefined) return;
  h.awake = true;
  h.memory.away = 0;
  h.memory.rest = 1.4;
  if (!h.memory.met) {
    h.memory.met = 1;
    w.events.push({ type: 'wake', holdId: h.id });
    say(w, h, KINDS[h.kind].words.wake);
  }
}
export function settle(w: World, h: Hold): void {
  h.awake = false;
  cancel(w, h);
}
/** For a topple: it gathers itself and takes back some of what you did, but never a whole phase, and lies down again. */
export function recoverHold(w: World, h: Hold, share = 0.15): void {
  if (h.freedAt !== undefined) return;
  const k = KINDS[h.kind];
  const o = h.organ;
  const top = o.phase ? k.phases[o.phase - 1]! : o.maxHp;
  o.hp = Math.min(top, o.hp + Math.ceil(o.maxHp * share));
  settle(w, h);
  o.stunLeft = 0;
  h.cells.forEach((c) => {
    if (c.hp <= 0 && !c.reload && c.changedAt !== Infinity && h.random() < 0.4)
      c.reload = 0.3 + h.random() * 1.2;
  });
  drop(w, h);
  for (const s of w.shots) if (!s.fromPlayer && s.firedBy === h.id) s.life = 0;
  for (const q of w.minions) if (q.homeId === h.id) q.hp = 0;
}
export function update(w: World, h: Hold, dt: number): void {
  const k = KINDS[h.kind];
  const o = h.organ;
  const m = h.memory;
  o.hurt = Math.max(0, o.hurt - dt * 2.5);
  const playing = w.phase === 'play' || w.phase === 'title';
  const s = w.top;
  if (h.freedAt !== undefined) {
    h.awake = false;
    o.hp = 0;
    o.mood = 'free';
    o.windUp = 0;
    h.pull = ease(h.pull, 0, 3, dt);
    o.open = ease(o.open, 1, 2, dt);
    o.beat = ease(o.beat, 0, 2, dt);
    return;
  }
  const d = range(w, h);
  if (!h.awake && d > 2200) return; // out of sight, holding still
  const riding =
    s.mode === 'rail' && s.railId !== undefined && w.rails.find((g) => g.id === s.railId)?.holdId === h.id;
  if (w.phase === 'play') {
    const land = w.lands.find((l) => l.id === h.land);
    if (!h.awake) {
      if ((riding || d < WAKE) && (land?.open ?? 1) > 0.5) wake(w, h);
    } else if (riding || d < LEAVE) m.away = 0;
    else if ((m.away! += dt) > AWAY) settle(w, h);
  } else if (h.awake && w.phase !== 'freeing') cancel(w, h);
  o.stunLeft = Math.max(0, o.stunLeft - dt);
  m.quiet = Math.max(0, m.quiet! - dt);
  for (let i = 0; i < h.cells.length; i++) {
    const c = h.cells[i]!;
    if (c.reload > 0 && (c.reload = Math.max(0, c.reload - dt)) === 0 && c.hp <= 0) grow(w, h, i);
  }
  if (h.awake) growing(w, h, k, dt);
  m.want = o.stunLeft > 0 ? 0.8 : 0.1;
  if (!h.awake) {
    h.pull = ease(h.pull, 0, 2, dt);
    m.want = 0;
  }
  if (h.awake && playing && w.phaseTime > 1.2 && o.stunLeft <= 0) k.think(w, h, dt);
  else if (o.stunLeft > 0) h.pull = ease(h.pull, 0, 5, dt);
  if (h.freedAt !== undefined) return; // it let go of its own accord
  k.drift?.(w, h, dt);
  k.pose(h, dt);
  m.extent = extent(h);
  o.open = ease(o.open, m.want!, o.stunLeft > 0 ? 14 : 9, dt);
  o.mood = !h.awake
    ? 'still'
    : o.windUp > 0
      ? 'winding'
      : o.hp <= o.maxHp * 0.25
        ? 'afraid'
        : o.phase > 0
          ? 'angry'
          : 'aware';
  if (h.awake && (m.idle! -= dt) <= 0) {
    m.idle = 11 + h.random() * 8;
    const list = k.words.idle;
    if (list.length) say(w, h, list[Math.floor(h.random() * list.length)]!);
  }
}
function growing(w: World, h: Hold, k: Kind, dt: number): void {
  const every = k.mend[Math.min(h.organ.phase, k.mend.length - 1)] ?? 0;
  if (!every || (h.memory.mend! -= dt) > 0) return;
  h.memory.mend = every;
  let best = -1;
  let old = w.time - 5;
  h.cells.forEach((c, i) => {
    if (c.hp <= 0 && c.reload <= 0 && c.changedAt < old) {
      old = c.changedAt;
      best = i;
    }
  });
  if (best >= 0) h.cells[best]!.reload = 0.01;
}
function grow(w: World, h: Hold, i: number): void {
  for (let n = KINDS[h.kind].needs?.(i); n !== undefined && h.cells[n]!.hp <= 0; n = KINDS[h.kind].needs?.(i))
    i = n;
  const c = h.cells[i]!;
  if (h.freedAt !== undefined || c.changedAt === Infinity) return;
  c.hp = c.maxHp;
  c.changedAt = w.time;
  c.charge = 0;
  c.reload = 1.2;
  const p = cellCentre(c);
  w.events.push({
    type: 'regrow',
    holdId: h.id,
    cell: i,
    x: p.x,
    y: p.y,
    angle: angleOf(p.x - h.x, p.y - h.y),
    ...(c.power ? { power: c.power } : {}),
  });
}

// ---- Damage ---------------------------------------------------------------------------------
/** amount is in hp; most cells have 2. */
export function damageCell(w: World, h: Hold, i: number, amount: number): void {
  const c = h.cells[i];
  if (!c || c.hp <= 0 || amount <= 0 || h.freedAt !== undefined) return;
  const p = cellCentre(c);
  c.hp = Math.max(0, c.hp - amount);
  if (!c.hp) {
    c.charge = 0;
    c.reload = 0;
    c.changedAt = w.time;
  }
  w.events.push({
    type: c.hp ? 'crack' : 'break',
    holdId: h.id,
    cell: i,
    x: p.x,
    y: p.y,
    angle: angleOf(p.x - h.x, p.y - h.y),
    ...(c.power ? { power: c.power } : {}),
  });
  if (!h.awake) wake(w, h);
  if (!c.hp) KINDS[h.kind].broke?.(w, h, i);
}
/** Falls with the cell that held it up; it can grow back. */
export function fall(w: World, h: Hold, i: number): void {
  const c = h.cells[i];
  if (!c || c.hp <= 0) return;
  const p = cellCentre(c);
  c.hp = 0;
  c.charge = c.reload = 0;
  c.changedAt = w.time;
  w.events.push({
    type: 'break',
    holdId: h.id,
    cell: i,
    x: p.x,
    y: p.y,
    angle: angleOf(p.x - h.x, p.y - h.y),
    ...(c.power ? { power: c.power } : {}),
  });
}
/** Lets a cell go for good, with the look of breaking but none of the grief. */
export function shedCell(w: World, h: Hold, i: number): void {
  const c = h.cells[i];
  if (!c) return;
  fall(w, h, i);
  c.charge = c.reload = 0;
  c.changedAt = Infinity;
}
/** Green, and blows struck during a wind-up: it drops what it was doing and hangs open. */
export function stunOrgan(w: World, h: Hold, seconds: number): void {
  if (h.freedAt !== undefined) return;
  if (!h.awake) wake(w, h);
  if (KINDS[h.kind].soothed?.(h)) {
    free(w, h);
    return;
  }
  cancel(w, h);
  h.organ.stunLeft = Math.max(h.organ.stunLeft, seconds);
}
/** The top itself, arriving at speed, is the best thing you can throw. */
function rammed(w: World, h: Hold): number {
  const s = w.top;
  if (s.mode !== 'free' || range(w, h) > h.organ.r + BODY + 8) return 0;
  const v = Math.hypot(s.vx, s.vy);
  return v > 820 ? 3 : v > 600 ? 2 : 1;
}
export function damageOrgan(w: World, h: Hold, amount: number, x: number, y: number): void {
  const o = h.organ;
  const k = KINDS[h.kind];
  if (h.freedAt !== undefined || amount <= 0) return;
  if (!h.awake) wake(w, h);
  if (o.open <= 0.35 && o.stunLeft <= 0) {
    w.events.push({ type: 'organ-shut', holdId: h.id, x, y });
    k.shut?.(w, h, x, y);
    return;
  }
  amount = Math.max(amount, rammed(w, h));
  const counter = o.windUp > 0;
  const damage = counter ? Math.min(6, amount * 2) : amount;
  o.hp = Math.max(k.phases[o.phase] ?? 0, o.hp - damage); // no act is ever skipped
  o.hurt = 1;
  if (counter) stunOrgan(w, h, COUNTER);
  w.events.push({ type: 'organ-hit', holdId: h.id, x, y, damage, hp: o.hp, counter });
  if (o.hp <= 0) {
    free(w, h);
    return;
  }
  let phase = 0;
  k.phases.forEach((hp, i) => {
    if (o.hp <= hp) phase = i + 1;
  });
  if (phase > o.phase) enrage(w, h, k, phase);
}
/** A new phase opens with a breath, and with some of what you broke growing back. */
function enrage(w: World, h: Hold, k: Kind, phase: number): void {
  cancel(w, h);
  h.organ.phase = phase;
  h.organ.stunLeft = Math.min(h.organ.stunLeft, 0.6);
  h.memory.rest = 1.3;
  h.memory.step = 0;
  let n = 0;
  for (let i = h.cells.length - 1; i >= 0; i--) {
    const c = h.cells[i]!;
    if (c.hp <= 0 && c.changedAt !== Infinity && h.random() < 0.45) c.reload = 0.4 + 0.08 * n++;
  }
  w.events.push({ type: 'phase', holdId: h.id, phase });
  h.memory.said = -9;
  say(w, h, k.words.phases[phase - 1] ?? 'no');
  k.phase?.(w, h, phase);
}
/** It lets go. Nothing it made may hurt you afterwards. */
export function free(w: World, h: Hold): void {
  if (h.freedAt !== undefined) return;
  cancel(w, h);
  h.freedAt = w.time;
  h.organ.hp = 0;
  h.organ.mood = 'free';
  h.organ.stunLeft = 0;
  h.awake = false;
  for (const c of h.cells) c.charge = c.reload = 0;
  for (const s of w.shots) if (!s.fromPlayer && s.firedBy === h.id) s.life = 0; // swept away at the end of the tick, never mid-loop
  for (const q of w.minions)
    if (q.homeId === h.id && q.hp > 0) {
      q.hp = 0;
      w.events.push({ type: 'minion-die', kind: q.kind, x: q.x, y: q.y });
    }
  w.events.push({ type: 'freed', holdId: h.id });
  h.memory.said = -9;
  say(w, h, KINDS[h.kind].words.free);
}
/** For a saved game: already let go, long ago. */
export function markFree(h: Hold): void {
  h.freedAt = -99;
  h.organ.hp = 0;
  h.organ.mood = 'free';
  h.organ.open = 1;
  h.awake = false;
  h.pull = 0;
}

// ---- Pull -----------------------------------------------------------------------------------
/** Acceleration on something at p from every awake Hold. `pull` at half reach, nothing at reach, never a singularity. */
export function pullAt(w: World, p: Vec): Vec {
  let x = 0;
  let y = 0;
  for (const h of w.holds) {
    if (h.freedAt !== undefined && Math.abs(h.pull) < 1) continue;
    const dx = h.x - p.x;
    const dy = h.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d >= h.reach || d < 1) continue;
    const k = KINDS[h.kind];
    if (Math.abs(h.pull) >= 1) {
      const a =
        h.pull * Math.min(1.5, 2 * (1 - d / h.reach)) * Math.min(1, d / h.organ.r) * (k.grip?.(h, p, d) ?? 1);
      x += (dx / d) * a;
      y += (dy / d) * a;
    }
    const t = h.awake ? k.tug?.(h, p) : undefined;
    if (t) {
      x += t.x;
      y += t.y;
    }
  }
  return { x, y };
}
/** Off the rail and loose, keeping what speed it had. Only a Hold with its mouth open does this. */
export function pluck(w: World, h: Hold, inward: number): void {
  const s = w.top;
  if (s.mode !== 'rail') return;
  grabTop(w, 0.01);
  const d = range(w, h) || 1;
  releaseTop(w, ((h.x - s.x) / d) * inward, ((h.y - s.y) / d) * inward);
}
/** The Hold takes the top in hand for `seconds`; mashing shortens it. */
export function seize(w: World, h: Hold, seconds: number): boolean {
  const s = w.top;
  if (
    w.phase !== 'play' ||
    s.mode === 'held' ||
    s.mode === 'down' ||
    s.safeFor > 0 ||
    isPiercing(s) ||
    h.memory.grip
  )
    return false;
  grabTop(w, seconds);
  h.memory.grip = 1;
  w.events.push({ type: 'grab', holdId: h.id, x: s.x, y: s.y });
  return true;
}
/** Keeps it at x, y. False once it has slipped away. */
export function carry(w: World, h: Hold, x: number, y: number): boolean {
  const s = w.top;
  if (!h.memory.grip) return false;
  if (s.mode !== 'held') {
    h.memory.grip = 0;
    return false;
  }
  s.x += (x - s.x) * 0.2;
  s.y += (y - s.y) * 0.2;
  return true;
}
export function fling(w: World, h: Hold, angle: number, speed: number): void {
  h.memory.grip = 0;
  if (w.top.mode !== 'held') return;
  releaseTop(w, Math.sin(angle) * speed, -Math.cos(angle) * speed);
  w.top.facing = angle;
  w.events.push({ type: 'fling', holdId: h.id, x: w.top.x, y: w.top.y });
}
/** Lets go of whatever it has, gently. */
export function drop(w: World, h: Hold): void {
  if (!h.memory.grip) return;
  h.memory.grip = 0;
  const a = angleOf(w.top.x - h.x, w.top.y - h.y);
  releaseTop(w, Math.sin(a) * 260, -Math.cos(a) * 260);
}
export { clearTo };
