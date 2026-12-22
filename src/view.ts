// Cut paper, seen from above, lit by a lantern. Flat fills and hard shadows
// only: no glow, no additive light. The brightest thing on the table is
// always something that is singing.
import { HEART, HIGH, LOW, MID, TAU, rng } from './score.ts';
import type { Voice } from './score.ts';
import { TUNE, polar, turnTo } from './sim.ts';
import type { Bolt, Game, GameEvent, Held, Note } from './sim.ts';

interface Palette { ground: string[]; stone: string; shade: string; tree: string; ink: string; }
const NIGHTS: Palette[] = [
  { ground: ['#30355a', '#3a406a', '#474d78', '#565b87', '#676a96'], stone: '#dccbbb', shade: '#ab99a0', tree: '#2a3052', ink: '#20243f' },
  { ground: ['#1d3a40', '#25474c', '#305659', '#3e6766', '#4f7974'], stone: '#dcd3b2', shade: '#a3a68d', tree: '#19343a', ink: '#12272c' },
  { ground: ['#1b2039', '#232a48', '#2d3658', '#3a4569', '#4a557b'], stone: '#c2c5d6', shade: '#878dac', tree: '#171c33', ink: '#101428' },
  { ground: ['#3a2239', '#482c45', '#583852', '#6a4760', '#7d586f'], stone: '#e0c4b2', shade: '#aa8890', tree: '#321d32', ink: '#241425' },
  { ground: ['#2c3355', '#444564', '#625572', '#84677d', '#a67c84'], stone: '#eddac3', shade: '#ba9b9b', tree: '#2a2d4b', ink: '#231f38' },
];
const DAWN: Palette = { ground: ['#d99a80', '#e6ae8c', '#efc29c', '#f5d5b0', '#f9e5c8'], stone: '#fdf3df', shade: '#dcb49c', tree: '#c58272', ink: '#6b4650' };
//                     low        mid        high       heart
const VOICE = ['#d5583e', '#eda93b', '#8fd0bd', '#f6ead0'] as const;
const VOICE_DARK = ['#8e3630', '#a8702c', '#4f8b84', '#8f8272'] as const;
const PAPER = '#f6ead0';

interface Fall { wall: number; angle: number; half: number; age: number; spin: number; voice: number; delay: number; }
interface Scrap { x: number; y: number; vx: number; vy: number; a: number; spin: number; age: number; life: number; size: number; color: string; }
interface Ripple { x: number; y: number; age: number; life: number; from: number; to: number; color: string; width: number; }

export interface ReplayNote { at: number; voice: Voice; clean: boolean; pitch: number; }

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const smooth = (v: number): number => { const t = clamp01(v); return t * t * (3 - 2 * t); };

export class View {
  scale = 1; cx = 0; cy = 0;
  calm = false; // reduced motion
  replay: ReplayNote[] = [];
  private c: CanvasRenderingContext2D;
  private grounds = new Map<string, HTMLCanvasElement>();
  private night = 0; private from = 0; private fade = 1;
  private falls: Fall[] = [];
  private scraps: Scrap[] = [];
  private ripples: Ripple[] = [];
  private flash = new Map<number, number>();
  private t = 0;
  private lid = 0; private blink = 0; private startle = 0; private look = { x: 0, y: 0 };
  private face = 0; private spread = 0; private shake = 0; private dark = 0; private wakeFlash = 0;
  private trail: { x: number; y: number }[] = [];
  private houses: { x: number; y: number; s: number; a: number; order: number }[] = [];
  private random = rng(77);
  private pan = 0; private pad = 0;

  constructor(private canvas: HTMLCanvasElement) {
    const c = canvas.getContext('2d', { alpha: false }); if (!c) throw new Error('Canvas 2D is unavailable.');
    this.c = c;
    const r = rng(5);
    // Placed by hand: a hamlet to the east, outliers west, more above and below for tall screens.
    for (const [x, y] of [[548, -214], [604, -168], [528, -152], [622, 40], [560, 86], [486, 214], [566, 250], [634, 214], [-602, -232], [-540, -262], [780, -90], [836, 130],
      [-170, -560], [-96, -520], [140, -610], [210, -545], [-220, 545], [-130, 610], [110, 560], [196, 500]] as const) this.houses.push({ x, y, s: 0.85 + r() * 0.45, a: (r() - 0.5) * 0.45, order: r() });
  }

  /** Corners where words go. Nothing is built or planted there. */
  private written(x: number, y: number, room: number): boolean { return (y < room - 325 && Math.abs(x) > 300) || (x < -330 && y > 130 - room) || (x < -400 && y > -100 - room); }

  resize(): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, window.innerWidth); const h = Math.max(1, window.innerHeight);
    this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr);
    this.scale = Math.min(w, h) * dpr / 800; this.pad = w > h * 1.25 ? Math.round(this.canvas.width * 0.12) : 0; this.pan = this.pad; this.cx = this.canvas.width / 2 + this.pan; this.cy = this.canvas.height / 2;
    this.grounds.clear();
  }
  toScreen(p: { x: number; y: number }): { x: number; y: number } { const d = this.canvas.width / Math.max(1, window.innerWidth); return { x: (this.cx + p.x * this.scale) / d, y: (this.cy + p.y * this.scale) / d }; }
  get cssScale(): number { return Math.min(window.innerWidth, window.innerHeight) / 800; }

  /** Cross-fade to a movement's night; -1 is morning. */
  setNight(index: number, quick = false): void { const n = index < 0 ? -1 : index % NIGHTS.length; if (n === this.night) return; this.from = this.night; this.night = n; this.fade = quick ? 1 : 0; }
  private palette(n: number): Palette { return n < 0 ? DAWN : NIGHTS[n]!; }

  // ---- events ------------------------------------------------------------
  event(e: GameEvent, g: Game): void {
    switch (e.type) {
      case 'begin': this.falls = []; this.dark = 0; this.wakeFlash = 0; break;
      case 'pluck': if (e.voice !== HEART) this.flash.set(e.voice * 100 + e.pane, 1); this.startle = Math.max(this.startle, e.voice === HEART ? 1 : 0.35); break;
      case 'break': {
        this.falls.push({ wall: e.wall, angle: e.angle, half: Math.PI / g.m.steps, age: 0, spin: this.random() - 0.5, voice: e.pitch >= 0 ? e.wall : -1, delay: 0 });
        const r = TUNE.wall[e.wall]!; const x = Math.sin(e.angle) * r; const y = -Math.cos(e.angle) * r;
        this.scatter(x, y, e.pitch >= 0 ? 7 : 4, [this.palette(this.night).stone, e.pitch >= 0 ? VOICE[e.wall]! : this.palette(this.night).shade], 90);
        if (e.pitch >= 0) this.ripple(x, y, 14, 62, VOICE[e.wall]!, 0.7, 3);
        this.shake = Math.max(this.shake, 0.3);
        break;
      }
      case 'coda': for (const wall of g.walls) for (let i = 0; i < g.m.steps; i++) {
        const a = ((i + g.rotation(wall, g.step)) / g.m.steps) * TAU;
        if (!this.falls.some((f) => f.wall === wall.voice && Math.abs(turnTo(f.angle, a)) < 0.05) && !this.gone.has(wall.voice * 100 + i)) this.falls.push({ wall: wall.voice, angle: a, half: Math.PI / g.m.steps, age: 0, spin: this.random() - 0.5, voice: -1, delay: this.random() * 0.7 });
      } break;
      case 'catch': this.ripple(e.x, e.y, 30, 12, VOICE[e.voice], 0.22, 3); if (e.clean) this.ripple(e.x, e.y, 22, 54, PAPER, 0.45, 2.5); break;
      case 'throw': this.scatter(g.moth.x, g.moth.y, 4, [PAPER], 60); break;
      case 'blink': this.blink = 1; this.shake = Math.max(this.shake, 0.5); break;
      case 'heart': this.blink = 1; this.ripple(0, 0, 40, 260, PAPER, 1.1, 3); break;
      case 'brush': this.shake = Math.max(this.shake, 0.6); this.scatter(e.x, e.y, 5, [PAPER, '#cbb993'], 90); break;
      case 'spent': this.scatter(e.x, e.y, 3, [PAPER], 50); break;
      case 'hit': this.shake = 1; this.scatter(e.x, e.y, 9, [PAPER, '#cbb993', VOICE[e.voice]], 130); break;
      case 'wake': this.wakeFlash = 1; break;
      default: break;
    }
    if (e.type === 'break') this.gone.add(e.wall * 100 + e.pane);
    if (e.type === 'begin') this.gone.clear();
  }
  private gone = new Set<number>();
  private scatter(x: number, y: number, n: number, colors: string[], speed: number): void {
    if (this.scraps.length > 160) return;
    for (let i = 0; i < n; i++) { const a = this.random() * TAU; const v = speed * (0.3 + this.random()); this.scraps.push({ x, y, vx: Math.sin(a) * v, vy: -Math.cos(a) * v, a, spin: (this.random() - 0.5) * 9, age: 0, life: 0.6 + this.random() * 0.7, size: 3 + this.random() * 4, color: colors[i % colors.length]! }); }
  }
  private ripple(x: number, y: number, from: number, to: number, color: string, life: number, width: number): void { this.ripples.push({ x, y, age: 0, life, from, to, color, width }); }

  // ---- frame -------------------------------------------------------------
  draw(g: Game, dt: number): void {
    this.t += dt; this.advance(g, dt);
    const c = this.c; const p = this.palette(this.night);
    c.setTransform(1, 0, 0, 1, 0, 0);
    if (this.fade < 1) { c.drawImage(this.ground(this.from), Math.round(this.pan) - this.pad, 0); c.globalAlpha = smooth(this.fade); }
    c.drawImage(this.ground(this.night), Math.round(this.pan) - this.pad, 0); c.globalAlpha = 1;
    const jolt = this.calm ? 0 : this.shake * this.shake * 7;
    c.setTransform(this.scale, 0, 0, this.scale, this.cx + Math.sin(this.t * 71) * jolt * this.scale, this.cy + Math.cos(this.t * 59) * jolt * this.scale);
    c.lineCap = 'round'; c.lineJoin = 'round';

    this.village(g, p);
    if (g.state === 'dawn') this.songSpiral(g);
    this.footprints(p);
    this.lanterns(g);
    for (const wall of g.walls) this.wall(g, wall.voice, p);
    this.drawFalls(p);
    this.keep(g, p);
    for (const n of g.notes) this.note(n, g.state === 'title' ? 0.85 : 1, p);
    if (this.dark > 0.01) this.dim(p);
    this.drawRipples();
    for (const b of g.bolts) this.bolt(b, p);
    if (g.state !== 'title') this.moth(g, p);
    this.drawScraps();
  }

  private advance(g: Game, dt: number): void {
    // On the title the castle steps aside for its name.
    this.pan += ((g.state === 'title' ? this.pad : 0) - this.pan) * (1 - Math.exp(-dt * 2.6)); this.cx = this.canvas.width / 2 + this.pan;
    this.fade = Math.min(1, this.fade + dt / 2.4);
    this.shake = Math.max(0, this.shake - dt * 2.6); this.blink = Math.max(0, this.blink - dt * 1.6); this.startle = Math.max(0, this.startle - dt * 3);
    this.wakeFlash = Math.max(0, this.wakeFlash - dt * 0.5);
    for (const [k, v] of this.flash) if (v <= dt * 3) this.flash.delete(k); else this.flash.set(k, v - dt * 3);
    const lids = g.state === 'hush' || g.state === 'dawn' ? 1 : g.state === 'wake' ? -0.15 : g.coda ? 0.42 + 0.3 * (1 - g.heart / g.m.heart) : 0.02 + 0.34 * (1 - g.litLeft / g.litTotal);
    this.lid += (lids - this.lid) * (1 - Math.exp(-dt * (lids > 0.9 ? 1.6 : 4)));
    this.dark += ((g.coda && g.state === 'play' ? 1 : 0) - this.dark) * (1 - Math.exp(-dt * 1.4));
    const aim = polar(g.moth.x, g.moth.y);
    this.look.x += (Math.sin(aim.angle) * 7 - this.look.x) * (1 - Math.exp(-dt * 7)); this.look.y += (-Math.cos(aim.angle) * 6 - this.look.y) * (1 - Math.exp(-dt * 7));
    this.face += turnTo(this.face, aim.angle) * (1 - Math.exp(-dt * 12));
    this.spread += ((g.open ? 1 : 0) - this.spread) * (1 - Math.exp(-dt * (g.open ? 30 : 16)));
    this.trail.unshift({ x: g.moth.x, y: g.moth.y }); this.trail.length = Math.min(this.trail.length, 30);
    for (const f of this.falls) f.age += dt; this.falls = this.falls.filter((f) => f.age < f.delay + 0.9);
    for (const s of this.scraps) { s.age += dt; s.x += s.vx * dt; s.y += s.vy * dt; const k = Math.exp(-dt * 3.2); s.vx *= k; s.vy *= k; s.a += s.spin * dt; } this.scraps = this.scraps.filter((s) => s.age < s.life);
    for (const r of this.ripples) r.age += dt; this.ripples = this.ripples.filter((r) => r.age < r.life);
  }

  /** The countryside: contour sheets of paper, stacked. Painted once per night. */
  private ground(n: number): HTMLCanvasElement {
    const key = String(n); const hit = this.grounds.get(key); if (hit) return hit;
    for (const k of this.grounds.keys()) if (k !== String(this.from) && k !== String(this.night)) this.grounds.delete(k);
    const p = this.palette(n); const canvas = document.createElement('canvas'); canvas.width = this.canvas.width + this.pad * 2; canvas.height = this.canvas.height;
    const c = canvas.getContext('2d')!; const r = rng(300 + (n + 1) * 17);
    c.fillStyle = p.ground[0]!; c.fillRect(0, 0, canvas.width, canvas.height);
    c.setTransform(this.scale, 0, 0, this.scale, canvas.width / 2, this.cy);
    const sheet = (radius: number, wobble: number, color: string, drop: number): void => {
      const phase = [r() * TAU, r() * TAU, r() * TAU];
      const trace = (dx: number, dy: number): void => { c.beginPath(); for (let i = 0; i <= 160; i++) { const a = (i / 160) * TAU; const d = radius * (1 + wobble * (Math.sin(a * 2 + phase[0]!) + 0.6 * Math.sin(a * 3 + phase[1]!) + 0.35 * Math.sin(a * 7 + phase[2]!))); c.lineTo(Math.sin(a) * d + dx, -Math.cos(a) * d + dy); } c.closePath(); };
      for (let i = 3; i > 0; i--) { trace(drop * i / 3, drop * 1.5 * i / 3); c.fillStyle = `rgba(12,10,30,${n < 0 ? 0.045 : 0.085})`; c.fill(); }
      trace(0, 0); c.fillStyle = color; c.fill();
    };
    sheet(1000, 0.07, p.ground[1]!, 14); sheet(740, 0.075, p.ground[2]!, 13); sheet(505, 0.05, p.ground[3]!, 12); sheet(384, 0, p.ground[4]!, 9);
    // The garden path: stand here and a chord arrives together.
    c.fillStyle = p.ground[3]!;
    for (let i = 0; i < 72; i++) { const a = (i / 72) * TAU; c.save(); c.translate(Math.sin(a) * TUNE.chordRadius, -Math.cos(a) * TUNE.chordRadius); c.rotate(a + (r() - 0.5) * 0.3); c.globalAlpha = 0.8; c.beginPath(); c.roundRect(-5.5, -3, 11, 6, 2.5); c.fill(); c.restore(); }
    c.fillStyle = p.ground[3]!; c.beginPath(); c.arc(0, 0, 172, 0, TAU); c.fill();
    // Woods, never where the moth flies.
    const wood = (x: number, y: number): void => { for (let i = 0; i < 9; i++) { const a = r() * TAU; const d = r() * 34; const s = 9 + r() * 12; const tx = x + Math.sin(a) * d; const ty = y + Math.cos(a) * d; c.fillStyle = 'rgba(10,8,26,0.2)'; c.beginPath(); c.arc(tx + 4, ty + 6, s, 0, TAU); c.fill(); c.fillStyle = i % 3 ? p.tree : p.ground[1]!; c.beginPath(); c.arc(tx, ty, s, 0, TAU); c.fill(); } };
    const reach = Math.max(canvas.width, canvas.height) / this.scale / 2 + 60;
    for (let i = 0; i < 90; i++) { const a = r() * TAU; const d = 450 + Math.pow(r(), 0.7) * reach; const x = Math.sin(a) * d; const y = -Math.cos(a) * d; if (!this.written(x, y, 75) && !this.houses.some((h) => Math.hypot(h.x - x, h.y - y) < 62)) wood(x, y); }
    // Paper tooth.
    c.setTransform(1, 0, 0, 1, 0, 0);
    const grain = document.createElement('canvas'); grain.width = grain.height = 256; const gc = grain.getContext('2d')!; const data = gc.createImageData(256, 256);
    for (let i = 0; i < data.data.length; i += 4) { const v = r() < 0.5 ? 0 : 255; data.data[i] = data.data[i + 1] = data.data[i + 2] = v; data.data[i + 3] = r() * 13; }
    gc.putImageData(data, 0, 0); c.fillStyle = c.createPattern(grain, 'repeat')!; c.fillRect(0, 0, canvas.width, canvas.height);
    this.grounds.set(key, canvas); return canvas;
  }

  /** Nobody in the valley can sleep either. Their lamps go out as the song thins. */
  private village(g: Game, p: Palette): void {
    const c = this.c; const awake = g.state === 'hush' || g.state === 'dawn' ? 0 : g.state === 'wake' ? 1 : g.coda ? 0.12 : 0.15 + 0.85 * g.litLeft / g.litTotal;
    for (const h of this.houses) {
      c.save(); c.translate(h.x, h.y); c.rotate(h.a); c.scale(h.s, h.s);
      c.fillStyle = 'rgba(10,8,26,0.25)'; c.fillRect(-13, -8, 34, 28);
      c.fillStyle = p.shade; c.fillRect(-17, -13, 34, 13); c.fillStyle = p.stone; c.fillRect(-17, 0, 34, 13);
      c.fillStyle = h.order < awake ? VOICE[MID] : p.ink; c.globalAlpha = h.order < awake ? 1 : 0.35; c.fillRect(-10, 3.5, 6, 6); c.fillRect(4, 3.5, 6, 6);
      c.restore();
    }
  }

  private arc(r: number, a0: number, a1: number): void { this.c.arc(0, 0, r, a0 - Math.PI / 2, a1 - Math.PI / 2, a1 < a0); }
  private slab(r: number, thick: number, a: number, half: number): void { const c = this.c; c.beginPath(); this.arc(r + thick / 2, a - half, a + half); this.arc(r - thick / 2, a + half, a - half); c.closePath(); }

  private footprints(p: Palette): void {
    const c = this.c; c.fillStyle = p.ground[2]!; c.globalAlpha = 0.45;
    for (const r of TUNE.wall) { c.beginPath(); this.arc(r + 10, 0, TAU); c.moveTo(r - 10, 0); c.arc(0, 0, r - 10, 0, TAU, true); c.fill(); }
    c.globalAlpha = 1;
  }

  /** The hands: a lantern beam that wakes each window it crosses. */
  private lanterns(g: Game): void {
    if (g.coda || g.state === 'hush' || g.state === 'dawn') return;
    const c = this.c; const still = g.step < g.calmUntil && g.time > 0;
    for (const h of g.m.hands) {
      const a = g.handAngle(h);
      c.fillStyle = PAPER;
      for (let i = 0; i < 4; i++) { c.globalAlpha = still ? 0.02 : 0.055; c.beginPath(); c.moveTo(0, 0); this.arc(388, a, a - h.dir * (0.09 + i * 0.12)); c.closePath(); c.fill(); }
      c.globalAlpha = still ? 0.25 : 0.75; c.strokeStyle = PAPER; c.lineWidth = 2; c.beginPath(); c.moveTo(Math.sin(a) * 170, -Math.cos(a) * 170); c.lineTo(Math.sin(a) * 386, -Math.cos(a) * 386); c.stroke();
      c.globalAlpha = 1;
    }
  }

  private wall(g: Game, voice: 0 | 1 | 2, p: Palette): void {
    const c = this.c; const w = g.walls[voice]!; const n = g.m.steps; const T = TUNE.thickness;
    let rot = g.rotation(w, g.step);
    if (w.turn && g.step > 0) { const since = g.time - Math.floor(g.step / g.m.every) * g.m.every * g.m.beat; const k = clamp01(since / 0.17); const back = 1 - Math.pow(1 - k, 3) * (1 - 1.4 * k); rot -= w.turn * (1 - back); }
    const half = Math.PI / n; const gap = 1.6 / w.radius;
    const merlons = (a: number): void => { if (voice !== LOW) return; const y = -w.radius - T / 2; for (const k of n === 12 ? [-24, -8, 8, 24] : [-18, 0, 18]) { c.save(); c.rotate(a + k / w.radius); c.fillRect(-5, y - 5, 10, 7); c.restore(); } };
    // One shadow sheet beneath, then the faces.
    c.save(); c.translate(4, 6.5); c.fillStyle = 'rgba(14,10,32,0.32)';
    for (let i = 0; i < n; i++) if (w.panes[i]!.up) { this.slab(w.radius, T, ((i + rot) / n) * TAU, half - gap); c.fill(); merlons(((i + rot) / n) * TAU); }
    c.restore();
    for (let i = 0; i < n; i++) {
      const q = w.panes[i]!; if (!q.up) continue;
      const a = ((i + rot) / n) * TAU; const f = this.flash.get(voice * 100 + i) ?? 0; const r = w.radius + f * f * 4;
      this.slab(r, T, a, half - gap); c.fillStyle = p.stone; c.fill(); merlons(a);
      this.slab(r - T / 2 + 3, 6, a, half - gap); c.fillStyle = p.shade; c.fill();
      if (q.pitch < 0) continue;
      const lit = g.state === 'wake' ? PAPER : f > 0.55 ? PAPER : VOICE[voice];
      c.save(); c.rotate(a); c.translate(0, -r - 2.5); c.fillStyle = p.ink; this.window(voice, 1.32 + f * 0.3); c.fill(); c.fillStyle = lit; this.window(voice, 1 + f * 0.3); c.fill(); c.restore();
    }
  }
  /** Each voice has its own window: a long slit, an arch, a rose. */
  private window(voice: number, s: number): void {
    const c = this.c; c.beginPath();
    if (voice === LOW) c.roundRect(-14 * s, -3.6 * s, 28 * s, 7.2 * s, 3.6 * s);
    else if (voice === MID) { c.arc(0, 0.5, 6.4 * s, Math.PI, 0); c.lineTo(6.4 * s, 4.4 * s); c.lineTo(-6.4 * s, 4.4 * s); c.closePath(); }
    else c.arc(0, 0, 5 * s, 0, TAU);
  }

  private drawFalls(p: Palette): void {
    const c = this.c;
    for (const f of this.falls) {
      const t = clamp01((f.age - f.delay) / 0.85); const r = TUNE.wall[f.wall]!; const e = t * t;
      c.save(); c.rotate(f.angle); c.translate(f.spin * 26 * t, -r - 12 * t); c.rotate(f.spin * 1.5 * e); c.scale(1 - 0.42 * e, 1 - 0.7 * e);
      const h = f.half - 1.6 / r; const slab = (): void => { c.beginPath(); c.arc(0, r, r + 12, -Math.PI / 2 - h, -Math.PI / 2 + h); c.arc(0, r, r - 12, -Math.PI / 2 + h, -Math.PI / 2 - h, true); c.closePath(); };
      c.globalAlpha = 1 - smooth((t - 0.55) / 0.45);
      c.save(); c.translate(4 * (1 - t), 6.5 * (1 - t)); c.fillStyle = 'rgba(14,10,32,0.32)'; slab(); c.fill(); c.restore();
      c.fillStyle = t < 0.5 ? p.stone : p.shade; slab(); c.fill();
      if (f.voice >= 0) { c.fillStyle = t < 0.12 ? PAPER : p.ink; this.window(f.voice, 1); c.fill(); }
      c.restore();
    }
    c.globalAlpha = 1;
  }

  /** The keep is an eye, and the eye is tired. */
  private keep(g: Game, p: Palette): void {
    const c = this.c; const R = 41 + (g.coda ? this.startle * 2 : 0); const asleep = g.state === 'hush' || g.state === 'dawn';
    const tower = (dx: number, dy: number, color: string): void => { c.fillStyle = color; c.beginPath(); for (let i = 0; i < 48; i++) { const a = (i / 48) * TAU; const d = R + (Math.floor(i / 2) % 2 ? 0 : 5); c.lineTo(dx + Math.sin(a) * d, dy - Math.cos(a) * d); } c.closePath(); c.fill(); };
    tower(5, 8, 'rgba(14,10,32,0.35)'); tower(0, 0, p.stone);
    c.fillStyle = p.shade; c.beginPath(); c.arc(0, 0, R - 4, 0, TAU); c.fill();
    c.save(); c.beginPath(); c.arc(0, 0, 31, 0, TAU); c.clip();
    c.fillStyle = PAPER; c.fillRect(-32, -32, 64, 64);
    const wide = this.startle * 1.6;
    c.fillStyle = VOICE_DARK[LOW]; c.beginPath(); c.arc(this.look.x, this.look.y, 16.5 + wide, 0, TAU); c.fill();
    c.fillStyle = VOICE[LOW]; c.beginPath(); c.arc(this.look.x, this.look.y, 13 + wide, 0, TAU); c.fill();
    c.fillStyle = p.ink; c.beginPath(); c.arc(this.look.x, this.look.y, 8.5 - wide, 0, TAU); c.fill();
    c.fillStyle = PAPER; c.beginPath(); c.arc(this.look.x - 4, this.look.y - 4.5, 2.6, 0, TAU); c.fill();
    const breathe = asleep ? 0 : 0.02 * Math.sin(this.t * 1.7);
    const shut = clamp01(Math.max(this.lid + breathe, Math.sin(Math.PI * clamp01(this.blink)) ** 0.6));
    const top = -33 + 40 * shut; const low = 33 - 26 * shut;
    c.fillStyle = 'rgba(14,10,32,0.25)'; c.beginPath(); c.moveTo(-34, -36); c.lineTo(34, -36); c.lineTo(34, top - 6); c.quadraticCurveTo(0, top + 14, -34, top - 6); c.fill();
    c.fillStyle = p.stone; c.beginPath(); c.moveTo(-34, -36); c.lineTo(34, -36); c.lineTo(34, top - 9); c.quadraticCurveTo(0, top + 9, -34, top - 9); c.fill();
    c.beginPath(); c.moveTo(-34, 36); c.lineTo(34, 36); c.lineTo(34, low - 5); c.quadraticCurveTo(0, low + 9, -34, low - 5); c.fill();
    c.restore();
    if (shut > 0.93) { c.strokeStyle = p.ink; c.lineWidth = 2.6; c.beginPath(); c.moveTo(-24, 0); c.quadraticCurveTo(0, 15, 24, 0); for (const [x, y, dx] of [[-15, 5.4, -4], [-5, 7.6, -1.4], [5, 7.6, 1.4], [15, 5.4, 4]] as const) { c.moveTo(x, y); c.lineTo(x + dx, y + 6.5); } c.stroke(); }
  }

  private note(n: Note, alpha: number, p: Palette): void {
    const c = this.c; const edge = 1 - clamp01((n.r - TUNE.far - 14) / 46); if (edge <= 0) return;
    const w = TUNE.width[n.voice]!; const young = clamp01((n.r - (n.voice === HEART ? TUNE.keep : TUNE.wall[n.voice]!)) / 26);
    c.save(); c.globalAlpha = alpha * edge; c.rotate(n.angle);
    const shape = (color: string, dx: number, dy: number, grow: number): void => {
      c.save(); c.rotate(-n.angle); c.translate(dx, dy); c.rotate(n.angle);
      if (n.voice === LOW || n.voice === MID) {
        const T = (n.voice === LOW ? 15 : 11) + grow; const half = w * (0.35 + 0.65 * young);
        c.strokeStyle = color; c.lineWidth = T; c.beginPath(); this.arc(n.r, -half + T / 2 / n.r, half - T / 2 / n.r); c.stroke();
      } else if (n.voice === HIGH) { const s = 11 + grow / 2; c.fillStyle = color; c.beginPath(); c.moveTo(0, -n.r - s * 1.25); c.lineTo(s, -n.r + 2); c.lineTo(0, -n.r + s); c.lineTo(-s, -n.r + 2); c.closePath(); c.fill(); }
      else { const s = 9 + grow / 2; c.fillStyle = color; c.beginPath(); c.arc(0, -n.r, s, 0, TAU); c.fill(); }
      c.restore();
    };
    shape('rgba(14,10,32,0.3)', 4, 6, 0); shape(p.ink, 0, 0, 3.5); shape(VOICE[n.voice], 0, 0, 0);
    if (n.voice === HEART) { c.strokeStyle = VOICE[LOW]; c.lineWidth = 3; c.beginPath(); c.arc(0, -n.r, 4, 0, TAU); c.stroke(); }
    c.restore();
  }

  private token(h: Held, x: number, y: number, s: number, p: Palette): void {
    const c = this.c; c.save(); c.translate(x, y);
    if (h.clean) { c.strokeStyle = PAPER; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, 9 * s, 0, TAU); c.stroke(); }
    c.fillStyle = p.ink; c.beginPath(); c.arc(0, 0, 6.6 * s, 0, TAU); c.fill(); c.fillStyle = VOICE[h.voice]; c.beginPath(); c.arc(0, 0, 5 * s, 0, TAU); c.fill(); c.restore();
  }

  private bolt(b: Bolt, p: Palette): void {
    const c = this.c; const s = 0.8 + 0.17 * Math.min(6, b.power);
    c.save(); c.translate(b.x, b.y); c.rotate(b.angle + Math.PI);
    const dart = (color: string, dx: number, dy: number): void => { c.fillStyle = color; c.beginPath(); c.moveTo(dx, dy - 17 * s); c.lineTo(dx + 9 * s, dy + 11 * s); c.lineTo(dx, dy + 5 * s); c.lineTo(dx - 9 * s, dy + 11 * s); c.closePath(); c.fill(); };
    c.save(); c.rotate(-b.angle - Math.PI); c.translate(5, 8); c.rotate(b.angle + Math.PI); dart('rgba(14,10,32,0.3)', 0, 0); c.restore();
    for (let i = 1; i < 4; i++) { c.globalAlpha = 0.24 / i; dart(PAPER, 0, i * 17); } c.globalAlpha = 1;
    dart(PAPER, 0, 0); c.fillStyle = '#d8c7a0'; c.beginPath(); c.moveTo(0, -17 * s); c.lineTo(9 * s, 11 * s); c.lineTo(0, 5 * s); c.closePath(); c.fill();
    b.notes.forEach((h, i) => this.token(h, (i - (b.notes.length - 1) / 2) * 12, 18 * s, 0.75, p));
    c.restore();
  }

  private moth(g: Game, p: Palette): void {
    const c = this.c; const m = g.moth; const o = this.spread; const speed = Math.hypot(m.vx, m.vy);
    if (g.hurt > 0 && Math.floor(g.hurt * 11) % 2) c.globalAlpha = 0.45;
    const alpha = c.globalAlpha;
    // Dust from the wings.
    if (!this.calm) { c.fillStyle = PAPER; for (let i = 6; i < this.trail.length; i += 6) { const q = this.trail[i]!; c.globalAlpha = alpha * 0.32 * (1 - i / 30); c.beginPath(); c.arc(q.x, q.y, 2.6 - i * 0.06, 0, TAU); c.fill(); } c.globalAlpha = alpha; }
    if (o > 0.02) { // how far the wings reach, and how much breath is left in them
      const R = 27 + 7 * o; c.globalAlpha = alpha * 0.2 * o; c.fillStyle = PAPER; c.beginPath(); c.arc(m.x, m.y, R, 0, TAU); c.fill(); c.globalAlpha = alpha * o;
      c.strokeStyle = g.open && g.openFor <= TUNE.clean ? VOICE[MID] : PAPER; c.lineWidth = 3; c.beginPath(); c.arc(m.x, m.y, R, -Math.PI / 2, -Math.PI / 2 + TAU * clamp01(g.breath / TUNE.breath)); c.stroke(); c.globalAlpha = alpha;
    } else if (g.breath < TUNE.breath * 0.96) { c.globalAlpha = alpha * 0.5; c.strokeStyle = PAPER; c.lineWidth = 2; c.beginPath(); c.arc(m.x, m.y, 27, -Math.PI / 2, -Math.PI / 2 + TAU * clamp01(g.breath / TUNE.breath)); c.stroke(); c.globalAlpha = alpha; }
    const beat = this.calm ? 0.9 : Math.cos(this.t * (11 + speed * 0.035)); const flap = o > 0.4 ? 1 : 0.76 + 0.24 * beat;
    const S = 1.26 + 0.42 * o;
    const wings = (fore: string, hind: string, detail: boolean): void => {
      for (const side of [-1, 1]) {
        c.save(); c.scale(side * flap * S, S);
        c.fillStyle = hind; c.beginPath(); c.moveTo(1, 2); c.bezierCurveTo(12, 2, 17, 11, 11, 17); c.bezierCurveTo(6, 20, 2, 13, 1, 7); c.fill();
        c.fillStyle = fore; c.beginPath(); c.moveTo(1, -5); c.bezierCurveTo(8, -13, 20, -15, 23, -9); c.bezierCurveTo(23, -1, 13, 6, 1, 4); c.fill();
        if (detail) { c.fillStyle = VOICE_DARK[MID]; c.beginPath(); c.arc(14, -6, 2.4 + o * 1.4, 0, TAU); c.fill(); c.fillStyle = p.ink; c.beginPath(); c.arc(14, -6, 1.1 + o * 0.8, 0, TAU); c.fill(); }
        c.restore();
      }
    };
    c.save(); c.translate(m.x + 7, m.y + 11); c.rotate(this.face + Math.PI); wings('rgba(14,10,32,0.28)', 'rgba(14,10,32,0.28)', false); c.restore();
    c.save(); c.translate(m.x, m.y); c.rotate(this.face + Math.PI);
    wings(PAPER, '#dcc9a0', true);
    c.fillStyle = '#6d4b42'; c.beginPath(); c.ellipse(0, 2, 3.4 * S, 9 * S, 0, 0, TAU); c.fill(); c.fillStyle = '#8f6656'; c.beginPath(); c.arc(0, -6 * S, 3.6 * S, 0, TAU); c.fill();
    c.strokeStyle = '#8f6656'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(-1.5, -9 * S); c.quadraticCurveTo(-3, -14 * S, -8, -16 * S); c.moveTo(1.5, -9 * S); c.quadraticCurveTo(3, -14 * S, 8, -16 * S); c.stroke();
    c.restore();
    g.held.forEach((h, i) => { const a = this.face + (i - 1) * 0.75; this.token(h, m.x + Math.sin(a) * 45, m.y - Math.cos(a) * 45, 1.1, p); });
    c.globalAlpha = 1;
  }

  /** The coda: the valley dark but for the eye and the moth. */
  private dim(p: Palette): void {
    const c = this.c; const v = c.createRadialGradient(0, 0, 60, 0, 0, 560); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, p.ink); c.globalAlpha = this.dark * 0.8; c.fillStyle = v; const w = this.cx / this.scale + 20; const h = this.cy / this.scale + 20; c.fillRect(-w, -h, w * 2, h * 2); c.globalAlpha = 1;
  }

  private drawRipples(): void { const c = this.c; for (const r of this.ripples) { const t = r.age / r.life; const e = 1 - (1 - t) ** 3; c.globalAlpha = 1 - t; c.strokeStyle = r.color; c.lineWidth = r.width; c.beginPath(); c.arc(r.x, r.y, r.from + (r.to - r.from) * e, 0, TAU); c.stroke(); } c.globalAlpha = 1; }
  private drawScraps(): void { const c = this.c; for (const s of this.scraps) { const t = s.age / s.life; c.save(); c.globalAlpha = 1 - t * t; c.translate(s.x, s.y); c.rotate(s.a); c.scale(1, Math.cos(s.a * 2.3) * 0.7 + 0.3); c.fillStyle = s.color; c.fillRect(-s.size / 2, -s.size / 2, s.size, s.size * 0.8); c.restore(); } }

  /** Morning: every note you caught, in order, wound around the sleeping keep. */
  private songSpiral(g: Game): void {
    const c = this.c; const n = this.replay.length; if (!n) return;
    const at = (i: number): [number, number] => { const u = i / Math.max(24, n - 1); const a = Math.sqrt(u) * TAU * 3; const r = 74 + Math.sqrt(u) * 286; return [Math.sin(a) * r, -Math.cos(a) * r]; };
    // A thread, pulled along by the tune.
    let head = 0; while (head < n - 1 && this.replay[head + 1]!.at <= g.since) head++;
    const next = this.replay[head + 1]; const part = next ? clamp01((g.since - this.replay[head]!.at) / Math.max(0.01, next.at - this.replay[head]!.at)) : 0;
    if (g.since > this.replay[0]!.at) { c.strokeStyle = '#c98f7a'; c.globalAlpha = 0.6; c.lineWidth = 1.8; c.beginPath(); for (let k = 0; k <= (head + part) * 6; k++) c.lineTo(...at(k / 6)); c.stroke(); c.globalAlpha = 1; }
    for (let i = 0; i < n; i++) {
      const s = this.replay[i]!; const since = g.since - s.at; if (since < 0) break;
      const pop = 1 + 0.9 * Math.max(0, 1 - since * 2.2); const size = [12, 9.5, 8, 8][s.voice]! * pop * smooth(since * 9); const [x, y] = at(i);
      c.fillStyle = 'rgba(80,40,40,0.2)'; c.beginPath(); c.arc(x + 2.5, y + 4, size, 0, TAU); c.fill();
      c.fillStyle = s.voice === HEART ? '#7a4f5c' : s.voice === HIGH ? '#58a796' : VOICE[s.voice]; c.beginPath(); c.arc(x, y, size, 0, TAU); c.fill();
      if (s.clean) { c.fillStyle = '#fff6e2'; c.beginPath(); c.arc(x, y, size * 0.36, 0, TAU); c.fill(); }
    }
  }
}
