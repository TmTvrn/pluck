// OWNER: Mechanic. The player's body: rails, freedom, bouncing, spin.
import { TAU, angleOf, pointAt, clamp, mod, shortestTurn } from '../types.ts';
import type { Rail, Hold, Intent, HoldImpact, Top, Vec, World } from '../types.ts';
import { damageCell, damageOrgan, pullAt, traceHolds } from './holds/index.ts';
import { flip, pushOut, rollOver, strikeByTop, traceParts, wellsAt } from './parts.ts';

/** The top's radius on the ground. On a rail it is held up on its point and slips past what it would otherwise brush. */
export const BODY = 24;
const RIDING = 14;
/** Every number the hands can feel. Speeds are units a second, rates are per second. */
export const RIDE = {
  /** Speed along any rail; tight rails are limited by `turn` (rad/s) so they do not blur. */ cruise: 440,
  turn: 3.6,
  gather: 9,
  reverse: 15,
  coast: 0.2,
  /** Momentum above cruise bleeds slowly, so a surge or a fast latch is worth having. */ bleed: 1.2,
  max: 820,
  hop: 0.17,
  hopSpring: 31,
  buffer: 0.2,
  /** Half-widths of "that arrow means in/out". Letting go costs more, so it asks for a truer push. */ lane:
    (35 * Math.PI) / 180,
  letGo: (30 * Math.PI) / 180,
  pair: (26 * Math.PI) / 180,
  touch: 18,
  sling: 1.12,
  kick: 290,
  /** How much of a pull along the rail is felt. */ pull: 0.22,
} as const;
export const FREE = {
  thrust: 860,
  brake: 1.35,
  /** Bends the path a little toward the arrow, rad/s. More would be a car. */ grip: 0.9,
  cap: 540,
  /** Speed above the cap is only lost gently. */ bleed: 0.6,
  drag: 0.15,
  hard: 1150,
  latch: 18,
  ignore: 0.45,
  latchSpring: 16,
  /** How much head-on speed becomes swing. */ keep: 0.62,
  leanReach: 95,
  lean: 360,
  /** Slower than this, a rail takes you whatever the angle. */ settles: 600,
  /** After a bounce faster than `proud`, rails let you by for this long unless you lean along them. */ line: 0.55,
  proud: 380,
  bounce: 170,
  restitution: 0.68,
  /** Arrows are soft for a moment after a bounce, so a bounce stays a bounce. */ loose: 0.22,
  looseness: 0.35,
  /** Sideways kick from the top's own turning, the same way round every time. */ kick: 0.17,
  /** Hard enough to crack a cell, and to hurt an open organ. */ ram: 600,
  ramOrgan: 420,
} as const;
export const SURGE = { impulse: 390, cap: 880, time: 0.34, wait: 2.2, buffer: 0.15 } as const;
export const SPIN = {
  start: 0.6,
  /** Above this it sings; below `hush` it stops. */ sing: 0.8,
  hush: 0.75,
  /** It never falls by itself below this. */ rest: 0.35,
  /** Lost per second at full spin. */ drain: 0.034,
} as const;
export const HURT = 1.3;
const FIELD_DRAG = 0.86;

/** What the contract does not need to know: which way the arrows were understood, and springs. */
interface Hands {
  kx: number;
  ky: number;
  /** Way of swing being held: 1 clockwise, -1 counter, 0 none. */ dir: number;
  keyX: number;
  keyY: number;
  dirFor: number;
  /** Seconds since every arrow was let go, and the way before that. */ loose: number;
  was: number;
  last: number;
  /** An arrow pressed over its opposite, which is still held: when it lifts, the old meaning comes back. */ underX: number;
  underY: number;
  underDirX: number;
  underDirY: number;
  /** Distance from the rail's line, on a critically damped spring. */ off: number;
  offV: number;
  spring: number;
  hop: number;
  want?: { out: boolean; x: number; y: number; left: number };
  left?: string;
  leftFor: number;
  glide: number;
  press: number;
  air: number;
  crossed: number;
  gap: number;
  on?: string;
  x: number;
  y: number;
  /** Seconds since the last bounce. */ bounced: number;
  bump: number;
  ram: number;
  ghost: number;
  crowd: number;
  sings: boolean;
  /** Seconds a hold still has. */ grip: number;
  over: number;
  jolt: number;
  /** Just touched steel: it slides free. */ steel: number;
}
const hands = new WeakMap<Top, Hands>();
function handsOf(s: Top): Hands {
  let h = hands.get(s);
  if (!h) {
    h = {
      kx: 0,
      ky: 0,
      dir: 0,
      keyX: 0,
      keyY: 0,
      dirFor: 0,
      loose: 9,
      was: 0,
      last: 1,
      underX: 0,
      underY: 0,
      underDirX: 0,
      underDirY: 0,
      off: 0,
      offV: 0,
      spring: RIDE.hopSpring,
      hop: 0,
      leftFor: 0,
      glide: 0,
      press: 0,
      air: 0,
      crossed: 0,
      gap: Infinity,
      on: s.railId,
      x: s.x,
      y: s.y,
      bounced: 9,
      bump: 0,
      ram: 0,
      ghost: 0,
      crowd: 0,
      sings: s.spin >= SPIN.sing,
      grip: 0,
      over: 0,
      jolt: 0,
      steel: 0,
    };
    hands.set(s, h);
  }
  return h;
}

export function makeTop(g: Rail, angle: number): Top {
  return {
    ...pointAt(g, angle, railRadiusAt(g, angle)),
    vx: 0,
    vy: 0,
    facing: angle + Math.PI,
    mode: 'rail',
    railId: g.id,
    angle,
    orbit: 0,
    spin: SPIN.start,
    totalTurn: 0,
    wobble: 0,
    safeFor: 0,
    surgeLeft: 0,
    surgeCooldown: 0,
    fieldUp: false,
    fieldTime: 0,
    breath: 1,
    held: [],
    recoil: 0,
  };
}

// ---- For everyone ---------------------------------------------------------------------------
/** The one way to be harmed. Returns false if it was shrugged off. kx, ky is a shove in units a second. */
export function strikeTop(w: World, amount: number, from: string, kx = 0, ky = 0): boolean {
  const s = w.top;
  if (s.safeFor > 0 || s.spin <= 0 || s.mode === 'down' || isPiercing(s)) return false;
  if (s.worn?.power === 'push') {
    s.worn = undefined;
    s.safeFor = 0.5;
    shoveTop(s, kx * 0.4, ky * 0.4);
    w.events.push({ type: 'blocked', x: s.x, y: s.y }, { type: 'worn-out', power: 'push' });
    return false;
  }
  s.spin = Math.max(0, s.spin - amount);
  if (s.spin < 0.005) s.spin = 0;
  s.safeFor = HURT;
  s.fieldUp = false;
  s.fieldTime = 0;
  w.combo = 0;
  handsOf(s).jolt = 1;
  const c = holdInReach(w);
  // What you carried spills outward, harmless while you are hurt: a quick catch can have it back.
  s.held.forEach((q, n) => {
    const a = (c ? angleOf(s.x - c.x, s.y - c.y) : s.facing + Math.PI) + (n - (s.held.length - 1) / 2) * 0.7;
    w.shots.push({
      id: w.nextId++,
      x: s.x + Math.sin(a) * 26,
      y: s.y - Math.cos(a) * 26,
      vx: Math.sin(a) * 110 + s.vx * 0.4,
      vy: -Math.cos(a) * 110 + s.vy * 0.4,
      r: 13,
      power: q.power,
      fromPlayer: false,
      hot: false,
      strength: 1,
      age: 0,
      life: HURT - 0.15,
    });
  });
  s.held = [];
  shoveTop(s, kx, ky);
  makeNoise(w, s.x, s.y, 0.5);
  w.events.push({ type: 'hit', x: s.x, y: s.y, spin: s.spin, from });
  if (s.spin <= 0) topple(w);
  return true;
}
/** Adds spin. Easy to win back when low, hard to hold when high. */
export function windUp(w: World, amount: number): void {
  const s = w.top;
  if (s.mode === 'down') return;
  s.spin = amount < 0 ? Math.max(0, s.spin + amount) : Math.min(1, s.spin + amount * (1.55 - s.spin));
  if (s.spin <= 0) topple(w);
}
/** Anything loud calls this; the Listener is always listening. A whisper does not cover a shout. */
export function makeNoise(w: World, x: number, y: number, loud: number): void {
  if (loud < w.noise.loud * Math.max(0, 1 - (w.time - w.noise.at) * 2.5)) return;
  w.noise = { x, y, loud, at: w.time };
}
function topple(w: World): void {
  const s = w.top;
  if (s.mode === 'down') return;
  s.spin = 0;
  s.mode = 'down';
  s.railId = undefined;
  s.fieldUp = false;
  s.held = [];
  s.worn = undefined;
  w.combo = 0;
  makeNoise(w, s.x, s.y, 1);
  w.events.push({ type: 'topple', x: s.x, y: s.y });
}
/** Pushes the top without hurting it. Along a rail it swings; across one it bobs. */
export function shoveTop(s: Top, kx: number, ky: number): void {
  if (s.mode === 'rail') {
    const tx = Math.cos(s.angle);
    const ty = Math.sin(s.angle);
    s.orbit += (kx * tx + ky * ty) / 300;
    const h = handsOf(s);
    h.offV = clamp(h.offV + kx * ty - ky * tx, -460, 460);
  } else if (s.mode === 'free') {
    s.vx += kx;
    s.vy += ky;
  }
}
/** Something takes hold of the top for `seconds`. While mode is 'held', whoever holds it moves s.x, s.y. Mashing arrows and Z shortens it: let go when heldFor(w) is 0. */
export function grabTop(w: World, seconds = 1): void {
  const s = w.top;
  if (s.mode === 'down' || s.mode === 'held') return;
  const h = handsOf(s);
  s.mode = 'held';
  s.railId = undefined;
  s.vx = s.vy = s.orbit = 0;
  h.grip = seconds;
  h.over = 0;
}
/** Seconds the hold still has; 0 when it should let go, or nothing is held. */
export const grabTimeLeft = (w: World): number =>
  w.top.mode === 'held' ? Math.max(0, handsOf(w.top).grip) : 0;
/** Lets the top go at a speed. Rails will not take it back at once. */
export function releaseTop(w: World, vx: number, vy: number): void {
  const s = w.top;
  if (s.mode !== 'held') return;
  const h = handsOf(s);
  s.mode = 'free';
  s.vx = vx;
  s.vy = vy;
  h.bounced = 0;
  h.air = 0;
  h.x = s.x;
  h.y = s.y;
  h.dir = h.was = 0;
}
/** Is it high enough to sing? Throws are stronger then. */
export const isSinging = (w: World): boolean => w.top.spin >= SPIN.sing;
/** The Hold a throw will go to: the one whose rail you ride, or in the open the nearest that is awake. */
export function holdInReach(w: World): Hold | undefined {
  const s = w.top;
  if (s.mode === 'rail') {
    const id = w.rails.find((g) => g.id === s.railId)?.holdId;
    const c = id === undefined ? undefined : w.holds.find((q) => q.id === id && q.freedAt === undefined);
    if (c) return c;
  }
  let best: Hold | undefined;
  let least = 700;
  for (const c of w.holds) {
    if (!c.awake || c.freedAt !== undefined) continue;
    const d = Math.hypot(c.x - s.x, c.y - s.y);
    if (d < least) {
      least = d;
      best = c;
    }
  }
  return best;
}
/** Out of phase: the bore's dash passes through cells, shots and rails alike. */
export const isPiercing = (s: Top): boolean => s.worn?.power === 'bore' && s.worn.left > 0;
/** The push of a throw, felt through the top. */
export function kickBack(s: Top, angle: number, speed: number): void {
  if (s.mode === 'rail') handsOf(s).offV += speed;
  else if (s.mode === 'free') {
    s.vx -= Math.sin(angle) * speed * 0.3;
    s.vy += Math.cos(angle) * speed * 0.3;
  }
}
/** Throws a free top, or does nothing: for blasts. */
export function launchTop(w: World, vx: number, vy: number): boolean {
  const s = w.top;
  if (s.mode !== 'free') return false;
  s.vx += vx;
  s.vy += vy;
  limit(s);
  handsOf(s).bounced = 0;
  return true;
}
/** Which way the arrows lean now, or nothing. */
export const leaning = (s: Top): Vec | undefined => {
  const h = handsOf(s);
  return h.kx || h.ky ? { x: h.kx, y: h.ky } : undefined;
};
const limit = (s: Top): void => {
  const v = Math.hypot(s.vx, s.vy);
  if (v > FREE.hard) {
    s.vx *= FREE.hard / v;
    s.vy *= FREE.hard / v;
  }
};

// ---- The shape of a rail --------------------------------------------------------------------
/** The rail's radius at an angle. On a spiral the angle keeps counting past a turn, from spiral.from to spiralEnd(g). A spiral whose inner is its r, with no Hold, is an open arc. */
export const railRadiusAt = (g: Rail, angle: number): number =>
  g.spiral
    ? g.r + (g.spiral.inner - g.r) * clamp((angle - g.spiral.from) / (g.spiral.turns * TAU), 0, 1)
    : g.r;
export const spiralEnd = (g: Rail): number => (g.spiral ? g.spiral.from + g.spiral.turns * TAU : Infinity);
/** The angle to use for a point d from the middle, at bearing a: on a spiral, the winding that lies closest. */
export function windingAt(g: Rail, a: number, d: number): number {
  if (!g.spiral) return a;
  const { from } = g.spiral;
  const end = spiralEnd(g);
  let q = from + mod(a - from, TAU);
  if (q > end) return q - end < from + TAU - q ? end : from; // past the end of an open arc: whichever end is nearer
  let best = q;
  let least = Infinity;
  for (; q <= end + 1e-9; q += TAU) {
    const gap = Math.abs(railRadiusAt(g, q) - d);
    if (gap < least) {
      least = gap;
      best = q;
    }
  }
  return best;
}
/** Does the rail pass this bearing at all? */
const passes = (g: Rail, a: number): boolean =>
  !g.spiral || g.spiral.from + mod(a - g.spiral.from, TAU) <= spiralEnd(g);
/** Units of radius for each radian of angle. */
const slope = (g: Rail): number => (g.spiral ? (g.spiral.inner - g.r) / (g.spiral.turns * TAU) : 0);

// ---- Each tick ------------------------------------------------------------------------------
export function updateTop(w: World, dt: number, i: Intent): void {
  const s = w.top;
  const h = handsOf(s);
  s.safeFor = Math.max(0, s.safeFor - dt);
  s.surgeLeft = Math.max(0, s.surgeLeft - dt);
  s.surgeCooldown = Math.max(0, s.surgeCooldown - dt);
  s.recoil = Math.max(0, s.recoil - dt * 6);
  h.press = i.surge ? SURGE.buffer : Math.max(0, h.press - dt);
  h.crossed = Math.max(0, h.crossed - dt);
  h.leftFor = Math.max(0, h.leftFor - dt);
  h.glide = Math.max(0, h.glide - dt);
  h.bounced += dt;
  h.bump = Math.max(0, h.bump - dt);
  h.ram = Math.max(0, h.ram - dt);
  h.ghost = Math.max(0, h.ghost - dt);
  h.steel = Math.max(0, h.steel - dt);
  h.jolt *= Math.exp(-dt * 3);
  turning(w, s, h, dt);
  // Placed by someone else (a reset, a story beat): forget the springs, never fling the top.
  if (h.on !== s.railId || Math.hypot(s.x - h.x, s.y - h.y) > 1) {
    h.off = h.offV = h.hop = h.dir = h.was = 0;
    h.want = undefined;
    h.gap = Infinity;
    h.on = s.railId;
  }
  let g = s.mode === 'rail' ? w.rails.find((q) => q.id === s.railId) : undefined;
  if (!g && s.mode === 'rail') {
    s.mode = 'free';
    s.railId = undefined;
  }
  const pressed = readArrows(h, i);
  if (s.mode === 'down') {
    const k = Math.exp(-dt * 3);
    s.vx *= k;
    s.vy *= k;
    s.orbit = 0;
    if (
      !traceParts(w, s.x, s.y, s.x + s.vx * dt, s.y + s.vy * dt, BODY) &&
      !traceHolds(w, s.x, s.y, s.x + s.vx * dt, s.y + s.vy * dt, BODY)
    ) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
    }
  } else if (s.mode === 'held') struggle(w, s, h, dt, pressed.length + Number(i.surge));
  else {
    if (h.press > 0 && flip(w)) h.press = 0;
    else if (i.surge && s.surgeCooldown > SURGE.buffer) w.events.push({ type: 'no-surge' });
    if (g) {
      for (const p of pressed) if (s.mode === 'rail') decide(w, s, h, g, p);
      h.dirFor += dt;
      h.hop = Math.max(0, h.hop - dt);
      if (h.want && s.mode === 'rail') {
        h.want.left -= dt;
        if (h.want.left <= 0) h.want = undefined;
        else if (h.hop <= 0) {
          const q = h.want;
          h.want = undefined;
          changeLane(w, s, h, g, q.out, q);
        }
      }
      g = s.mode === 'rail' ? w.rails.find((q) => q.id === s.railId) : undefined; // it may have hopped, crossed or let go
    }
    if (g) ride(w, s, h, g, dt, i);
    else fly(w, s, h, dt, i);
  }
  if (h.kx || h.ky) h.loose = 0;
  else {
    if (h.dir) h.was = h.dir;
    h.dir = 0;
    h.loose += dt;
  }
  h.on = s.railId;
  h.x = s.x;
  h.y = s.y;
}
/** Spin: it eases down to a safe low hum, sings when high, wobbles when low or struck. */
function turning(w: World, s: Top, h: Hands, dt: number): void {
  s.totalTurn += dt * (0.4 + s.spin * 7.6);
  if (s.mode !== 'down' && w.phase === 'play' && s.spin > SPIN.rest)
    s.spin = Math.max(SPIN.rest, s.spin - SPIN.drain * ((s.spin - SPIN.rest) / (1 - SPIN.rest)) * dt);
  if (!h.sings && s.spin >= SPIN.sing) {
    h.sings = true;
    w.events.push({ type: 'singing' });
  } else if (h.sings && s.spin < SPIN.hush) h.sings = false;
  const low = clamp((0.45 - s.spin) / 0.45, 0, 1);
  s.wobble +=
    (clamp(s.mode === 'down' ? 1 : low ** 1.4 * 0.85 + h.jolt * 0.5, 0, 1) - s.wobble) * Math.min(1, dt * 6);
}
function struggle(w: World, s: Top, h: Hands, dt: number, mashes: number): void {
  h.grip -= dt + mashes * 0.11;
  h.air = 0;
  if (h.grip > 0) {
    h.over = 0;
    return;
  }
  // Whoever holds it should have let go by now.
  if ((h.over += dt) > 0.6) {
    const c = holdInReach(w);
    const a = c ? angleOf(s.x - c.x, s.y - c.y) : s.facing;
    releaseTop(w, Math.sin(a) * 420, -Math.cos(a) * 420);
    h.over = 0;
  }
}

// ---- Understanding the arrows ---------------------------------------------------------------
// Everything is read as four keys, so a stick rolled round the ring behaves like fingers rolling
// over the arrows. A key is understood once, when it goes down, from where the top is then.
// `whole`: a stick, or two arrows struck as one, so the direction itself is what was meant.
interface Press {
  x: number;
  y: number;
  back?: number;
  whole?: boolean;
}
const NONE: Press[] = [];
const latch = (v: number, was: number): number => {
  const n = Math.sign(v);
  return Math.abs(v) > (n === was ? 0.3 : 0.46) ? n : 0;
};
function readArrows(h: Hands, i: Intent): Press[] {
  const x = latch(i.x, h.kx);
  const y = latch(i.y, h.ky);
  if (x === h.kx && y === h.ky) return NONE;
  const out: Press[] = [];
  if (x !== h.kx) {
    if (!x) h.underX = 0;
    else if (h.kx && h.underX === x) {
      out.push({ x, y: 0, back: h.underDirX });
      h.underX = 0;
    } else {
      h.underX = h.kx;
      h.underDirX = h.dir;
      out.push({ x, y: 0 });
    }
  }
  if (y !== h.ky) {
    if (!y) h.underY = 0;
    else if (h.ky && h.underY === y) {
      out.push({ x: 0, y, back: h.underDirY });
      h.underY = 0;
    } else {
      h.underY = h.ky;
      h.underDirY = h.dir;
      out.push({ x: 0, y });
    }
  }
  const size = Math.hypot(i.x, i.y);
  const keys = !i.x || !i.y || Math.abs(Math.abs(i.x) - Math.abs(i.y)) < 1e-6;
  const chord = !h.kx && !h.ky && x !== 0 && y !== 0;
  h.kx = x;
  h.ky = y;
  return out.some((p) => p.back === undefined) && (!keys || chord)
    ? [{ x: i.x / size, y: i.y / size, whole: true }]
    : out;
}
function swing(h: Hands, dir: number, p: Vec): void {
  if (dir !== h.dir) h.dirFor = 0;
  h.dir = h.last = dir;
  h.keyX = p.x;
  h.keyY = p.y;
}
function decide(w: World, s: Top, h: Hands, g: Rail, p: Press): void {
  if (p.back !== undefined) {
    if (p.back) swing(h, p.back, p);
    return;
  }
  const ox = Math.sin(s.angle);
  const oy = -Math.cos(s.angle);
  const both = h.kx !== 0 && h.ky !== 0;
  const young = h.dirFor < 0.09;
  // On the diagonals only two arrows together point straight in or out, so a pair is read first.
  if (both && !p.whole) {
    const c = (h.kx * ox + h.ky * oy) * Math.SQRT1_2;
    if (Math.abs(c) > Math.cos(RIDE.pair)) {
      if (young) h.dir = h.was = 0;
      changeLane(w, s, h, g, c > 0, { x: h.kx * Math.SQRT1_2, y: h.ky * Math.SQRT1_2 });
      return;
    }
  }
  const rad = p.x * ox + p.y * oy;
  const along = -p.x * oy + p.y * ox;
  const out = rad > 0;
  const alive = h.dir || (h.loose < 0.22 ? h.was : 0);
  const away = g.spiral !== undefined || (out && !beside(w, s, g, 1) && !touching(w, s, g, p, 40));
  // Rolling a finger on to the next arrow a little early is still "keep going", not "dive in".
  const cone = away ? RIDE.letGo : h.dir && both && along * h.dir > 0 ? RIDE.pair : RIDE.lane;
  if (Math.abs(rad) > Math.cos(cone)) {
    if (p.whole && young) h.dir = h.was = 0;
    if (out || g.spiral || beside(w, s, g, -1)) {
      changeLane(w, s, h, g, out, p);
      return;
    }
    if (h.dir || (g.holdId !== undefined && Math.abs(along) < 0.2)) return; // the innermost rail: there is nothing further in
  }
  // The arrow opposite the one that began this swing always turns it back, wherever the top has got to.
  if (alive && p.x * h.keyX + p.y * h.keyY < -0.9) swing(h, -alive, p);
  else swing(h, Math.abs(along) < 0.05 ? h.last : Math.sign(along), p);
}

// ---- Between rails --------------------------------------------------------------------------
/** The next rail of the same Hold, in or out. From a spiral, only at its outermost turn. */
const beside = (w: World, s: Top, g: Rail, step: number): Rail | undefined =>
  g.holdId === undefined || (g.spiral && (step < 0 || s.angle - g.spiral.from > TAU))
    ? undefined
    : w.rails.find((q) => q.holdId === g.holdId && q.lane === g.lane + step);
/** Another ring of rail that runs alongside this one here, in the direction `p` pushes. */
function touching(
  w: World,
  s: Top,
  g: Rail,
  p: Vec,
  reach: number,
  least = 0.5,
): { g: Rail; gap: number } | undefined {
  if (g.spiral) return undefined;
  for (const q of w.rails) {
    if (q === g || q.spiral || (g.holdId !== undefined && q.holdId === g.holdId)) continue;
    const dx = q.x - s.x;
    const dy = q.y - s.y;
    const d = Math.hypot(dx, dy) || 1;
    const gap = Math.abs(d - q.r);
    if (gap > reach || (dx * p.x + dy * p.y) / d < least) continue;
    if (Math.abs((dx * Math.sin(s.angle) - dy * Math.cos(s.angle)) / d) > 0.8) return { g: q, gap };
  }
  return undefined;
}
function changeLane(w: World, s: Top, h: Hands, g: Rail, out: boolean, p: Vec): void {
  if (h.hop > 0) {
    h.want = { out, x: p.x, y: p.y, left: RIDE.buffer };
    return;
  }
  const near = out ? touching(w, s, g, p, 40) : undefined;
  if (near) {
    cross(w, s, h, g, near.g);
    return;
  }
  const to = beside(w, s, g, out ? 1 : -1);
  if (to) {
    const r = railRadiusAt(g, s.angle);
    const v = s.orbit * r;
    const a = windingAt(to, s.angle, r);
    const r1 = railRadiusAt(to, a);
    if (Math.abs(r1 - r) < 170) {
      h.off += r - r1;
      h.offV = 0;
      h.spring = RIDE.hopSpring;
      h.hop = RIDE.hop;
      s.railId = to.id;
      s.angle = to.spiral ? a : mod(a, TAU);
      s.orbit = v / r1;
      w.events.push({ type: 'lane-change', x: s.x, y: s.y, out });
      return;
    }
  }
  if (out || g.spiral) castOff(w, s, h, g, out ? 1 : -1);
}
/** The slingshot: all of the swing, a little more, and a shove outward (or, off a spiral, inward). side 0 runs off an end. */
function castOff(w: World, s: Top, h: Hands, g: Rail, side: number): void {
  const v = s.orbit * railRadiusAt(g, s.angle) * (side ? RIDE.sling : 1);
  const ox = Math.sin(s.angle);
  const oy = -Math.cos(s.angle);
  const k = RIDE.kick * side;
  s.vx = -oy * v + ox * k;
  s.vy = ox * v + oy * k;
  leave(s, h, g);
  w.events.push({ type: 'let-go', x: s.x, y: s.y, speed: Math.hypot(s.vx, s.vy) });
}
/** Off the rail and into the open, whatever the reason. */
function leave(s: Top, h: Hands, g: Rail): void {
  s.mode = 'free';
  s.railId = undefined;
  s.orbit = 0;
  s.angle = mod(s.angle, TAU);
  h.left = g.id;
  h.leftFor = FREE.ignore;
  h.air = 0;
  h.dir = h.was = 0;
  h.want = undefined;
}
/** Take up a rail at the top's own distance from it; the spring draws the top in. */
function board(s: Top, h: Hands, g: Rail, v: number, radial: number, spring: number): void {
  const dx = s.x - g.x;
  const dy = s.y - g.y;
  const d = Math.hypot(dx, dy);
  s.mode = 'rail';
  s.railId = g.id;
  s.angle = windingAt(g, angleOf(dx, dy), d);
  const r = railRadiusAt(g, s.angle);
  s.orbit = v / r;
  h.off = d - r;
  h.offV = radial;
  h.spring = spring;
  h.hop = 0;
  h.gap = Infinity;
}
function cross(w: World, s: Top, h: Hands, from: Rail, to: Rail): void {
  const v = s.orbit * from.r;
  const vx = Math.cos(s.angle) * v;
  const vy = Math.sin(s.angle) * v;
  const held = h.dir;
  const old = s.angle;
  board(s, h, to, 0, 0, 22);
  const now = vx * Math.cos(s.angle) + vy * Math.sin(s.angle);
  s.orbit = (Math.sign(now) * Math.abs(v)) / to.r;
  h.crossed = 0.35;
  const flips = Math.sign(Math.cos(s.angle - old));
  h.dir = held * flips;
  if (h.dir) h.last = h.dir;
  h.was *= flips;
  h.underDirX *= flips;
  h.underDirY *= flips;
  w.events.push({ type: 'lane-change', x: s.x, y: s.y, out: true });
}

// ---- On a rail ------------------------------------------------------------------------------
const drawn: Vec = { x: 0, y: 0 };
/** Every pull there is, at a point. */
function pullsAt(w: World, x: number, y: number): Vec {
  drawn.x = drawn.y = 0;
  wellsAt(w, x, y, drawn);
  const p = pullAt(w, { x, y });
  drawn.x += p.x;
  drawn.y += p.y;
  return drawn;
}
function ride(w: World, s: Top, h: Hands, g: Rail, dt: number, i: Intent): void {
  const r0 = railRadiusAt(g, s.angle);
  const x0 = s.x;
  const y0 = s.y;
  const drag = s.fieldUp ? FIELD_DRAG : 1;
  const cruise = Math.min(RIDE.cruise, RIDE.turn * r0) * drag;
  let v = s.orbit * r0;
  if (h.press > 0 && s.surgeCooldown <= 0) {
    const dir = h.dir || (Math.abs(v) > 40 ? Math.sign(v) : h.last);
    if (v * dir < 0) v = 0;
    v = dir * Math.min(SURGE.cap, Math.abs(v) + SURGE.impulse);
    h.glide = Math.max(h.glide, 0.4);
    surged(w, s, h, angleOf(Math.cos(s.angle) * dir, Math.sin(s.angle) * dir));
  }
  if (h.dir) {
    const along = v * h.dir;
    const rate = along < 0 ? RIDE.reverse : along < cruise ? RIDE.gather : s.surgeLeft > 0 ? 0.4 : RIDE.bleed;
    v += (h.dir * cruise - v) * (1 - Math.exp(-rate * dt));
    if (along < 0 && v * h.dir > 0) v = 0;
  }
  // An open arc is a ramp: it carries you through whether you push or not.
  else v *= Math.exp(-dt / (g.spiral && g.holdId === undefined ? 4 : h.glide > 0 ? 0.6 : RIDE.coast));
  if (Math.abs(v) > 30) {
    const p = pullsAt(w, s.x, s.y);
    v += (p.x * Math.cos(s.angle) + p.y * Math.sin(s.angle)) * RIDE.pull * dt;
  }
  if (isPiercing(s)) v = Math.sign(v || h.last) * Math.max(Math.abs(v), 900);
  else v = clamp(v, -RIDE.max - 40, RIDE.max + 40);
  // Exact critically damped spring: the same hop at any tick length.
  const k = h.spring;
  const c = h.offV + k * h.off;
  const e = Math.exp(-k * dt);
  const off = (h.off + c * dt) * e;
  h.offV = (c - k * (h.off + c * dt)) * e;
  h.off = off;
  let a = s.angle + (v / Math.max(20, r0 + h.off)) * dt;
  if (!g.spiral) a = mod(a, TAU);
  else {
    // Riding off an end lets go along the tangent; the inner end of a Hold's spiral is a safe place to stand instead.
    const end = spiralEnd(g);
    const inner = a > end && v > 0;
    if (inner && g.holdId !== undefined) {
      a = end;
      v = 0;
    } else if (inner || (a < g.spiral.from && v < 0)) {
      s.angle = inner ? end : g.spiral.from;
      s.orbit = v / r0;
      castOff(w, s, h, g, 0);
      return;
    }
  }
  const r1 = railRadiusAt(g, a);
  s.angle = a;
  s.orbit = v / r1;
  const p = pointAt(g, a, r1 + h.off);
  const tx = Math.cos(a);
  const ty = Math.sin(a);
  const vr = h.offV + slope(g) * s.orbit;
  s.x = p.x;
  s.y = p.y;
  s.vx = tx * v + ty * vr;
  s.vy = ty * v - tx * vr;
  if (!isPiercing(s) && blocked(w, s, h, g, x0, y0)) return;
  rollOver(w, x0, y0, s.x, s.y);
  // Riding on through where two rails touch: an arrow that points at the other one carries you over.
  if (!h.crossed && h.hop <= 0 && (i.x || i.y) && Math.abs(v) > 60) {
    const len = Math.hypot(i.x, i.y);
    const n = touching(w, s, g, { x: i.x / len, y: i.y / len }, RIDE.touch, 0.62);
    if (n && (n.gap < 3 || n.gap > h.gap)) {
      cross(w, s, h, g, n.g);
      return;
    }
    h.gap = n ? n.gap : Infinity;
  } else h.gap = Infinity;
  const foe = holdInReach(w);
  if (foe && (foe.id === g.holdId || s.held.length)) turnFace(s, angleOf(foe.x - s.x, foe.y - s.y), 26, dt);
  else turnFace(s, s.angle + (Math.PI / 2) * (Math.abs(v) > 12 ? Math.sign(v) : h.last), 20, dt);
}
/** Something solid stands across the rail, or has swung on to it. End on, you spring back along the rail; from the side, you are knocked off it. */
function blocked(w: World, s: Top, h: Hands, g: Rail, x0: number, y0: number): boolean {
  const tx = Math.cos(s.angle);
  const ty = Math.sin(s.angle);
  const part = traceParts(w, x0, y0, s.x, s.y, RIDING);
  const cell = h.ghost > 0 ? undefined : traceHolds(w, x0, y0, s.x, s.y, RIDING);
  if (part?.part && (!cell || part.t <= cell.t)) {
    const { nx, ny, x, y, t } = part;
    const p = part.part;
    s.x = x0 + (s.x - x0) * t + nx * 0.05;
    s.y = y0 + (s.y - y0) * t + ny * 0.05;
    const into = strikeByTop(w, p, nx, ny, x, y);
    const along = nx * tx + ny * ty;
    if (
      p.kind !== 'bumper' &&
      p.kind !== 'sling' &&
      !(p.kind === 'flipper' && Math.hypot(s.vx, s.vy) > 500) &&
      Math.abs(along) > 0.55
    ) {
      rebound(s, h, g, along, into);
      return true;
    }
  } else if (cell) {
    s.x = x0 + cell.nx * 0.6;
    s.y = y0 + cell.ny * 0.6;
    meet(w, s, h, cell);
    const along = cell.nx * tx + cell.ny * ty;
    if (Math.abs(along) > 0.55) {
      rebound(s, h, g, along, 0);
      return true;
    }
  } else if (!lifted(w, s)) return false;
  leave(s, h, g);
  h.bounced = 0;
  w.events.push({ type: 'let-go', x: s.x, y: s.y, speed: Math.hypot(s.vx, s.vy) });
  return true;
}
function rebound(s: Top, h: Hands, g: Rail, along: number, into: number): void {
  const v = Math.sign(along) * Math.max(190, into * 0.6);
  board(s, h, g, v, 0, RIDE.hopSpring);
  h.glide = 0.5;
  h.dir = h.was = 0;
  h.last = Math.sign(v);
}
/** A flipper coming round under a rail lifts you off it. */
function lifted(w: World, s: Top): boolean {
  let hit = false;
  pushOut(
    w,
    s,
    RIDING,
    (p, nx, ny) => {
      if (p.kind === 'flipper') {
        strikeByTop(w, p, nx, ny, s.x - nx * RIDING, s.y - ny * RIDING);
        hit = true;
      }
    },
    'flipper',
  );
  return hit;
}
const turnFace = (s: Top, to: number, rate: number, dt: number): void => {
  s.facing = mod(s.facing + shortestTurn(s.facing, to) * (1 - Math.exp(-rate * dt)), TAU);
};
function surged(w: World, s: Top, h: Hands, angle: number): void {
  h.press = 0;
  s.surgeLeft = SURGE.time;
  s.surgeCooldown = SURGE.wait;
  makeNoise(w, s.x, s.y, 0.7);
  w.events.push({ type: 'surge', x: s.x, y: s.y, angle });
}

// ---- In the open ----------------------------------------------------------------------------
function fly(w: World, s: Top, h: Hands, dt: number, i: Intent): void {
  h.air += dt;
  const len = Math.hypot(i.x, i.y);
  const on = len > 0.15;
  const ux = on ? i.x / len : 0;
  const uy = on ? i.y / len : 0;
  const drag = s.fieldUp ? FIELD_DRAG : 1;
  const pierce = isPiercing(s);
  if (h.press > 0 && s.surgeCooldown <= 0) {
    const v = Math.hypot(s.vx, s.vy);
    const bx = on ? ux : v > 60 ? s.vx / v : Math.sin(s.facing);
    const by = on ? uy : v > 60 ? s.vy / v : -Math.cos(s.facing);
    const along = s.vx * bx + s.vy * by;
    // A surge is a decision: whatever was carrying you the other way is spent, and most of the sideways drift.
    const sx = (s.vx - bx * along) * 0.6;
    const sy = (s.vy - by * along) * 0.6;
    const to = Math.max(
      along,
      Math.min(SURGE.cap, Math.max(0, along) + SURGE.impulse + (along < 200 ? 110 : 0)),
    );
    s.vx = sx + bx * to;
    s.vy = sy + by * to;
    surged(w, s, h, angleOf(bx, by));
  }
  let v = Math.hypot(s.vx, s.vy);
  const before = v;
  if (on && !pierce) {
    const soft = h.bounced < FREE.loose ? FREE.looseness : 1;
    const along = v > 1 ? (s.vx * ux + s.vy * uy) / v : 1;
    const push = FREE.thrust * soft * drag * Math.min(1, len) * (along < 0 ? FREE.brake : 1) * dt;
    if (v > 60 && along > -0.2 && soft === 1) {
      const a = angleOf(s.vx, s.vy);
      const b = a + clamp(shortestTurn(a, angleOf(ux, uy)), -FREE.grip * dt, FREE.grip * dt);
      s.vx = Math.sin(b) * v;
      s.vy = -Math.cos(b) * v;
    }
    s.vx += ux * push;
    s.vy += uy * push;
  }
  v = Math.hypot(s.vx, s.vy);
  const cap = pierce ? 940 : (FREE.cap + ((SURGE.cap - FREE.cap) * s.surgeLeft) / SURGE.time) * drag;
  // Thrust never lifts the top past its cap, but speed won some other way is only lost gently.
  let to = Math.min(v, Math.max(cap, before)) * (h.steel > 0 ? 1 : Math.exp(-FREE.drag * dt));
  if (to > cap && h.steel <= 0) to = cap + (to - cap) * Math.exp(-FREE.bleed * dt);
  if (v > 0) {
    s.vx *= to / v;
    s.vy *= to / v;
  }
  if (!pierce) {
    lean(w, s, h, dt, ux, uy);
    const p = pullsAt(w, s.x, s.y);
    s.vx += p.x * dt;
    s.vy += p.y * dt;
    limit(s);
  }
  const x0 = s.x;
  const y0 = s.y;
  s.orbit = 0;
  if (pierce) {
    // A dash goes through everything but the skin of a closed land.
    const g = traceParts(w, x0, y0, x0 + s.vx * dt, y0 + s.vy * dt, BODY, 'gate');
    const t = g ? g.t : 1;
    s.x += s.vx * dt * t;
    s.y += s.vy * dt * t;
    if (g?.part) {
      s.x += g.nx * 0.02;
      s.y += g.ny * 0.02;
      strikeByTop(w, g.part, g.nx, g.ny, g.x, g.y);
      h.bounced = 0;
    }
    rollOver(w, x0, y0, s.x, s.y);
  } else {
    travel(w, s, h, dt);
    if (s.mode === 'free') catchRail(w, s, h, x0, y0);
  }
  if (s.mode !== 'free') return;
  const c = !on && s.held.length ? holdInReach(w) : undefined;
  if (c) turnFace(s, angleOf(c.x - s.x, c.y - s.y), 12, dt);
  else if (on) turnFace(s, angleOf(ux, uy), 13, dt);
  else if (to > 30) turnFace(s, angleOf(s.vx, s.vy), 7, dt);
}
/** Moves through one tick, bouncing as often as it must. It never ends inside anything. */
function travel(w: World, s: Top, h: Hands, dt: number): void {
  let left = dt;
  let knocks = 0;
  if (h.ghost <= 0 && unbury(w, s, h)) knocks++;
  for (let n = 0; n < 12 && left > 1e-7; n++) {
    const xa = s.x;
    const ya = s.y;
    const xb = xa + s.vx * left;
    const yb = ya + s.vy * left;
    const part = traceParts(w, xa, ya, xb, yb, BODY);
    const cell = h.ghost > 0 ? undefined : traceHolds(w, xa, ya, xb, yb, BODY);
    const t = Math.min(part ? part.t : 2, cell ? cell.t : 2);
    if (t > 1) {
      s.x = xb;
      s.y = yb;
      rollOver(w, xa, ya, xb, yb);
      break;
    }
    const first = part?.part && part.t <= t ? part.part : undefined;
    const nx = first ? part!.nx : cell!.nx;
    const ny = first ? part!.ny : cell!.ny;
    const x = first ? part!.x : cell!.x;
    const y = first ? part!.y : cell!.y;
    s.x = xa + (xb - xa) * t;
    s.y = ya + (yb - ya) * t;
    left *= 1 - t;
    knocks++;
    rollOver(w, xa, ya, s.x, s.y);
    if (s.mode !== 'free') return;
    s.x += nx * 0.02;
    s.y += ny * 0.02;
    if (first) {
      const into = strikeByTop(w, first, nx, ny, x, y);
      if (first.kind !== 'wall') {
        sidestep(s, nx, ny);
        if (into > 40 || first.kind === 'bumper') h.bounced = 0;
      } else {
        h.steel = 0.06;
        if (into > 250) h.bounced = 0;
      }
    } else meet(w, s, h, cell!);
    limit(s);
  }
  if (
    pushOut(w, s, BODY, (p, nx, ny) => {
      if (s.vx * nx + s.vy * ny < 0 || p.kind === 'flipper') {
        strikeByTop(w, p, nx, ny, s.x - nx * BODY, s.y - ny * BODY);
        if (p.kind !== 'wall') h.bounced = 0;
      }
    })
  )
    knocks++;
  limit(s);
  // Hemmed in by things that moved: slip out between them rather than rattle for ever.
  h.crowd = Math.max(0, h.crowd + (knocks > 0 ? knocks * dt * 2 : -dt * 1.5));
  if (h.crowd < 0.9) return;
  const c = hemming(w, s);
  h.crowd = 0;
  if (!c) return;
  h.ghost = 0.45;
  const a = angleOf(s.x - c.x, s.y - c.y);
  const k = Math.max(480, Math.hypot(s.vx, s.vy));
  s.vx = Math.sin(a) * k;
  s.vy = -Math.cos(a) * k;
  h.bounced = 0;
}
/** The Hold whose cells are close enough to be hemming the top in. */
const hemming = (w: World, s: Top): Hold | undefined =>
  w.holds.find((c) => c.freedAt === undefined && Math.hypot(c.x - s.x, c.y - s.y) < 330);
/** A cell has turned, or grown, into the top: ease it out along the face that touches it. */
function unbury(w: World, s: Top, h: Hands): boolean {
  let was = false;
  if (!hemming(w, s)) return false;
  for (let n = 0; n < 6; n++) {
    // Probe in the four directions: a trace that is stopped at once is a cell that overlaps us.
    let ix = 0;
    let iy = 0;
    for (let q = 0; q < 4; q++) {
      const c = traceHolds(
        w,
        s.x,
        s.y,
        s.x + (q === 0 ? 0.01 : q === 1 ? -0.01 : 0),
        s.y + (q === 2 ? 0.01 : q === 3 ? -0.01 : 0),
        BODY - 0.3,
      );
      if (c && c.t <= 0) {
        ix += c.nx;
        iy += c.ny;
      }
    }
    const l = Math.hypot(ix, iy);
    if (l < 1e-6) break;
    const nx = ix / l;
    const ny = iy / l;
    s.x += nx * 1.2;
    s.y += ny * 1.2;
    was = true;
    const into = -(s.vx * nx + s.vy * ny);
    if (into > -120) {
      s.vx += nx * (into + 120);
      s.vy += ny * (into + 120);
      h.bounced = Math.min(h.bounced, 0.1);
    }
  }
  return was;
}
/** The top is turning, so it always walks a little to the same side off whatever it touches (up from a floor, to the right): more when it spins fast. */
function sidestep(s: Top, nx: number, ny: number): void {
  const v = Math.hypot(s.vx, s.vy);
  const k = Math.min(110, v * FREE.kick) * (0.25 + 0.75 * s.spin);
  s.vx += -ny * k;
  s.vy += nx * k;
}
/** The top has met a Hold. Soft things bounce it; a hard enough run cracks a cell, or hurts an organ that is open. */
function meet(w: World, s: Top, h: Hands, c: HoldImpact): void {
  const { nx, ny } = c;
  const into = -(s.vx * nx + s.vy * ny);
  if (into < -1) return;
  const total = Math.hypot(s.vx, s.vy);
  let back = Math.max(FREE.bounce, into * FREE.restitution);
  const quiet = h.bump > 0;
  h.bump = 0.09;
  if (c.kind === 'cell') {
    if (into > FREE.ram && h.ram <= 0) {
      h.ram = 0.3;
      back = Math.max(back, 520);
      damageCell(w, c.hold, c.cell, 1);
      windUp(w, 0.02);
      makeNoise(w, c.x, c.y, 0.8);
    }
  } else if ((c.hold.organ.open > 0.35 || c.hold.organ.stunLeft > 0) && into > FREE.ramOrgan && h.ram <= 0) {
    h.ram = 0.9;
    back = 760;
    const hp = c.hold.organ.hp;
    damageOrgan(w, c.hold, 1, c.x, c.y);
    if (c.hold.organ.hp < hp) windUp(w, 0.08);
    makeNoise(w, c.x, c.y, 1);
  } else back = Math.max(back, 320);
  s.vx += nx * (back + into);
  s.vy += ny * (back + into);
  sidestep(s, nx, ny);
  s.surgeLeft = 0;
  if (into > 60) h.bounced = 0;
  if (!quiet) {
    w.events.push({ type: 'bump', x: c.x, y: c.y, nx, ny, speed: Math.max(0, into) });
    if (total > 300) makeNoise(w, c.x, c.y, 0.3);
  }
}

// ---- Taking up a rail -----------------------------------------------------------------------
/** A rail just left is let alone until the top is clear of it. */
const clear = (h: Hands, g: Rail, gap: number): boolean => !(g.id === h.left && (h.leftFor > 0 || gap < 26));
/** Would this rail be welcome now? Always when you lean along it. Never in the middle of a good bounce, or when you are going through at speed. */
function welcome(h: Hands, vt: number, vr: number, along: number): boolean {
  const v = Math.hypot(vt, vr);
  if (Math.abs(along) > 0.6 && (Math.abs(vt) < 120 || along * vt > 0 || v < FREE.settles)) return true;
  if (h.bounced < FREE.line && v > FREE.proud) return false;
  return v < FREE.settles || (Math.abs(vt) > 0.88 * v && v < 900);
}
/** A rail leans a top in, if the top is already headed for it and would be welcome. */
function lean(w: World, s: Top, h: Hands, dt: number, ux: number, uy: number): void {
  for (const g of w.rails) {
    const dx = s.x - g.x;
    const dy = s.y - g.y;
    const far = g.r + FREE.leanReach;
    if (dx > far || dx < -far || dy > far || dy < -far) continue;
    const a = g.spiral ? angleOf(dx, dy) : 0;
    if (g.spiral && !passes(g, a)) continue;
    const d = Math.hypot(dx, dy) || 1;
    const gap = d - (g.spiral ? railRadiusAt(g, windingAt(g, a, d)) : g.r);
    if (Math.abs(gap) > FREE.leanReach || !clear(h, g, Math.abs(gap))) continue;
    const k = -Math.sign(gap);
    const nx = (dx / d) * k;
    const ny = (dy / d) * k;
    if (s.vx * nx + s.vy * ny < 40 && ux * nx + uy * ny < 0.3) continue;
    const tx = -dy / d;
    const ty = dx / d;
    if (!welcome(h, s.vx * tx + s.vy * ty, s.vx * nx + s.vy * ny, ux * tx + uy * ty)) continue;
    const f = FREE.lean * (1 - Math.abs(gap) / FREE.leanReach) * dt;
    s.vx += nx * f;
    s.vy += ny * f;
    return;
  }
}
function catchRail(w: World, s: Top, h: Hands, x0: number, y0: number): void {
  if (h.left !== undefined && h.leftFor <= 0) {
    const g = w.rails.find((q) => q.id === h.left);
    if (!g) h.left = undefined;
    else {
      const a = windingAt(g, angleOf(s.x - g.x, s.y - g.y), Math.hypot(s.x - g.x, s.y - g.y));
      const q = pointAt(g, a, railRadiusAt(g, a));
      if (Math.hypot(q.x - s.x, q.y - s.y) > 26) h.left = undefined;
    }
  }
  let best: Rail | undefined;
  let least = Infinity;
  for (const g of w.rails) {
    const dx = s.x - g.x;
    const dy = s.y - g.y;
    const reach = g.r + 40;
    if (dx > reach || dx < -reach || dy > reach || dy < -reach) continue;
    const b = g.spiral ? angleOf(dx, dy) : 0;
    if (g.spiral && !passes(g, b)) continue;
    const d = Math.hypot(dx, dy) || 1;
    const r = g.spiral ? railRadiusAt(g, windingAt(g, b, d)) : g.r;
    const gap = d - r;
    const before = Math.hypot(x0 - g.x, y0 - g.y) - r;
    const vr = (s.vx * dx + s.vy * dy) / d;
    const away = vr * Math.sign(gap);
    if (
      (gap * before > 0 || (g.spiral && Math.abs(before) > 40)) &&
      (Math.abs(gap) > FREE.latch || away > 40)
    )
      continue;
    const tx = -dy / d;
    const ty = dx / d;
    const k = h.kx && h.ky ? Math.SQRT1_2 : 1;
    if (
      Math.abs(gap) < least &&
      clear(h, g, Math.abs(gap)) &&
      welcome(h, s.vx * tx + s.vy * ty, vr, (h.kx * tx + h.ky * ty) * k)
    ) {
      best = g;
      least = Math.abs(gap);
    }
  }
  if (!best) return;
  const a = angleOf(s.x - best.x, s.y - best.y);
  const tx = Math.cos(a);
  const ty = Math.sin(a);
  const vt = s.vx * tx + s.vy * ty;
  const vr = s.vx * ty - s.vy * tx;
  const along = h.kx * tx + h.ky * ty;
  // Mostly head on: the arrows choose the way round. Otherwise the top's own path has already chosen.
  const dir = Math.abs(vt) < 90 && Math.abs(along) > 0.25 ? Math.sign(along) : Math.sign(vt) || h.last;
  const v = Math.min(RIDE.max, Math.hypot(vt, vr * FREE.keep));
  const speed = Math.hypot(s.vx, s.vy);
  board(s, h, best, v * dir, clamp(vr, -460, 460), FREE.latchSpring);
  h.glide = 0.6;
  h.last = dir;
  h.was = 0;
  // The arrow that flew you here now keeps you going round. Landing also winds the surge, if you truly flew.
  if (h.kx || h.ky) {
    h.dir = dir;
    h.keyX = h.kx && h.ky ? 0 : h.kx;
    h.keyY = h.kx && h.ky ? 0 : h.ky;
  }
  if (h.air > 0.4) s.surgeCooldown = 0;
  h.left = undefined;
  w.combo = 0;
  w.events.push({ type: 'latch', x: s.x, y: s.y, railId: best.id, speed });
}
