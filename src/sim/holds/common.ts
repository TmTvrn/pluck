// The grammar every Hold speaks: sleep and waking, wind-ups, swelling cells, aimed glass, damage, letting go.
import type { Vec } from '../../math/index.ts';
import { TAU, angleOf, pointAt, clamp, mod, seededRandom, shortestTurn } from '../../math/index.ts';
import type { Cell, Hold, HoldKind, Joint, LandId, Power, Shot, World } from '../../model/index.ts';
import { TOP_RADIUS, grabTop, isPiercing, releaseTop } from '../top/index.ts';
import { clearTo, extent } from './geometry.ts';

/** Seconds a cell swells before it fires. */
export const CHARGE_TIME = 0.55;
export const GLASS_SHOT = { speed: 430, r: 9, spread: (13 * Math.PI) / 180, gap: 0.17 } as const;
export const CRYSTAL_RADIUS = 13;
/** What each kind of harm takes from spin. */
export const DAMAGE = {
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
export interface HoldBehaviour {
  hp: number;
  organ: number;
  /** Pull is felt within this far. */ reach: number;
  /** hp at which each later phase begins, descending. */ phases: readonly number[];
  /** Seconds between one broken cell growing back by itself, per phase. 0: never. */ mend: readonly number[];
  /** Cells and joints, once. */ build(hold: Hold): void;
  /** Puts every cell and joint where `mind` says it is. */ pose(hold: Hold, dt: number): void;
  /** Awake, playing, not stunned. */ think(world: World, hold: Hold, dt: number): void;
  /** Always, before pose: easing toward wants, idling while asleep. */ drift?(
    world: World,
    hold: Hold,
    dt: number,
  ): void;
  /** Every dropped attack goes through here: stuns, phases, sleep, freedom. */ cancel?(
    world: World,
    hold: Hold,
  ): void;
  /** The cell this one hangs from: it cannot grow back before that has. */ needs?(
    i: number,
  ): number | undefined;
  broke?(world: World, hold: Hold, cell: number): void;
  phase?(world: World, hold: Hold, phase: number): void;
  shut?(world: World, hold: Hold, x: number, y: number): void;
  /** How the pull at a point differs from plain radial fading. */ grip?(
    hold: Hold,
    p: Vec,
    d: number,
  ): number;
  /** A second pull, toward somewhere other than the organ. */ tug?(hold: Hold, p: Vec): Vec | undefined;
  /** Green, given to it. True if that is all it needed. */ soothed?(hold: Hold): boolean;
  /** Words: waking, each phase, hurt with a cell broken, freed. */ words: {
    wake: string;
    phases: readonly string[];
    free: string;
    idle: readonly string[];
  };
}
export const HOLD_BEHAVIOURS = {} as Record<HoldKind, HoldBehaviour>;

// ---- Making ---------------------------------------------------------------------------------
export const ease = (v: number, to: number, rate: number, dt: number): number =>
  v + (to - v) * (1 - Math.exp(-rate * dt));
export const toward = (v: number, to: number, step: number): number => v + clamp(to - v, -step, step);
export const turnBy = (a: number, to: number, step: number): number =>
  mod(a + clamp(shortestTurn(a, to), -step, step), TAU);
const blank = { angle: 0, charge: 0, reload: 0, changedAt: -9 };
export const makeArcCell = (
  hold: Hold,
  group: number,
  index: number,
  r: number,
  thick: number,
  half: number,
  hp: number,
  power?: Power,
): Cell => ({
  kind: 'arc',
  x: hold.x,
  y: hold.y,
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
  hold: Hold,
  group: number,
  index: number,
  r: number,
  hp: number,
  power?: Power,
): Cell => ({
  kind: 'gem',
  x: hold.x,
  y: hold.y,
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
export const makeJoint = (hold: Hold, r = 0): Joint => ({ x: hold.x, y: hold.y, r, angle: 0, value: 0 });
export function makeHold(spec: { id: string; kind: HoldKind; land: LandId } & Vec, seed = 1): Hold {
  const k = HOLD_BEHAVIOURS[spec.kind];
  const hold: Hold = {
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
  k.build(hold);
  k.pose(hold, 0);
  hold.memory.extent = extent(hold);
  return hold;
}
export const cellCentre = (cell: Cell): Vec =>
  cell.kind === 'arc' ? pointAt(cell, cell.angle, cell.r) : { x: cell.x, y: cell.y };

// ---- Speaking -------------------------------------------------------------------------------
export function say(world: World, hold: Hold, word: string): void {
  if (world.time - (hold.memory.said ?? -9) < 1.2) return;
  hold.memory.said = world.time;
  world.events.push({ type: 'word', holdId: hold.id, word, x: hold.x, y: hold.y });
}

// ---- Acts: a wind-up everyone can see, then the thing itself --------------------------------
/** Starts winding up. 'act' is said now with the plain name, and again with a '!' when it lets rip. */
export function begin(world: World, hold: Hold, act: string, wind: number, p: Vec = hold): void {
  const m = hold.memory;
  hold.organ.act = act;
  hold.organ.windUp = 0.001;
  m.windFor = wind;
  m.t = 0;
  m.going = 0;
  world.events.push({ type: 'act', holdId: hold.id, act, x: p.x, y: p.y });
}
/** Moves the act on. 'go' once, on the tick the wind-up ends. */
export function run(
  world: World,
  hold: Hold,
  dt: number,
  p: Vec = hold,
): 'idle' | 'winding' | 'go' | 'going' {
  const m = hold.memory;
  const organ = hold.organ;
  if (!organ.act) return 'idle';
  m.t! += dt;
  if (m.going) return 'going';
  if (m.t! < m.windFor!) {
    organ.windUp = clamp(m.t! / m.windFor!, 0.001, 0.999);
    return 'winding';
  }
  m.t = 0;
  m.going = 1;
  organ.windUp = 0;
  world.events.push({ type: 'act', holdId: hold.id, act: organ.act + '!', x: p.x, y: p.y });
  return 'go';
}
export function finish(hold: Hold, rest: number): void {
  delete hold.organ.act;
  hold.organ.windUp = 0;
  hold.memory.going = 0;
  hold.memory.t = 0;
  hold.memory.rest = rest;
}
export function cancel(world: World, hold: Hold): void {
  delete hold.organ.act;
  delete hold.aim;
  hold.organ.windUp = 0;
  hold.memory.going = 0;
  hold.memory.t = 0;
  hold.memory.burst = 0;
  drop(world, hold);
  for (const cell of hold.cells) cell.charge = 0;
  HOLD_BEHAVIOURS[hold.kind].cancel?.(world, hold);
}

// ---- Crystals -------------------------------------------------------------------------------
/** Where the top will roughly be: along its rail if it rides one, straight on if it is loose. */
export function predictTop(world: World, flight: number): Vec {
  const top = world.top;
  const t = Math.min(0.9, flight) * LEAD;
  const rail = top.mode === 'rail' ? world.rails.find((otherRail) => otherRail.id === top.railId) : undefined;
  if (rail && !rail.spiral) return pointAt(rail, top.angle + top.orbit * t, rail.r);
  return { x: top.x + top.vx * t, y: top.y + top.vy * t };
}
export const isCrystal = (cell: Cell): boolean => cell.hp > 0 && cell.power !== undefined;
/** Asks the `n` best cells to swell. `cost` says how badly each is placed; anything over 9 is out. */
export function swell(world: World, hold: Hold, n: number, cost: (c: Cell, i: number) => number): number {
  const found: { i: number; d: number }[] = [];
  hold.cells.forEach((cell, i) => {
    if (!isCrystal(cell) || cell.charge > 0 || cell.reload > 0) return;
    const d = cost(cell, i) + hold.random() * 0.2;
    if (d < 9) found.push({ i, d });
  });
  found.sort((a, b) => a.d - b.d);
  for (const f of found.slice(0, n)) {
    const cell = hold.cells[f.i]!;
    cell.charge = 0.001;
    world.events.push({ type: 'charge', holdId: hold.id, cell: f.i, power: cell.power! });
  }
  return Math.min(n, found.length);
}
/** Cells near an angle seen from the organ, as they will be when they have swelled. */
export const near =
  (hold: Hold, angle: number, wide: number) =>
  (cell: Cell): number => {
    const p = cellCentre(cell);
    const d = Math.abs(shortestTurn(angle, angleOf(p.x - hold.x, p.y - hold.y)));
    return d < wide ? d : 99;
  };
/** Swelling goes on through anything but a stun. Those that finish together arrive together. */
export function swelling(world: World, hold: Hold, dt: number, speed: number): void {
  let ripe: number[] | undefined;
  hold.cells.forEach((cell, i) => {
    if (cell.charge > 0 && cell.hp > 0 && (cell.charge = Math.min(1, cell.charge + dt / CHARGE_TIME)) >= 1)
      (ripe ??= []).push(i);
  });
  if (!ripe) return;
  const left = hold.cells.reduce((n, cell) => n + Number(isCrystal(cell)), 0);
  const top = world.top;
  const from = ripe.map((i) => {
    const cell = hold.cells[i]!;
    cell.charge = 0;
    cell.reload = left <= 4 ? 1.8 : 3.2;
    const p = cellCentre(cell);
    const a = angleOf(p.x - hold.x, p.y - hold.y);
    const o = (cell.kind === 'arc' ? cell.thickness / 2 : cell.r) * 0.6;
    return { x: p.x + Math.sin(a) * o, y: p.y - Math.cos(a) * o, power: cell.power!, side: 0 };
  });
  const flight = Math.max(
    0.2,
    from.reduce((n, p) => n + Math.hypot(top.x - p.x, top.y - p.y), 0) / from.length / speed,
  );
  const aim = predictTop(world, flight);
  const out = angleOf(aim.x - hold.x, aim.y - hold.y);
  for (const p of from) p.side = shortestTurn(out, angleOf(p.x - hold.x, p.y - hold.y));
  from.sort((a, b) => a.side - b.side);
  from.forEach((p, k) => {
    const side = (k - (from.length - 1) / 2) * 34;
    const to = { x: aim.x + Math.cos(out) * side, y: aim.y + Math.sin(out) * side };
    lob(
      world,
      hold,
      p,
      p.power,
      to,
      clamp(Math.hypot(to.x - p.x, to.y - p.y) / flight, speed * 0.7, speed * 1.35),
    );
  });
  hold.memory.fed = 0;
}
/** Sends a crystal, never back across the Hold: at most 55 degrees off straight out. */
export function lob(world: World, hold: Hold, p: Vec, power: Power, to: Vec, speed: number): void {
  const out = angleOf(p.x - hold.x, p.y - hold.y);
  const angle = mod(out + clamp(shortestTurn(out, angleOf(to.x - p.x, to.y - p.y)), -0.96, 0.96), TAU);
  shoot(world, hold, p.x, p.y, angle, speed, power);
  world.events.push({ type: 'fire', holdId: hold.id, power, x: p.x, y: p.y, angle });
}
const SPIT: readonly Power[] = ['push', 'burst', 'push', 'bore', 'split'];
/** Nothing left in the walls? The organ coughs one up itself. A Hold you have stripped still feeds you. */
export function cough(world: World, hold: Hold, speed: number, angle = hold.organ.facing): void {
  const p = pointAt(hold, angle, hold.organ.r + 10);
  hold.memory.coughs = (hold.memory.coughs ?? 0) + 1;
  lob(world, hold, p, SPIT[hold.memory.coughs % SPIT.length]!, predictTop(world, 0.9), speed);
  hold.memory.fed = 0;
}
/** The promise: however it is feeling, something you can catch comes within `most` seconds. */
export function feed(
  world: World,
  hold: Hold,
  dt: number,
  most: number,
  speed: number,
  cost: (c: Cell, i: number) => number,
): void {
  if ((hold.memory.fed! += dt) < most || hold.cells.some((cell) => cell.charge > 0)) return;
  if (!swell(world, hold, 1, cost) && !swell(world, hold, 1, near(hold, bearing(world, hold), 1.7))) {
    if (hold.organ.act && !hold.memory.going) return;
    cough(world, hold, speed, bearing(world, hold));
  }
  hold.memory.fed = Math.min(hold.memory.fed!, most - CHARGE_TIME - 0.1);
}
export function shoot(
  world: World,
  hold: Hold,
  x: number,
  y: number,
  angle: number,
  speed: number,
  power?: Power,
  life = 900,
): Shot | undefined {
  let n = 0;
  for (const shot of world.shots) if (!shot.fromPlayer) n++;
  if (n >= HOSTILE_CAP) return undefined;
  const s: Shot = {
    id: world.nextId++,
    x,
    y,
    vx: Math.sin(angle) * speed,
    vy: -Math.cos(angle) * speed,
    r: power ? CRYSTAL_RADIUS : GLASS_SHOT.r,
    fromPlayer: false,
    hot: false,
    strength: 1,
    age: 0,
    life: life / speed,
    firedBy: hold.id,
    ...(power ? { power } : {}),
  };
  world.shots.push(s);
  return s;
}
// ---- Black glass ----------------------------------------------------------------------------
export function glass(
  world: World,
  hold: Hold,
  angle: number,
  from?: Vec,
  speed: number = GLASS_SHOT.speed,
): void {
  const p = from ?? pointAt(hold, angle, hold.organ.r + 10);
  shoot(world, hold, p.x, p.y, angle, speed);
  world.events.push({ type: 'fire', holdId: hold.id, x: p.x, y: p.y, angle });
}
/** Looks along `from`..top until `lock`, then freezes, then fires. The line is on `h.aim` for everyone to see. */
export function takeAim(
  world: World,
  hold: Hold,
  total: number,
  lock: number,
  pattern: 'single' | 'burst' | 'spread',
): void {
  hold.aim = {
    angle: hold.organ.facing,
    elapsed: 0,
    lock: total - lock,
    total,
    pattern,
    from: { x: hold.x, y: hold.y },
  };
  hold.organ.act = 'aim';
  hold.memory.windFor = total;
  hold.organ.windUp = 0.001;
  world.events.push(
    { type: 'aim', holdId: hold.id },
    { type: 'act', holdId: hold.id, act: 'aim', x: hold.x, y: hold.y },
  );
}
/** True on the tick it is over. */
export function aiming(world: World, hold: Hold, dt: number, gaze: number): boolean {
  const a = hold.aim;
  const m = hold.memory;
  if (!a) {
    if (m.burst! > 0 && (m.burstIn! -= dt) <= 0) {
      m.burst!--;
      m.burstIn = GLASS_SHOT.gap;
      glass(world, hold, m.burstAt!);
      return m.burst === 0;
    }
    return false;
  }
  const top = world.top;
  const before = a.elapsed;
  a.elapsed += dt;
  hold.organ.windUp = clamp(a.elapsed / a.total, 0.001, 0.999);
  if (before < a.lock) {
    const flight = Math.min(
      0.85,
      Math.max(0, Math.hypot(top.x - hold.x, top.y - hold.y) - hold.organ.r) / GLASS_SHOT.speed,
    );
    hold.organ.facing = turnBy(
      hold.organ.facing,
      angleOf(top.x + top.vx * flight * LEAD - hold.x, top.y + top.vy * flight * LEAD - hold.y),
      gaze * dt,
    );
    a.angle = hold.organ.facing;
    if (a.elapsed >= a.lock) world.events.push({ type: 'lock', holdId: hold.id });
  }
  a.from.x = hold.x + Math.sin(a.angle) * hold.organ.r;
  a.from.y = hold.y - Math.cos(a.angle) * hold.organ.r;
  if (a.elapsed < a.total) return false;
  delete hold.aim;
  delete hold.organ.act;
  hold.organ.windUp = 0;
  glass(world, hold, a.angle);
  world.events.push({ type: 'act', holdId: hold.id, act: 'aim!', x: a.from.x, y: a.from.y });
  if (a.pattern === 'spread') {
    glass(world, hold, a.angle - GLASS_SHOT.spread);
    glass(world, hold, a.angle + GLASS_SHOT.spread);
  } else if (a.pattern === 'burst') {
    m.burst = 1;
    m.burstIn = GLASS_SHOT.gap;
    m.burstAt = a.angle;
    return false;
  }
  return true;
}
// ---- Rings ----------------------------------------------------------------------------------
export function sendRing(
  world: World,
  hold: Hold,
  p: Vec,
  speed: number,
  max: number,
  gaps: { angle: number; halfAngle: number }[],
  from = 40,
): void {
  world.shots.push({
    id: world.nextId++,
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
    firedBy: hold.id,
    ring: { speed, max, gaps },
  });
}

// ---- Living ---------------------------------------------------------------------------------
export const bearing = (world: World, hold: Hold): number =>
  angleOf(world.top.x - hold.x, world.top.y - hold.y);
export const range = (world: World, hold: Hold): number =>
  Math.hypot(world.top.x - hold.x, world.top.y - hold.y);
export function wake(world: World, hold: Hold): void {
  if (hold.awake || hold.freedAt !== undefined) return;
  hold.awake = true;
  hold.memory.away = 0;
  hold.memory.rest = 1.4;
  if (!hold.memory.met) {
    hold.memory.met = 1;
    world.events.push({ type: 'wake', holdId: hold.id });
    say(world, hold, HOLD_BEHAVIOURS[hold.kind].words.wake);
  }
}
export function settle(world: World, hold: Hold): void {
  hold.awake = false;
  cancel(world, hold);
}
/** For a topple: it gathers itself and takes back some of what you did, but never a whole phase, and lies down again. */
export function recoverHold(world: World, hold: Hold, share = 0.15): void {
  if (hold.freedAt !== undefined) return;
  const k = HOLD_BEHAVIOURS[hold.kind];
  const organ = hold.organ;
  const top = organ.phase ? k.phases[organ.phase - 1]! : organ.maxHp;
  organ.hp = Math.min(top, organ.hp + Math.ceil(organ.maxHp * share));
  settle(world, hold);
  organ.stunLeft = 0;
  hold.cells.forEach((cell) => {
    if (cell.hp <= 0 && !cell.reload && cell.changedAt !== Infinity && hold.random() < 0.4)
      cell.reload = 0.3 + hold.random() * 1.2;
  });
  drop(world, hold);
  for (const shot of world.shots) if (!shot.fromPlayer && shot.firedBy === hold.id) shot.life = 0;
  for (const minion of world.minions) if (minion.homeId === hold.id) minion.hp = 0;
}
export function updateHold(world: World, hold: Hold, dt: number): void {
  const k = HOLD_BEHAVIOURS[hold.kind];
  const organ = hold.organ;
  const m = hold.memory;
  organ.hurt = Math.max(0, organ.hurt - dt * 2.5);
  const playing = world.phase === 'play' || world.phase === 'title';
  const top = world.top;
  if (hold.freedAt !== undefined) {
    hold.awake = false;
    organ.hp = 0;
    organ.mood = 'free';
    organ.windUp = 0;
    hold.pull = ease(hold.pull, 0, 3, dt);
    organ.open = ease(organ.open, 1, 2, dt);
    organ.beat = ease(organ.beat, 0, 2, dt);
    return;
  }
  const d = range(world, hold);
  if (!hold.awake && d > 2200) return; // out of sight, holding still
  const riding =
    top.mode === 'rail' &&
    top.railId !== undefined &&
    world.rails.find((rail) => rail.id === top.railId)?.holdId === hold.id;
  if (world.phase === 'play') {
    const land = world.lands.find((land) => land.id === hold.land);
    if (!hold.awake) {
      if ((riding || d < WAKE) && (land?.open ?? 1) > 0.5) wake(world, hold);
    } else if (riding || d < LEAVE) m.away = 0;
    else if ((m.away! += dt) > AWAY) settle(world, hold);
  } else if (hold.awake && world.phase !== 'freeing') cancel(world, hold);
  organ.stunLeft = Math.max(0, organ.stunLeft - dt);
  m.quiet = Math.max(0, m.quiet! - dt);
  for (let i = 0; i < hold.cells.length; i++) {
    const cell = hold.cells[i]!;
    if (cell.reload > 0 && (cell.reload = Math.max(0, cell.reload - dt)) === 0 && cell.hp <= 0)
      grow(world, hold, i);
  }
  if (hold.awake) growing(world, hold, k, dt);
  m.want = organ.stunLeft > 0 ? 0.8 : 0.1;
  if (!hold.awake) {
    hold.pull = ease(hold.pull, 0, 2, dt);
    m.want = 0;
  }
  if (hold.awake && playing && world.phaseTime > 1.2 && organ.stunLeft <= 0) k.think(world, hold, dt);
  else if (organ.stunLeft > 0) hold.pull = ease(hold.pull, 0, 5, dt);
  if (hold.freedAt !== undefined) return; // it let go of its own accord
  k.drift?.(world, hold, dt);
  k.pose(hold, dt);
  m.extent = extent(hold);
  organ.open = ease(organ.open, m.want!, organ.stunLeft > 0 ? 14 : 9, dt);
  organ.mood = !hold.awake
    ? 'still'
    : organ.windUp > 0
      ? 'winding'
      : organ.hp <= organ.maxHp * 0.25
        ? 'afraid'
        : organ.phase > 0
          ? 'angry'
          : 'aware';
  if (hold.awake && (m.idle! -= dt) <= 0) {
    m.idle = 11 + hold.random() * 8;
    const list = k.words.idle;
    if (list.length) say(world, hold, list[Math.floor(hold.random() * list.length)]!);
  }
}
function growing(world: World, hold: Hold, k: HoldBehaviour, dt: number): void {
  const every = k.mend[Math.min(hold.organ.phase, k.mend.length - 1)] ?? 0;
  if (!every || (hold.memory.mend! -= dt) > 0) return;
  hold.memory.mend = every;
  let best = -1;
  let old = world.time - 5;
  hold.cells.forEach((cell, i) => {
    if (cell.hp <= 0 && cell.reload <= 0 && cell.changedAt < old) {
      old = cell.changedAt;
      best = i;
    }
  });
  if (best >= 0) hold.cells[best]!.reload = 0.01;
}
function grow(world: World, hold: Hold, i: number): void {
  for (
    let n = HOLD_BEHAVIOURS[hold.kind].needs?.(i);
    n !== undefined && hold.cells[n]!.hp <= 0;
    n = HOLD_BEHAVIOURS[hold.kind].needs?.(i)
  )
    i = n;
  const cell = hold.cells[i]!;
  if (hold.freedAt !== undefined || cell.changedAt === Infinity) return;
  cell.hp = cell.maxHp;
  cell.changedAt = world.time;
  cell.charge = 0;
  cell.reload = 1.2;
  const p = cellCentre(cell);
  world.events.push({
    type: 'regrow',
    holdId: hold.id,
    cell: i,
    x: p.x,
    y: p.y,
    angle: angleOf(p.x - hold.x, p.y - hold.y),
    ...(cell.power ? { power: cell.power } : {}),
  });
}

// ---- Damage ---------------------------------------------------------------------------------
/** amount is in hp; most cells have 2. */
export function damageCell(world: World, hold: Hold, i: number, amount: number): void {
  const cell = hold.cells[i];
  if (!cell || cell.hp <= 0 || amount <= 0 || hold.freedAt !== undefined) return;
  const p = cellCentre(cell);
  cell.hp = Math.max(0, cell.hp - amount);
  if (!cell.hp) {
    cell.charge = 0;
    cell.reload = 0;
    cell.changedAt = world.time;
  }
  world.events.push({
    type: cell.hp ? 'crack' : 'break',
    holdId: hold.id,
    cell: i,
    x: p.x,
    y: p.y,
    angle: angleOf(p.x - hold.x, p.y - hold.y),
    ...(cell.power ? { power: cell.power } : {}),
  });
  if (!hold.awake) wake(world, hold);
  if (!cell.hp) HOLD_BEHAVIOURS[hold.kind].broke?.(world, hold, i);
}
/** Falls with the cell that held it up; it can grow back. */
export function fall(world: World, hold: Hold, i: number): void {
  const cell = hold.cells[i];
  if (!cell || cell.hp <= 0) return;
  const p = cellCentre(cell);
  cell.hp = 0;
  cell.charge = cell.reload = 0;
  cell.changedAt = world.time;
  world.events.push({
    type: 'break',
    holdId: hold.id,
    cell: i,
    x: p.x,
    y: p.y,
    angle: angleOf(p.x - hold.x, p.y - hold.y),
    ...(cell.power ? { power: cell.power } : {}),
  });
}
/** Lets a cell go for good, with the look of breaking but none of the grief. */
export function shedCell(world: World, hold: Hold, i: number): void {
  const cell = hold.cells[i];
  if (!cell) return;
  fall(world, hold, i);
  cell.charge = cell.reload = 0;
  cell.changedAt = Infinity;
}
/** Green, and blows struck during a wind-up: it drops what it was doing and hangs open. */
export function stunOrgan(world: World, hold: Hold, seconds: number): void {
  if (hold.freedAt !== undefined) return;
  if (!hold.awake) wake(world, hold);
  if (HOLD_BEHAVIOURS[hold.kind].soothed?.(hold)) {
    freeHold(world, hold);
    return;
  }
  cancel(world, hold);
  hold.organ.stunLeft = Math.max(hold.organ.stunLeft, seconds);
}
/** The top itself, arriving at speed, is the best thing you can throw. */
function rammed(world: World, hold: Hold): number {
  const top = world.top;
  if (top.mode !== 'free' || range(world, hold) > hold.organ.r + TOP_RADIUS + 8) return 0;
  const v = Math.hypot(top.vx, top.vy);
  return v > 820 ? 3 : v > 600 ? 2 : 1;
}
export function damageOrgan(world: World, hold: Hold, amount: number, x: number, y: number): void {
  const organ = hold.organ;
  const k = HOLD_BEHAVIOURS[hold.kind];
  if (hold.freedAt !== undefined || amount <= 0) return;
  if (!hold.awake) wake(world, hold);
  if (organ.open <= 0.35 && organ.stunLeft <= 0) {
    world.events.push({ type: 'organ-shut', holdId: hold.id, x, y });
    k.shut?.(world, hold, x, y);
    return;
  }
  amount = Math.max(amount, rammed(world, hold));
  const counter = organ.windUp > 0;
  const damage = counter ? Math.min(6, amount * 2) : amount;
  organ.hp = Math.max(k.phases[organ.phase] ?? 0, organ.hp - damage); // no act is ever skipped
  organ.hurt = 1;
  if (counter) stunOrgan(world, hold, COUNTER);
  world.events.push({ type: 'organ-hit', holdId: hold.id, x, y, damage, hp: organ.hp, counter });
  if (organ.hp <= 0) {
    freeHold(world, hold);
    return;
  }
  let phase = 0;
  k.phases.forEach((hp, i) => {
    if (organ.hp <= hp) phase = i + 1;
  });
  if (phase > organ.phase) enrage(world, hold, k, phase);
}
/** A new phase opens with a breath, and with some of what you broke growing back. */
function enrage(world: World, hold: Hold, k: HoldBehaviour, phase: number): void {
  cancel(world, hold);
  hold.organ.phase = phase;
  hold.organ.stunLeft = Math.min(hold.organ.stunLeft, 0.6);
  hold.memory.rest = 1.3;
  hold.memory.step = 0;
  let n = 0;
  for (let i = hold.cells.length - 1; i >= 0; i--) {
    const cell = hold.cells[i]!;
    if (cell.hp <= 0 && cell.changedAt !== Infinity && hold.random() < 0.45) cell.reload = 0.4 + 0.08 * n++;
  }
  world.events.push({ type: 'phase', holdId: hold.id, phase });
  hold.memory.said = -9;
  say(world, hold, k.words.phases[phase - 1] ?? 'no');
  k.phase?.(world, hold, phase);
}
/** It lets go. Nothing it made may hurt you afterwards. */
export function freeHold(world: World, hold: Hold): void {
  if (hold.freedAt !== undefined) return;
  cancel(world, hold);
  hold.freedAt = world.time;
  hold.organ.hp = 0;
  hold.organ.mood = 'free';
  hold.organ.stunLeft = 0;
  hold.awake = false;
  for (const cell of hold.cells) cell.charge = cell.reload = 0;
  for (const shot of world.shots) if (!shot.fromPlayer && shot.firedBy === hold.id) shot.life = 0; // swept away at the end of the tick, never mid-loop
  for (const minion of world.minions)
    if (minion.homeId === hold.id && minion.hp > 0) {
      minion.hp = 0;
      world.events.push({ type: 'minion-die', kind: minion.kind, x: minion.x, y: minion.y });
    }
  world.events.push({ type: 'freed', holdId: hold.id });
  hold.memory.said = -9;
  say(world, hold, HOLD_BEHAVIOURS[hold.kind].words.free);
}
/** For a saved game: already let go, long ago. */
export function markFree(hold: Hold): void {
  hold.freedAt = -99;
  hold.organ.hp = 0;
  hold.organ.mood = 'free';
  hold.organ.open = 1;
  hold.awake = false;
  hold.pull = 0;
}

// ---- Pull -----------------------------------------------------------------------------------
/** Acceleration on something at p from every awake Hold. `pull` at half reach, nothing at reach, never a singularity. */
export function pullAt(world: World, p: Vec): Vec {
  let x = 0;
  let y = 0;
  for (const hold of world.holds) {
    if (hold.freedAt !== undefined && Math.abs(hold.pull) < 1) continue;
    const dx = hold.x - p.x;
    const dy = hold.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d >= hold.reach || d < 1) continue;
    const k = HOLD_BEHAVIOURS[hold.kind];
    if (Math.abs(hold.pull) >= 1) {
      const a =
        hold.pull *
        Math.min(1.5, 2 * (1 - d / hold.reach)) *
        Math.min(1, d / hold.organ.r) *
        (k.grip?.(hold, p, d) ?? 1);
      x += (dx / d) * a;
      y += (dy / d) * a;
    }
    const t = hold.awake ? k.tug?.(hold, p) : undefined;
    if (t) {
      x += t.x;
      y += t.y;
    }
  }
  return { x, y };
}
/** Off the rail and loose, keeping what speed it had. Only a Hold with its mouth open does this. */
export function pluck(world: World, hold: Hold, inward: number): void {
  const top = world.top;
  if (top.mode !== 'rail') return;
  grabTop(world, 0.01);
  const d = range(world, hold) || 1;
  releaseTop(world, ((hold.x - top.x) / d) * inward, ((hold.y - top.y) / d) * inward);
}
/** The Hold takes the top in hand for `seconds`; mashing shortens it. */
export function seize(world: World, hold: Hold, seconds: number): boolean {
  const top = world.top;
  if (
    world.phase !== 'play' ||
    top.mode === 'held' ||
    top.mode === 'down' ||
    top.safeFor > 0 ||
    isPiercing(top) ||
    hold.memory.grip
  )
    return false;
  grabTop(world, seconds);
  hold.memory.grip = 1;
  world.events.push({ type: 'grab', holdId: hold.id, x: top.x, y: top.y });
  return true;
}
/** Keeps it at x, y. False once it has slipped away. */
export function carry(world: World, hold: Hold, x: number, y: number): boolean {
  const top = world.top;
  if (!hold.memory.grip) return false;
  if (top.mode !== 'held') {
    hold.memory.grip = 0;
    return false;
  }
  top.x += (x - top.x) * 0.2;
  top.y += (y - top.y) * 0.2;
  return true;
}
export function fling(world: World, hold: Hold, angle: number, speed: number): void {
  hold.memory.grip = 0;
  if (world.top.mode !== 'held') return;
  releaseTop(world, Math.sin(angle) * speed, -Math.cos(angle) * speed);
  world.top.facing = angle;
  world.events.push({ type: 'fling', holdId: hold.id, x: world.top.x, y: world.top.y });
}
/** Lets go of whatever it has, gently. */
export function drop(world: World, hold: Hold): void {
  if (!hold.memory.grip) return;
  hold.memory.grip = 0;
  const a = angleOf(world.top.x - hold.x, world.top.y - hold.y);
  releaseTop(world, Math.sin(a) * 260, -Math.cos(a) * 260);
}
export { clearTo };
