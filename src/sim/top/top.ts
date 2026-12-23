// The player's body: rails, freedom, bouncing, spin.
import type { Vec } from '../../math/index.ts';
import { TAU, angleOf, pointAt, clamp, mod, shortestTurn } from '../../math/index.ts';
import type { Rail, Hold, Intent, HoldImpact, Top, World } from '../../model/index.ts';
import { damageCell, damageOrgan, pullAt, traceHolds } from '../holds/index.ts';
import {
  swingFlipper,
  pushOutOfParts,
  rollOver,
  strikeByTop,
  traceParts,
  addWellPull,
} from '../table/index.ts';

/** The top's radius on the ground. On a rail it is held up on its point and slips past what it would otherwise brush. */
export const TOP_RADIUS = 24;
const RIDING = 14;
/** Every number the hands can feel. Speeds are units a second, rates are per second. */
export const RIDING_TUNING = {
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
export const FLIGHT = {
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
function handsOf(top: Top): Hands {
  let h = hands.get(top);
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
      spring: RIDING_TUNING.hopSpring,
      hop: 0,
      leftFor: 0,
      glide: 0,
      press: 0,
      air: 0,
      crossed: 0,
      gap: Infinity,
      on: top.railId,
      x: top.x,
      y: top.y,
      bounced: 9,
      bump: 0,
      ram: 0,
      ghost: 0,
      crowd: 0,
      sings: top.spin >= SPIN.sing,
      grip: 0,
      over: 0,
      jolt: 0,
      steel: 0,
    };
    hands.set(top, h);
  }
  return h;
}

export function makeTop(rail: Rail, angle: number): Top {
  return {
    ...pointAt(rail, angle, railRadiusAt(rail, angle)),
    vx: 0,
    vy: 0,
    facing: angle + Math.PI,
    mode: 'rail',
    railId: rail.id,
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
export function strikeTop(world: World, amount: number, from: string, kx = 0, ky = 0): boolean {
  const top = world.top;
  if (top.safeFor > 0 || top.spin <= 0 || top.mode === 'down' || isPiercing(top)) return false;
  if (top.worn?.power === 'push') {
    top.worn = undefined;
    top.safeFor = 0.5;
    shoveTop(top, kx * 0.4, ky * 0.4);
    world.events.push({ type: 'blocked', x: top.x, y: top.y }, { type: 'worn-out', power: 'push' });
    return false;
  }
  top.spin = Math.max(0, top.spin - amount);
  if (top.spin < 0.005) top.spin = 0;
  top.safeFor = HURT;
  top.fieldUp = false;
  top.fieldTime = 0;
  world.combo = 0;
  handsOf(top).jolt = 1;
  const hold = holdInReach(world);
  // What you carried spills outward, harmless while you are hurt: a quick catch can have it back.
  top.held.forEach((q, n) => {
    const a =
      (hold ? angleOf(top.x - hold.x, top.y - hold.y) : top.facing + Math.PI) +
      (n - (top.held.length - 1) / 2) * 0.7;
    world.shots.push({
      id: world.nextId++,
      x: top.x + Math.sin(a) * 26,
      y: top.y - Math.cos(a) * 26,
      vx: Math.sin(a) * 110 + top.vx * 0.4,
      vy: -Math.cos(a) * 110 + top.vy * 0.4,
      r: 13,
      power: q.power,
      fromPlayer: false,
      hot: false,
      strength: 1,
      age: 0,
      life: HURT - 0.15,
    });
  });
  top.held = [];
  shoveTop(top, kx, ky);
  makeNoise(world, top.x, top.y, 0.5);
  world.events.push({ type: 'hit', x: top.x, y: top.y, spin: top.spin, from });
  if (top.spin <= 0) topple(world);
  return true;
}
/** Adds spin. Easy to win back when low, hard to hold when high. */
export function addSpin(world: World, amount: number): void {
  const top = world.top;
  if (top.mode === 'down') return;
  top.spin = amount < 0 ? Math.max(0, top.spin + amount) : Math.min(1, top.spin + amount * (1.55 - top.spin));
  if (top.spin <= 0) topple(world);
}
/** Anything loud calls this; the Listener is always listening. A whisper does not cover a shout. */
export function makeNoise(world: World, x: number, y: number, loud: number): void {
  if (loud < world.noise.loud * Math.max(0, 1 - (world.time - world.noise.at) * 2.5)) return;
  world.noise = { x, y, loud, at: world.time };
}
function topple(world: World): void {
  const top = world.top;
  if (top.mode === 'down') return;
  top.spin = 0;
  top.mode = 'down';
  top.railId = undefined;
  top.fieldUp = false;
  top.held = [];
  top.worn = undefined;
  world.combo = 0;
  makeNoise(world, top.x, top.y, 1);
  world.events.push({ type: 'topple', x: top.x, y: top.y });
}
/** Pushes the top without hurting it. Along a rail it swings; across one it bobs. */
export function shoveTop(top: Top, kx: number, ky: number): void {
  if (top.mode === 'rail') {
    const tx = Math.cos(top.angle);
    const ty = Math.sin(top.angle);
    top.orbit += (kx * tx + ky * ty) / 300;
    const h = handsOf(top);
    h.offV = clamp(h.offV + kx * ty - ky * tx, -460, 460);
  } else if (top.mode === 'free') {
    top.vx += kx;
    top.vy += ky;
  }
}
/** Something takes hold of the top for `seconds`. While mode is 'held', whoever holds it moves s.x, s.y. Mashing arrows and Z shortens it: let go when heldFor(w) is 0. */
export function grabTop(world: World, seconds = 1): void {
  const top = world.top;
  if (top.mode === 'down' || top.mode === 'held') return;
  const h = handsOf(top);
  top.mode = 'held';
  top.railId = undefined;
  top.vx = top.vy = top.orbit = 0;
  h.grip = seconds;
  h.over = 0;
}
/** Seconds the hold still has; 0 when it should let go, or nothing is held. */
export const grabTimeLeft = (world: World): number =>
  world.top.mode === 'held' ? Math.max(0, handsOf(world.top).grip) : 0;
/** Lets the top go at a speed. Rails will not take it back at once. */
export function releaseTop(world: World, vx: number, vy: number): void {
  const top = world.top;
  if (top.mode !== 'held') return;
  const h = handsOf(top);
  top.mode = 'free';
  top.vx = vx;
  top.vy = vy;
  h.bounced = 0;
  h.air = 0;
  h.x = top.x;
  h.y = top.y;
  h.dir = h.was = 0;
}
/** Is it high enough to sing? Throws are stronger then. */
export const isSinging = (world: World): boolean => world.top.spin >= SPIN.sing;
/** The Hold a throw will go to: the one whose rail you ride, or in the open the nearest that is awake. */
export function holdInReach(world: World): Hold | undefined {
  const top = world.top;
  if (top.mode === 'rail') {
    const id = world.rails.find((rail) => rail.id === top.railId)?.holdId;
    const hold =
      id === undefined
        ? undefined
        : world.holds.find((otherHold) => otherHold.id === id && otherHold.freedAt === undefined);
    if (hold) return hold;
  }
  let best: Hold | undefined;
  let least = 700;
  for (const hold of world.holds) {
    if (!hold.awake || hold.freedAt !== undefined) continue;
    const d = Math.hypot(hold.x - top.x, hold.y - top.y);
    if (d < least) {
      least = d;
      best = hold;
    }
  }
  return best;
}
/** Out of phase: the bore's dash passes through cells, shots and rails alike. */
export const isPiercing = (top: Top): boolean => top.worn?.power === 'bore' && top.worn.left > 0;
/** The push of a throw, felt through the top. */
export function kickBack(top: Top, angle: number, speed: number): void {
  if (top.mode === 'rail') handsOf(top).offV += speed;
  else if (top.mode === 'free') {
    top.vx -= Math.sin(angle) * speed * 0.3;
    top.vy += Math.cos(angle) * speed * 0.3;
  }
}
/** Throws a free top, or does nothing: for blasts. */
export function launchTop(world: World, vx: number, vy: number): boolean {
  const top = world.top;
  if (top.mode !== 'free') return false;
  top.vx += vx;
  top.vy += vy;
  limit(top);
  handsOf(top).bounced = 0;
  return true;
}
/** Which way the arrows lean now, or nothing. */
export const leanDirection = (top: Top): Vec | undefined => {
  const h = handsOf(top);
  return h.kx || h.ky ? { x: h.kx, y: h.ky } : undefined;
};
const limit = (top: Top): void => {
  const v = Math.hypot(top.vx, top.vy);
  if (v > FLIGHT.hard) {
    top.vx *= FLIGHT.hard / v;
    top.vy *= FLIGHT.hard / v;
  }
};

// ---- The shape of a rail --------------------------------------------------------------------
/** The rail's radius at an angle. On a spiral the angle keeps counting past a turn, from spiral.from to spiralEnd(g). A spiral whose inner is its r, with no Hold, is an open arc. */
export const railRadiusAt = (rail: Rail, angle: number): number =>
  rail.spiral
    ? rail.r +
      (rail.spiral.inner - rail.r) * clamp((angle - rail.spiral.from) / (rail.spiral.turns * TAU), 0, 1)
    : rail.r;
export const spiralEnd = (rail: Rail): number =>
  rail.spiral ? rail.spiral.from + rail.spiral.turns * TAU : Infinity;
/** The angle to use for a point d from the middle, at bearing a: on a spiral, the winding that lies closest. */
export function windingAt(rail: Rail, a: number, d: number): number {
  if (!rail.spiral) return a;
  const { from } = rail.spiral;
  const end = spiralEnd(rail);
  let q = from + mod(a - from, TAU);
  if (q > end) return q - end < from + TAU - q ? end : from; // past the end of an open arc: whichever end is nearer
  let best = q;
  let least = Infinity;
  for (; q <= end + 1e-9; q += TAU) {
    const gap = Math.abs(railRadiusAt(rail, q) - d);
    if (gap < least) {
      least = gap;
      best = q;
    }
  }
  return best;
}
/** Does the rail pass this bearing at all? */
const passes = (rail: Rail, a: number): boolean =>
  !rail.spiral || rail.spiral.from + mod(a - rail.spiral.from, TAU) <= spiralEnd(rail);
/** Units of radius for each radian of angle. */
const slope = (rail: Rail): number =>
  rail.spiral ? (rail.spiral.inner - rail.r) / (rail.spiral.turns * TAU) : 0;

// ---- Each tick ------------------------------------------------------------------------------
export function updateTop(world: World, dt: number, intent: Intent): void {
  const top = world.top;
  const h = handsOf(top);
  top.safeFor = Math.max(0, top.safeFor - dt);
  top.surgeLeft = Math.max(0, top.surgeLeft - dt);
  top.surgeCooldown = Math.max(0, top.surgeCooldown - dt);
  top.recoil = Math.max(0, top.recoil - dt * 6);
  h.press = intent.surge ? SURGE.buffer : Math.max(0, h.press - dt);
  h.crossed = Math.max(0, h.crossed - dt);
  h.leftFor = Math.max(0, h.leftFor - dt);
  h.glide = Math.max(0, h.glide - dt);
  h.bounced += dt;
  h.bump = Math.max(0, h.bump - dt);
  h.ram = Math.max(0, h.ram - dt);
  h.ghost = Math.max(0, h.ghost - dt);
  h.steel = Math.max(0, h.steel - dt);
  h.jolt *= Math.exp(-dt * 3);
  turning(world, top, h, dt);
  // Placed by someone else (a reset, a story beat): forget the springs, never fling the top.
  if (h.on !== top.railId || Math.hypot(top.x - h.x, top.y - h.y) > 1) {
    h.off = h.offV = h.hop = h.dir = h.was = 0;
    h.want = undefined;
    h.gap = Infinity;
    h.on = top.railId;
  }
  let rail = top.mode === 'rail' ? world.rails.find((otherRail) => otherRail.id === top.railId) : undefined;
  if (!rail && top.mode === 'rail') {
    top.mode = 'free';
    top.railId = undefined;
  }
  const pressed = readArrows(h, intent);
  if (top.mode === 'down') {
    const k = Math.exp(-dt * 3);
    top.vx *= k;
    top.vy *= k;
    top.orbit = 0;
    if (
      !traceParts(world, top.x, top.y, top.x + top.vx * dt, top.y + top.vy * dt, TOP_RADIUS) &&
      !traceHolds(world, top.x, top.y, top.x + top.vx * dt, top.y + top.vy * dt, TOP_RADIUS)
    ) {
      top.x += top.vx * dt;
      top.y += top.vy * dt;
    }
  } else if (top.mode === 'held') struggle(world, top, h, dt, pressed.length + Number(intent.surge));
  else {
    if (h.press > 0 && swingFlipper(world)) h.press = 0;
    else if (intent.surge && top.surgeCooldown > SURGE.buffer) world.events.push({ type: 'no-surge' });
    if (rail) {
      for (const p of pressed) if (top.mode === 'rail') decide(world, top, h, rail, p);
      h.dirFor += dt;
      h.hop = Math.max(0, h.hop - dt);
      if (h.want && top.mode === 'rail') {
        h.want.left -= dt;
        if (h.want.left <= 0) h.want = undefined;
        else if (h.hop <= 0) {
          const q = h.want;
          h.want = undefined;
          changeLane(world, top, h, rail, q.out, q);
        }
      }
      rail = top.mode === 'rail' ? world.rails.find((otherRail) => otherRail.id === top.railId) : undefined; // it may have hopped, crossed or let go
    }
    if (rail) ride(world, top, h, rail, dt, intent);
    else fly(world, top, h, dt, intent);
  }
  if (h.kx || h.ky) h.loose = 0;
  else {
    if (h.dir) h.was = h.dir;
    h.dir = 0;
    h.loose += dt;
  }
  h.on = top.railId;
  h.x = top.x;
  h.y = top.y;
}
/** Spin: it eases down to a safe low hum, sings when high, wobbles when low or struck. */
function turning(world: World, top: Top, h: Hands, dt: number): void {
  top.totalTurn += dt * (0.4 + top.spin * 7.6);
  if (top.mode !== 'down' && world.phase === 'play' && top.spin > SPIN.rest)
    top.spin = Math.max(SPIN.rest, top.spin - SPIN.drain * ((top.spin - SPIN.rest) / (1 - SPIN.rest)) * dt);
  if (!h.sings && top.spin >= SPIN.sing) {
    h.sings = true;
    world.events.push({ type: 'singing' });
  } else if (h.sings && top.spin < SPIN.hush) h.sings = false;
  const low = clamp((0.45 - top.spin) / 0.45, 0, 1);
  top.wobble +=
    (clamp(top.mode === 'down' ? 1 : low ** 1.4 * 0.85 + h.jolt * 0.5, 0, 1) - top.wobble) *
    Math.min(1, dt * 6);
}
function struggle(world: World, top: Top, h: Hands, dt: number, mashes: number): void {
  h.grip -= dt + mashes * 0.11;
  h.air = 0;
  if (h.grip > 0) {
    h.over = 0;
    return;
  }
  // Whoever holds it should have let go by now.
  if ((h.over += dt) > 0.6) {
    const hold = holdInReach(world);
    const a = hold ? angleOf(top.x - hold.x, top.y - hold.y) : top.facing;
    releaseTop(world, Math.sin(a) * 420, -Math.cos(a) * 420);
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
function readArrows(h: Hands, intent: Intent): Press[] {
  const x = latch(intent.x, h.kx);
  const y = latch(intent.y, h.ky);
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
  const size = Math.hypot(intent.x, intent.y);
  const keys = !intent.x || !intent.y || Math.abs(Math.abs(intent.x) - Math.abs(intent.y)) < 1e-6;
  const chord = !h.kx && !h.ky && x !== 0 && y !== 0;
  h.kx = x;
  h.ky = y;
  return out.some((p) => p.back === undefined) && (!keys || chord)
    ? [{ x: intent.x / size, y: intent.y / size, whole: true }]
    : out;
}
function swing(h: Hands, dir: number, p: Vec): void {
  if (dir !== h.dir) h.dirFor = 0;
  h.dir = h.last = dir;
  h.keyX = p.x;
  h.keyY = p.y;
}
function decide(world: World, top: Top, h: Hands, rail: Rail, p: Press): void {
  if (p.back !== undefined) {
    if (p.back) swing(h, p.back, p);
    return;
  }
  const ox = Math.sin(top.angle);
  const oy = -Math.cos(top.angle);
  const both = h.kx !== 0 && h.ky !== 0;
  const young = h.dirFor < 0.09;
  // On the diagonals only two arrows together point straight in or out, so a pair is read first.
  if (both && !p.whole) {
    const c = (h.kx * ox + h.ky * oy) * Math.SQRT1_2;
    if (Math.abs(c) > Math.cos(RIDING_TUNING.pair)) {
      if (young) h.dir = h.was = 0;
      changeLane(world, top, h, rail, c > 0, { x: h.kx * Math.SQRT1_2, y: h.ky * Math.SQRT1_2 });
      return;
    }
  }
  const rad = p.x * ox + p.y * oy;
  const along = -p.x * oy + p.y * ox;
  const out = rad > 0;
  const alive = h.dir || (h.loose < 0.22 ? h.was : 0);
  const away =
    rail.spiral !== undefined || (out && !beside(world, top, rail, 1) && !touching(world, top, rail, p, 40));
  // Rolling a finger on to the next arrow a little early is still "keep going", not "dive in".
  const cone = away
    ? RIDING_TUNING.letGo
    : h.dir && both && along * h.dir > 0
      ? RIDING_TUNING.pair
      : RIDING_TUNING.lane;
  if (Math.abs(rad) > Math.cos(cone)) {
    if (p.whole && young) h.dir = h.was = 0;
    if (out || rail.spiral || beside(world, top, rail, -1)) {
      changeLane(world, top, h, rail, out, p);
      return;
    }
    if (h.dir || (rail.holdId !== undefined && Math.abs(along) < 0.2)) return; // the innermost rail: there is nothing further in
  }
  // The arrow opposite the one that began this swing always turns it back, wherever the top has got to.
  if (alive && p.x * h.keyX + p.y * h.keyY < -0.9) swing(h, -alive, p);
  else swing(h, Math.abs(along) < 0.05 ? h.last : Math.sign(along), p);
}

// ---- Between rails --------------------------------------------------------------------------
/** The next rail of the same Hold, in or out. From a spiral, only at its outermost turn. */
const beside = (world: World, top: Top, rail: Rail, step: number): Rail | undefined =>
  rail.holdId === undefined || (rail.spiral && (step < 0 || top.angle - rail.spiral.from > TAU))
    ? undefined
    : world.rails.find(
        (otherRail) => otherRail.holdId === rail.holdId && otherRail.lane === rail.lane + step,
      );
/** Another ring of rail that runs alongside this one here, in the direction `p` pushes. */
function touching(
  world: World,
  top: Top,
  rail: Rail,
  p: Vec,
  reach: number,
  least = 0.5,
): { g: Rail; gap: number } | undefined {
  if (rail.spiral) return undefined;
  for (const otherRail of world.rails) {
    if (
      otherRail === rail ||
      otherRail.spiral ||
      (rail.holdId !== undefined && otherRail.holdId === rail.holdId)
    )
      continue;
    const dx = otherRail.x - top.x;
    const dy = otherRail.y - top.y;
    const d = Math.hypot(dx, dy) || 1;
    const gap = Math.abs(d - otherRail.r);
    if (gap > reach || (dx * p.x + dy * p.y) / d < least) continue;
    if (Math.abs((dx * Math.sin(top.angle) - dy * Math.cos(top.angle)) / d) > 0.8)
      return { g: otherRail, gap };
  }
  return undefined;
}
function changeLane(world: World, top: Top, h: Hands, rail: Rail, out: boolean, p: Vec): void {
  if (h.hop > 0) {
    h.want = { out, x: p.x, y: p.y, left: RIDING_TUNING.buffer };
    return;
  }
  const near = out ? touching(world, top, rail, p, 40) : undefined;
  if (near) {
    cross(world, top, h, rail, near.g);
    return;
  }
  const otherRail = beside(world, top, rail, out ? 1 : -1);
  if (otherRail) {
    const r = railRadiusAt(rail, top.angle);
    const v = top.orbit * r;
    const a = windingAt(otherRail, top.angle, r);
    const r1 = railRadiusAt(otherRail, a);
    if (Math.abs(r1 - r) < 170) {
      h.off += r - r1;
      h.offV = 0;
      h.spring = RIDING_TUNING.hopSpring;
      h.hop = RIDING_TUNING.hop;
      top.railId = otherRail.id;
      top.angle = otherRail.spiral ? a : mod(a, TAU);
      top.orbit = v / r1;
      world.events.push({ type: 'lane-change', x: top.x, y: top.y, out });
      return;
    }
  }
  if (out || rail.spiral) castOff(world, top, h, rail, out ? 1 : -1);
}
/** The slingshot: all of the swing, a little more, and a shove outward (or, off a spiral, inward). side 0 runs off an end. */
function castOff(world: World, top: Top, h: Hands, rail: Rail, side: number): void {
  const v = top.orbit * railRadiusAt(rail, top.angle) * (side ? RIDING_TUNING.sling : 1);
  const ox = Math.sin(top.angle);
  const oy = -Math.cos(top.angle);
  const k = RIDING_TUNING.kick * side;
  top.vx = -oy * v + ox * k;
  top.vy = ox * v + oy * k;
  leave(top, h, rail);
  world.events.push({ type: 'let-go', x: top.x, y: top.y, speed: Math.hypot(top.vx, top.vy) });
}
/** Off the rail and into the open, whatever the reason. */
function leave(top: Top, h: Hands, rail: Rail): void {
  top.mode = 'free';
  top.railId = undefined;
  top.orbit = 0;
  top.angle = mod(top.angle, TAU);
  h.left = rail.id;
  h.leftFor = FLIGHT.ignore;
  h.air = 0;
  h.dir = h.was = 0;
  h.want = undefined;
}
/** Take up a rail at the top's own distance from it; the spring draws the top in. */
function board(top: Top, h: Hands, rail: Rail, v: number, radial: number, spring: number): void {
  const dx = top.x - rail.x;
  const dy = top.y - rail.y;
  const d = Math.hypot(dx, dy);
  top.mode = 'rail';
  top.railId = rail.id;
  top.angle = windingAt(rail, angleOf(dx, dy), d);
  const r = railRadiusAt(rail, top.angle);
  top.orbit = v / r;
  h.off = d - r;
  h.offV = radial;
  h.spring = spring;
  h.hop = 0;
  h.gap = Infinity;
}
function cross(world: World, top: Top, h: Hands, from: Rail, rail: Rail): void {
  const v = top.orbit * from.r;
  const vx = Math.cos(top.angle) * v;
  const vy = Math.sin(top.angle) * v;
  const held = h.dir;
  const old = top.angle;
  board(top, h, rail, 0, 0, 22);
  const now = vx * Math.cos(top.angle) + vy * Math.sin(top.angle);
  top.orbit = (Math.sign(now) * Math.abs(v)) / rail.r;
  h.crossed = 0.35;
  const flips = Math.sign(Math.cos(top.angle - old));
  h.dir = held * flips;
  if (h.dir) h.last = h.dir;
  h.was *= flips;
  h.underDirX *= flips;
  h.underDirY *= flips;
  world.events.push({ type: 'lane-change', x: top.x, y: top.y, out: true });
}

// ---- On a rail ------------------------------------------------------------------------------
const drawn: Vec = { x: 0, y: 0 };
/** Every pull there is, at a point. */
function pullsAt(world: World, x: number, y: number): Vec {
  drawn.x = drawn.y = 0;
  addWellPull(world, x, y, drawn);
  const p = pullAt(world, { x, y });
  drawn.x += p.x;
  drawn.y += p.y;
  return drawn;
}
function ride(world: World, top: Top, h: Hands, rail: Rail, dt: number, intent: Intent): void {
  const r0 = railRadiusAt(rail, top.angle);
  const x0 = top.x;
  const y0 = top.y;
  const drag = top.fieldUp ? FIELD_DRAG : 1;
  const cruise = Math.min(RIDING_TUNING.cruise, RIDING_TUNING.turn * r0) * drag;
  let v = top.orbit * r0;
  if (h.press > 0 && top.surgeCooldown <= 0) {
    const dir = h.dir || (Math.abs(v) > 40 ? Math.sign(v) : h.last);
    if (v * dir < 0) v = 0;
    v = dir * Math.min(SURGE.cap, Math.abs(v) + SURGE.impulse);
    h.glide = Math.max(h.glide, 0.4);
    surged(world, top, h, angleOf(Math.cos(top.angle) * dir, Math.sin(top.angle) * dir));
  }
  if (h.dir) {
    const along = v * h.dir;
    const rate =
      along < 0
        ? RIDING_TUNING.reverse
        : along < cruise
          ? RIDING_TUNING.gather
          : top.surgeLeft > 0
            ? 0.4
            : RIDING_TUNING.bleed;
    v += (h.dir * cruise - v) * (1 - Math.exp(-rate * dt));
    if (along < 0 && v * h.dir > 0) v = 0;
  }
  // An open arc is a ramp: it carries you through whether you push or not.
  else
    v *= Math.exp(
      -dt / (rail.spiral && rail.holdId === undefined ? 4 : h.glide > 0 ? 0.6 : RIDING_TUNING.coast),
    );
  if (Math.abs(v) > 30) {
    const p = pullsAt(world, top.x, top.y);
    v += (p.x * Math.cos(top.angle) + p.y * Math.sin(top.angle)) * RIDING_TUNING.pull * dt;
  }
  if (isPiercing(top)) v = Math.sign(v || h.last) * Math.max(Math.abs(v), 900);
  else v = clamp(v, -RIDING_TUNING.max - 40, RIDING_TUNING.max + 40);
  // Exact critically damped spring: the same hop at any tick length.
  const k = h.spring;
  const c = h.offV + k * h.off;
  const e = Math.exp(-k * dt);
  const off = (h.off + c * dt) * e;
  h.offV = (c - k * (h.off + c * dt)) * e;
  h.off = off;
  let a = top.angle + (v / Math.max(20, r0 + h.off)) * dt;
  if (!rail.spiral) a = mod(a, TAU);
  else {
    // Riding off an end lets go along the tangent; the inner end of a Hold's spiral is a safe place to stand instead.
    const end = spiralEnd(rail);
    const inner = a > end && v > 0;
    if (inner && rail.holdId !== undefined) {
      a = end;
      v = 0;
    } else if (inner || (a < rail.spiral.from && v < 0)) {
      top.angle = inner ? end : rail.spiral.from;
      top.orbit = v / r0;
      castOff(world, top, h, rail, 0);
      return;
    }
  }
  const r1 = railRadiusAt(rail, a);
  top.angle = a;
  top.orbit = v / r1;
  const p = pointAt(rail, a, r1 + h.off);
  const tx = Math.cos(a);
  const ty = Math.sin(a);
  const vr = h.offV + slope(rail) * top.orbit;
  top.x = p.x;
  top.y = p.y;
  top.vx = tx * v + ty * vr;
  top.vy = ty * v - tx * vr;
  if (!isPiercing(top) && blocked(world, top, h, rail, x0, y0)) return;
  rollOver(world, x0, y0, top.x, top.y);
  // Riding on through where two rails touch: an arrow that points at the other one carries you over.
  if (!h.crossed && h.hop <= 0 && (intent.x || intent.y) && Math.abs(v) > 60) {
    const len = Math.hypot(intent.x, intent.y);
    const n = touching(world, top, rail, { x: intent.x / len, y: intent.y / len }, RIDING_TUNING.touch, 0.62);
    if (n && (n.gap < 3 || n.gap > h.gap)) {
      cross(world, top, h, rail, n.g);
      return;
    }
    h.gap = n ? n.gap : Infinity;
  } else h.gap = Infinity;
  const foe = holdInReach(world);
  if (foe && (foe.id === rail.holdId || top.held.length))
    turnFace(top, angleOf(foe.x - top.x, foe.y - top.y), 26, dt);
  else turnFace(top, top.angle + (Math.PI / 2) * (Math.abs(v) > 12 ? Math.sign(v) : h.last), 20, dt);
}
/** Something solid stands across the rail, or has swung on to it. End on, you spring back along the rail; from the side, you are knocked off it. */
function blocked(world: World, top: Top, h: Hands, rail: Rail, x0: number, y0: number): boolean {
  const tx = Math.cos(top.angle);
  const ty = Math.sin(top.angle);
  const part = traceParts(world, x0, y0, top.x, top.y, RIDING);
  const cell = h.ghost > 0 ? undefined : traceHolds(world, x0, y0, top.x, top.y, RIDING);
  if (part?.part && (!cell || part.t <= cell.t)) {
    const { nx, ny, x, y, t } = part;
    const p = part.part;
    top.x = x0 + (top.x - x0) * t + nx * 0.05;
    top.y = y0 + (top.y - y0) * t + ny * 0.05;
    const into = strikeByTop(world, p, nx, ny, x, y);
    const along = nx * tx + ny * ty;
    if (
      p.kind !== 'bumper' &&
      p.kind !== 'sling' &&
      !(p.kind === 'flipper' && Math.hypot(top.vx, top.vy) > 500) &&
      Math.abs(along) > 0.55
    ) {
      rebound(top, h, rail, along, into);
      return true;
    }
  } else if (cell) {
    top.x = x0 + cell.nx * 0.6;
    top.y = y0 + cell.ny * 0.6;
    meet(world, top, h, cell);
    const along = cell.nx * tx + cell.ny * ty;
    if (Math.abs(along) > 0.55) {
      rebound(top, h, rail, along, 0);
      return true;
    }
  } else if (!lifted(world, top)) return false;
  leave(top, h, rail);
  h.bounced = 0;
  world.events.push({ type: 'let-go', x: top.x, y: top.y, speed: Math.hypot(top.vx, top.vy) });
  return true;
}
function rebound(top: Top, h: Hands, rail: Rail, along: number, into: number): void {
  const v = Math.sign(along) * Math.max(190, into * 0.6);
  board(top, h, rail, v, 0, RIDING_TUNING.hopSpring);
  h.glide = 0.5;
  h.dir = h.was = 0;
  h.last = Math.sign(v);
}
/** A flipper coming round under a rail lifts you off it. */
function lifted(world: World, top: Top): boolean {
  let hit = false;
  pushOutOfParts(
    world,
    top,
    RIDING,
    (part, nx, ny) => {
      if (part.kind === 'flipper') {
        strikeByTop(world, part, nx, ny, top.x - nx * RIDING, top.y - ny * RIDING);
        hit = true;
      }
    },
    'flipper',
  );
  return hit;
}
const turnFace = (top: Top, to: number, rate: number, dt: number): void => {
  top.facing = mod(top.facing + shortestTurn(top.facing, to) * (1 - Math.exp(-rate * dt)), TAU);
};
function surged(world: World, top: Top, h: Hands, angle: number): void {
  h.press = 0;
  top.surgeLeft = SURGE.time;
  top.surgeCooldown = SURGE.wait;
  makeNoise(world, top.x, top.y, 0.7);
  world.events.push({ type: 'surge', x: top.x, y: top.y, angle });
}

// ---- In the open ----------------------------------------------------------------------------
function fly(world: World, top: Top, h: Hands, dt: number, intent: Intent): void {
  h.air += dt;
  const len = Math.hypot(intent.x, intent.y);
  const on = len > 0.15;
  const ux = on ? intent.x / len : 0;
  const uy = on ? intent.y / len : 0;
  const drag = top.fieldUp ? FIELD_DRAG : 1;
  const pierce = isPiercing(top);
  if (h.press > 0 && top.surgeCooldown <= 0) {
    const v = Math.hypot(top.vx, top.vy);
    const bx = on ? ux : v > 60 ? top.vx / v : Math.sin(top.facing);
    const by = on ? uy : v > 60 ? top.vy / v : -Math.cos(top.facing);
    const along = top.vx * bx + top.vy * by;
    // A surge is a decision: whatever was carrying you the other way is spent, and most of the sideways drift.
    const sx = (top.vx - bx * along) * 0.6;
    const sy = (top.vy - by * along) * 0.6;
    const to = Math.max(
      along,
      Math.min(SURGE.cap, Math.max(0, along) + SURGE.impulse + (along < 200 ? 110 : 0)),
    );
    top.vx = sx + bx * to;
    top.vy = sy + by * to;
    surged(world, top, h, angleOf(bx, by));
  }
  let v = Math.hypot(top.vx, top.vy);
  const before = v;
  if (on && !pierce) {
    const soft = h.bounced < FLIGHT.loose ? FLIGHT.looseness : 1;
    const along = v > 1 ? (top.vx * ux + top.vy * uy) / v : 1;
    const push = FLIGHT.thrust * soft * drag * Math.min(1, len) * (along < 0 ? FLIGHT.brake : 1) * dt;
    if (v > 60 && along > -0.2 && soft === 1) {
      const a = angleOf(top.vx, top.vy);
      const b = a + clamp(shortestTurn(a, angleOf(ux, uy)), -FLIGHT.grip * dt, FLIGHT.grip * dt);
      top.vx = Math.sin(b) * v;
      top.vy = -Math.cos(b) * v;
    }
    top.vx += ux * push;
    top.vy += uy * push;
  }
  v = Math.hypot(top.vx, top.vy);
  const cap = pierce ? 940 : (FLIGHT.cap + ((SURGE.cap - FLIGHT.cap) * top.surgeLeft) / SURGE.time) * drag;
  // Thrust never lifts the top past its cap, but speed won some other way is only lost gently.
  let to = Math.min(v, Math.max(cap, before)) * (h.steel > 0 ? 1 : Math.exp(-FLIGHT.drag * dt));
  if (to > cap && h.steel <= 0) to = cap + (to - cap) * Math.exp(-FLIGHT.bleed * dt);
  if (v > 0) {
    top.vx *= to / v;
    top.vy *= to / v;
  }
  if (!pierce) {
    lean(world, top, h, dt, ux, uy);
    const p = pullsAt(world, top.x, top.y);
    top.vx += p.x * dt;
    top.vy += p.y * dt;
    limit(top);
  }
  const x0 = top.x;
  const y0 = top.y;
  top.orbit = 0;
  if (pierce) {
    // A dash goes through everything but the skin of a closed land.
    const g = traceParts(world, x0, y0, x0 + top.vx * dt, y0 + top.vy * dt, TOP_RADIUS, 'gate');
    const t = g ? g.t : 1;
    top.x += top.vx * dt * t;
    top.y += top.vy * dt * t;
    if (g?.part) {
      top.x += g.nx * 0.02;
      top.y += g.ny * 0.02;
      strikeByTop(world, g.part, g.nx, g.ny, g.x, g.y);
      h.bounced = 0;
    }
    rollOver(world, x0, y0, top.x, top.y);
  } else {
    travel(world, top, h, dt);
    if (top.mode === 'free') catchRail(world, top, h, x0, y0);
  }
  if (top.mode !== 'free') return;
  const hold = !on && top.held.length ? holdInReach(world) : undefined;
  if (hold) turnFace(top, angleOf(hold.x - top.x, hold.y - top.y), 12, dt);
  else if (on) turnFace(top, angleOf(ux, uy), 13, dt);
  else if (to > 30) turnFace(top, angleOf(top.vx, top.vy), 7, dt);
}
/** Moves through one tick, bouncing as often as it must. It never ends inside anything. */
function travel(world: World, top: Top, h: Hands, dt: number): void {
  let left = dt;
  let knocks = 0;
  if (h.ghost <= 0 && unbury(world, top, h)) knocks++;
  for (let n = 0; n < 12 && left > 1e-7; n++) {
    const xa = top.x;
    const ya = top.y;
    const xb = xa + top.vx * left;
    const yb = ya + top.vy * left;
    const part = traceParts(world, xa, ya, xb, yb, TOP_RADIUS);
    const cell = h.ghost > 0 ? undefined : traceHolds(world, xa, ya, xb, yb, TOP_RADIUS);
    const t = Math.min(part ? part.t : 2, cell ? cell.t : 2);
    if (t > 1) {
      top.x = xb;
      top.y = yb;
      rollOver(world, xa, ya, xb, yb);
      break;
    }
    const first = part?.part && part.t <= t ? part.part : undefined;
    const nx = first ? part!.nx : cell!.nx;
    const ny = first ? part!.ny : cell!.ny;
    const x = first ? part!.x : cell!.x;
    const y = first ? part!.y : cell!.y;
    top.x = xa + (xb - xa) * t;
    top.y = ya + (yb - ya) * t;
    left *= 1 - t;
    knocks++;
    rollOver(world, xa, ya, top.x, top.y);
    if (top.mode !== 'free') return;
    top.x += nx * 0.02;
    top.y += ny * 0.02;
    if (first) {
      const into = strikeByTop(world, first, nx, ny, x, y);
      if (first.kind !== 'wall') {
        sidestep(top, nx, ny);
        if (into > 40 || first.kind === 'bumper') h.bounced = 0;
      } else {
        h.steel = 0.06;
        if (into > 250) h.bounced = 0;
      }
    } else meet(world, top, h, cell!);
    limit(top);
  }
  if (
    pushOutOfParts(world, top, TOP_RADIUS, (part, nx, ny) => {
      if (top.vx * nx + top.vy * ny < 0 || part.kind === 'flipper') {
        strikeByTop(world, part, nx, ny, top.x - nx * TOP_RADIUS, top.y - ny * TOP_RADIUS);
        if (part.kind !== 'wall') h.bounced = 0;
      }
    })
  )
    knocks++;
  limit(top);
  // Hemmed in by things that moved: slip out between them rather than rattle for ever.
  h.crowd = Math.max(0, h.crowd + (knocks > 0 ? knocks * dt * 2 : -dt * 1.5));
  if (h.crowd < 0.9) return;
  const hold = hemming(world, top);
  h.crowd = 0;
  if (!hold) return;
  h.ghost = 0.45;
  const a = angleOf(top.x - hold.x, top.y - hold.y);
  const k = Math.max(480, Math.hypot(top.vx, top.vy));
  top.vx = Math.sin(a) * k;
  top.vy = -Math.cos(a) * k;
  h.bounced = 0;
}
/** The Hold whose cells are close enough to be hemming the top in. */
const hemming = (world: World, top: Top): Hold | undefined =>
  world.holds.find((hold) => hold.freedAt === undefined && Math.hypot(hold.x - top.x, hold.y - top.y) < 330);
/** A cell has turned, or grown, into the top: ease it out along the face that touches it. */
function unbury(world: World, top: Top, h: Hands): boolean {
  let was = false;
  if (!hemming(world, top)) return false;
  for (let n = 0; n < 6; n++) {
    // Probe in the four directions: a trace that is stopped at once is a cell that overlaps us.
    let ix = 0;
    let iy = 0;
    for (let q = 0; q < 4; q++) {
      const impact = traceHolds(
        world,
        top.x,
        top.y,
        top.x + (q === 0 ? 0.01 : q === 1 ? -0.01 : 0),
        top.y + (q === 2 ? 0.01 : q === 3 ? -0.01 : 0),
        TOP_RADIUS - 0.3,
      );
      if (impact && impact.t <= 0) {
        ix += impact.nx;
        iy += impact.ny;
      }
    }
    const l = Math.hypot(ix, iy);
    if (l < 1e-6) break;
    const nx = ix / l;
    const ny = iy / l;
    top.x += nx * 1.2;
    top.y += ny * 1.2;
    was = true;
    const into = -(top.vx * nx + top.vy * ny);
    if (into > -120) {
      top.vx += nx * (into + 120);
      top.vy += ny * (into + 120);
      h.bounced = Math.min(h.bounced, 0.1);
    }
  }
  return was;
}
/** The top is turning, so it always walks a little to the same side off whatever it touches (up from a floor, to the right): more when it spins fast. */
function sidestep(top: Top, nx: number, ny: number): void {
  const v = Math.hypot(top.vx, top.vy);
  const k = Math.min(110, v * FLIGHT.kick) * (0.25 + 0.75 * top.spin);
  top.vx += -ny * k;
  top.vy += nx * k;
}
/** The top has met a Hold. Soft things bounce it; a hard enough run cracks a cell, or hurts an organ that is open. */
function meet(world: World, top: Top, h: Hands, impact: HoldImpact): void {
  const { nx, ny } = impact;
  const into = -(top.vx * nx + top.vy * ny);
  if (into < -1) return;
  const total = Math.hypot(top.vx, top.vy);
  let back = Math.max(FLIGHT.bounce, into * FLIGHT.restitution);
  const quiet = h.bump > 0;
  h.bump = 0.09;
  if (impact.kind === 'cell') {
    if (into > FLIGHT.ram && h.ram <= 0) {
      h.ram = 0.3;
      back = Math.max(back, 520);
      damageCell(world, impact.hold, impact.cell, 1);
      addSpin(world, 0.02);
      makeNoise(world, impact.x, impact.y, 0.8);
    }
  } else if (
    (impact.hold.organ.open > 0.35 || impact.hold.organ.stunLeft > 0) &&
    into > FLIGHT.ramOrgan &&
    h.ram <= 0
  ) {
    h.ram = 0.9;
    back = 760;
    const hp = impact.hold.organ.hp;
    damageOrgan(world, impact.hold, 1, impact.x, impact.y);
    if (impact.hold.organ.hp < hp) addSpin(world, 0.08);
    makeNoise(world, impact.x, impact.y, 1);
  } else back = Math.max(back, 320);
  top.vx += nx * (back + into);
  top.vy += ny * (back + into);
  sidestep(top, nx, ny);
  top.surgeLeft = 0;
  if (into > 60) h.bounced = 0;
  if (!quiet) {
    world.events.push({ type: 'bump', x: impact.x, y: impact.y, nx, ny, speed: Math.max(0, into) });
    if (total > 300) makeNoise(world, impact.x, impact.y, 0.3);
  }
}

// ---- Taking up a rail -----------------------------------------------------------------------
/** A rail just left is let alone until the top is clear of it. */
const clear = (h: Hands, rail: Rail, gap: number): boolean =>
  !(rail.id === h.left && (h.leftFor > 0 || gap < 26));
/** Would this rail be welcome now? Always when you lean along it. Never in the middle of a good bounce, or when you are going through at speed. */
function welcome(h: Hands, vt: number, vr: number, along: number): boolean {
  const v = Math.hypot(vt, vr);
  if (Math.abs(along) > 0.6 && (Math.abs(vt) < 120 || along * vt > 0 || v < FLIGHT.settles)) return true;
  if (h.bounced < FLIGHT.line && v > FLIGHT.proud) return false;
  return v < FLIGHT.settles || (Math.abs(vt) > 0.88 * v && v < 900);
}
/** A rail leans a top in, if the top is already headed for it and would be welcome. */
function lean(world: World, top: Top, h: Hands, dt: number, ux: number, uy: number): void {
  for (const rail of world.rails) {
    const dx = top.x - rail.x;
    const dy = top.y - rail.y;
    const far = rail.r + FLIGHT.leanReach;
    if (dx > far || dx < -far || dy > far || dy < -far) continue;
    const a = rail.spiral ? angleOf(dx, dy) : 0;
    if (rail.spiral && !passes(rail, a)) continue;
    const d = Math.hypot(dx, dy) || 1;
    const gap = d - (rail.spiral ? railRadiusAt(rail, windingAt(rail, a, d)) : rail.r);
    if (Math.abs(gap) > FLIGHT.leanReach || !clear(h, rail, Math.abs(gap))) continue;
    const k = -Math.sign(gap);
    const nx = (dx / d) * k;
    const ny = (dy / d) * k;
    if (top.vx * nx + top.vy * ny < 40 && ux * nx + uy * ny < 0.3) continue;
    const tx = -dy / d;
    const ty = dx / d;
    if (!welcome(h, top.vx * tx + top.vy * ty, top.vx * nx + top.vy * ny, ux * tx + uy * ty)) continue;
    const f = FLIGHT.lean * (1 - Math.abs(gap) / FLIGHT.leanReach) * dt;
    top.vx += nx * f;
    top.vy += ny * f;
    return;
  }
}
function catchRail(world: World, top: Top, h: Hands, x0: number, y0: number): void {
  if (h.left !== undefined && h.leftFor <= 0) {
    const rail = world.rails.find((otherRail) => otherRail.id === h.left);
    if (!rail) h.left = undefined;
    else {
      const a = windingAt(
        rail,
        angleOf(top.x - rail.x, top.y - rail.y),
        Math.hypot(top.x - rail.x, top.y - rail.y),
      );
      const q = pointAt(rail, a, railRadiusAt(rail, a));
      if (Math.hypot(q.x - top.x, q.y - top.y) > 26) h.left = undefined;
    }
  }
  let best: Rail | undefined;
  let least = Infinity;
  for (const rail of world.rails) {
    const dx = top.x - rail.x;
    const dy = top.y - rail.y;
    const reach = rail.r + 40;
    if (dx > reach || dx < -reach || dy > reach || dy < -reach) continue;
    const b = rail.spiral ? angleOf(dx, dy) : 0;
    if (rail.spiral && !passes(rail, b)) continue;
    const d = Math.hypot(dx, dy) || 1;
    const r = rail.spiral ? railRadiusAt(rail, windingAt(rail, b, d)) : rail.r;
    const gap = d - r;
    const before = Math.hypot(x0 - rail.x, y0 - rail.y) - r;
    const vr = (top.vx * dx + top.vy * dy) / d;
    const away = vr * Math.sign(gap);
    if (
      (gap * before > 0 || (rail.spiral && Math.abs(before) > 40)) &&
      (Math.abs(gap) > FLIGHT.latch || away > 40)
    )
      continue;
    const tx = -dy / d;
    const ty = dx / d;
    const k = h.kx && h.ky ? Math.SQRT1_2 : 1;
    if (
      Math.abs(gap) < least &&
      clear(h, rail, Math.abs(gap)) &&
      welcome(h, top.vx * tx + top.vy * ty, vr, (h.kx * tx + h.ky * ty) * k)
    ) {
      best = rail;
      least = Math.abs(gap);
    }
  }
  if (!best) return;
  const a = angleOf(top.x - best.x, top.y - best.y);
  const tx = Math.cos(a);
  const ty = Math.sin(a);
  const vt = top.vx * tx + top.vy * ty;
  const vr = top.vx * ty - top.vy * tx;
  const along = h.kx * tx + h.ky * ty;
  // Mostly head on: the arrows choose the way round. Otherwise the top's own path has already chosen.
  const dir = Math.abs(vt) < 90 && Math.abs(along) > 0.25 ? Math.sign(along) : Math.sign(vt) || h.last;
  const v = Math.min(RIDING_TUNING.max, Math.hypot(vt, vr * FLIGHT.keep));
  const speed = Math.hypot(top.vx, top.vy);
  board(top, h, best, v * dir, clamp(vr, -460, 460), FLIGHT.latchSpring);
  h.glide = 0.6;
  h.last = dir;
  h.was = 0;
  // The arrow that flew you here now keeps you going round. Landing also winds the surge, if you truly flew.
  if (h.kx || h.ky) {
    h.dir = dir;
    h.keyX = h.kx && h.ky ? 0 : h.kx;
    h.keyY = h.kx && h.ky ? 0 : h.ky;
  }
  if (h.air > 0.4) top.surgeCooldown = 0;
  h.left = undefined;
  world.combo = 0;
  world.events.push({ type: 'latch', x: top.x, y: top.y, railId: best.id, speed });
}
/** Did the top itself strike here, at speed? Nothing else says so: a throw lands far from you. */
export const rammed = (world: World, x: number, y: number): boolean => {
  const top = world.top;
  return top.mode === 'free' && Math.hypot(top.x - x, top.y - y) < 95 && Math.hypot(top.vx, top.vy) > 200;
};
