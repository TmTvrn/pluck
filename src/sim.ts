// The whole game, with no drawing, sound or browser in it.
// Angles: 0 is up, clockwise positive. Window i of a wall is centred on slot i.
import { HEART, HIGH, LOW, MID, MOVEMENTS, TAU, encore, phrase, rng } from './score.ts';
import type { Movement, Voice } from './score.ts';

export const TUNE = {
  tick: 1 / 120,
  wall: [150, 112, 74], thickness: 24, keep: 40,
  near: 184, far: 372,
  moth: { speed: 345, openSpeed: 150, ease: 10, radius: 9, reach: 22 },
  breath: 1.1, regen: 0.62, minBreath: 0.22, carry: 0.55, closeDelay: 0.16, catchRefund: 0.22,
  clean: 0.17, capacity: 3,
  throwSpeed: 760,
  /** A quick tap folds the wings again at once and darts. */
  dart: { tap: 0.17, speed: 780, time: 0.17, cost: 0.16 },
  bat: { every: 11, first: 7, aim: 1.25, lock: 0.5, speed: 820, reach: 15 },
  lights: 5, hurt: 1.5,
  /** Radius at which notes plucked together from all three walls arrive together. */
  chordRadius: 236, chordTime: 0.78,
  //          low   mid   high  heart
  width:     [0.27, 0.15, 0.07, 0.055],
  thick:     [9, 7, 6, 7],
  heartSpeed: 180,
  cueAhead: 0.09,
} as const;

export const speedOf = (v: Voice): number =>
  v === HEART ? TUNE.heartSpeed : (TUNE.chordRadius - TUNE.wall[v]!) / TUNE.chordTime;

export interface Pane { up: boolean; pitch: number; born: number; }
export interface Wall { voice: 0 | 1 | 2; radius: number; turn: number; panes: Pane[]; }
export interface Note { id: number; voice: Voice; pitch: number; angle: number; r: number; speed: number; }
export interface Held { voice: Voice; pitch: number; clean: boolean; }
export interface Bolt { x: number; y: number; angle: number; r: number; power: number; notes: Held[]; }
export interface Sung { step: number; pitch: number; voice: Voice; clean: boolean; }

export type GameEvent =
  | { type: 'begin' | 'hush' | 'dawn' | 'wake' | 'fold' | 'full' }
  | { type: 'open' }
  | { type: 'dart'; x: number; y: number }
  | { type: 'mend'; lights: number; notes: Held[]; x: number; y: number }
  | { type: 'bat-aim' | 'bat-swoop' | 'bat-lost' }
  | { type: 'reverse-soon' }
  | { type: 'cue'; at: number; voice: Voice; pitch: number; slot: number }
  | { type: 'pluck'; voice: Voice; slot: number; pane: number; angle: number }
  | { type: 'step'; step: number; turned: boolean }
  | { type: 'catch'; voice: Voice; pitch: number; clean: boolean; count: number; streak: number; x: number; y: number }
  | { type: 'throw'; power: number; notes: Held[] }
  | { type: 'answer'; wall: number; pane: number; angle: number; pitch: number; left: number; rang: boolean }
  | { type: 'coda' }
  | { type: 'blink' }
  | { type: 'heart'; left: number }
  | { type: 'brush' | 'spent'; x: number; y: number }
  | { type: 'hit'; voice: Voice; lights: number; x: number; y: number };

/** Hunts by ear. Open wings are silent, and it loses you. */
export interface Bat { mode: 'aim' | 'swoop'; t: number; x: number; y: number; dx: number; dy: number; tx: number; ty: number; }

export type State = 'title' | 'play' | 'hush' | 'wake' | 'dawn';
/** dart and mend are presses, true for one tick. noTap: the wings key is only wings, because darting has its own. */
export interface Intent { x: number; y: number; hold: boolean; dart?: boolean; mend?: boolean; noTap?: boolean; }

export const mod = (a: number, n: number): number => ((a % n) + n) % n;
export const turnTo = (from: number, to: number): number => mod(to - from + Math.PI, TAU) - Math.PI;
export const polar = (x: number, y: number): { r: number; angle: number } => ({ r: Math.hypot(x, y), angle: mod(Math.atan2(x, -y), TAU) });

export class Game {
  state: State = 'title';
  index = 0;
  m: Movement = MOVEMENTS[0]!;
  time = 0;            // seconds since this movement began; the music's clock
  since = 0;           // seconds in the current state
  step = -1;
  walls: Wall[] = [];
  notes: Note[] = [];
  bolts: Bolt[] = [];
  heart = 0;
  /** Every window is dark: the walls are down and the eye sings alone. */
  coda = false;
  calmUntil = 0;       // steps before this one make no notes
  moth = { x: 0, y: 236, vx: 0, vy: 0 };
  held: Held[] = [];
  open = false;
  openFor = 0;
  breath: number = TUNE.breath;
  closed = 0;
  hurt = 0;
  lights: number = TUNE.lights;
  falls = 0;           // times the castle woke in this movement
  turnsTaken: number[] = [];
  caught = 0; clean = 0;
  song: Sung[] = [];
  events: GameEvent[] = [];
  streak = 0;          // clean catches in a row
  dart = 0;
  bat: Bat | undefined;
  private batIn = 0;
  private wasHolding = false;
  private cued = -1;
  private ids = 0;
  private random = rng(1);

  constructor() { this.raise(0); this.state = 'title'; this.events.length = 0; }

  drain(): GameEvent[] { const e = this.events; this.events = []; return e; }

  /** Lights this movement began with, and the most it can have. */
  get lightsMax(): number { return TUNE.lights + Math.min(2, Math.floor(this.falls / 2)); }
  get canMend(): boolean { return this.open && this.held.length === TUNE.capacity && this.lights < this.lightsMax; }
  get turns(): number { return Math.max(0, this.time / (this.m.beat * this.m.steps)); }
  get litLeft(): number { return this.walls.reduce((n, w) => n + w.panes.filter((p) => p.up && p.pitch >= 0).length, 0); }
  get litTotal(): number { return this.m.lit[0] + this.m.lit[1] + this.m.lit[2]; }

  start(index = 0): void {
    if (index === 0) { this.turnsTaken = []; this.song = []; this.caught = 0; this.clean = 0; }
    this.falls = 0;
    this.raise(index);
  }
  retry(): void { this.falls++; this.raise(this.index); }

  private raise(index: number): void {
    this.index = index;
    this.m = MOVEMENTS[index] ?? encore(index - MOVEMENTS.length);
    this.random = rng(this.m.seed);
    this.walls = ([LOW, MID, HIGH] as const).map((voice) => ({
      voice, radius: TUNE.wall[voice]!, turn: this.m.turns[voice]!,
      panes: phrase(this.m, voice, this.random).map((pitch) => ({ up: true, pitch, born: -9 })),
    }));
    this.time = -4 * this.m.beat; this.step = -5; this.cued = -5; this.since = 0;
    this.notes = []; this.bolts = []; this.held = [];
    this.bat = undefined; this.batIn = TUNE.bat.first; this.dart = 0; this.streak = 0;
    this.heart = this.m.heart; this.calmUntil = 0; this.coda = false;
    this.open = false; this.wasHolding = true; this.breath = TUNE.breath; this.closed = 0; this.hurt = 0;
    // A gentle hand for anyone stuck: a spare light after repeated wakings.
    this.lights = this.lightsMax;
    this.state = 'play';
    this.events.push({ type: 'begin' });
  }

  /** Windows a wall has turned by at a given step. Pure, so sound can look ahead. */
  rotation(wall: Wall, step: number): number {
    const k = Math.floor(Math.max(0, step) / this.m.every); const p = this.m.reverse;
    if (!p) return wall.turn * k;
    const t = k % (2 * p); return wall.turn * (t <= p ? t : 2 * p - t);
  }
  /** Which way a wall will next turn, and how many of its turns until that changes. */
  heading(wall: Wall): { dir: number; left: number } {
    const p = this.m.reverse; if (!p) return { dir: wall.turn, left: Infinity };
    const t = Math.floor(Math.max(0, this.step) / this.m.every) % (2 * p); return { dir: wall.turn * (t < p ? 1 : -1), left: p - (t % p) };
  }
  /** Steps until a lantern next reaches this window, for the breath it takes before singing. */
  until(wall: Wall, pane: number): number {
    const at = this.time / this.m.beat; let best = Infinity;
    for (let s = Math.max(0, this.step + 1); s <= this.step + 2; s++) if (s >= this.calmUntil && this.m.hands.some((h) => this.handSlot(h, s) === mod(pane + this.rotation(wall, s), this.m.steps))) best = Math.min(best, s - at);
    return best;
  }
  handSlot(hand: { from: number; dir: number }, step: number): number { return mod(hand.from + hand.dir * step, this.m.steps); }
  handAngle(hand: { from: number; dir: number }): number { return ((hand.from + hand.dir * this.time / this.m.beat) / this.m.steps) * TAU; }

  private plucks(step: number): { voice: Voice; pitch: number; slot: number; pane: number }[] {
    const out: { voice: Voice; pitch: number; slot: number; pane: number }[] = [];
    if (step < 0 || step < this.calmUntil) return out;
    // The keep's heartbeat, straight at the moth. Once a turn while the walls
    // sing (so there is always something to throw), and faster in the coda.
    const every = this.coda ? Math.max(3, this.m.every + 1 - (this.m.heart - this.heart)) : this.m.steps;
    if (step % every === every - 1) out.push({ voice: HEART, pitch: this.m.root + (this.coda ? [12, 19, 24, 16][Math.floor(step / every) % 4]! : 0), slot: -1, pane: -1 });
    if (this.coda) return out;
    const slots = new Set(this.m.hands.map((h) => this.handSlot(h, step)));
    for (const slot of slots) for (const wall of this.walls) {
      const pane = mod(slot - this.rotation(wall, step), this.m.steps);
      const p = wall.panes[pane]!;
      if (p.up && p.pitch >= 0) out.push({ voice: wall.voice, pitch: p.pitch, slot, pane });
    }
    return out;
  }

  update(dt: number, intent: Intent): void {
    this.since += dt;
    if (this.state === 'title' || this.state === 'play') this.time += dt;
    if (this.state === 'play' && intent.dart && this.dart === 0 && this.breath >= TUNE.dart.cost && Math.hypot(intent.x, intent.y) > 0.1) this.leap();
    this.moveMoth(dt, intent);
    if (this.state === 'title') { this.sing(); this.moveNotes(dt, true); return; }
    if (this.state !== 'play') return;
    this.wings(dt, intent);
    this.sing();
    this.moveNotes(dt, false);
    this.moveBolts(dt);
    if (this.state === 'play') this.hunt(dt);
  }

  private sing(): void {
    const next = this.step + 1;
    const at = next * this.m.beat;
    if (this.cued < next && at - this.time <= TUNE.cueAhead) {
      this.cued = next;
      for (const p of this.plucks(next)) this.events.push({ type: 'cue', at, voice: p.voice, pitch: p.pitch, slot: p.slot });
    }
    if (this.time < at) return;
    this.step = next;
    this.events.push({ type: 'step', step: next, turned: next > 0 && next % this.m.every === 0 });
    if (this.m.reverse && !this.coda && next > 0 && next % this.m.every === 0 && Math.floor(next / this.m.every) % this.m.reverse === this.m.reverse - 1) this.events.push({ type: 'reverse-soon' });
    const late = this.time - at;
    for (const p of this.plucks(next)) {
      const angle = p.voice === HEART ? polar(this.moth.x, this.moth.y).angle : (p.slot / this.m.steps) * TAU;
      const speed = speedOf(p.voice);
      this.notes.push({ id: ++this.ids, voice: p.voice, pitch: p.pitch, angle, speed, r: (p.voice === HEART ? TUNE.keep : TUNE.wall[p.voice]!) + speed * late });
      this.events.push({ type: 'pluck', voice: p.voice, slot: p.slot, pane: p.pane, angle });
    }
  }

  private moveMoth(dt: number, intent: Intent): void {
    const m = this.moth;
    const size = Math.hypot(intent.x, intent.y);
    this.dart = Math.max(0, this.dart - dt);
    const cap = this.dart > 0 ? TUNE.dart.speed : this.open ? TUNE.moth.openSpeed : TUNE.moth.speed;
    const k = cap / Math.max(1, size);
    const ease = 1 - Math.exp(-TUNE.moth.ease * (this.dart > 0 ? 3.2 : 1) * dt);
    m.vx += (intent.x * k - m.vx) * ease; m.vy += (intent.y * k - m.vy) * ease;
    m.x += m.vx * dt; m.y += m.vy * dt;
    const r = Math.hypot(m.x, m.y) || 1;
    const held = Math.min(TUNE.far, Math.max(TUNE.near, r));
    if (held !== r) {
      m.x *= held / r; m.y *= held / r;
      // Slide along the edge rather than sticking to it.
      const nx = m.x / held; const ny = m.y / held; const out = m.vx * nx + m.vy * ny;
      if ((held < r) === (out > 0)) { m.vx -= out * nx; m.vy -= out * ny; }
    }
  }

  private wings(dt: number, intent: Intent): void {
    this.hurt = Math.max(0, this.hurt - dt);
    this.closed = Math.max(0, this.closed - dt);
    if (intent.mend && this.canMend) {
      // Eat the chord instead of answering with it.
      this.lights++; this.events.push({ type: 'mend', lights: this.lights, notes: this.held, x: this.moth.x, y: this.moth.y });
      this.held = []; this.open = false; this.closed = TUNE.closeDelay; this.wasHolding = true; return;
    }
    const pressed = intent.hold && !this.wasHolding;
    if (!this.open) {
      this.breath = Math.min(TUNE.breath, this.breath + TUNE.regen * dt);
      if (pressed && this.closed === 0 && this.breath >= TUNE.minBreath) {
        this.open = true; this.openFor = 0; this.wasHolding = true;
        this.events.push({ type: 'open' });
      } else if (!intent.hold) this.wasHolding = false;
      return;
    }
    this.openFor += dt;
    this.breath -= dt * (this.held.length ? TUNE.carry : 1); // carrying is easier than waiting: time to aim
    if (!intent.hold || this.breath <= 0) this.fold(!intent.noTap);
  }

  private leap(): void {
    this.dart = TUNE.dart.time; this.breath = Math.max(0, this.breath - TUNE.dart.cost);
    this.events.push({ type: 'dart', x: this.moth.x, y: this.moth.y });
  }

  private fold(tap: boolean): void {
    this.open = false; this.closed = TUNE.closeDelay; this.breath = Math.max(0, this.breath);
    if (!this.held.length) {
      if (tap && this.openFor <= TUNE.dart.tap && Math.hypot(this.moth.vx, this.moth.vy) > 20) this.leap();
      else this.events.push({ type: 'fold' });
      return;
    }
    const power = this.held.reduce((n, h) => n + (h.clean ? 2 : 1), 0);
    const { r, angle } = polar(this.moth.x, this.moth.y);
    this.bolts.push({ x: this.moth.x, y: this.moth.y, angle, r, power, notes: this.held });
    this.events.push({ type: 'throw', power, notes: this.held });
    this.moth.vx += Math.sin(angle) * 130; this.moth.vy -= Math.cos(angle) * 130;
    this.held = [];
  }

  private moveNotes(dt: number, harmless: boolean): void {
    const { r, angle } = polar(this.moth.x, this.moth.y);
    const T = TUNE;
    for (let i = this.notes.length - 1; i >= 0; i--) {
      const n = this.notes[i]!;
      n.r += n.speed * dt;
      if (n.r > T.far + 70) { this.notes.splice(i, 1); continue; }
      if (harmless) continue;
      const pad = this.open ? T.moth.reach : T.moth.radius;
      if (Math.abs(n.r - r) > pad + T.thick[n.voice]! || Math.abs(turnTo(n.angle, angle)) > T.width[n.voice]! + pad / r) continue;
      if (this.open && this.held.length < T.capacity) {
        const clean = this.openFor <= T.clean || (this.held.length > 0 && this.held.every((h) => h.clean) && this.openFor <= T.clean + 0.08);
        this.held.push({ voice: n.voice, pitch: n.pitch, clean });
        this.breath = Math.min(T.breath, this.breath + T.catchRefund);
        this.caught++; if (clean) { this.clean++; this.streak++; } else this.streak = 0;
        this.song.push({ step: this.index * 10000 + Math.max(0, this.step), pitch: n.pitch, voice: n.voice, clean });
        this.events.push({ type: 'catch', voice: n.voice, pitch: n.pitch, clean, count: this.held.length, streak: this.streak, x: this.moth.x, y: this.moth.y });
        if (this.held.length === T.capacity) this.events.push({ type: 'full' });
        this.notes.splice(i, 1);
      } else if (this.index === 0 && this.caught === 0) {
        // Nobody is hurt by a song they have not learned to catch yet.
        this.notes.splice(i, 1); this.events.push({ type: 'brush', x: this.moth.x, y: this.moth.y });
      } else if (this.hurt === 0 && this.dart === 0) {
        this.notes.splice(i, 1);
        if (this.strike(n.voice)) return;
      }
    }
  }

  /** Returns true if that was the last light. */
  private strike(voice: Voice): boolean {
    this.lights--; this.hurt = TUNE.hurt; this.held = []; this.open = false; this.wasHolding = true; this.streak = 0;
    this.events.push({ type: 'hit', voice, lights: this.lights, x: this.moth.x, y: this.moth.y });
    if (this.lights > 0) return false;
    this.state = 'wake'; this.since = 0; this.bolts = []; this.bat = undefined; this.events.push({ type: 'wake' }); return true;
  }

  private hunt(dt: number): void {
    const T = TUNE.bat; const m = this.moth;
    if (!this.m.bat || this.coda) { if (this.bat?.mode === 'aim') this.bat = undefined; if (!this.bat) return; }
    let b = this.bat;
    if (!b) {
      if ((this.batIn -= dt) > 0) return;
      // It comes in over the hills behind the moth, never across the castle.
      const a = polar(m.x, m.y).angle + (this.random() < 0.5 ? -0.75 : 0.75);
      b = this.bat = { mode: 'aim', t: 0, x: Math.sin(a) * 470, y: -Math.cos(a) * 470, dx: 0, dy: 0, tx: m.x, ty: m.y };
      this.events.push({ type: 'bat-aim' });
    }
    b.t += dt;
    if (b.mode === 'aim') {
      if (b.t < T.aim - T.lock) { b.tx = m.x + m.vx * 0.12; b.ty = m.y + m.vy * 0.12; }
      if (b.t < T.aim) return;
      const d = Math.hypot(b.tx - b.x, b.ty - b.y) || 1;
      b.mode = 'swoop'; b.t = 0; b.dx = (b.tx - b.x) / d; b.dy = (b.ty - b.y) / d; this.events.push({ type: 'bat-swoop' });
    }
    b.x += b.dx * T.speed * dt; b.y += b.dy * T.speed * dt;
    if (Math.hypot(b.x - m.x, b.y - m.y) < T.reach + TUNE.moth.radius && this.hurt === 0 && this.dart === 0 && b.t < 9) {
      b.t = 10; // one pass is all it gets
      if (this.open) { this.breath = Math.min(TUNE.breath, this.breath + 0.5); this.events.push({ type: 'bat-lost' }); }
      else if (this.strike(HEART)) return;
    }
    if (Math.hypot(b.x, b.y) > 900) { this.bat = undefined; this.batIn = T.every * (0.8 + this.random() * 0.4); }
  }

  private moveBolts(dt: number): void {
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i]!;
      const from = b.r; b.r -= TUNE.throwSpeed * dt;
      b.x = Math.sin(b.angle) * b.r; b.y = -Math.cos(b.angle) * b.r;
      for (let w = 0; w < this.walls.length; w++) {
        const wall = this.walls[w]!; const face = wall.radius + TUNE.thickness / 2;
        if (from < face || b.r >= face) continue;
        const slot = Math.round((b.angle / TAU) * this.m.steps);
        const pane = mod(slot - this.rotation(wall, this.step), this.m.steps);
        const p = wall.panes[pane]!;
        if (!p.up) continue;
        // An answer in a window's own voice passes straight through.
        const rang = p.pitch >= 0 && b.notes.some((h) => h.voice === wall.voice);
        if (!rang) b.power--;
        this.settle(w, pane, rang);
        if (b.power <= 0) break;
      }
      if (b.power <= 0) { this.events.push({ type: 'spent', x: b.x, y: b.y }); this.bolts.splice(i, 1); continue; }
      if (b.r <= TUNE.keep) { this.bolts.splice(i, 1); this.strikeHeart(b.angle); if (this.state !== 'play') return; }
    }
  }

  private settle(w: number, pane: number, rang = false): void {
    const wall = this.walls[w]!; const p = wall.panes[pane]!;
    if (!p.up) return;
    p.up = false;
    this.events.push({ type: 'answer', wall: w, pane, angle: mod(((pane + this.rotation(wall, this.step)) / this.m.steps) * TAU, TAU), pitch: p.pitch, left: this.litLeft, rang });
    if (this.litLeft > 0 || this.coda) return;
    // The last window is out. What is left of the walls comes down.
    this.coda = true; this.notes = [];
    this.calmUntil = this.step + Math.ceil(2.2 / this.m.beat);
    for (const rest of this.walls) for (const q of rest.panes) q.up = false;
    this.events.push({ type: 'coda' });
  }

  private strikeHeart(angle: number): void {
    if (!this.coda) {
      // A throw deep enough to reach the eye makes it blink, and the nearest
      // two windows go out with it.
      this.events.push({ type: 'blink' });
      const lit = this.walls.flatMap((wall, w) => wall.panes.flatMap((p, pane) => p.up && p.pitch >= 0
        ? [{ w, pane, d: Math.abs(turnTo(angle, ((pane + this.rotation(wall, this.step)) / this.m.steps) * TAU)) }] : []));
      for (const t of lit.sort((a, b) => a.d - b.d).slice(0, 2)) this.settle(t.w, t.pane);
      return;
    }
    if (this.step < this.calmUntil) return;
    this.heart--;
    this.events.push({ type: 'heart', left: this.heart });
    this.notes = [];
    if (this.heart > 0) { this.calmUntil = this.step + Math.ceil(1.1 / this.m.beat); return; }
    this.turnsTaken[this.index] = Math.ceil(this.turns);
    this.bolts = []; this.held = []; this.open = false; this.since = 0;
    const last = this.index === MOVEMENTS.length - 1;
    this.state = last ? 'dawn' : 'hush';
    this.events.push({ type: last ? 'dawn' : 'hush' });
  }
}
