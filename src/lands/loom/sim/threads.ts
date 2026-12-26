// Silk under tension. Lean on a thread and it stretches in a V round you, stiffer the further; let go and it throws you
// back like an arrow, faster the further you drew it. It bats back shots, slings thieves, hums, and snaps if you overdo it.
// One rule above all: it never holds you. The moment you no longer push into it, you are off.
import { clamp, shortestTurn } from '../../../math/index.ts';
import type { Vec } from '../../../math/index.ts';
import type { Foe, Intent, Shot, World } from '../../../engine/model/index.ts';
import { MOVE, RAM, addToChain, daze, tell } from '../../../engine/sim/index.ts';
import { SILK } from './tuning.ts';

/** One point of a thread between its posts: how far it is from where it would hang, and how fast that changes. */
export interface Bead {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

/** Somebody in it. */
export interface Held {
  /** Which side they came from: out of the V is this way along the normal. */
  side: 1 | -1;
  /** Where along it, 0 at a to 1 at b, how deep in ground units, and how deep as a share of the most it stands. */
  at: number;
  deep: number;
  drawn: number;
  /** Seconds in it. */
  since: number;
  /** For you: how far wound up. Let go already: only on the way out now. */
  load: number;
  isLoose: boolean;
  /** For thieves: how fast they came in. */
  speed: number;
}

export interface Thread {
  id: number;
  a: Vec;
  b: Vec;
  tint: number;
  beads: Bead[];
  life: number;
  sinceHit: number;
  isWhole: boolean;
  /** Seconds since it was spun, or since it snapped. */
  since: number;
  /** It is taken down after this long, and is not spun again. */
  lasts?: number;
  /** Extra yarn paid out, as from an unravelling coat. */
  give: number;
  /** It pays out yarn when drawn: you may run past its ends with it. */
  isTail?: boolean;
  /** Something heavy hangs from it. */
  isLaden?: boolean;
  /** You, and the thieves in it. */
  held?: Held;
  foes: Map<number, Held>;
}

export interface Silk {
  threads: Thread[];
  posts: Vec[];
  /** Thieves that hang in the threads rather than run into them. */
  riders: Set<number>;
  /** Threads you have let go this tick: how far they were drawn, and which way they spring. */
  flung: { thread: Thread; drawn: number; x: number; y: number; at: number }[];
  /** While you fly like an arrow: how far you had drawn it. A dash of your own is none. */
  arrow: number;
  /** How many tailors you have had by their own seam. */
  tugs: number;
}

const all = new WeakMap<World, Silk>();
/** The threads of this game. Each game has its own. */
export function silkOf(world: World): Silk {
  let silk = all.get(world);
  if (!silk)
    all.set(world, (silk = { threads: [], posts: [], riders: new Set(), flung: [], arrow: 0, tugs: 0 }));
  return silk;
}

export function spin(world: World, a: Vec, b: Vec, tint: number, more: Partial<Thread> = {}): Thread {
  const thread: Thread = {
    id: world.nextId++,
    a: { x: a.x, y: a.y },
    b: { x: b.x, y: b.y },
    tint,
    beads: Array.from({ length: SILK.beads }, () => ({ x: 0, y: 0, vx: 0, vy: 0 })),
    life: SILK.life,
    sinceHit: 9,
    isWhole: true,
    since: 0,
    give: 0,
    foes: new Map(),
    ...more,
  };
  silkOf(world).threads.push(thread);
  return thread;
}

export const lengthOf = ({ a, b }: Thread): number => Math.hypot(b.x - a.x, b.y - a.y) || 1;
/** How deep it can be drawn before it snaps. */
export const deepestOf = (thread: Thread): number => Math.min(SILK.deep * lengthOf(thread), SILK.deepest);
/** Short ones sing high. 1 to 12, along the ladder every other sound climbs. */
export const noteOf = (thread: Thread): number => clamp(Math.round(13 - lengthOf(thread) / 62), 1, 12);
/** How drawn it is by you right now, 0 to 1. */
export const drawnOf = ({ held, isWhole }: Thread): number =>
  isWhole && held && !held.isLoose ? clamp(held.drawn, 0, 1) : 0;

export function hum(world: World, thread: Thread, x: number, y: number, size: number): void {
  tell(world, 'thread-hum', x, y, { n: noteOf(thread), size });
}

/** Where a share of the way along it is now, with its stretch and its trembling. */
export function pointOn({ a, b, beads }: Thread, share: number): Vec {
  const place = clamp(share, 0, 1) * (beads.length + 1);
  const low = Math.min(beads.length, Math.floor(place));
  const part = place - low;
  const [one, two] = [beads[low - 1], beads[low]];
  return {
    x: a.x + (b.x - a.x) * share + (one?.x ?? 0) * (1 - part) + (two?.x ?? 0) * part,
    y: a.y + (b.y - a.y) * share + (one?.y ?? 0) * (1 - part) + (two?.y ?? 0) * part,
  };
}

interface Frame {
  long: number;
  ux: number;
  uy: number;
  /** Across it. */
  nx: number;
  ny: number;
}
function frameOf(thread: Thread): Frame {
  const { a, b } = thread;
  const long = lengthOf(thread);
  const [ux, uy] = [(b.x - a.x) / long, (b.y - a.y) / long];
  return { long, ux, uy, nx: -uy, ny: ux };
}

export function updateThreads(world: World, intent: Intent, dt: number): void {
  const silk = silkOf(world);
  const { top } = world;
  silk.flung.length = 0;
  const isOwnDash = intent.dash && top.dashRest > MOVE.dashRest - 0.02;
  if (top.dashing <= 0 || isOwnDash) silk.arrow = 0;
  for (const thread of [...silk.threads]) {
    thread.since += dt;
    thread.sinceHit += dt;
    if (!thread.isWhole) {
      moveBeads(thread, dt);
      if (!thread.lasts && thread.since > SILK.mendsIn && isClear(world, thread)) mend(world, thread);
      continue;
    }
    if (thread.sinceHit > 1) thread.life = Math.min(SILK.life, thread.life + SILK.mends * dt);
    if (thread.lasts && thread.since > thread.lasts) {
      snap(world, thread);
      continue;
    }
    if (top.down < 0 && world.thrown < 0) leanOn(world, thread, intent, dt);
    else delete thread.held;
    if (thread.isWhole) slingFoes(world, silk, thread, dt);
    if (thread.isWhole) batShots(world, thread, dt);
    if (!thread.held && thread.give > 0) thread.give = Math.max(0, thread.give - 520 * dt);
    moveBeads(thread, dt);
  }
  silk.threads = silk.threads.filter(({ isWhole, lasts, since }) => isWhole || !lasts || since < 1);
  hitPosts(world, silk, intent);
}

function isClear({ top }: World, thread: Thread): boolean {
  const { long, ux, uy, nx, ny } = frameOf(thread);
  const [dx, dy] = [top.x - thread.a.x, top.y - thread.a.y];
  const along = dx * ux + dy * uy;
  return along < -40 || along > long + 40 || Math.abs(dx * nx + dy * ny) > 70;
}

export function mend(world: World, thread: Thread): void {
  Object.assign(thread, { isWhole: true, since: 0, life: SILK.life });
  for (const bead of thread.beads) Object.assign(bead, { x: 0, y: 0, vx: 0, vy: 0 });
  const { x, y } = pointOn(thread, 0.5);
  if (Math.hypot(world.top.x - x, world.top.y - y) < 900) hum(world, thread, x, y, 0.15);
}

/** It parts, and whatever it held up comes down. */
export function snap(world: World, thread: Thread): void {
  if (!thread.isWhole) return;
  const at = thread.held?.at ?? 0.5;
  const { x, y } = pointOn(thread, at);
  thread.isWhole = false;
  thread.since = 0;
  delete thread.held;
  thread.foes.clear();
  tell(world, 'thread-snap', x, y, {
    n: noteOf(thread),
    size: Math.min(1, lengthOf(thread) / 500),
    tint: thread.tint,
  });
}

/** You against one thread. */
function leanOn(world: World, thread: Thread, intent: Intent, dt: number): void {
  const { top } = world;
  const { long, ux, uy, nx, ny } = frameOf(thread);
  const [dx, dy] = [top.x - thread.a.x, top.y - thread.a.y];
  const along = dx * ux + dy * uy;
  const across = dx * nx + dy * ny;
  const reach = MOVE.r + SILK.r;
  if (!thread.held) {
    if (Math.abs(across) > reach || along < 6 || along > long - 6) return;
    const side = across >= 0 ? 1 : -1;
    // Only if you are coming into it.
    if ((top.vx * nx + top.vy * ny) * side > 20) return;
    if (top.ram > 0) {
      if (!thread.isTail) snap(world, thread);
      return;
    }
    thread.held = {
      side,
      at: along / long,
      deep: 0,
      drawn: 0,
      since: 0,
      load: 0,
      isLoose: false,
      speed: Math.hypot(top.vx, top.vy),
    };
    const hard = clamp(Math.abs(top.vx * nx + top.vy * ny) / 900, 0.1, 1);
    hum(world, thread, top.x, top.y, 0.25 + 0.35 * hard);
  }
  const { held } = thread;
  // The way out of the V.
  const [ox, oy] = [nx * held.side, ny * held.side];
  held.at = along / long;
  held.deep = reach - across * held.side;
  held.drawn = (held.deep - thread.give) / deepestOf(thread);
  const spare = thread.isTail ? 260 : 4;
  if (held.deep <= 0 || along < -spare || along > long + spare) {
    if (held.isLoose) hum(world, thread, top.x, top.y, 0.4 + 0.6 * held.load);
    delete thread.held;
    return;
  }
  held.since += dt;
  const push = Math.hypot(intent.x, intent.y);
  const [px, py] = push > 0.15 ? [intent.x / push, intent.y / push] : [0, 0];
  const into = -(px * ox + py * oy);
  const speedOut = top.vx * ox + top.vy * oy;
  if (held.isLoose) {
    // Changed your mind on the way out: it takes your weight again.
    if (into <= 0.25 || speedOut > 60 || top.dashing > 0) return;
    Object.assign(held, { isLoose: false, load: 0, since: 0 });
  }
  // A dash from a drawn thread is the arrow, whether you point it or still lean in. Resting legs do not matter: it is the silk that throws.
  if (intent.dash && held.drawn > SILK.least) return letGo(world, thread, held, [ox, oy], [px, py], true);
  const isLeaning = into > 0.25;
  if (!isLeaning && (speedOut >= 0 || into < -0.25 || held.drawn > 0.55)) {
    if (held.drawn > SILK.least) letGo(world, thread, held, [ox, oy], [px, py], false);
    else held.isLoose = true;
    return;
  }
  if (held.drawn >= 1) {
    snap(world, thread);
    return;
  }
  // It creeps under your weight if you stay.
  const strain = thread.isLaden ? SILK.strained : 1;
  const tired =
    Math.max(0, held.since - SILK.creepsAfter / strain) * SILK.creeps * strain * (thread.isTail ? 0 : 1);
  const drawn = Math.max(0, held.drawn);
  const force =
    SILK.weight * (drawn / SILK.holds) ** SILK.stiffer * Math.max(0.35, 1 - tired) +
    Math.max(0, -speedOut) * SILK.soft * Math.min(1, held.deep / 30);
  // Both halves pull alike: along the middle between them, which is mostly straight out. It never works against a push along it.
  const toA = Math.hypot(top.x - thread.a.x, top.y - thread.a.y) || 1;
  const toB = Math.hypot(top.x - thread.b.x, top.y - thread.b.y) || 1;
  let aside =
    ((thread.a.x - top.x) / toA + (thread.b.x - top.x) / toB) * ux +
    ((thread.a.y - top.y) / toA + (thread.b.y - top.y) / toB) * uy;
  if (aside * (px * ux + py * uy) < 0) aside = 0;
  top.vx += (ox + ux * aside * 0.25) * force * dt;
  top.vy += (oy + uy * aside * 0.25) * force * dt;
  // A groove would let you slip round without your weight in it.
  if (top.groove >= 0 && isLeaning) {
    top.vx += px * 1700 * dt;
    top.vy += py * 1700 * dt;
  }
  if (drawn < SILK.loadedAt || !isLeaning) return;
  const before = held.load;
  held.load = Math.min(1, held.load + dt / SILK.loadsIn);
  top.charge = held.load >= 1 ? 2 : Math.max(top.charge, held.load);
  if (held.load >= 1 && before < 1) tell(world, 'charged', top.x, top.y);
}

/** The arrow. Fully wound it is a ram, and goes through everybody. */
function letGo(
  world: World,
  thread: Thread,
  held: Held,
  out: readonly [number, number],
  push: readonly [number, number],
  isDash: boolean,
): void {
  const { top } = world;
  const drawn = clamp(held.drawn, 0, 1);
  const isPushing = push[0] !== 0 || push[1] !== 0;
  let way = Math.atan2(out[1], out[0]);
  if (isPushing) {
    const off = shortestTurn(way, Math.atan2(push[1], push[0]));
    if (Math.abs(off) < 1.95) way += isDash ? off : clamp(off, -SILK.steer, SILK.steer);
  }
  const isRam = held.load >= 1;
  way = findMark(world, way, isRam);
  const fast = Math.max(
    SILK.slowest + (SILK.fastest - SILK.slowest) * drawn ** 0.8 + (isDash ? 90 : 0),
    isRam ? RAM.speed - 60 : 0,
  );
  [top.vx, top.vy] = [Math.cos(way) * Math.min(MOVE.most, fast), Math.sin(way) * Math.min(MOVE.most, fast)];
  top.dashing = SILK.flies[0] + (SILK.flies[1] - SILK.flies[0]) * drawn;
  top.ram = isRam ? Math.max(top.dashing, RAM.lasts) : 0;
  if (isRam) top.dashing = top.ram;
  top.charge = 0;
  top.groove = -1;
  top.safe = Math.max(top.safe, top.dashing + 0.05);
  top.dashRest = Math.min(top.dashRest, 0.18);
  top.spin = Math.min(1, top.spin + 0.16 * drawn);
  top.aim = way;
  held.isLoose = true;
  held.load = drawn;
  const silk = silkOf(world);
  silk.flung.push({ thread, drawn, x: out[0], y: out[1], at: held.at });
  silk.arrow = drawn;
  hum(world, thread, top.x, top.y, 0.5 + 0.5 * drawn);
  // A loaded dash has said so itself.
  if (!isDash || !isRam)
    tell(world, 'slingshot', top.x, top.y, { angle: way, size: isRam ? 1 : 0.35 + 0.6 * drawn });
}

/** Somebody nearly in the line of the arrow: that is who you meant. */
function findMark({ top, foes, boss }: World, way: number, isRam: boolean): number {
  let best = way;
  let least = Infinity;
  const look = (x: number, y: number, wide: number): void => {
    const [dx, dy] = [x - top.x, y - top.y];
    const away = Math.hypot(dx, dy);
    const off = Math.abs(shortestTurn(way, Math.atan2(dy, dx)));
    if (away > SILK.findsWithin || away < 40 || off > wide || off * 500 + away > least) return;
    [best, least] = [Math.atan2(dy, dx), off * 500 + away];
  };
  for (const foe of foes) if (foe.life > 0) look(foe.x, foe.y, SILK.finds);
  if (isRam && boss.mood !== 'asleep' && boss.mood !== 'drinking' && boss.mood !== 'freed')
    look(boss.x, boss.y, RAM.help);
  return best;
}

/** Thieves run into it too. One that came charging is thrown back with interest, head over heels. */
function slingFoes(world: World, { riders }: Silk, thread: Thread, dt: number): void {
  const { long, ux, uy, nx, ny } = frameOf(thread);
  for (const foe of world.foes) {
    if (foe.life <= 0 || foe.mood === 'rising' || foe.kind === 'pod' || riders.has(foe.id)) {
      thread.foes.delete(foe.id);
      continue;
    }
    const [dx, dy] = [foe.x - thread.a.x, foe.y - thread.a.y];
    const along = dx * ux + dy * uy;
    const across = dx * nx + dy * ny;
    const reach = foe.r + SILK.r;
    let held = thread.foes.get(foe.id);
    if (!held) {
      if (Math.abs(across) > reach || along < 0 || along > long) continue;
      const side = across >= 0 ? 1 : -1;
      const speed = -(foe.vx * nx + foe.vy * ny) * side;
      if (speed < -20) continue;
      held = { side, at: along / long, deep: 0, drawn: 0, since: 0, load: 0, isLoose: false, speed };
      thread.foes.set(foe.id, held);
      if (speed > 200) hum(world, thread, foe.x, foe.y, 0.45);
    }
    held.at = along / long;
    held.since += dt;
    held.deep = reach - across * held.side;
    held.drawn = held.deep / deepestOf(thread);
    if (held.deep <= 0 || along < 0 || along > long) {
      thread.foes.delete(foe.id);
      continue;
    }
    if (held.drawn > 1.15) {
      snap(world, thread);
      daze(foe);
      return;
    }
    const [ox, oy] = [nx * held.side, ny * held.side];
    const before = foe.vx * ox + foe.vy * oy;
    const force = held.deep * SILK.foeStiff * dt;
    foe.vx += ox * force;
    foe.vy += oy * force;
    const isTurned = before < 0 && before + force >= 0;
    if (!isTurned || held.isLoose || held.speed < SILK.foeLeast) continue;
    held.isLoose = true;
    const [bx, by] = towardNext(world, foe, ox, oy);
    const fast = held.speed * SILK.foeBack;
    [foe.vx, foe.vy] = [bx * fast, by * fast];
    if (foe.mood === 'charging') {
      addToChain(world);
      daze(foe);
      tell(world, 'clash', foe.x, foe.y, { angle: Math.atan2(by, bx), size: 0.5 });
    }
    hum(world, thread, foe.x, foe.y, 0.7);
    wear(world, thread, 2);
  }
}

/** Straight out, or at the next thief if one is roughly there. */
function towardNext({ foes }: World, from: Foe, x: number, y: number): readonly [number, number] {
  let best: readonly [number, number] = [x, y];
  let nearest = 620;
  for (const foe of foes) {
    if (foe === from || foe.life <= 0) continue;
    const [dx, dy] = [foe.x - from.x, foe.y - from.y];
    const away = Math.hypot(dx, dy) || 1;
    if (away > nearest || (dx * x + dy * y) / away < 0.72) continue;
    [best, nearest] = [[dx / away, dy / away], away];
  }
  return best;
}

/** Yours pluck it on their way through. Theirs it bats back, and then they are yours. */
function batShots(world: World, thread: Thread, dt: number): void {
  const { long, ux, uy, nx, ny } = frameOf(thread);
  for (const shot of world.shots) {
    if (shot.kind === 'chip') continue;
    const [dx, dy] = [shot.x - thread.a.x, shot.y - thread.a.y];
    const along = dx * ux + dy * uy;
    if (along < 0 || along > long) continue;
    const across = dx * nx + dy * ny;
    // Far off, and most are: do not look closer.
    if (Math.abs(across) > 260) continue;
    const bent = pointOn(thread, along / long);
    const off = across - ((bent.x - thread.a.x) * nx + (bent.y - thread.a.y) * ny);
    const speed = shot.vx * nx + shot.vy * ny;
    if (off > 0 === off + speed * dt > 0) continue;
    pluck(
      thread,
      along / long,
      nx * Math.sign(speed),
      ny * Math.sign(speed),
      Math.min(shot.kind === 'bolt' ? SILK.stirs[0] : SILK.stirs[1], Math.abs(speed)),
    );
    if (shot.kind === 'bolt' || shot.kind === 'thrown') {
      hum(world, thread, shot.x, shot.y, shot.kind === 'bolt' ? 0.12 : 0.4);
      wear(world, thread, shot.kind === 'bolt' ? SILK.bolt : SILK.thrown);
    } else if (shot.kind === 'comet') {
      if (!thread.isTail) snap(world, thread);
    } else {
      const angle = findHome(world, shot, Math.atan2(shot.vy - 2 * speed * ny, shot.vx - 2 * speed * nx));
      Object.assign(shot, {
        kind: 'thrown',
        r: 13,
        age: 0,
        vx: Math.cos(angle) * SILK.returns,
        vy: Math.sin(angle) * SILK.returns,
      });
      addToChain(world);
      hum(world, thread, shot.x, shot.y, 0.6);
      tell(world, 'ricochet', shot.x, shot.y, { angle });
      wear(world, thread, SILK.bats);
    }
    if (!thread.isWhole) return;
  }
}

/** Off a thread at an angle: at somebody, if there is one roughly that way. */
function findHome({ foes, boss }: World, shot: Shot, way: number): number {
  let best = way;
  let least = SILK.returnFinds;
  const look = (x: number, y: number): void => {
    if (Math.hypot(x - shot.x, y - shot.y) > 900) return;
    const at = Math.atan2(y - shot.y, x - shot.x);
    const off = Math.abs(shortestTurn(way, at));
    if (off < least) [best, least] = [at, off];
  };
  for (const foe of foes) if (foe.life > 0) look(foe.x, foe.y);
  if (boss.mood !== 'asleep' && boss.mood !== 'freed') look(boss.x, boss.y);
  return best;
}

/** What hits it adds up, and heals with a little peace. Not on a loose end: that must always be there to pull at. */
export function wear(world: World, thread: Thread, much: number): void {
  if (thread.isTail) return;
  thread.life -= much;
  thread.sinceHit = 0;
  if (thread.life <= 0) snap(world, thread);
}

export function pluck(thread: Thread, share: number, x: number, y: number, speed: number): void {
  thread.beads.forEach((bead, i) => {
    const near = Math.exp(-((((i + 1) / (thread.beads.length + 1) - share) * 9) ** 2));
    bead.vx += x * speed * near;
    bead.vy += y * speed * near;
  });
}

/** Between its posts it swings like a string; whoever is in it bends it round them. */
function moveBeads(thread: Thread, dt: number): void {
  const { beads } = thread;
  const long = lengthOf(thread);
  const { nx, ny } = frameOf(thread);
  // Short ones shake faster.
  const wave = SILK.wave * clamp((420 / long) ** 2, 0.4, 1.7);
  const keep = Math.exp(-SILK.damp * dt);
  const [xs, ys] = [beads.map(({ x }) => x), beads.map(({ y }) => y)];
  const holders = [...thread.foes.values()];
  if (thread.held) holders.push(thread.held);
  beads.forEach((bead, i) => {
    const share = (i + 1) / (beads.length + 1);
    let [want, side] = [0, 0];
    for (const held of holders) {
      const at = clamp(held.at, 0.04, 0.96);
      const here = held.deep * (share < at ? share / at : (1 - share) / (1 - at));
      if (here > want) [want, side] = [here, held.side];
    }
    if (side) {
      // Never through whoever is in it.
      const now = -(bead.x * nx + bead.y * ny) * side;
      if (thread.held || now < want) {
        const [tx, ty] = [-nx * side * want, -ny * side * want];
        bead.vx = clamp((tx - bead.x) / dt, -1500, 1500);
        bead.vy = clamp((ty - bead.y) / dt, -1500, 1500);
        [bead.x, bead.y] = [tx, ty];
        return;
      }
    }
    bead.vx = (bead.vx + wave * ((xs[i - 1] ?? 0) + (xs[i + 1] ?? 0) - 2 * xs[i]!) * dt) * keep;
    bead.vy = (bead.vy + wave * ((ys[i - 1] ?? 0) + (ys[i + 1] ?? 0) - 2 * ys[i]!) * dt) * keep;
    bead.x += bead.vx * dt;
    bead.y += bead.vy * dt;
  });
}

/** Round posts you slide off, and thieves too. */
function hitPosts({ top, foes, thrown }: World, { posts, riders }: Silk, intent: Intent): void {
  const bump = (
    it: { x: number; y: number; vx: number; vy: number },
    r: number,
    push = { x: 0, y: 0 },
  ): void => {
    for (const post of posts) {
      const [dx, dy] = [it.x - post.x, it.y - post.y];
      if (Math.abs(dx) > 70 || Math.abs(dy) > 70) continue;
      const away = Math.hypot(dx, dy) || 1;
      const over = SILK.post + r - away;
      if (over <= 0) continue;
      it.x += (dx / away) * over;
      it.y += (dy / away) * over;
      const into = -(it.vx * dx + it.vy * dy) / away;
      if (into > 0) {
        it.vx += (dx / away) * into * 1.1;
        it.vy += (dy / away) * into * 1.1;
      }
      // Never a dead stop: whoever pushes on is led round it, on the side they are nearer to.
      if (push.x * dx + push.y * dy >= 0) continue;
      const side = push.x * dy - push.y * dx >= 0 ? 1 : -1;
      const [tx, ty] = [(-dy / away) * -side, (dx / away) * -side];
      const lacks = SILK.rounds - (it.vx * tx + it.vy * ty);
      if (lacks > 0) [it.vx, it.vy] = [it.vx + tx * lacks, it.vy + ty * lacks];
    }
  };
  if (top.down < 0 && thrown < 0) bump(top, MOVE.r, intent);
  for (const foe of foes) if (!riders.has(foe.id) && foe.kind !== 'pod') bump(foe, foe.r * 0.8);
}
