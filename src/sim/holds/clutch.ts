// OWNER: Anatomist. The hand. Five fingers, no front, no back. It only wants to hold you.
import { TAU, angleOf, pointAt, clamp, mod, shortestTurn } from '../../types.ts';
import type { Hold, Power, Vec, World } from '../../types.ts';
import { grabTimeLeft, strikeTop, windUp } from '../top.ts';
import {
  HARM,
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
  target,
  toward,
  turnBy,
} from './common.ts';
import type { Kind } from './common.ts';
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
  h: Hold,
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
  const s = h.joints[jfrom]!;
  s.x = x;
  s.y = y;
  s.angle = mod(dir, TAU);
  s.value = curl;
  let a = dir;
  for (let k = 0; k < n; k++) {
    if (k) a += curl;
    const l = seg[k]! * stretch;
    x += Math.sin(a) * l;
    y -= Math.cos(a) * l;
    const c = h.cells[from + k]!;
    c.x = x;
    c.y = y;
    c.angle = mod(a, TAU);
    const j = h.joints[jfrom + 1 + k]!;
    j.x = x;
    j.y = y;
    j.angle = c.angle;
    j.r = c.r;
    j.value = curl;
  }
}
/** Lean, curl and stretch of finger f ease toward what is wanted of them, at rate q. */
export function limber(h: Hold, f: number, dt: number): void {
  const m = h.memory;
  for (const [k, t] of PARTS) m[k + f] = ease(m[k + f]!, m[t + f]!, m['q' + f]!, dt);
}
export function want(h: Hold, f: number, lean: number, curl: number, stretch: number, rate: number): void {
  const m = h.memory;
  m['ta' + f] = lean;
  m['tc' + f] = curl;
  m['ts' + f] = stretch;
  m['q' + f] = rate;
}
/** How many knuckles are left on a finger, counted from the palm. */
export const knuckles = (h: Hold, f: number): number => {
  let n = 0;
  while (n < KNUCKLES && h.cells[f * KNUCKLES + n]!.hp > 0) n++;
  return n;
};
export const socketAt = (h: Hold, f: number): number => mod(h.memory.turn! + (f * TAU) / FINGERS, TAU);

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
  facing(h: Hold, f: number): number;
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
const left = (h: Hold, d: Hand, f: number): number => {
  let n = 0;
  while (n < d.knuckles && h.cells[d.cells + f * d.knuckles + n]!.hp > 0) n++;
  return n;
};
const socket = (h: Hold, d: Hand, f: number): Vec => h.joints[d.joints + f * (d.knuckles + 1)]!;
/** Straightens finger f so that its last living knuckle comes down on p. */
function lay(h: Hold, d: Hand, f: number, p: Vec, rate: number, curl = 0, share = 1): void {
  const s = socket(h, d, f);
  const n = Math.max(1, left(h, d, f));
  let long = 0;
  for (let k = 0; k < n; k++) long += d.seg[k]!;
  const dx = p.x - s.x;
  const dy = p.y - s.y;
  want(
    h,
    f,
    clamp(shortestTurn(d.facing(h, f), angleOf(dx, dy)), -1.5, 1.5) - curl,
    curl,
    clamp((Math.hypot(dx, dy) / long) * share, 0.45, 1.5),
    rate,
  );
}
/** Fingers that can still do something, nearest to the top first. */
export function able(w: World, h: Hold, d: Hand): number[] {
  const list: number[] = [];
  for (let f = 0; f < d.fingers; f++) if (left(h, d, f) >= 2) list.push(f);
  const s = w.top;
  const far = (f: number): number => {
    const p = socket(h, d, f);
    return Math.hypot(p.x - s.x, p.y - s.y);
  };
  return list.sort((a, b) => far(a) - far(b));
}
/** Is finger f on the top? */
function on(w: World, h: Hold, d: Hand, f: number): boolean {
  const s = w.top;
  for (let k = 0; k < d.knuckles; k++) {
    const c = h.cells[d.cells + f * d.knuckles + k]!;
    if (c.hp > 0 && Math.hypot(c.x - s.x, c.y - s.y) < c.r + 26) return true;
  }
  return false;
}
function blow(w: World, h: Hold, d: Hand, f: number, kx: number, ky: number): void {
  if (on(w, h, d, f) && w.top.surgeLeft <= 0) strikeTop(w, HARM.blow, h.kind, kx, ky);
}
/** Toward something to bounce off, if there is anything that way. */
function toss(w: World, h: Hold): number {
  const s = w.top;
  const out = bearing(w, h);
  let best = out;
  let low = 1.25;
  for (const p of w.parts) {
    if (p.kind !== 'bumper' && p.kind !== 'sling') continue;
    const dx = p.x - s.x;
    const dy = p.y - s.y;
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
export function relax(h: Hold, d: Hand, except: readonly number[], t: number): void {
  for (let f = 0; f < d.fingers; f++)
    if (!except.includes(f))
      want(
        h,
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
export function reachFor(w: World, h: Hold, d: Hand, act: string, q: Grip): boolean {
  const m = h.memory;
  const list = able(w, h, d);
  if (act === 'fist') {
    begin(w, h, 'fist', q.fist);
    return true;
  }
  if (!list.length) return false;
  m.f = list[0]!;
  m.g = -1;
  m.did = 0;
  if (act === 'fence') {
    const b = bearing(w, h);
    const l = list.filter(
      (f) => shortestTurn(b, angleOf(socket(h, d, f).x - h.x, socket(h, d, f).y - h.y)) < 0,
    );
    const r = list.filter((f) => !l.includes(f));
    if (!l.length || !r.length) return false;
    m.f = l[0]!;
    m.g = r[0]!;
    m.b = b;
    begin(w, h, 'fence', q.fence);
    return true;
  }
  if (act === 'sweep') m.dir = Math.sign(w.top.orbit) || (h.random() < 0.5 ? 1 : -1);
  begin(w, h, act, act === 'tap' ? q.tap : act === 'sweep' ? q.sweep : q.reach);
  return true;
}
/** Moves the hand on through whatever it is doing. True on the tick a move is over. */
export function handle(w: World, h: Hold, d: Hand, st: string, q: Grip): boolean {
  const m = h.memory;
  const o = h.organ;
  const s = w.top;
  const f = m.f!;
  const tip = h.joints[d.joints + f * (d.knuckles + 1) + Math.max(1, left(h, d, f))]!;
  if (o.act === 'tap' || o.act === 'sweep' || o.act === 'reach') {
    relax(h, d, [f], w.time);
    if (left(h, d, f) < 2 && !m.grip) {
      finish(h, 0);
      return true;
    }
  }
  const rail = Math.min(range(w, h), 372);
  if (o.act === 'tap') {
    if (st === 'winding') {
      if (o.windUp < 0.62) {
        const p = target(w, 0.45);
        m.tx = p.x;
        m.ty = p.y;
      }
      lay(h, d, f, { x: m.tx!, y: m.ty! }, 7, 0.55, 0.62);
      return false;
    } // it rears back, curled, over where you are going to be
    lay(h, d, f, { x: m.tx!, y: m.ty! }, 24, 0, 1.02);
    const a = angleOf(m.tx! - h.x, m.ty! - h.y);
    if (m.t! < 0.34) blow(w, h, d, f, Math.sin(a) * 260, -Math.cos(a) * 260);
    if (m.t! < 0.62) return false;
    finish(h, 0);
    if (q.twice && !m.did) {
      const next = able(w, h, d).find((k) => k !== f);
      if (next !== undefined) {
        m.f = next;
        m.did = 1;
        begin(w, h, 'tap', q.tap * 0.7);
        return false;
      }
    }
    m.did = 0;
    return true;
  }
  if (o.act === 'sweep') {
    if (st === 'winding')
      m.b = o.windUp < 0.6 ? angleOf(target(w, 0.5).x - h.x, target(w, 0.5).y - h.y) : m.b!;
    const k = st === 'winding' ? 0 : clamp(m.t! / 1.5, 0, 1);
    const p = pointAt(h, m.b! + m.dir! * (-0.8 + 1.6 * k * k * (3 - 2 * k)), rail);
    lay(h, d, f, p, st === 'winding' ? 6 : 16, 0.12 * m.dir!, st === 'winding' ? 0.85 : 1);
    if (st !== 'winding') {
      const a = angleOf(s.x - h.x, s.y - h.y) + m.dir! * 0.9;
      blow(w, h, d, f, Math.sin(a) * 340, -Math.cos(a) * 340);
    }
    if (m.t! < 1.6 || st === 'winding') return false;
    finish(h, 0);
    return true;
  }
  if (o.act === 'fence' || o.act === 'pinch') {
    const g = m.g!;
    relax(h, d, [f, g], w.time);
    if (left(h, d, f) < 2 || left(h, d, g) < 2) {
      finish(h, 0);
      return true;
    }
    let wide = 0.5;
    let rate = 7;
    if (o.act === 'fence') {
      if (st === 'winding') wide = 0.95 - 0.3 * o.windUp;
      if (st === 'go')
        for (const k of [f, g])
          swell(w, h, 1, (c) => (c.group === h.cells[d.cells + k * d.knuckles]!.group ? 0 : 99));
    } else {
      wide = st === 'winding' ? 0.5 + 0.12 * Math.sin(o.windUp * 40) * o.windUp : 0.12;
      rate = st === 'winding' ? 20 : 13;
      if (st !== 'winding' && m.t! < 0.4) {
        blow(w, h, d, f, 0, 0);
        blow(w, h, d, g, 0, 0);
      }
    }
    lay(h, d, f, pointAt(h, m.b! - wide, rail), rate, -0.12);
    lay(h, d, g, pointAt(h, m.b! + wide, rail), rate, 0.12);
    if (st === 'winding') return false;
    if (o.act === 'fence') {
      if (m.t! < 1.7) return false;
      finish(h, 0);
      if (q.pinch && Math.abs(shortestTurn(m.b!, bearing(w, h))) < 0.6) {
        begin(w, h, 'pinch', 0.6);
        return false;
      }
      return true;
    }
    if (m.t! < 0.6) return false;
    finish(h, 0);
    return true;
  }
  if (o.act === 'reach') {
    if (st === 'winding') {
      if (o.windUp < 0.64) {
        const p = target(w, 0.5);
        m.tx = p.x;
        m.ty = p.y;
      }
      const p = { x: m.tx!, y: m.ty! };
      lay(h, d, f, p, 6, 0.3, 0.6 + 0.1 * Math.sin(o.windUp * 30));
      return false;
    }
    if (!m.grip) {
      lay(h, d, f, { x: m.tx!, y: m.ty! }, 17, 0.06, 1.04);
      if (m.t! < 0.5 && s.surgeLeft <= 0 && on(w, h, d, f) && seize(w, h, 1.25)) {
        strikeTop(w, HARM.fling, h.kind);
        m.t = 0.001;
        say(w, h, 'keep');
        w.events.push({ type: 'act', holdId: h.id, act: 'fling', x: s.x, y: s.y });
      } else if (m.t! > 0.75) {
        finish(h, 0);
        return true;
      }
      return false;
    }
    // It has you: a slow draw back, then the throw.
    const k = Math.min(1, m.t! / 0.8);
    want(h, f, -0.5 * k, 0.3 + 0.5 * k, 0.9 - 0.2 * k, 8);
    if (!carry(w, h, tip.x, tip.y)) {
      finish(h, 0);
      return true;
    }
    if (grabTimeLeft(w) <= 0 || left(h, d, f) < 2) {
      const a = toss(w, h);
      want(h, f, 0.2, 0, 1.3, 26);
      fling(w, h, a, 920);
      w.events.push({ type: 'act', holdId: h.id, act: 'fling!', x: s.x, y: s.y });
      finish(h, 0);
      return true;
    }
    return false;
  }
  if (o.act === 'fist') {
    if (st === 'winding') {
      for (let k = 0; k < d.fingers; k++)
        want(h, k, 0, -0.12, 1.02 + 0.03 * Math.sin(o.windUp * 50) * o.windUp, 6);
      m.want = 1;
      return false;
    }
    for (let k = 0; k < d.fingers; k++) want(h, k, 0.25, 1.15, 0.6, 20);
    m.want = m.t! < 0.5 ? 0.6 : 0.1;
    if (st === 'go')
      sendRing(
        w,
        h,
        h,
        225,
        480,
        Array.from({ length: d.fingers }, (_, k) => ({
          angle: mod(d.facing(h, k) + Math.PI / d.fingers, TAU),
          halfAngle: 0.27,
        })),
        150,
      );
    if (m.t! < 1) return false;
    finish(h, 0);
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
export const clutch: Kind = {
  hp: 10,
  organ: 64,
  reach: 700,
  phases: [7, 3],
  mend: [7, 5.5, 4.5],
  words: { wake: 'mine', phases: ['keep', 'closer'], free: 'go', idle: ['mine', 'closer'] },
  build(h) {
    Object.assign(h.memory, { turn: 0.2, f: 0, g: -1, b: 0, dir: 1, did: 0, wince: 0, tx: h.x, ty: h.y });
    for (let f = 0; f < FINGERS; f++) {
      h.joints.push(makeJoint(h, 34));
      for (let k = 0; k < KNUCKLES; k++) {
        h.cells.push(makeGemCell(h, f, k, SIZE[k]!, HP[k]!, POWERS[f]![k]));
        h.joints.push(makeJoint(h, SIZE[k]));
      }
      Object.assign(h.memory, { ['a' + f]: 0, ['c' + f]: 0.5, ['s' + f]: 0.8 });
      want(h, f, 0, 0.5, 0.8, 5);
    }
  },
  pose(h, dt) {
    for (let f = 0; f < FINGERS; f++) {
      limber(h, f, dt);
      const a = socketAt(h, f);
      const m = h.memory;
      chain(
        h,
        f * KNUCKLES,
        f * (KNUCKLES + 1),
        KNUCKLES,
        h.x + Math.sin(a) * SOCKET,
        h.y - Math.cos(a) * SOCKET,
        a + m['a' + f]!,
        m['c' + f]!,
        m['s' + f]!,
        SEG,
      );
    }
  },
  drift(w, h, dt) {
    const m = h.memory;
    const q = MOODS[Math.min(2, h.organ.phase)]!;
    const quiet = !h.awake || h.organ.stunLeft > 0;
    m.turn = mod(m.turn! + (quiet ? 0.03 : h.organ.act ? 0 : q.turn) * dt, TAU);
    if (quiet)
      for (let f = 0; f < FINGERS; f++)
        want(h, f, 0.3, h.organ.stunLeft > 0 ? -0.1 : 0.75, h.organ.stunLeft > 0 ? 0.9 : 0.62, 4);
    void w;
  },
  think(w, h, dt) {
    const m = h.memory;
    const o = h.organ;
    const q = MOODS[Math.min(2, o.phase)]!;
    o.facing = turnBy(o.facing, bearing(w, h), 1.6 * dt);
    h.pull = ease(h.pull, 90, 3, dt);
    swelling(w, h, dt, q.shot);
    feed(w, h, dt, 2.7, q.shot, near(h, bearing(w, h), 0.9));
    const hands = able(w, h, HAND).length;
    m.wince = Math.max(0, m.wince! - dt);
    m.want = !hands ? 0.9 : m.wince > 0 ? 0.75 : 0.12;
    o.beat = toward(o.beat, o.act === 'fist' ? 1 : 0, dt * 2);
    const st = run(w, h, dt);
    if (o.act) {
      const act = o.act;
      if (handle(w, h, HAND, st, q)) {
        m.rest = q.rest * (act === 'fist' ? 1.4 : 1);
        if (w.top.safeFor <= 0 && act !== 'fist' && act !== 'fence') {
          m.wince = 1.3;
          if (w.top.mode === 'rail') windUp(w, 0.035);
        }
        swell(w, h, 2, near(h, bearing(w, h), 1));
      }
      return;
    } // it grabbed at nothing, and the palm falls open
    relax(h, HAND, [], w.time);
    if ((m.rest! -= dt) > 0) return;
    const act = q.moves[m.step!++ % q.moves.length]!;
    if (!hands && act !== 'fist') {
      m.rest = 0.2;
      return;
    }
    if (!reachFor(w, h, HAND, act, q)) reachFor(w, h, HAND, 'tap', q);
  },
  needs: (i) => (i % KNUCKLES ? i - 1 : undefined),
  /** What hangs from a broken knuckle falls with it. The last finger to go leaves the palm bare. */
  broke(w, h, i) {
    for (let k = i + 1; k % KNUCKLES; k++) fall(w, h, k);
    if (h.memory.grip && Math.floor(i / KNUCKLES) === h.memory.f) {
      drop(w, h);
      finish(h, 0.6);
    }
  },
  cancel(_w, h) {
    h.memory.did = 0;
  },
};
