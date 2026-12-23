// The hand. Five fingers, no front, no back. It only wants to hold you.
import type { Vec } from '../../math/index.ts';
import { TAU, angleOf, pointAt, clamp, mod, shortestTurn } from '../../math/index.ts';
import type { Hold, Power, World } from '../../model/index.ts';
import { grabTimeLeft, strikeTop, addSpin } from '../top/index.ts';
import type { HoldBehaviour } from './common.ts';
import {
  DAMAGE,
  bearing,
  begin,
  carry,
  drop,
  ease,
  fall,
  feed,
  finish,
  fling,
  makeGemCell,
  makeJoint,
  near,
  range,
  run,
  say,
  seize,
  sendRing,
  swell,
  swelling,
  predictTop,
  toward,
  turnBy,
} from './common.ts';
export const FINGERS = 5;
export const KNUCKLES = 4;
export const SOCKET = 80;
export const SEG = [46, 58, 56, 52];
const SIZE = [31, 28, 25, 22];
const HP = [3, 2, 2, 2];
const POWERS: (Power | undefined)[][] = [
  ['bore', undefined, 'push', 'split'],
  ['mend', undefined, 'push', 'burst'],
  ['bore', undefined, 'split', 'push'],
  ['mend', undefined, 'push', 'split'],
  ['burst', undefined, 'push', 'push'],
];
const PARTS = [
  ['a', 'ta'],
  ['c', 'tc'],
  ['s', 'ts'],
] as const;
/** One finger: a chain of segments from a socket. Knuckles land on cells[from..], joints on joints[jfrom..] with the socket first. */
export function chain(
  hold: Hold,
  from: number,
  jfrom: number,
  n: number,
  x: number,
  y: number,
  dir: number,
  curl: number,
  stretch: number,
  seg: readonly number[],
): void {
  const joint = hold.joints[jfrom]!;
  joint.x = x;
  joint.y = y;
  joint.angle = mod(dir, TAU);
  joint.value = curl;
  let a = dir;
  for (let k = 0; k < n; k++) {
    if (k) a += curl;
    const l = seg[k]! * stretch;
    x += Math.sin(a) * l;
    y -= Math.cos(a) * l;
    const cell = hold.cells[from + k]!;
    cell.x = x;
    cell.y = y;
    cell.angle = mod(a, TAU);
    const j = hold.joints[jfrom + 1 + k]!;
    j.x = x;
    j.y = y;
    j.angle = cell.angle;
    j.r = cell.r;
    j.value = curl;
  }
}
/** Lean, curl and stretch of finger f ease toward what is wanted of them, at rate q. */
export function limber(hold: Hold, f: number, dt: number): void {
  const m = hold.memory;
  for (const [k, t] of PARTS) m[k + f] = ease(m[k + f]!, m[t + f]!, m['q' + f]!, dt);
}
export function want(hold: Hold, f: number, lean: number, curl: number, stretch: number, rate: number): void {
  const m = hold.memory;
  m['ta' + f] = lean;
  m['tc' + f] = curl;
  m['ts' + f] = stretch;
  m['q' + f] = rate;
}
/** How many knuckles are left on a finger, counted from the palm. */
export const knuckles = (hold: Hold, f: number): number => {
  let n = 0;
  while (n < KNUCKLES && hold.cells[f * KNUCKLES + n]!.hp > 0) n++;
  return n;
};
export const socketAt = (hold: Hold, f: number): number => mod(hold.memory.turn! + (f * TAU) / FINGERS, TAU);

// ---- What a hand can do ----------------------------------------------------------------------
/** Any set of fingers: where their cells and joints start, how they lie when idle, and which way each socket faces. */
export interface Hand {
  fingers: number;
  knuckles: number;
  cells: number;
  joints: number;
  seg: readonly number[];
  lean: number;
  curl: number;
  stretch: number;
  facing(hold: Hold, f: number): number;
}
export const HAND: Hand = {
  fingers: FINGERS,
  knuckles: KNUCKLES,
  cells: 0,
  joints: 0,
  seg: SEG,
  lean: 0,
  curl: 0.5,
  stretch: 0.8,
  facing: socketAt,
};
const left = (hold: Hold, d: Hand, f: number): number => {
  let n = 0;
  while (n < d.knuckles && hold.cells[d.cells + f * d.knuckles + n]!.hp > 0) n++;
  return n;
};
const socket = (hold: Hold, d: Hand, f: number): Vec => hold.joints[d.joints + f * (d.knuckles + 1)]!;
/** Straightens finger f so that its last living knuckle comes down on p. */
function lay(hold: Hold, d: Hand, f: number, p: Vec, rate: number, curl = 0, share = 1): void {
  const s = socket(hold, d, f);
  const n = Math.max(1, left(hold, d, f));
  let long = 0;
  for (let k = 0; k < n; k++) long += d.seg[k]!;
  const dx = p.x - s.x;
  const dy = p.y - s.y;
  want(
    hold,
    f,
    clamp(shortestTurn(d.facing(hold, f), angleOf(dx, dy)), -1.5, 1.5) - curl,
    curl,
    clamp((Math.hypot(dx, dy) / long) * share, 0.45, 1.5),
    rate,
  );
}
/** Fingers that can still do something, nearest to the top first. */
export function able(world: World, hold: Hold, d: Hand): number[] {
  const list: number[] = [];
  for (let f = 0; f < d.fingers; f++) if (left(hold, d, f) >= 2) list.push(f);
  const top = world.top;
  const far = (f: number): number => {
    const p = socket(hold, d, f);
    return Math.hypot(p.x - top.x, p.y - top.y);
  };
  return list.sort((a, b) => far(a) - far(b));
}
/** Is finger f on the top? */
function on(world: World, hold: Hold, d: Hand, f: number): boolean {
  const top = world.top;
  for (let k = 0; k < d.knuckles; k++) {
    const cell = hold.cells[d.cells + f * d.knuckles + k]!;
    if (cell.hp > 0 && Math.hypot(cell.x - top.x, cell.y - top.y) < cell.r + 26) return true;
  }
  return false;
}
function blow(world: World, hold: Hold, d: Hand, f: number, kx: number, ky: number): void {
  if (on(world, hold, d, f) && world.top.surgeLeft <= 0) strikeTop(world, DAMAGE.blow, hold.kind, kx, ky);
}
/** Toward something to bounce off, if there is anything that way. */
function toss(world: World, hold: Hold): number {
  const top = world.top;
  const out = bearing(world, hold);
  let best = out;
  let low = 1.25;
  for (const part of world.parts) {
    if (part.kind !== 'bumper' && part.kind !== 'sling') continue;
    const dx = part.x - top.x;
    const dy = part.y - top.y;
    if (Math.hypot(dx, dy) > 800) continue;
    const a = angleOf(dx, dy);
    const off = Math.abs(shortestTurn(out, a));
    if (off < low) {
      low = off;
      best = a;
    }
  }
  return best;
}
export function relax(hold: Hold, d: Hand, except: readonly number[], t: number): void {
  for (let f = 0; f < d.fingers; f++)
    if (!except.includes(f))
      want(
        hold,
        f,
        d.lean + 0.08 * Math.sin(t * 0.9 + f * 1.7),
        d.curl + 0.1 * Math.sin(t * 1.3 + f),
        d.stretch,
        4,
      );
}
/** How long each wind-up is, by phase. */
export interface Grip {
  tap: number;
  sweep: number;
  fence: number;
  reach: number;
  fist: number;
  twice: boolean;
  pinch: boolean;
}
/** Begins a move if there are fingers for it. */
export function reachFor(world: World, hold: Hold, d: Hand, act: string, q: Grip): boolean {
  const m = hold.memory;
  const list = able(world, hold, d);
  if (act === 'fist') {
    begin(world, hold, 'fist', q.fist);
    return true;
  }
  if (!list.length) return false;
  m.f = list[0]!;
  m.g = -1;
  m.did = 0;
  if (act === 'fence') {
    const b = bearing(world, hold);
    const l = list.filter(
      (f) => shortestTurn(b, angleOf(socket(hold, d, f).x - hold.x, socket(hold, d, f).y - hold.y)) < 0,
    );
    const r = list.filter((f) => !l.includes(f));
    if (!l.length || !r.length) return false;
    m.f = l[0]!;
    m.g = r[0]!;
    m.b = b;
    begin(world, hold, 'fence', q.fence);
    return true;
  }
  if (act === 'sweep') m.dir = Math.sign(world.top.orbit) || (hold.random() < 0.5 ? 1 : -1);
  begin(world, hold, act, act === 'tap' ? q.tap : act === 'sweep' ? q.sweep : q.reach);
  return true;
}
/** Moves the hand on through whatever it is doing. True on the tick a move is over. */
export function handle(world: World, hold: Hold, d: Hand, st: string, q: Grip): boolean {
  const m = hold.memory;
  const organ = hold.organ;
  const top = world.top;
  const f = m.f!;
  const tip = hold.joints[d.joints + f * (d.knuckles + 1) + Math.max(1, left(hold, d, f))]!;
  if (organ.act === 'tap' || organ.act === 'sweep' || organ.act === 'reach') {
    relax(hold, d, [f], world.time);
    if (left(hold, d, f) < 2 && !m.grip) {
      finish(hold, 0);
      return true;
    }
  }
  const rail = Math.min(range(world, hold), 372);
  if (organ.act === 'tap') {
    if (st === 'winding') {
      if (organ.windUp < 0.62) {
        const p = predictTop(world, 0.45);
        m.tx = p.x;
        m.ty = p.y;
      }
      lay(hold, d, f, { x: m.tx!, y: m.ty! }, 7, 0.55, 0.62);
      return false;
    } // it rears back, curled, over where you are going to be
    lay(hold, d, f, { x: m.tx!, y: m.ty! }, 24, 0, 1.02);
    const a = angleOf(m.tx! - hold.x, m.ty! - hold.y);
    if (m.t! < 0.34) blow(world, hold, d, f, Math.sin(a) * 260, -Math.cos(a) * 260);
    if (m.t! < 0.62) return false;
    finish(hold, 0);
    if (q.twice && !m.did) {
      const next = able(world, hold, d).find((k) => k !== f);
      if (next !== undefined) {
        m.f = next;
        m.did = 1;
        begin(world, hold, 'tap', q.tap * 0.7);
        return false;
      }
    }
    m.did = 0;
    return true;
  }
  if (organ.act === 'sweep') {
    if (st === 'winding')
      m.b =
        organ.windUp < 0.6
          ? angleOf(predictTop(world, 0.5).x - hold.x, predictTop(world, 0.5).y - hold.y)
          : m.b!;
    const k = st === 'winding' ? 0 : clamp(m.t! / 1.5, 0, 1);
    const p = pointAt(hold, m.b! + m.dir! * (-0.8 + 1.6 * k * k * (3 - 2 * k)), rail);
    lay(hold, d, f, p, st === 'winding' ? 6 : 16, 0.12 * m.dir!, st === 'winding' ? 0.85 : 1);
    if (st !== 'winding') {
      const a = angleOf(top.x - hold.x, top.y - hold.y) + m.dir! * 0.9;
      blow(world, hold, d, f, Math.sin(a) * 340, -Math.cos(a) * 340);
    }
    if (m.t! < 1.6 || st === 'winding') return false;
    finish(hold, 0);
    return true;
  }
  if (organ.act === 'fence' || organ.act === 'pinch') {
    const g = m.g!;
    relax(hold, d, [f, g], world.time);
    if (left(hold, d, f) < 2 || left(hold, d, g) < 2) {
      finish(hold, 0);
      return true;
    }
    let wide = 0.5;
    let rate = 7;
    if (organ.act === 'fence') {
      if (st === 'winding') wide = 0.95 - 0.3 * organ.windUp;
      if (st === 'go')
        for (const k of [f, g])
          swell(world, hold, 1, (cell) =>
            cell.group === hold.cells[d.cells + k * d.knuckles]!.group ? 0 : 99,
          );
    } else {
      wide = st === 'winding' ? 0.5 + 0.12 * Math.sin(organ.windUp * 40) * organ.windUp : 0.12;
      rate = st === 'winding' ? 20 : 13;
      if (st !== 'winding' && m.t! < 0.4) {
        blow(world, hold, d, f, 0, 0);
        blow(world, hold, d, g, 0, 0);
      }
    }
    lay(hold, d, f, pointAt(hold, m.b! - wide, rail), rate, -0.12);
    lay(hold, d, g, pointAt(hold, m.b! + wide, rail), rate, 0.12);
    if (st === 'winding') return false;
    if (organ.act === 'fence') {
      if (m.t! < 1.7) return false;
      finish(hold, 0);
      if (q.pinch && Math.abs(shortestTurn(m.b!, bearing(world, hold))) < 0.6) {
        begin(world, hold, 'pinch', 0.6);
        return false;
      }
      return true;
    }
    if (m.t! < 0.6) return false;
    finish(hold, 0);
    return true;
  }
  if (organ.act === 'reach') {
    if (st === 'winding') {
      if (organ.windUp < 0.64) {
        const p = predictTop(world, 0.5);
        m.tx = p.x;
        m.ty = p.y;
      }
      const p = { x: m.tx!, y: m.ty! };
      lay(hold, d, f, p, 6, 0.3, 0.6 + 0.1 * Math.sin(organ.windUp * 30));
      return false;
    }
    if (!m.grip) {
      lay(hold, d, f, { x: m.tx!, y: m.ty! }, 17, 0.06, 1.04);
      if (m.t! < 0.5 && top.surgeLeft <= 0 && on(world, hold, d, f) && seize(world, hold, 1.25)) {
        strikeTop(world, DAMAGE.fling, hold.kind);
        m.t = 0.001;
        say(world, hold, 'keep');
        world.events.push({ type: 'act', holdId: hold.id, act: 'fling', x: top.x, y: top.y });
      } else if (m.t! > 0.75) {
        finish(hold, 0);
        return true;
      }
      return false;
    }
    // It has you: a slow draw back, then the throw.
    const k = Math.min(1, m.t! / 0.8);
    want(hold, f, -0.5 * k, 0.3 + 0.5 * k, 0.9 - 0.2 * k, 8);
    if (!carry(world, hold, tip.x, tip.y)) {
      finish(hold, 0);
      return true;
    }
    if (grabTimeLeft(world) <= 0 || left(hold, d, f) < 2) {
      const a = toss(world, hold);
      want(hold, f, 0.2, 0, 1.3, 26);
      fling(world, hold, a, 920);
      world.events.push({ type: 'act', holdId: hold.id, act: 'fling!', x: top.x, y: top.y });
      finish(hold, 0);
      return true;
    }
    return false;
  }
  if (organ.act === 'fist') {
    if (st === 'winding') {
      for (let k = 0; k < d.fingers; k++)
        want(hold, k, 0, -0.12, 1.02 + 0.03 * Math.sin(organ.windUp * 50) * organ.windUp, 6);
      m.want = 1;
      return false;
    }
    for (let k = 0; k < d.fingers; k++) want(hold, k, 0.25, 1.15, 0.6, 20);
    m.want = m.t! < 0.5 ? 0.6 : 0.1;
    if (st === 'go')
      sendRing(
        world,
        hold,
        hold,
        225,
        480,
        Array.from({ length: d.fingers }, (_, k) => ({
          angle: mod(d.facing(hold, k) + Math.PI / d.fingers, TAU),
          halfAngle: 0.27,
        })),
        150,
      );
    if (m.t! < 1) return false;
    finish(hold, 0);
    return true;
  }
  return false;
}
interface Mood extends Grip {
  moves: readonly string[];
  rest: number;
  shot: number;
  turn: number;
}
const MOODS: readonly Mood[] = [
  {
    moves: ['tap', 'fist', 'reach', 'sweep', 'fist'],
    tap: 0.95,
    sweep: 0.95,
    fence: 0.9,
    reach: 1,
    fist: 1.7,
    rest: 1.6,
    shot: 205,
    turn: 0.1,
    twice: false,
    pinch: false,
  },
  {
    moves: ['fence', 'tap', 'fist', 'reach', 'sweep', 'fist'],
    tap: 0.85,
    sweep: 0.85,
    fence: 0.85,
    reach: 0.9,
    fist: 1.45,
    rest: 1.1,
    shot: 215,
    turn: -0.14,
    twice: false,
    pinch: true,
  },
  {
    moves: ['reach', 'tap', 'fist', 'fence', 'sweep', 'fist'],
    tap: 0.8,
    sweep: 0.8,
    fence: 0.75,
    reach: 0.85,
    fist: 1.35,
    rest: 0.85,
    shot: 225,
    turn: 0.18,
    twice: true,
    pinch: true,
  },
];
export const clutch: HoldBehaviour = {
  hp: 10,
  organ: 64,
  reach: 700,
  phases: [7, 3],
  mend: [7, 5.5, 4.5],
  words: { wake: 'mine', phases: ['keep', 'closer'], free: 'go', idle: ['mine', 'closer'] },
  build(hold) {
    Object.assign(hold.memory, {
      turn: 0.2,
      f: 0,
      g: -1,
      b: 0,
      dir: 1,
      did: 0,
      wince: 0,
      tx: hold.x,
      ty: hold.y,
    });
    for (let f = 0; f < FINGERS; f++) {
      hold.joints.push(makeJoint(hold, 34));
      for (let k = 0; k < KNUCKLES; k++) {
        hold.cells.push(makeGemCell(hold, f, k, SIZE[k]!, HP[k]!, POWERS[f]![k]));
        hold.joints.push(makeJoint(hold, SIZE[k]));
      }
      Object.assign(hold.memory, { ['a' + f]: 0, ['c' + f]: 0.5, ['s' + f]: 0.8 });
      want(hold, f, 0, 0.5, 0.8, 5);
    }
  },
  pose(hold, dt) {
    for (let f = 0; f < FINGERS; f++) {
      limber(hold, f, dt);
      const a = socketAt(hold, f);
      const m = hold.memory;
      chain(
        hold,
        f * KNUCKLES,
        f * (KNUCKLES + 1),
        KNUCKLES,
        hold.x + Math.sin(a) * SOCKET,
        hold.y - Math.cos(a) * SOCKET,
        a + m['a' + f]!,
        m['c' + f]!,
        m['s' + f]!,
        SEG,
      );
    }
  },
  drift(world, hold, dt) {
    const m = hold.memory;
    const q = MOODS[Math.min(2, hold.organ.phase)]!;
    const quiet = !hold.awake || hold.organ.stunLeft > 0;
    m.turn = mod(m.turn! + (quiet ? 0.03 : hold.organ.act ? 0 : q.turn) * dt, TAU);
    if (quiet)
      for (let f = 0; f < FINGERS; f++)
        want(hold, f, 0.3, hold.organ.stunLeft > 0 ? -0.1 : 0.75, hold.organ.stunLeft > 0 ? 0.9 : 0.62, 4);
    void world;
  },
  think(world, hold, dt) {
    const m = hold.memory;
    const organ = hold.organ;
    const q = MOODS[Math.min(2, organ.phase)]!;
    organ.facing = turnBy(organ.facing, bearing(world, hold), 1.6 * dt);
    hold.pull = ease(hold.pull, 90, 3, dt);
    swelling(world, hold, dt, q.shot);
    feed(world, hold, dt, 2.7, q.shot, near(hold, bearing(world, hold), 0.9));
    const hands = able(world, hold, HAND).length;
    m.wince = Math.max(0, m.wince! - dt);
    m.want = !hands ? 0.9 : m.wince > 0 ? 0.75 : 0.12;
    organ.beat = toward(organ.beat, organ.act === 'fist' ? 1 : 0, dt * 2);
    const st = run(world, hold, dt);
    if (organ.act) {
      const act = organ.act;
      if (handle(world, hold, HAND, st, q)) {
        m.rest = q.rest * (act === 'fist' ? 1.4 : 1);
        if (world.top.safeFor <= 0 && act !== 'fist' && act !== 'fence') {
          m.wince = 1.3;
          if (world.top.mode === 'rail') addSpin(world, 0.035);
        }
        swell(world, hold, 2, near(hold, bearing(world, hold), 1));
      }
      return;
    } // it grabbed at nothing, and the palm falls open
    relax(hold, HAND, [], world.time);
    if ((m.rest! -= dt) > 0) return;
    const act = q.moves[m.step!++ % q.moves.length]!;
    if (!hands && act !== 'fist') {
      m.rest = 0.2;
      return;
    }
    if (!reachFor(world, hold, HAND, act, q)) reachFor(world, hold, HAND, 'tap', q);
  },
  needs: (i) => (i % KNUCKLES ? i - 1 : undefined),
  /** What hangs from a broken knuckle falls with it. The last finger to go leaves the palm bare. */
  broke(world, hold, i) {
    for (let k = i + 1; k % KNUCKLES; k++) fall(world, hold, k);
    if (hold.memory.grip && Math.floor(i / KNUCKLES) === hold.memory.f) {
      drop(world, hold);
      finish(hold, 0.6);
    }
  },
  cancel(_world, hold) {
    hold.memory.did = 0;
  },
};
