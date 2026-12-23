// OWNER: Pilot. How the ship moves: riding grooves, changing lanes, letting go, flying, latching on.
import { angleOf, at, clamp, mod, turnTo } from '../types.ts';
import type { Castle, Groove, Intent, Ship, Vec, World } from '../types.ts';

/** Every number the hands can feel. Speeds are units a second, rates are per second. */
export const RIDE = {
  /** Speed along any groove; tight grooves are limited by `turn` (rad/s) so spools do not blur. */ cruise: 400, turn: 3.7,
  gather: 9, reverse: 15, coast: 0.17, /** Momentum above cruise bleeds slowly, so a surge or a fast latch is worth having. */ bleed: 1.5, max: 720,
  hop: 0.16, hopSpring: 33, buffer: 0.2, /** Half-widths of "that arrow means in/out". Letting go costs more, so it asks for a truer push. */ lane: 35 * Math.PI / 180, letGo: 30 * Math.PI / 180, pair: 26 * Math.PI / 180,
  touch: 16, sling: 1.12, kick: 250,
} as const;
export const FLY = {
  thrust: 640, brake: 1.35, grip: 2.1, cap: 470, bleed: 2.6, drag: 0.2,
  latch: 15, ignore: 0.45, latchSpring: 15, /** How much head-on speed becomes spin. */ keep: 0.62, pullReach: 85, pull: 330,
  bounce: 170, restitution: 0.65, stun: 0.28, stunWait: 0.7, body: 9,
} as const;
export const BOOST = { impulse: 290, cap: 740, time: 0.32, wait: 1.9, buffer: 0.15 } as const;
export const HURT = 1.4;
const NET_DRAG = 0.84;

/** What the contract does not need to know: which way the arrows were understood, and springs. */
interface Hands {
  kx: number; ky: number; /** Way of swing being held: 1 clockwise, -1 counter, 0 none. */ dir: number; keyX: number; keyY: number; dirFor: number; /** Seconds since every arrow was let go, and the way before that. */ loose: number; was: number; last: number;
  /** An arrow pressed over its opposite, which is still held: when it lifts, the old meaning comes back. */ underX: number; underY: number; underDirX: number; underDirY: number;
  /** Distance from the groove line, on a critically damped spring. */ off: number; offV: number; spring: number; hop: number; want?: { out: boolean; x: number; y: number; left: number };
  left?: string; leftFor: number; glide: number; stun: number; stunWait: number; press: number; air: number; crossed: number; gap: number; on?: string; x: number; y: number;
}
const hands = new WeakMap<Ship, Hands>();
function handsOf(s: Ship): Hands {
  let h = hands.get(s);
  if (!h) { h = { kx: 0, ky: 0, dir: 0, keyX: 0, keyY: 0, dirFor: 0, loose: 9, was: 0, last: 1, underX: 0, underY: 0, underDirX: 0, underDirY: 0, off: 0, offV: 0, spring: RIDE.hopSpring, hop: 0, leftFor: 0, glide: 0, stun: 0, stunWait: 0, press: 0, air: 0, crossed: 0, gap: Infinity, on: s.groove, x: s.x, y: s.y }; hands.set(s, h); }
  return h;
}

export function makeShip(g: Groove, angle: number): Ship { const p = at(g, angle, g.r); return { ...p, vx: 0, vy: 0, face: angle, mode: 'groove', groove: g.id, angle, spin: 0, lights: 4, maxLights: 4, hurt: 0, boost: 0, boostWait: 0, net: false, netFor: 0, breath: 1, held: [], recoil: 0 }; }
/** The castle being ridden, if it still has an Eye to look at. */
export function facing(w: World): Castle | undefined { const s = w.ship; if (s.mode !== 'groove') return undefined; const id = w.grooves.find((g) => g.id === s.groove)?.castle; return id === undefined ? undefined : w.castles.find((c) => c.id === id && c.shutAt === undefined); }
/** Out of phase: the piercing dash passes through walls, shots and grooves alike. */
export const piercing = (s: Ship): boolean => s.worn?.power === 'drill' && s.worn.left > 0;
/** The push of a throw, felt through the ship. */
export function kickBack(s: Ship, angle: number, speed: number): void { if (s.mode === 'groove') handsOf(s).offV += speed; else { s.vx -= Math.sin(angle) * speed * 0.3; s.vy += Math.cos(angle) * speed * 0.3; } }

export function updateShip(w: World, dt: number, i: Intent): void {
  const s = w.ship; const h = handsOf(s);
  s.hurt = Math.max(0, s.hurt - dt); s.boost = Math.max(0, s.boost - dt); s.boostWait = Math.max(0, s.boostWait - dt); s.recoil = Math.max(0, s.recoil - dt * 6);
  h.stun = Math.max(0, h.stun - dt); h.stunWait = Math.max(0, h.stunWait - dt); h.press = i.boost ? BOOST.buffer : Math.max(0, h.press - dt); h.crossed = Math.max(0, h.crossed - dt); h.leftFor = Math.max(0, h.leftFor - dt); h.glide = Math.max(0, h.glide - dt);
  // Placed by someone else (a respawn, a story beat): forget the springs, never fling the ship.
  if (h.on !== s.groove || Math.hypot(s.x - h.x, s.y - h.y) > 1) { h.off = h.offV = h.hop = h.dir = h.was = 0; h.want = undefined; h.gap = Infinity; h.on = s.groove; }
  let g = s.mode === 'groove' ? w.grooves.find((q) => q.id === s.groove) : undefined;
  if (!g && s.mode === 'groove') { s.mode = 'flight'; s.groove = undefined; }
  const pressed = readArrows(h, i);
  if (i.boost && s.boostWait > BOOST.buffer) w.events.push({ type: 'no-boost' });
  if (g) {
    for (const p of pressed) if (s.mode === 'groove') decide(w, s, h, g, p);
    h.dirFor += dt; h.hop = Math.max(0, h.hop - dt);
    if (h.want && s.mode === 'groove') { h.want.left -= dt; if (h.want.left <= 0) h.want = undefined; else if (h.hop <= 0) { const q = h.want; h.want = undefined; lane(w, s, h, g, q.out, q); } }
    g = s.mode === 'groove' ? w.grooves.find((q) => q.id === s.groove) : undefined; // it may have hopped, crossed or let go
  }
  if (g) ride(w, s, h, g, dt, i); else fly(w, s, h, dt, i);
  if (h.kx || h.ky) h.loose = 0; else { if (h.dir) h.was = h.dir; h.dir = 0; h.loose += dt; }
  h.on = s.groove; h.x = s.x; h.y = s.y;
}

// ---- Understanding the arrows ---------------------------------------------------------------
// Everything is read as four keys, so a stick rolled round the ship behaves like fingers rolling
// over the arrows. A key is understood once, when it goes down, from where the ship is then.
// `whole`: a stick, or two arrows struck as one, so the direction itself is what was meant.
interface Press { x: number; y: number; back?: number; whole?: boolean; }
const latch = (v: number, was: number): number => { const n = Math.sign(v); return Math.abs(v) > (n === was ? 0.3 : 0.46) ? n : 0; };
function readArrows(h: Hands, i: Intent): Press[] {
  const x = latch(i.x, h.kx); const y = latch(i.y, h.ky); const out: Press[] = [];
  if (x !== h.kx) { if (!x) h.underX = 0; else if (h.kx && h.underX === x) { out.push({ x, y: 0, back: h.underDirX }); h.underX = 0; } else { h.underX = h.kx; h.underDirX = h.dir; out.push({ x, y: 0 }); } }
  if (y !== h.ky) { if (!y) h.underY = 0; else if (h.ky && h.underY === y) { out.push({ x: 0, y, back: h.underDirY }); h.underY = 0; } else { h.underY = h.ky; h.underDirY = h.dir; out.push({ x: 0, y }); } }
  const size = Math.hypot(i.x, i.y); const keys = !i.x || !i.y || Math.abs(Math.abs(i.x) - Math.abs(i.y)) < 1e-6; const chord = !h.kx && !h.ky && x !== 0 && y !== 0; h.kx = x; h.ky = y;
  return out.some((p) => p.back === undefined) && (!keys || chord) ? [{ x: i.x / size, y: i.y / size, whole: true }] : out;
}
function swing(h: Hands, dir: number, p: Vec): void { if (dir !== h.dir) h.dirFor = 0; h.dir = h.last = dir; h.keyX = p.x; h.keyY = p.y; }
function decide(w: World, s: Ship, h: Hands, g: Groove, p: Press): void {
  if (p.back !== undefined) { if (p.back) swing(h, p.back, p); return; }
  const ox = Math.sin(s.angle); const oy = -Math.cos(s.angle); const both = h.kx !== 0 && h.ky !== 0; const young = h.dirFor < 0.09;
  // On the diagonals only two arrows together point straight in or out, so a pair is read first.
  if (both && !p.whole) { const c = (h.kx * ox + h.ky * oy) * Math.SQRT1_2; if (Math.abs(c) > Math.cos(RIDE.pair)) { if (young) h.dir = h.was = 0; lane(w, s, h, g, c > 0, { x: h.kx * Math.SQRT1_2, y: h.ky * Math.SQRT1_2 }); return; } }
  const rad = p.x * ox + p.y * oy; const along = -p.x * oy + p.y * ox; const out = rad > 0; const alive = h.dir || (h.loose < 0.22 ? h.was : 0);
  const away = out && !beside(w, g, 1) && !touching(w, s, g, p, 40);
  // Rolling a finger on to the next arrow a little early is still "keep going", not "dive in".
  const cone = away ? RIDE.letGo : h.dir && both && along * h.dir > 0 ? RIDE.pair : RIDE.lane;
  if (Math.abs(rad) > Math.cos(cone)) {
    if (p.whole && young) h.dir = h.was = 0;
    if (out || beside(w, g, -1)) { lane(w, s, h, g, out, p); return; }
    if (h.dir || (g.castle !== undefined && Math.abs(along) < 0.2)) return; // the innermost lane: there is nothing further in
  }
  // The arrow opposite the one that began this swing always turns it back, wherever the ship has got to.
  if (alive && p.x * h.keyX + p.y * h.keyY < -0.9) swing(h, -alive, p); else swing(h, Math.abs(along) < 0.05 ? h.last : Math.sign(along), p);
}

// ---- Between grooves ------------------------------------------------------------------------
const beside = (w: World, g: Groove, step: number): Groove | undefined => g.castle === undefined ? undefined : w.grooves.find((q) => q.castle === g.castle && q.lane === g.lane + step);
/** Another ring of track that runs alongside this one here, in the direction `p` pushes. */
function touching(w: World, s: Ship, g: Groove, p: Vec, reach: number, least = 0.5): { g: Groove; gap: number } | undefined {
  for (const q of w.grooves) {
    if (q === g || (g.castle !== undefined && q.castle === g.castle)) continue;
    const dx = q.x - s.x; const dy = q.y - s.y; const d = Math.hypot(dx, dy); const gap = Math.abs(d - q.r);
    if (gap > reach || (dx * p.x + dy * p.y) / d < least) continue;
    if (Math.abs((dx * Math.sin(s.angle) - dy * Math.cos(s.angle)) / d) > 0.8) return { g: q, gap };
  }
  return undefined;
}
function lane(w: World, s: Ship, h: Hands, g: Groove, out: boolean, p: Vec): void {
  if (h.hop > 0) { h.want = { out, x: p.x, y: p.y, left: RIDE.buffer }; return; }
  const near = out ? touching(w, s, g, p, 40) : undefined; if (near) { cross(w, s, h, g, near.g); return; }
  const to = beside(w, g, out ? 1 : -1);
  if (to) { const v = s.spin * g.r; h.off += g.r - to.r; h.offV = 0; h.spring = RIDE.hopSpring; h.hop = RIDE.hop; s.groove = to.id; s.spin = v / to.r; w.events.push({ type: 'lane', x: s.x, y: s.y, out }); return; }
  if (out) castOff(w, s, h, g);
}
/** The slingshot: all of the swing, a little more, and a shove outward. */
function castOff(w: World, s: Ship, h: Hands, g: Groove): void {
  const v = s.spin * g.r * RIDE.sling; const ox = Math.sin(s.angle); const oy = -Math.cos(s.angle);
  s.vx = -oy * v + ox * RIDE.kick; s.vy = ox * v + oy * RIDE.kick; s.mode = 'flight'; s.groove = undefined; s.spin = 0; h.left = g.id; h.leftFor = FLY.ignore; h.air = 0; h.dir = h.was = 0; h.want = undefined;
  w.events.push({ type: 'castoff', x: s.x, y: s.y, speed: Math.hypot(s.vx, s.vy) });
}
/** Take up a groove at the ship's own distance from it; the spring draws the ship in. */
function board(s: Ship, h: Hands, g: Groove, v: number, radial: number, spring: number): void {
  const dx = s.x - g.x; const dy = s.y - g.y; s.mode = 'groove'; s.groove = g.id; s.angle = angleOf(dx, dy); s.spin = v / g.r; h.off = Math.hypot(dx, dy) - g.r; h.offV = radial; h.spring = spring; h.hop = 0; h.gap = Infinity;
}
function cross(w: World, s: Ship, h: Hands, from: Groove, to: Groove): void {
  const v = s.spin * from.r; const vx = Math.cos(s.angle) * v; const vy = Math.sin(s.angle) * v; const held = h.dir; const old = s.angle; board(s, h, to, 0, 0, 22);
  const now = vx * Math.cos(s.angle) + vy * Math.sin(s.angle); s.spin = Math.sign(now) * Math.abs(v) / to.r; h.crossed = 0.35;
  const flip = Math.sign(Math.cos(s.angle - old)); h.dir = held * flip; if (h.dir) h.last = h.dir; h.was *= flip; h.underDirX *= flip; h.underDirY *= flip;
  w.events.push({ type: 'lane', x: s.x, y: s.y, out: true });
}

// ---- On a groove ----------------------------------------------------------------------------
function ride(w: World, s: Ship, h: Hands, g: Groove, dt: number, i: Intent): void {
  const drag = s.net ? NET_DRAG : 1; const cruise = Math.min(RIDE.cruise, RIDE.turn * g.r) * drag * (h.stun > 0 ? 0.5 : 1); let v = s.spin * g.r;
  if (h.press > 0 && s.boostWait <= 0) {
    const dir = h.dir || (Math.abs(v) > 40 ? Math.sign(v) : h.last); if (v * dir < 0) v = 0;
    v = dir * Math.min(BOOST.cap, Math.abs(v) + BOOST.impulse); h.glide = Math.max(h.glide, 0.4); boosted(w, s, h, angleOf(Math.cos(s.angle) * dir, Math.sin(s.angle) * dir));
  }
  if (h.dir) { const along = v * h.dir; const rate = along < 0 ? RIDE.reverse : along < cruise ? RIDE.gather : s.boost > 0 ? 0.4 : RIDE.bleed; v += (h.dir * cruise - v) * (1 - Math.exp(-rate * dt)); if (along < 0 && v * h.dir > 0) v = 0; }
  else v *= Math.exp(-dt / (h.glide > 0 ? 0.6 : RIDE.coast));
  if (piercing(s)) v = Math.sign(v || h.last) * Math.max(Math.abs(v), 860); else v = clamp(v, -RIDE.max - 20, RIDE.max + 20);
  // Exact critically damped spring: the same hop at any tick length.
  const k = h.spring; const c = h.offV + k * h.off; const e = Math.exp(-k * dt); const off = (h.off + c * dt) * e; h.offV = (c - k * (h.off + c * dt)) * e; h.off = off;
  s.spin = v / g.r; s.angle = mod(s.angle + v / (g.r + h.off) * dt, Math.PI * 2);
  const p = at(g, s.angle, g.r + h.off); const tx = Math.cos(s.angle); const ty = Math.sin(s.angle);
  s.x = p.x; s.y = p.y; s.vx = tx * v + ty * h.offV; s.vy = ty * v - tx * h.offV;
  // Riding on through where two grooves touch: an arrow that points at the other one carries you over.
  if (!h.crossed && h.hop <= 0 && (i.x || i.y) && Math.abs(v) > 60) {
    const len = Math.hypot(i.x, i.y); const n = touching(w, s, g, { x: i.x / len, y: i.y / len }, RIDE.touch, 0.62);
    if (n && (n.gap < 3 || n.gap > h.gap)) { cross(w, s, h, g, n.g); return; } h.gap = n ? n.gap : Infinity;
  } else h.gap = Infinity;
  const eye = g.castle !== undefined && w.castles.some((q) => q.id === g.castle && q.shutAt === undefined);
  if (eye) turnNose(s, s.angle + Math.PI, 26, dt); else turnNose(s, s.angle + Math.PI / 2 * (Math.abs(v) > 12 ? Math.sign(v) : h.last), 20, dt);
}
const turnNose = (s: Ship, to: number, rate: number, dt: number): void => { s.face = mod(s.face + turnTo(s.face, to) * (1 - Math.exp(-rate * dt)), Math.PI * 2); };
function boosted(w: World, s: Ship, h: Hands, angle: number): void { h.press = 0; s.boost = BOOST.time; s.boostWait = BOOST.wait; w.events.push({ type: 'boost', x: s.x, y: s.y, angle }); }

// ---- In the open ----------------------------------------------------------------------------
function fly(w: World, s: Ship, h: Hands, dt: number, i: Intent): void {
  h.air += dt; const len = Math.hypot(i.x, i.y); const on = len > 0.15 && h.stun <= 0; const ux = on ? i.x / len : 0; const uy = on ? i.y / len : 0; const drag = s.net ? NET_DRAG : 1; const pierce = piercing(s);
  if (h.press > 0 && s.boostWait <= 0 && h.stun <= 0) {
    const bx = on ? ux : Math.sin(s.face); const by = on ? uy : -Math.cos(s.face); const along = s.vx * bx + s.vy * by;
    // A boost is a decision: whatever was carrying you the other way is spent, and most of the sideways drift.
    const sx = (s.vx - bx * along) * 0.6; const sy = (s.vy - by * along) * 0.6; const v = Math.max(0, along) + BOOST.impulse + (along < 200 ? 90 : 0); s.vx = sx + bx * v; s.vy = sy + by * v; boosted(w, s, h, angleOf(bx, by));
  }
  let v = Math.hypot(s.vx, s.vy); const before = v;
  if (on && !pierce) {
    const along = v > 1 ? (s.vx * ux + s.vy * uy) / v : 1; const push = FLY.thrust * drag * Math.min(1, len) * (along < 0 ? FLY.brake : 1) * dt;
    // Grip bends the path toward the arrow without costing speed; thrust alone would feel like ice.
    if (v > 60 && along > -0.6) { const a = angleOf(s.vx, s.vy); const b = a + clamp(turnTo(a, angleOf(ux, uy)), -FLY.grip * dt, FLY.grip * dt); s.vx = Math.sin(b) * v; s.vy = -Math.cos(b) * v; }
    s.vx += ux * push; s.vy += uy * push;
  }
  pull(w, s, h, dt, ux, uy);
  v = Math.hypot(s.vx, s.vy); const cap = pierce ? 900 : (FLY.cap + (BOOST.cap - FLY.cap) * s.boost / BOOST.time) * drag;
  // Thrust never lifts the ship past its cap, but speed won some other way is only lost gently.
  let to = Math.min(v, Math.max(cap, before)) * Math.exp(-FLY.drag * dt); if (to > cap) to = cap + (to - cap) * Math.exp(-FLY.bleed * dt); if (v > 0) { s.vx *= to / v; s.vy *= to / v; }
  const x0 = s.x; const y0 = s.y; s.x += s.vx * dt; s.y += s.vy * dt; s.spin = 0;
  if (!pierce) { walls(w, s, h); catchGroove(w, s, h, x0, y0); }
  if (s.mode === 'flight') { if (on) turnNose(s, angleOf(ux, uy), 13, dt); else if (to > 30 && h.stun <= 0) turnNose(s, angleOf(s.vx, s.vy), 7, dt); }
}
const free = (h: Hands, g: Groove, gap: number): boolean => !(g.id === h.left && (h.leftFor > 0 || gap < 24));
/** A groove leans a ship in, if the ship is already headed for it. */
function pull(w: World, s: Ship, h: Hands, dt: number, ux: number, uy: number): void {
  for (const g of w.grooves) {
    const dx = s.x - g.x; const dy = s.y - g.y; const d = Math.hypot(dx, dy) || 1; const gap = d - g.r; if (Math.abs(gap) > FLY.pullReach || !free(h, g, Math.abs(gap))) continue;
    const k = -Math.sign(gap); const nx = dx / d * k; const ny = dy / d * k; if (s.vx * nx + s.vy * ny < 40 && ux * nx + uy * ny < 0.3) continue;
    const a = FLY.pull * (1 - Math.abs(gap) / FLY.pullReach) * dt; s.vx += nx * a; s.vy += ny * a; return;
  }
}
function catchGroove(w: World, s: Ship, h: Hands, x0: number, y0: number): void {
  if (h.left !== undefined && h.leftFor <= 0) { const g = w.grooves.find((q) => q.id === h.left); if (!g || Math.abs(Math.hypot(s.x - g.x, s.y - g.y) - g.r) > 24) h.left = undefined; }
  let best: Groove | undefined; let least = Infinity;
  for (const g of w.grooves) {
    const dx = s.x - g.x; const dy = s.y - g.y; const reach = g.r + 40; if (dx > reach || dx < -reach || dy > reach || dy < -reach) continue;
    const d = Math.hypot(dx, dy); const gap = d - g.r; const before = Math.hypot(x0 - g.x, y0 - g.y) - g.r; const away = (s.vx * dx + s.vy * dy) / (d || 1) * Math.sign(gap);
    if (gap * before > 0 && (Math.abs(gap) > FLY.latch || away > 40)) continue;
    if (Math.abs(gap) < least && free(h, g, Math.abs(gap))) { best = g; least = Math.abs(gap); }
  }
  if (!best) return;
  const a = angleOf(s.x - best.x, s.y - best.y); const tx = Math.cos(a); const ty = Math.sin(a); const vt = s.vx * tx + s.vy * ty; const vr = s.vx * ty - s.vy * tx; const lean = h.kx * tx + h.ky * ty;
  // Mostly head on: the arrows choose the way round. Otherwise the ship's own path has already chosen.
  const dir = Math.abs(vt) < 90 && Math.abs(lean) > 0.25 ? Math.sign(lean) : Math.sign(vt) || h.last; const v = Math.min(RIDE.max, Math.hypot(vt, vr * FLY.keep)); const speed = Math.hypot(s.vx, s.vy);
  board(s, h, best, v * dir, clamp(vr, -420, 420), FLY.latchSpring); h.glide = 0.6; h.last = dir; h.stun = 0; h.was = 0;
  // The arrow that flew you here now keeps you going round. Landing also winds the boost, if you truly flew.
  if (h.kx || h.ky) { h.dir = dir; h.keyX = h.kx && h.ky ? 0 : h.kx; h.keyY = h.kx && h.ky ? 0 : h.ky; } if (h.air > 0.4) s.boostWait = 0;
  h.left = undefined; w.events.push({ type: 'latch', x: s.x, y: s.y, groove: best.id, speed });
}

/** Paper walls are solid from every side. Touching one knocks the ship off, and never twice in a row. */
function walls(w: World, s: Ship, h: Hands): void {
  for (const c of w.castles) {
    if (c.shutAt !== undefined) continue; const dx = s.x - c.x; const dy = s.y - c.y; const outer = c.rings[c.rings.length - 1]; const d = Math.hypot(dx, dy) || 0.001; if (d > (outer ? outer.r + outer.thick : c.eye.r) + FLY.body) continue;
    const ox = dx / d; const oy = dy / d; const a = angleOf(dx, dy);
    if (d < c.eye.r + FLY.body) { s.x = c.x + ox * (c.eye.r + FLY.body); s.y = c.y + oy * (c.eye.r + FLY.body); hurtShip(w, c.id); knock(w, s, h, ox, oy, s.x - ox * FLY.body, s.y - oy * FLY.body); return; }
    for (const r of c.rings) {
      const half = r.thick / 2 + FLY.body; if (Math.abs(d - r.r) >= half) continue;
      const n = r.cells.length; const step = Math.PI * 2 / n; const turned = mod(a - r.angle + step / 2, Math.PI * 2); const cell = Math.floor(turned / step) % n; const within = turned - cell * step; const edge = FLY.body / d;
      const solid = (k: number): boolean => r.cells[mod(k, n)]!.hp > 0; const over = within > step / 2;
      let side = 0; // how far the ship overlaps an end face, when it is flying through a breach
      if (!solid(cell)) { const gap = over ? step - within : within; if (gap >= edge || !solid(cell + (over ? 1 : -1))) continue; side = (edge - gap) * d; }
      else { const gap = over ? step - within : within; if (!solid(cell + (over ? 1 : -1))) side = -(edge + gap) * d; }
      const depth = half - Math.abs(d - r.r); const up = d >= r.r ? 1 : -1; const flat = Math.abs(side);
      if (side && flat < depth) { const t = (over ? -1 : 1) * Math.sign(side); const nx = -oy * t; const ny = ox * t; s.x += nx * flat; s.y += ny * flat; knock(w, s, h, nx, ny, s.x - nx * FLY.body, s.y - ny * FLY.body); }
      else { s.x += ox * up * depth; s.y += oy * up * depth; knock(w, s, h, ox * up, oy * up, s.x - ox * up * FLY.body, s.y - oy * up * FLY.body); }
      return;
    }
  }
}
function knock(w: World, s: Ship, h: Hands, nx: number, ny: number, x: number, y: number): void {
  const into = s.vx * nx + s.vy * ny; if (into > 0) return; const back = Math.max(FLY.bounce, -into * FLY.restitution); s.vx += nx * (back - into); s.vy += ny * (back - into); s.boost = 0;
  if (h.stunWait > 0) return; h.stun = FLY.stun; h.stunWait = FLY.stunWait; w.events.push({ type: 'bump', x, y, speed: -into });
}

/** Anything that hurts the ship calls this. Returns false if it was blocked or shrugged off. */
export function hurtShip(w: World, _source: string): boolean {
  const s = w.ship; if (s.hurt > 0 || s.lights <= 0 || piercing(s)) return false;
  if (s.worn?.power === 'slug') { s.worn = undefined; s.hurt = 0.5; w.events.push({ type: 'blocked', x: s.x, y: s.y }, { type: 'worn-out', power: 'slug' }); return false; }
  s.lights--; s.hurt = HURT; s.net = false; s.netFor = 0; const c = facing(w);
  // What you carried spills outward, harmless while you are hurt: a quick net can have it back.
  s.held.forEach((q, n) => { const a = (c ? s.angle : s.face + Math.PI) + (n - (s.held.length - 1) / 2) * 0.7; w.shots.push({ id: w.nextId++, x: s.x + Math.sin(a) * 14, y: s.y - Math.cos(a) * 14, vx: Math.sin(a) * 95 + s.vx * 0.4, vy: -Math.cos(a) * 95 + s.vy * 0.4, r: 8, power: q.power, mine: false, hot: false, strength: 1, age: 0, life: HURT - 0.15 }); });
  s.held = []; if (s.mode === 'groove') handsOf(s).offV += 240;
  w.events.push({ type: 'hit', x: s.x, y: s.y, lights: s.lights }); if (s.lights <= 0) w.events.push({ type: 'fall', x: s.x, y: s.y }); return true;
}
