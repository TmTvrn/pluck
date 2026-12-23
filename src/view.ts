// Cut paper, seen from above. Flat fills and hard shadows, no glow. What moves
// is the meadow: every note bends the grass it crosses and leaves its colour
// there for a moment, so the song can be seen as well as heard.
import { HEART, HIGH, LOW, MID, TAU, rng } from './score.ts';
import type { Voice } from './score.ts';
import { DAWN, NIGHTS, PAPER, VOICE, VOICE_DARK, VOICE_DAY, asleep, fade, mix, tint } from './color.ts';
import type { Palette } from './color.ts';
import { Meadow } from './meadow.ts';
import { TUNE, polar, speedOf, turnTo } from './sim.ts';
import type { Bolt, Game, GameEvent, Held, Note } from './sim.ts';

interface Scrap { x: number; y: number; vx: number; vy: number; a: number; spin: number; age: number; life: number; size: number; color: string; arc?: number; }
interface Ripple { x: number; y: number; age: number; life: number; from: number; to: number; color: string; width: number; }
export interface ReplayNote { at: number; voice: Voice; clean: boolean; pitch: number; }

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const smooth = (v: number): number => { const t = clamp01(v); return t * t * (3 - 2 * t); };
/** Overshoot and settle: how paper lands. */
const spring = (t: number): number => t >= 1 ? 1 : 1 - Math.exp(-6 * t) * Math.cos(9.5 * t);
const VALLEY = 1150;

export class View {
  scale = 1; cx = 0; cy = 0;
  calm = false; // reduced motion
  replay: ReplayNote[] = [];
  private c: CanvasRenderingContext2D;
  private lands = new Map<string, HTMLCanvasElement>();
  private night = 0; private from = 0; private change = 1;
  /** 0 singing, 1 at rest: how far this night has drained. */
  private rest = 0;
  /** The exhale: a ring rolling out from the keep, with rest (or morning) behind it. */
  private breath = -1;
  private meadow = new Meadow();
  private scraps: Scrap[] = [];
  private ripples: Ripple[] = [];
  private flash = new Map<number, number>();
  private laid = new Map<number, number>(); // when each wall lay down
  private t = 0;
  private lid = 0; private blink = 0; private startle = 0; private look = { x: 0, y: 0 };
  private face = 0; private spread = 0; private shake = 0; private punch = 0; private dim = 0;
  private trail: { x: number; y: number; face: number; dart: boolean }[] = [];
  private houses: { x: number; y: number; s: number; a: number; order: number }[] = [];
  private random = rng(77);
  private pan = 0; private pad = 0;

  constructor(private canvas: HTMLCanvasElement) {
    const c = canvas.getContext('2d', { alpha: false }); if (!c) throw new Error('Canvas 2D is unavailable.');
    this.c = c; const r = rng(5);
    // Placed by hand: a hamlet to the east, outliers west, more above and below for tall screens.
    for (const [x, y] of [[548, -214], [604, -168], [528, -152], [622, 40], [560, 86], [486, 214], [566, 250], [634, 214], [-602, -232], [-540, -262], [780, -90], [836, 130],
      [-170, -560], [-96, -520], [140, -610], [210, -545], [-220, 545], [-130, 610], [110, 560], [196, 500]] as const) this.houses.push({ x, y, s: 0.85 + r() * 0.45, a: (r() - 0.5) * 0.45, order: r() });
  }

  private written(x: number, y: number, room: number): boolean { return (y < room - 325 && Math.abs(x) > 300) || (x < -330 && y > 130 - room) || (x < -400 && y > -100 - room); }

  resize(): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, window.innerWidth); const h = Math.max(1, window.innerHeight);
    this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr);
    this.scale = Math.min(w, h) * dpr / 800; this.pad = w > h * 1.25 ? Math.round(this.canvas.width * 0.12) : 0; this.pan = this.pad;
    this.cx = this.canvas.width / 2 + this.pan; this.cy = this.canvas.height / 2;
    this.lands.clear();
  }
  toScreen(p: { x: number; y: number }): { x: number; y: number } { const d = this.canvas.width / Math.max(1, window.innerWidth); return { x: (this.cx + p.x * this.scale) / d, y: (this.cy + p.y * this.scale) / d }; }
  get cssScale(): number { return Math.min(window.innerWidth, window.innerHeight) / 800; }

  /** Turn to a movement's night. Morning (-1) arrives on the castle's breath instead. */
  setNight(index: number): void { const n = index < 0 ? -1 : index % NIGHTS.length; if (n === this.night) { if (this.breath >= 0) this.change = 0; this.breath = -1; return; } this.from = this.night; this.night = n; this.change = n < 0 ? 1 : 0; if (n >= 0) this.breath = -1; }
  private palette(n: number): Palette { return n < 0 ? DAWN : NIGHTS[n]!; }
  /** The colour a wall is just now, between singing and resting. */
  private stone(p: Palette): string { return mix(p.stone, p.rest, this.rest * 0.55); }

  // ---- events ------------------------------------------------------------
  event(e: GameEvent, g: Game): void {
    const at = (angle: number, r: number): [number, number] => [Math.sin(angle) * r, -Math.cos(angle) * r];
    switch (e.type) {
      case 'begin': this.laid.clear(); this.dim = 0; this.punch = 0; break;
      case 'pluck': if (e.voice !== HEART) this.flash.set(e.voice * 100 + e.pane, 1); this.startle = Math.max(this.startle, e.voice === HEART ? 1 : 0.35); break;
      case 'step': if (e.turned) this.meadow.wave(0, 0, 176, 210, 2.2, -1); break;
      case 'answer': {
        this.laid.set(e.wall * 100 + e.pane, this.t);
        const [x, y] = at(e.angle, TUNE.wall[e.wall]!); const lit = e.pitch >= 0; const color = VOICE[e.wall]!; const p = this.palette(this.night);
        this.scatter(x, y, lit ? 8 : 3, lit ? [color, PAPER, color] : [p.shade], lit ? 150 : 70);
        if (lit) {
          this.ripple(x, y, 12, e.rang ? 96 : 60, color, e.rang ? 0.85 : 0.6, e.rang ? 5 : 3); if (e.rang) this.ripple(x, y, 6, 52, PAPER, 0.5, 2.5);
          this.meadow.wave(x, y, 0, 520, e.rang ? 9 : 6, e.wall, e.rang ? 300 : 190);
        }
        this.shake = Math.max(this.shake, lit ? 0.42 : 0.18); this.punch = Math.max(this.punch, e.rang ? 0.6 : lit ? 0.35 : 0);
        break;
      }
      case 'coda': // the rest of the castle lies down, wall by wall, outward from the last answer
        for (const wall of g.walls) for (let i = 0; i < g.m.steps; i++) { const k = wall.voice * 100 + i; if (!this.laid.has(k)) this.laid.set(k, this.t + 0.12 + (2 - wall.voice) * 0.14 + i * 0.045); }
        this.punch = 1; this.meadow.wave(0, 0, 160, 330, 11, HEART); this.ripple(0, 0, 160, 390, PAPER, 1.3, 3); break;
      case 'catch':
        this.ripple(e.x, e.y, 34, 12, VOICE[e.voice], 0.22, 3); this.meadow.wave(e.x, e.y, 0, 300, e.clean ? 6 : 3, e.voice, 110);
        if (e.clean) { this.ripple(e.x, e.y, 22, 52 + Math.min(6, e.streak) * 7, PAPER, 0.45, 2.5); this.scatter(e.x, e.y, 3 + Math.min(6, e.streak), [PAPER, VOICE[e.voice]], 130); this.punch = Math.max(this.punch, 0.2); }
        break;
      case 'full': this.punch = Math.max(this.punch, 0.5); break;
      case 'throw': this.scatter(g.moth.x, g.moth.y, 3 + e.power, e.notes.map((n) => VOICE[n.voice]), 90); this.meadow.wave(g.moth.x, g.moth.y, 0, 420, 3 + e.power * 1.6, HEART, 150); break;
      case 'mend': this.ripple(e.x, e.y, 64, 16, PAPER, 0.4, 4); this.ripple(e.x, e.y, 20, 90, VOICE[MID], 0.7, 3); this.scatter(e.x, e.y, 14, [PAPER, ...e.notes.map((n) => VOICE[n.voice])], 120); this.meadow.wave(e.x, e.y, 0, 300, 9, MID, 200); this.punch = Math.max(this.punch, 0.5); break;
      case 'dart': this.scatter(e.x, e.y, 6, [PAPER, VOICE_DARK[HEART]], 70); this.meadow.wave(e.x, e.y, 0, 340, 7, HEART, 90); break;
      case 'blink': this.blink = 1; this.shake = Math.max(this.shake, 0.6); this.punch = 0.9; this.ripple(0, 0, 40, 190, PAPER, 0.7, 4); this.meadow.wave(0, 0, 160, 480, 9, HEART); break;
      case 'heart': this.blink = 1; this.punch = 1; this.ripple(0, 0, 40, 390, PAPER, 1.3, 4); this.meadow.wave(0, 0, 40, 330, 12, HEART); break;
      case 'hush': this.breath = 30; this.punch = 1; break;
      case 'dawn': this.breath = 30; this.punch = 1; break;
      case 'brush': this.shake = Math.max(this.shake, 0.6); this.scatter(e.x, e.y, 5, [PAPER, VOICE_DARK[HEART]], 90); break;
      case 'spent': this.scatter(e.x, e.y, 3, [PAPER], 50); break;
      case 'hit': this.shake = 1; this.scatter(e.x, e.y, 14, [PAPER, VOICE_DARK[HEART], VOICE[e.voice]], 190); this.meadow.wave(e.x, e.y, 0, 420, 12, LOW, 190); break;
      case 'bat-swoop': this.shake = Math.max(this.shake, 0.3); break;
      case 'bat-lost': this.ripple(g.moth.x, g.moth.y, 60, 20, PAPER, 0.4, 2); this.punch = Math.max(this.punch, 0.4); break;
      case 'reverse-soon': this.startle = 1; break;
      default: break;
    }
  }
  private scatter(x: number, y: number, n: number, colors: string[], speed: number): void {
    if (this.scraps.length > 220) return;
    for (let i = 0; i < n; i++) { const a = this.random() * TAU; const v = speed * (0.3 + this.random()); this.scraps.push({ x, y, vx: Math.sin(a) * v, vy: -Math.cos(a) * v, a, spin: (this.random() - 0.5) * 11, age: 0, life: 0.55 + this.random() * 0.8, size: 3.5 + this.random() * 4.5, color: colors[i % colors.length]! }); }
  }
  private ripple(x: number, y: number, from: number, to: number, color: string, life: number, width: number): void { this.ripples.push({ x, y, age: 0, life, from, to, color, width }); }

  // ---- frame -------------------------------------------------------------
  draw(g: Game, dt: number): void {
    this.t += dt; this.advance(g, dt);
    const c = this.c; const over = g.state === 'hush' || g.state === 'dawn'; const p = this.palette(this.night);
    const jolt = this.calm ? 0 : this.shake * this.shake * 8; const zoom = 1 + (this.calm ? 0 : 0.035 * this.punch * this.punch);
    const ox = this.cx + Math.sin(this.t * 71) * jolt * this.scale; const oy = this.cy + Math.cos(this.t * 59) * jolt * this.scale;
    const world = (): void => { c.setTransform(this.scale * zoom, 0, 0, this.scale * zoom, ox, oy); };
    world(); c.lineCap = 'round'; c.lineJoin = 'round';

    // The land: singing beneath, resting laid over it, and the breath rolling the difference outward.
    if (this.change < 1) { this.land(this.from, this.from >= 0); c.globalAlpha = smooth(this.change); }
    const under = this.breath >= 0 && this.night < 0 ? this.from : this.night;
    this.land(under, false); c.globalAlpha *= this.night < 0 && this.breath < 0 ? 0 : this.rest * 0.75; if (c.globalAlpha > 0.004) this.land(under, true); c.globalAlpha = 1;
    if (this.breath >= 0) { c.save(); c.beginPath(); c.arc(0, 0, this.breath, 0, TAU); c.clip(); this.land(this.night, this.night >= 0); c.restore(); if (this.breath < VALLEY) { c.globalAlpha = 0.8 * (1 - this.breath / VALLEY); c.strokeStyle = PAPER; c.lineWidth = 5; c.beginPath(); c.arc(0, 0, this.breath, 0, TAU); c.stroke(); c.globalAlpha = 1; } }
    const quiet = asleep(p); const ground = mix(p.ground[4], quiet.ground[4], over ? 1 : this.rest * 0.75);

    if (this.night >= 0) { this.lanes(g, ground); this.meadow.draw(c, ground, p, this.night === 4 ? 0.13 : 0.1); }
    this.village(g, p);
    this.plan(g, p, ground);
    if (g.state === 'dawn') this.songSpiral(g);
    this.lanterns(g);
    for (const wall of g.walls) this.wall(g, wall.voice, p);
    this.keep(g, p);
    if (this.dim > 0.01) this.hush(p);
    for (const n of g.notes) this.note(n, g.state === 'title' ? 0.9 : 1, p);
    this.drawRipples();
    for (const b of g.bolts) this.bolt(b, p);
    if (g.state !== 'title') this.moth(g, p);
    this.drawScraps(p);
    this.bat(g, p);
  }

  private advance(g: Game, dt: number): void {
    this.pan += ((g.state === 'title' ? this.pad : 0) - this.pan) * (1 - Math.exp(-dt * 2.6)); this.cx = this.canvas.width / 2 + this.pan;
    this.change = Math.min(1, this.change + dt / 2);
    const over = g.state === 'hush' || g.state === 'dawn';
    const rest = over ? 1 : g.state === 'play' ? 1 - g.litLeft / g.litTotal : 0;
    this.rest += (rest - this.rest) * (1 - Math.exp(-dt * (g.state === 'wake' ? 6 : 2)));
    if (this.breath >= 0) this.breath = Math.min(VALLEY * 1.4, this.breath + dt * (150 + this.breath * 0.75));
    this.shake = Math.max(0, this.shake - dt * 2.8); this.punch = Math.max(0, this.punch - dt * (over ? 0.5 : 2.6)); this.blink = Math.max(0, this.blink - dt * 1.6); this.startle = Math.max(0, this.startle - dt * 3);
    for (const [k, v] of this.flash) if (v <= dt * 3) this.flash.delete(k); else this.flash.set(k, v - dt * 3);
    const lids = over ? 1 : g.state === 'wake' ? -0.15 : g.coda ? 0.42 + 0.3 * (1 - g.heart / g.m.heart) : 0.02 + 0.34 * (1 - g.litLeft / g.litTotal);
    this.lid += (lids - this.lid) * (1 - Math.exp(-dt * (over ? 1.6 : 4)));
    this.dim += ((g.coda && g.state === 'play' ? 1 : 0) - this.dim) * (1 - Math.exp(-dt * 1.4));
    const aim = polar(g.moth.x, g.moth.y);
    this.look.x += (Math.sin(aim.angle) * 7 - this.look.x) * (1 - Math.exp(-dt * 7)); this.look.y += (-Math.cos(aim.angle) * 6 - this.look.y) * (1 - Math.exp(-dt * 7));
    this.face += turnTo(this.face, aim.angle) * (1 - Math.exp(-dt * 12));
    this.spread += ((g.open ? 1 : 0) - this.spread) * (1 - Math.exp(-dt * (g.open ? 30 : 16)));
    this.trail.unshift({ x: g.moth.x, y: g.moth.y, face: this.face, dart: g.dart > 0 }); this.trail.length = Math.min(this.trail.length, 30);
    for (const s of this.scraps) { s.age += dt; s.x += s.vx * dt; s.y += s.vy * dt; const k = Math.exp(-dt * 3.2); s.vx *= k; s.vy *= k; s.a += s.spin * dt; } this.scraps = this.scraps.filter((s) => s.age < s.life);
    for (const r of this.ripples) r.age += dt; this.ripples = this.ripples.filter((r) => r.age < r.life);
    this.meadow.update(dt, this.t, g, this.calm, this.breath);
  }

  private land(n: number, resting: boolean): void {
    const image = this.paint(n, resting); const c = this.c; const w = (this.canvas.width + this.pad * 2) / this.scale; const h = this.canvas.height / this.scale;
    c.drawImage(image, -w / 2, -h / 2, w, h);
  }
  /** Sheets of paper, stacked. Painted once per night, waking and resting. */
  private paint(n: number, resting: boolean): HTMLCanvasElement {
    const key = `${n}${resting ? 'z' : ''}`; const hit = this.lands.get(key); if (hit) return hit;
    for (const k of this.lands.keys()) { const m = parseInt(k, 10); if (m !== this.from && m !== this.night) this.lands.delete(k); }
    const p = resting && n >= 0 ? asleep(this.palette(n)) : this.palette(n); const canvas = document.createElement('canvas');
    const q = Math.min(1, 2400 / this.canvas.width); const k = this.scale * q;
    canvas.width = Math.round((this.canvas.width + this.pad * 2) * q); canvas.height = Math.round(this.canvas.height * q);
    const c = canvas.getContext('2d')!; const r = rng(300 + (n + 1) * 17);
    c.fillStyle = p.ground[0]; c.fillRect(0, 0, canvas.width, canvas.height); c.setTransform(k, 0, 0, k, canvas.width / 2, canvas.height / 2);
    const sheet = (radius: number, wobble: number, color: string, drop: number): void => {
      const phase = [r() * TAU, r() * TAU, r() * TAU];
      const trace = (dx: number, dy: number): void => { c.beginPath(); for (let i = 0; i <= 160; i++) { const a = (i / 160) * TAU; const d = radius * (1 + wobble * (Math.sin(a * 2 + phase[0]!) + 0.6 * Math.sin(a * 3 + phase[1]!) + 0.35 * Math.sin(a * 7 + phase[2]!))); c.lineTo(Math.sin(a) * d + dx, -Math.cos(a) * d + dy); } c.closePath(); };
      for (let i = 3; i > 0; i--) { trace(drop * i / 3, drop * 1.5 * i / 3); c.fillStyle = fade(p.shadow, n < 0 ? 0.09 : 0.2); c.fill(); }
      trace(0, 0); c.fillStyle = color; c.fill();
    };
    sheet(1000, 0.07, p.ground[1], 15); sheet(740, 0.075, p.ground[2], 14); sheet(505, 0.05, p.ground[3], 13); sheet(388, 0, p.ground[4], 10);
    // The path mown through the grass: stand here and a chord arrives together.
    c.strokeStyle = mix(p.ground[4], p.ground[2], n < 0 ? 0.5 : 0.7); c.lineWidth = 15; c.beginPath(); c.arc(0, 0, TUNE.chordRadius, 0, TAU); c.stroke();
    c.fillStyle = mix(p.ground[4], n < 0 ? p.stone : p.rest, 0.3);
    for (let i = 0; i < 64; i++) { const a = (i / 64) * TAU; c.save(); c.translate(Math.sin(a) * TUNE.chordRadius, -Math.cos(a) * TUNE.chordRadius); c.rotate(a + (r() - 0.5) * 0.3); c.beginPath(); c.roundRect(-6, -3.4, 12, 6.8, 2.8); c.fill(); c.restore(); }
    c.fillStyle = mix(p.ground[4], p.ground[2], n < 0 ? 0.45 : 0.75); c.beginPath(); c.arc(0, 0, 174, 0, TAU); c.fill();
    const wood = (x: number, y: number): void => { for (let i = 0; i < 9; i++) { const a = r() * TAU; const d = r() * 34; const s = 9 + r() * 12; const tx = x + Math.sin(a) * d; const ty = y + Math.cos(a) * d; c.fillStyle = fade(p.shadow, 0.28); c.beginPath(); c.arc(tx + 4, ty + 7, s, 0, TAU); c.fill(); c.fillStyle = i % 3 ? p.tree : mix(p.tree, p.ground[3], 0.42); c.beginPath(); c.arc(tx, ty, s, 0, TAU); c.fill(); } };
    const reach = Math.max(canvas.width, canvas.height) / k / 2 + 60;
    for (let i = 0; i < 110; i++) { const a = r() * TAU; const d = 450 + Math.pow(r(), 0.7) * reach; const x = Math.sin(a) * d; const y = -Math.cos(a) * d; if (!this.written(x, y, 75) && !this.houses.some((h) => Math.hypot(h.x - x, h.y - y) < 62)) wood(x, y); }
    c.setTransform(1, 0, 0, 1, 0, 0);
    const grain = document.createElement('canvas'); grain.width = grain.height = 256; const gc = grain.getContext('2d')!; const data = gc.createImageData(256, 256);
    for (let i = 0; i < data.data.length; i += 4) { const v = r() < 0.5 ? 0 : 255; data.data[i] = data.data[i + 1] = data.data[i + 2] = v; data.data[i + 3] = r() * 11; }
    gc.putImageData(data, 0, 0); c.fillStyle = c.createPattern(grain, 'repeat')!; c.fillRect(0, 0, canvas.width, canvas.height);
    this.lands.set(key, canvas); return canvas;
  }

  /** Nobody in the valley can sleep either. The last lamps go out as the breath reaches them. */
  private village(g: Game, p: Palette): void {
    const c = this.c; const over = g.state === 'hush' || g.state === 'dawn'; const awake = g.state === 'wake' ? 1 : 0.35 + 0.65 * g.litLeft / g.litTotal;
    for (const h of this.houses) {
      const reached = over && this.breath > Math.hypot(h.x, h.y); const lit = !reached && h.order < awake && this.night >= 0;
      c.save(); c.translate(h.x, h.y); c.rotate(h.a); c.scale(h.s, h.s);
      if (lit) { c.fillStyle = fade(VOICE[MID], 0.16); c.beginPath(); c.moveTo(-12, 13); c.lineTo(-22, 36); c.lineTo(22, 36); c.lineTo(12, 13); c.fill(); }
      c.fillStyle = fade(p.shadow, 0.35); c.fillRect(-13, -8, 34, 28);
      const warm = lit || this.night < 0; c.fillStyle = warm ? p.shade : mix(p.shade, p.rest, 0.8); c.fillRect(-17, -13, 34, 13); c.fillStyle = warm ? p.stone : mix(p.rest, p.ground[2], 0.35); c.fillRect(-17, 0, 34, 13);
      c.fillStyle = lit ? VOICE[MID] : p.ink; c.globalAlpha = lit ? 1 : 0.4; c.fillRect(-10, 3.5, 6, 6); c.fillRect(4, 3.5, 6, 6);
      c.restore();
    }
  }

  private arc(r: number, a0: number, a1: number): void { this.c.arc(0, 0, r, a0 - Math.PI / 2, a1 - Math.PI / 2, a1 < a0); }
  private slab(r: number, thick: number, a: number, half: number): void { const c = this.c; c.beginPath(); this.arc(r + thick / 2, a - half, a + half); this.arc(r - thick / 2, a + half, a - half); c.closePath(); }

  /** Where each note is going, in its own colour, faint enough to read through. */
  private lanes(g: Game, ground: string): void {
    const c = this.c;
    // The lantern's light, falling behind it in steps.
    if (!g.coda && g.state !== 'hush' && g.state !== 'dawn') for (const h of g.m.hands) { const a = g.handAngle(h); const still = g.step < g.calmUntil && g.time > 0; for (let i = 3; i >= 0; i--) { c.fillStyle = tint(ground, VOICE[MID], still ? 0.03 : 0.06 + (3 - i) * 0.035, still ? 0.01 : 0.025 + (3 - i) * 0.018); c.beginPath(); this.arc(386, a, a - h.dir * (0.1 + i * 0.13)); this.arc(174, a - h.dir * (0.1 + i * 0.13), a); c.closePath(); c.fill(); } }
    for (const n of g.notes) {
      if (n.r > TUNE.far) continue; const w = TUNE.width[n.voice]!; const r = Math.max(n.r, 174);
      c.fillStyle = tint(ground, VOICE[n.voice], 0.2, 0.035, 2.4); c.beginPath(); this.arc(386, n.angle - w, n.angle + w); this.arc(r, n.angle + w, n.angle - w); c.closePath(); c.fill();
      // Its edges are always in its own colour.
      c.strokeStyle = mix(ground, VOICE[n.voice], 0.62); c.lineWidth = 1.6; c.beginPath(); for (const side of [-1, 1]) { const a = n.angle + side * w; c.moveTo(Math.sin(a) * r, -Math.cos(a) * r); c.lineTo(Math.sin(a) * 385, -Math.cos(a) * 385); } c.stroke();
    }
  }

  /** Walls that have been answered, folded flat: the castle becomes a drawing of itself. */
  private plan(g: Game, p: Palette, ground: string): void {
    const c = this.c; const n = g.m.steps; const flat = mix(ground, p.rest, this.night < 0 ? 0.35 : 0.26); const edge = mix(ground, p.rest, this.night < 0 ? 0.5 : 0.5);
    for (const wall of g.walls) for (let i = 0; i < n; i++) {
      if (wall.panes[i]!.up) continue; const since = this.t - (this.laid.get(wall.voice * 100 + i) ?? -9); if (since < 0.3 && !g.coda) continue;
      const a = ((i + g.rotation(wall, g.step)) / n) * TAU; const half = Math.PI / n - 1.6 / wall.radius;
      this.slab(wall.radius, TUNE.thickness - 2, a, half); c.fillStyle = flat; c.fill(); c.strokeStyle = edge; c.lineWidth = 1.2; c.stroke();
      if (wall.panes[i]!.pitch >= 0) { c.save(); c.rotate(a); c.translate(0, -wall.radius); c.lineWidth = 2.2; c.beginPath(); c.moveTo(-6, -1.5); c.quadraticCurveTo(0, 4, 6, -1.5); c.stroke(); c.restore(); }
    }
  }

  /** The watch: a lantern walking the walls, asking at every window. */
  private lanterns(g: Game): void {
    if (g.coda || g.state === 'hush' || g.state === 'dawn') return;
    const c = this.c; const still = g.step < g.calmUntil && g.time > 0;
    for (const h of g.m.hands) {
      const a = g.handAngle(h);
      c.globalAlpha = still ? 0.3 : 0.9; c.strokeStyle = PAPER; c.lineWidth = 2.2; c.beginPath(); c.moveTo(Math.sin(a) * 172, -Math.cos(a) * 172); c.lineTo(Math.sin(a) * 384, -Math.cos(a) * 384); c.stroke();
      c.globalAlpha = 1;
      // The lantern itself, carried just outside the wall.
      const x = Math.sin(a) * 173; const y = -Math.cos(a) * 173; c.fillStyle = this.palette(this.night).ink; c.beginPath(); c.arc(x, y, 8.5, 0, TAU); c.fill(); c.fillStyle = still ? VOICE_DARK[MID] : VOICE[MID]; c.beginPath(); c.arc(x, y, 5.8, 0, TAU); c.fill(); c.fillStyle = PAPER; c.beginPath(); c.arc(x, y, 2.4, 0, TAU); c.fill();
    }
  }

  private wall(g: Game, voice: 0 | 1 | 2, p: Palette): void {
    const c = this.c; const w = g.walls[voice]!; const n = g.m.steps; const T = TUNE.thickness;
    let rot = g.rotation(w, g.step);
    if (g.step > 0) { const last = Math.floor(g.step / g.m.every) * g.m.every; const moved = rot - g.rotation(w, last - 1); if (moved) rot -= moved * (1 - spring((g.time - last * g.m.beat) / 0.5)); }
    const half = Math.PI / n; const gap = 1.6 / w.radius; const face = this.stone(p); const side = mix(p.shade, p.rest, this.rest * 0.6);
    const merlons = (a: number, r: number): void => { if (voice !== LOW) return; for (const k of n === 12 ? [-24, -8, 8, 24] : [-18, 0, 18]) { c.save(); c.rotate(a + k / w.radius); c.fillRect(-5, -r - T / 2 - 5, 10, 7); c.restore(); } };
    c.save(); c.translate(4, 7); c.fillStyle = fade(p.shadow, 0.5);
    for (let i = 0; i < n; i++) if (w.panes[i]!.up) { const a = ((i + rot) / n) * TAU; this.slab(w.radius, T, a, half - gap); c.fill(); merlons(a, w.radius); }
    c.restore();
    for (let i = 0; i < n; i++) {
      const q = w.panes[i]!; const a = ((i + rot) / n) * TAU;
      if (!q.up) { this.folding(voice, i, a, half - gap, face, side, q.pitch >= 0, p); continue; }
      const lit = q.pitch >= 0; const f = this.flash.get(voice * 100 + i) ?? 0;
      // A lit window draws breath as the lantern comes, then sings.
      const soon = lit && !this.calm && g.state !== 'wake' ? clamp01(1 - g.until(w, i) / 1.6) : 0;
      const r = w.radius - soon * soon * 3 + f * f * 6;
      this.slab(r, T, a, half - gap); c.fillStyle = lit && f > 0 ? mix(face, VOICE[voice], f * 0.55) : face; c.fill(); merlons(a, r);
      this.slab(r - T / 2 + 3, 6, a, half - gap); c.fillStyle = side; c.fill();
      if (!lit) continue;
      const s = 1 + soon * 0.22 + f * 0.35;
      c.save(); c.rotate(a); c.translate(0, -r - 2.5); c.fillStyle = p.ink; this.window(voice, s * 1.34); c.fill(); c.fillStyle = g.state === 'wake' || f > 0.5 ? PAPER : mix(VOICE[voice], PAPER, soon * 0.5); this.window(voice, s); c.fill(); c.restore();
    }
    // A wall about to change its mind leans into it.
    const h = g.heading(w); if (w.turn && h.left <= 2 && g.state === 'play' && !g.coda) { c.strokeStyle = PAPER; c.lineWidth = 2.6; const slide = (this.t * 1.4) % 1; for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU - h.dir * slide * 0.35; c.globalAlpha = Math.sin(Math.PI * slide); c.save(); c.rotate(a); c.translate(0, -w.radius - T / 2 - 1); c.beginPath(); c.moveTo(h.dir * 4, -4.5); c.lineTo(-h.dir * 3, 0); c.lineTo(h.dir * 4, 4.5); c.stroke(); c.restore(); } c.globalAlpha = 1; }
  }
  /** Answered: the wall tips outward on its foot and lies down, like a page in a pop-up book. */
  private folding(voice: 0 | 1 | 2, i: number, a: number, half: number, face: string, side: string, lit: boolean, p: Palette): void {
    const at = this.laid.get(voice * 100 + i); if (at === undefined) return; const t = (this.t - at) / 0.42; if (t >= 1) return;
    const c = this.c; const r = TUNE.wall[voice]!; const T = TUNE.thickness; const k = clamp01(t); const lean = Math.sin(Math.PI * k); const out = r + 13 * lean; const thick = T * (1 + 0.55 * lean) * (1 - 0.1 * k);
    c.globalAlpha = 1 - smooth((k - 0.6) / 0.4) * 0.9;
    c.save(); c.translate(4 + 9 * lean, 7 + 13 * lean); c.fillStyle = fade(p.shadow, 0.42); this.slab(out, thick, a, half * (1 + 0.06 * lean)); c.fill(); c.restore();
    this.slab(out, thick, a, half * (1 + 0.06 * lean)); c.fillStyle = t > 0 && k < 0.12 ? PAPER : mix(face, side, k); c.fill();
    if (lit && k < 0.7) { c.save(); c.rotate(a); c.translate(0, -out); c.fillStyle = k < 0.25 ? VOICE[voice] : p.ink; c.scale(1, 1 - k); this.window(voice, 1.25); c.fill(); c.restore(); }
    c.globalAlpha = 1;
  }
  /** Each voice has its own window: a long slit, an arch, a rose. */
  private window(voice: number, s: number): void {
    const c = this.c; c.beginPath();
    if (voice === LOW) c.roundRect(-14 * s, -3.6 * s, 28 * s, 7.2 * s, 3.6 * s);
    else if (voice === MID) { c.arc(0, 0.5, 6.4 * s, Math.PI, 0); c.lineTo(6.4 * s, 4.4 * s); c.lineTo(-6.4 * s, 4.4 * s); c.closePath(); }
    else c.arc(0, 0, 5 * s, 0, TAU);
  }

  /** The keep is an eye, and the eye is tired. */
  private keep(g: Game, p: Palette): void {
    const c = this.c; const over = g.state === 'hush' || g.state === 'dawn'; const R = 41 + (g.coda ? this.startle * 3 : 0) + (over ? Math.sin(this.t * 1.1) * 1.3 : 0); const face = this.stone(p); const side = mix(p.shade, p.rest, this.rest * 0.6);
    const tower = (dx: number, dy: number, color: string): void => { c.fillStyle = color; c.beginPath(); for (let i = 0; i < 48; i++) { const a = (i / 48) * TAU; const d = R + (Math.floor(i / 2) % 2 ? 0 : 5); c.lineTo(dx + Math.sin(a) * d, dy - Math.cos(a) * d); } c.closePath(); c.fill(); };
    tower(5, 9, fade(p.shadow, 0.5)); tower(0, 0, face); c.fillStyle = side; c.beginPath(); c.arc(0, 0, R - 4, 0, TAU); c.fill();
    c.save(); c.beginPath(); c.arc(0, 0, 31, 0, TAU); c.clip();
    c.fillStyle = PAPER; c.fillRect(-32, -32, 64, 64); const wide = this.startle * 1.8;
    c.fillStyle = VOICE_DARK[LOW]; c.beginPath(); c.arc(this.look.x, this.look.y, 17 + wide, 0, TAU); c.fill();
    c.fillStyle = VOICE[LOW]; c.beginPath(); c.arc(this.look.x, this.look.y, 13.5 + wide, 0, TAU); c.fill();
    c.strokeStyle = VOICE[MID]; c.lineWidth = 2; for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; c.beginPath(); c.moveTo(this.look.x + Math.sin(a) * 9.5, this.look.y + Math.cos(a) * 9.5); c.lineTo(this.look.x + Math.sin(a) * 12, this.look.y + Math.cos(a) * 12); c.stroke(); }
    c.fillStyle = p.ink; c.beginPath(); c.arc(this.look.x, this.look.y, 8.5 - wide, 0, TAU); c.fill();
    c.fillStyle = PAPER; c.beginPath(); c.arc(this.look.x - 4, this.look.y - 4.5, 2.6, 0, TAU); c.fill();
    const shut = clamp01(Math.max(this.lid + (over ? 0 : 0.02 * Math.sin(this.t * 1.7)), Math.sin(Math.PI * clamp01(this.blink)) ** 0.6));
    const top = -33 + 40 * shut; const low = 33 - 26 * shut;
    c.fillStyle = fade(p.shadow, 0.35); c.beginPath(); c.moveTo(-34, -36); c.lineTo(34, -36); c.lineTo(34, top - 6); c.quadraticCurveTo(0, top + 14, -34, top - 6); c.fill();
    c.fillStyle = face; c.beginPath(); c.moveTo(-34, -36); c.lineTo(34, -36); c.lineTo(34, top - 9); c.quadraticCurveTo(0, top + 9, -34, top - 9); c.fill();
    c.beginPath(); c.moveTo(-34, 36); c.lineTo(34, 36); c.lineTo(34, low - 5); c.quadraticCurveTo(0, low + 9, -34, low - 5); c.fill(); c.restore();
    if (shut > 0.93) { c.strokeStyle = p.ink; c.lineWidth = 2.6; c.beginPath(); c.moveTo(-24, 0); c.quadraticCurveTo(0, 15, 24, 0); for (const [x, y, dx] of [[-15, 5.4, -4], [-5, 7.6, -1.4], [5, 7.6, 1.4], [15, 5.4, 4]] as const) { c.moveTo(x, y); c.lineTo(x + dx, y + 6.5); } c.stroke(); }
  }

  private note(n: Note, alpha: number, p: Palette): void {
    const c = this.c; const edge = 1 - clamp01((n.r - TUNE.far - 14) / 46); if (edge <= 0) return;
    const w = TUNE.width[n.voice]!; const start = n.voice === HEART ? TUNE.keep : TUNE.wall[n.voice]!; const young = clamp01((n.r - start) / 26); const pop = 1 + 0.5 * Math.max(0, 1 - (n.r - start) / speedOf(n.voice) / 0.22);
    c.save(); c.globalAlpha = alpha * edge; c.rotate(n.angle);
    const shape = (color: string, dx: number, dy: number, grow: number): void => {
      c.save(); c.rotate(-n.angle); c.translate(dx, dy); c.rotate(n.angle);
      if (n.voice === LOW || n.voice === MID) { const T = (n.voice === LOW ? 16 : 12) * pop + grow; const half = w * (0.35 + 0.65 * young); c.strokeStyle = color; c.lineWidth = T; c.beginPath(); this.arc(n.r, -half + T / 2 / n.r, half - T / 2 / n.r); c.stroke(); }
      else if (n.voice === HIGH) { const s = 12 * pop + grow / 2; c.fillStyle = color; c.beginPath(); c.moveTo(0, -n.r - s * 1.25); c.lineTo(s, -n.r + 2); c.lineTo(0, -n.r + s); c.lineTo(-s, -n.r + 2); c.closePath(); c.fill(); }
      else { const s = 10 * pop + grow / 2; c.fillStyle = color; c.beginPath(); c.arc(0, -n.r, s, 0, TAU); c.fill(); }
      c.restore();
    };
    shape(fade(p.shadow, 0.45), 4, 8, 0); shape(p.ink, 0, 0, 4); shape(VOICE[n.voice], 0, 0, 0);
    // A lit leading edge gives each one a direction.
    c.strokeStyle = PAPER; c.lineWidth = 2.4;
    if (n.voice === LOW || n.voice === MID) { const T = n.voice === LOW ? 16 : 12; const half = w * (0.35 + 0.65 * young) - T / n.r; if (half > 0) { c.globalAlpha *= 0.75; c.beginPath(); this.arc(n.r + T / 2 - 3.4, -half, half); c.stroke(); } }
    else if (n.voice === HIGH) { c.beginPath(); c.moveTo(-6.5, -n.r - 2); c.lineTo(0, -n.r - 10); c.lineTo(6.5, -n.r - 2); c.stroke(); }
    else { c.strokeStyle = VOICE[LOW]; c.lineWidth = 3; c.beginPath(); c.arc(0, -n.r, 4.6, 0, TAU); c.stroke(); }
    c.restore();
  }

  private token(h: Held, x: number, y: number, s: number, p: Palette): void {
    const c = this.c; c.save(); c.translate(x, y);
    if (h.clean) { c.strokeStyle = PAPER; c.lineWidth = 2.2; c.beginPath(); c.arc(0, 0, 10 * s, 0, TAU); c.stroke(); }
    c.fillStyle = p.ink; c.beginPath(); c.arc(0, 0, 7.4 * s, 0, TAU); c.fill(); c.fillStyle = VOICE[h.voice]; c.beginPath(); c.arc(0, 0, 5.6 * s, 0, TAU); c.fill(); c.restore();
  }

  private bolt(b: Bolt, p: Palette): void {
    const c = this.c; const s = 0.85 + 0.19 * Math.min(6, b.power);
    // Ribbons in the colours it carries.
    b.notes.forEach((h, i) => { const off = (i - (b.notes.length - 1) / 2) * 9 * s; c.save(); c.rotate(b.angle); for (let k = 0; k < 3; k++) { c.globalAlpha = 0.5 - k * 0.15; c.strokeStyle = VOICE[h.voice]; c.lineWidth = (7 - k * 2) * s; c.beginPath(); c.moveTo(off, -b.r - 12 - k * 26); c.lineTo(off * 1.25, -b.r - 36 - k * 26); c.stroke(); } c.restore(); }); c.globalAlpha = 1;
    c.save(); c.translate(b.x, b.y); c.rotate(b.angle + Math.PI);
    const dart = (color: string, dx: number, dy: number, g: number): void => { c.fillStyle = color; c.beginPath(); c.moveTo(dx, dy - 19 * s - g); c.lineTo(dx + 11 * s + g, dy + 12 * s + g); c.lineTo(dx, dy + 5 * s + g); c.lineTo(dx - 11 * s - g, dy + 12 * s + g); c.closePath(); c.fill(); };
    c.save(); c.rotate(-b.angle - Math.PI); c.translate(5, 10); c.rotate(b.angle + Math.PI); dart(fade(p.shadow, 0.45), 0, 0, 0); c.restore();
    dart(p.ink, 0, 0, 2); dart(PAPER, 0, 0, 0); c.fillStyle = VOICE[b.notes[0]?.voice ?? HEART]; c.beginPath(); c.moveTo(0, -19 * s); c.lineTo(11 * s, 12 * s); c.lineTo(0, 5 * s); c.closePath(); c.fill(); c.restore();
  }

  private wings(x: number, y: number, face: number, S: number, flap: number, fore: string, hind: string, detail: string | undefined, bright: number): void {
    const c = this.c; c.save(); c.translate(x, y); c.rotate(face + Math.PI);
    for (const side of [-1, 1]) {
      c.save(); c.scale(side * flap * S, S);
      c.fillStyle = hind; c.beginPath(); c.moveTo(1, 2); c.bezierCurveTo(12, 2, 17, 11, 11, 17); c.bezierCurveTo(6, 20, 2, 13, 1, 7); c.fill();
      c.fillStyle = fore; c.beginPath(); c.moveTo(1, -5); c.bezierCurveTo(8, -13, 20, -15, 23, -9); c.bezierCurveTo(23, -1, 13, 6, 1, 4); c.fill();
      if (detail) { c.fillStyle = VOICE[MID]; c.beginPath(); c.arc(14, -6, 2.6 + bright * 1.8, 0, TAU); c.fill(); c.fillStyle = VOICE[LOW]; c.beginPath(); c.arc(14, -6, 1.7 + bright * 1.2, 0, TAU); c.fill(); c.fillStyle = detail; c.beginPath(); c.arc(14, -6, 0.9 + bright * 0.7, 0, TAU); c.fill(); }
      c.restore();
    }
    c.restore();
  }
  private moth(g: Game, p: Palette): void {
    const c = this.c; const m = g.moth; const o = this.spread; const speed = Math.hypot(m.vx, m.vy); const alpha = g.hurt > 0 && Math.floor(g.hurt * 11) % 2 ? 0.45 : 1;
    if (!this.calm) { // dust, and the ghost of a dart; a run of clean catches makes the dust brighter
      const run = Math.min(1, g.streak / 6); for (let i = 5; i < this.trail.length; i += 5) { const q = this.trail[i]!; c.fillStyle = run > 0.3 && i % 10 ? VOICE[(i / 5) % 3]! : PAPER; c.globalAlpha = (0.32 + run * 0.4) * (1 - i / 30); c.beginPath(); c.arc(q.x, q.y, (2.7 + run * 1.6) * (1 - i / 45), 0, TAU); c.fill(); }
      for (let i = 9; i > 0; i -= 3) { const q = this.trail[i]; if (q?.dart) { c.globalAlpha = 0.34 - i * 0.025; this.wings(q.x, q.y, q.face, 1.26, 0.6, PAPER, PAPER, undefined, 0); } }
    }
    c.globalAlpha = alpha;
    const R = 27 + 7 * o; const left = clamp01(g.breath / TUNE.breath);
    if (o > 0.02) { c.globalAlpha = alpha * 0.22 * o; c.fillStyle = PAPER; c.beginPath(); c.arc(m.x, m.y, R, 0, TAU); c.fill(); }
    if (o > 0.02 || left < 0.96) { c.globalAlpha = alpha * Math.max(0.5, o); c.strokeStyle = g.open && g.openFor <= TUNE.clean ? VOICE[MID] : PAPER; c.lineWidth = 2 + o * 1.4; c.beginPath(); c.arc(m.x, m.y, R, -Math.PI / 2, -Math.PI / 2 + TAU * left); c.stroke(); }
    c.globalAlpha = alpha;
    const flap = o > 0.4 ? 1 : g.dart > 0 ? 0.55 : 0.76 + (this.calm ? 0.2 : 0.24 * Math.cos(this.t * (11 + speed * 0.035))); const S = 1.3 + 0.42 * o;
    const shadow = fade(p.shadow, 0.42); this.wings(m.x + 8, m.y + 14, this.face, S, flap, shadow, shadow, undefined, 0);
    this.wings(m.x, m.y, this.face, S, flap, PAPER, mix(PAPER, VOICE_DARK[MID], 0.28), p.ink, o);
    c.save(); c.translate(m.x, m.y); c.rotate(this.face + Math.PI);
    c.fillStyle = p.ink; c.beginPath(); c.ellipse(0, 2, 3.6 * S, 9.4 * S, 0, 0, TAU); c.fill(); c.fillStyle = VOICE_DARK[LOW]; c.beginPath(); c.arc(0, -6 * S, 3.6 * S, 0, TAU); c.fill();
    c.strokeStyle = PAPER; c.lineWidth = 1.7; c.beginPath(); c.moveTo(-1.5, -9 * S); c.quadraticCurveTo(-3, -14 * S, -8, -16 * S); c.moveTo(1.5, -9 * S); c.quadraticCurveTo(3, -14 * S, 8, -16 * S); c.stroke(); c.restore();
    // Three notes and a missing light: the chord leans in, asking to be eaten.
    const near = g.canMend && !this.calm ? 40 + 5 * Math.sin(this.t * 14) : 47;
    g.held.forEach((h, i) => { const a = this.face + (i - 1) * 0.75 + Math.sin(this.t * 5 + i) * 0.05; this.token(h, m.x + Math.sin(a) * near, m.y - Math.cos(a) * near, 1.15, p); });
    c.globalAlpha = 1;
  }

  private bat(g: Game, p: Palette): void {
    const b = g.bat; if (!b || g.state !== 'play') return; const c = this.c; const T = TUNE.bat; const dx = b.mode === 'aim' ? b.tx - b.x : b.dx; const dy = b.mode === 'aim' ? b.ty - b.y : b.dy; const a = Math.atan2(dx, -dy);
    if (b.mode === 'aim') { // it calls, and listens for what comes back
      const k = clamp01(b.t / T.aim); const locked = b.t > T.aim - T.lock; const d = Math.hypot(dx, dy) || 1; const ux = dx / d; const uy = dy / d;
      c.strokeStyle = p.ink; c.lineWidth = locked ? 30 : 22; c.globalAlpha = locked ? 0.42 : 0.2; c.beginPath(); c.moveTo(b.x, b.y); c.lineTo(b.x + ux * 1000, b.y + uy * 1000); c.stroke();
      c.strokeStyle = VOICE[LOW]; c.lineWidth = 3; c.setLineDash([3, 13]); c.lineDashOffset = -this.t * 90; c.globalAlpha = locked ? 0.95 : 0.45; c.beginPath(); c.moveTo(b.x, b.y); c.lineTo(b.x + ux * 1000, b.y + uy * 1000); c.stroke(); c.setLineDash([]);
      c.lineWidth = 2.5; for (let i = 0; i < 3; i++) { const q = (k * 3 + i / 3) % 1; c.globalAlpha = (1 - q) * 0.8; c.beginPath(); c.arc(b.x + ux * q * d, b.y + uy * q * d, 12 + q * 22, Math.atan2(uy, ux) - 0.7, Math.atan2(uy, ux) + 0.7); c.stroke(); } c.globalAlpha = 1;
    }
    const beat = b.mode === 'swoop' ? 0.75 + 0.25 * Math.sin(this.t * 26) : 0.8 + 0.2 * Math.sin(this.t * 15); const S = b.mode === 'swoop' ? 1.7 : 1.45;
    const body = (ox: number, oy: number, color: string): void => { c.save(); c.translate(b.x + ox, b.y + oy); c.rotate(a); c.scale(S, S); c.fillStyle = color; for (const side of [-1, 1]) { c.save(); c.scale(side * beat, 1); c.beginPath(); c.moveTo(0, -7); c.quadraticCurveTo(12, -16, 30, -5); c.quadraticCurveTo(26, 2, 27, 9); c.quadraticCurveTo(20, 3, 16, 10); c.quadraticCurveTo(10, 4, 0, 12); c.fill(); c.restore(); } c.beginPath(); c.ellipse(0, 1, 5, 10, 0, 0, TAU); c.moveTo(-5, -6); c.lineTo(-5.5, -15); c.lineTo(0, -10); c.lineTo(5.5, -15); c.lineTo(5, -6); c.fill(); c.restore(); };
    body(14, 26, fade(p.shadow, 0.4)); body(0, 0, mix(p.ink, p.ground[2], 0.12));
    c.save(); c.translate(b.x, b.y); c.rotate(a); c.scale(S, S); c.fillStyle = VOICE[LOW]; c.beginPath(); c.arc(-2.2, -6, 1.5, 0, TAU); c.arc(2.2, -6, 1.5, 0, TAU); c.fill(); c.restore();
  }

  /** The coda: the valley dark but for the eye and the moth. */
  private hush(p: Palette): void { const c = this.c; const v = c.createRadialGradient(0, 0, 90, 0, 0, 620); v.addColorStop(0, fade(p.shadow, 0)); v.addColorStop(1, p.shadow); c.globalAlpha = this.dim * 0.72; c.fillStyle = v; const w = this.canvas.width / this.scale; const h = this.canvas.height / this.scale; c.fillRect(-w, -h, w * 2, h * 2); c.globalAlpha = 1; }

  private drawRipples(): void { const c = this.c; for (const r of this.ripples) { const t = r.age / r.life; const e = 1 - (1 - t) ** 3; c.globalAlpha = 1 - t; c.strokeStyle = r.color; c.lineWidth = r.width * (1 - t * 0.5); c.beginPath(); c.arc(r.x, r.y, r.from + (r.to - r.from) * e, 0, TAU); c.stroke(); } c.globalAlpha = 1; }
  private drawScraps(p: Palette): void { const c = this.c; for (const s of this.scraps) { const t = s.age / s.life; const tilt = Math.cos(s.a * 2.3) * 0.7 + 0.3; const lift = 7 * (1 - t); for (const pass of [0, 1]) { c.save(); c.globalAlpha = (1 - t * t) * (pass ? 1 : 0.35); c.translate(s.x + (pass ? 0 : lift * 0.6), s.y + (pass ? 0 : lift)); c.rotate(s.a); c.scale(1, tilt); c.fillStyle = pass ? s.color : p.shadow; c.fillRect(-s.size / 2, -s.size / 2, s.size, s.size * 0.8); c.restore(); } } c.globalAlpha = 1; }

  /** Morning: every note you caught, in order, wound around the sleeping keep. */
  private songSpiral(g: Game): void {
    const c = this.c; const n = this.replay.length; if (!n) return;
    const at = (i: number): [number, number] => { const u = i / Math.max(24, n - 1); const a = Math.sqrt(u) * TAU * 3; const r = 74 + Math.sqrt(u) * 286; return [Math.sin(a) * r, -Math.cos(a) * r]; };
    // A thread, pulled along by the tune.
    let head = 0; while (head < n - 1 && this.replay[head + 1]!.at <= g.since) head++;
    const next = this.replay[head + 1]; const part = next ? clamp01((g.since - this.replay[head]!.at) / Math.max(0.01, next.at - this.replay[head]!.at)) : 0;
    if (g.since > this.replay[0]!.at) { c.strokeStyle = '#c0506a'; c.globalAlpha = 0.55; c.lineWidth = 1.8; c.beginPath(); for (let k = 0; k <= (head + part) * 6; k++) c.lineTo(...at(k / 6)); c.stroke(); c.globalAlpha = 1; }
    for (let i = 0; i < n; i++) {
      const s = this.replay[i]!; const since = g.since - s.at; if (since < 0) break;
      const pop = 1 + 0.9 * Math.max(0, 1 - since * 2.2); const size = [12, 9.5, 8, 8][s.voice]! * pop * smooth(since * 9); const [x, y] = at(i);
      c.fillStyle = 'rgba(122,58,99,0.25)'; c.beginPath(); c.arc(x + 2.5, y + 4, size, 0, TAU); c.fill();
      c.fillStyle = VOICE_DAY[s.voice]; c.beginPath(); c.arc(x, y, size, 0, TAU); c.fill();
      if (s.clean) { c.fillStyle = '#fff6e2'; c.beginPath(); c.arc(x, y, size * 0.36, 0, TAU); c.fill(); }
    }
  }
}
