// OWNER: Papermaker. Walls with height, cells that hold things, the Eye, and the castle opening like a flower.
import { TAU, rng, turnTo } from '../types.ts';
import type { Castle, Cell, GameEvent, Ring, Vec } from '../types.ts';
import { POWER_COLOR, ROLE, fade, mix, tone } from '../color.ts';
import type { Ground } from '../color.ts';
import { LEAN, LIGHT, TIP, arc, clamp01, drawPower, inView, lift, poly, powerPath, smooth, spring } from './kit.ts';
import type { Frame } from './kit.ts';
import { groundAt, risen } from './sky.ts';
import { mindOf } from '../sim/castles.ts';

/** What makes each warden itself. The rest of the drawing is shared, so they look like one family. */
interface Look { iris: number; lashes: number; /** Which way it leans: the Twins mirror each other. */ side: number; small: number; petal: 'round' | 'leaf' | 'chip' | 'thread' | 'ray'; floor: (a: number) => number; heavy?: boolean; veins?: boolean; crown?: boolean; }
const LOOKS: Record<string, Look> = {
  blink: { iris: 0.64, lashes: 5, side: 0, small: 0, petal: 'round', floor: (a) => 5 + 7 * Math.abs(Math.sin(a * 9)) },
  left: { iris: 0.56, lashes: 5, side: -1, small: 0, petal: 'leaf', floor: (a) => 8 - 26 * Math.max(0, Math.sin(a) - 0.6) + 5 * Math.cos(a * 6) },
  right: { iris: 0.56, lashes: 5, side: 1, small: 0, petal: 'leaf', floor: (a) => 8 - 26 * Math.max(0, -Math.sin(a) - 0.6) + 5 * Math.cos(a * 6) },
  squint: { iris: 0.5, lashes: 0, side: 0, small: 0, petal: 'chip', heavy: true, floor: (a) => { const k = Math.abs(((a / TAU * 8) % 1) - 0.5) * 2; return k > 0.62 ? 22 : 7; } }, // bastions, like an old star fort
  sleepless: { iris: 0.42, lashes: 0, side: 0, small: 8, petal: 'thread', veins: true, floor: (a) => 9 + 6 * (Math.abs(((a / TAU * 44) % 1) - 0.5) * 2) },
  great: { iris: 0.6, lashes: 9, side: 0, small: 0, petal: 'ray', crown: true, floor: (a) => 6 + 20 * Math.max(0, Math.abs(((a / TAU * 16) % 1) - 0.5) * 2 - 0.35) },
};
const PLAIN = LOOKS.blink!;
interface Mood { x: number; y: number; wide: number; start: number; flash: number; close: number; aim: number; }

export class CastleView {
  private moods = new Map<string, Mood>(); private floors = new Map<string, Float32Array>(); private g!: Ground;
  update(f: Frame, events: readonly GameEvent[]): void {
    const { w, dt } = f; const ease = (k: number): number => 1 - Math.exp(-dt * k);
    for (const e of events) { if (e.type === 'eye-hit') { const m = this.mood(e.castle); m.flash = 1; } else if (e.type === 'reverse-soon' || e.type === 'phase' || e.type === 'wake') this.mood(e.castle).start = 1; }
    for (const k of w.castles) {
      const m = this.mood(k.id); const e = k.eye; if (!inView(f, k.x, k.y, 700)) { m.x = Math.sin(e.gaze) * 0.5; m.y = -Math.cos(e.gaze) * 0.5; continue; }
      // It watches you, unless one of its own powers is on the way back. Then it watches that, and its pupil shrinks to a dot.
      const s = w.ship; let tx = s.x; let ty = s.y; let fear = 0; if (k.awake && !e.aim) for (const q of w.shots) if (q.mine) { const d = Math.hypot(q.x - k.x, q.y - k.y); if (d < 330 && q.vx * (k.x - q.x) + q.vy * (k.y - q.y) > 0 && 1 - d / 360 > fear) { fear = 1 - d / 360; tx = q.x; ty = q.y; } }
      const far = Math.hypot(tx - k.x, ty - k.y) || 1; let look = Math.atan2(tx - k.x, k.y - ty); if (!k.awake || e.aim) look = e.gaze; else look = e.gaze + turnTo(e.gaze, look) * (0.35 + fear * 0.65); // the ball leads the gaze a little
      const sib = this.lost(f, k); if (sib) look = Math.atan2(sib.x - k.x, k.y - sib.y); const reach = sib ? 0.9 : e.stun > 0 ? 0.25 : Math.min(1, far / 200); let gx = Math.sin(look) * reach; let gy = -Math.cos(look) * reach; if (e.stun > 0) { gx = Math.sin(f.t * 9) * 0.5; gy = Math.cos(f.t * 9) * 0.5; } else if (!k.awake) { gx *= 0.4; gy = gy * 0.3 + 0.3; }
      if (e.aim && e.aim.t < e.aim.lock && !f.calm) { gx += Math.sin(f.t * 41) * 0.03; gy += Math.cos(f.t * 37) * 0.03; }
      m.x += (gx - m.x) * ease(k.id === 'blink' ? 22 : 13); m.y += (gy - m.y) * ease(k.id === 'blink' ? 22 : 13);
      const hurt = e.hp / e.maxHp; const wide = sib ? 1.45 : e.stun > 0 ? 1.35 : fear > 0.1 ? 0.5 : e.aim ? 0.62 : e.phase > 0 ? 0.85 + (1 - hurt) * 0.1 : 1; m.wide += (wide - m.wide) * ease(fear ? 18 : 9);
      m.aim += ((e.aim ? 1 : 0) - m.aim) * ease(14); m.start = Math.max(0, m.start - dt * 2.4); m.flash = Math.max(0, m.flash - dt * 5);
    }
  }
  /** A Twin whose other half has just shut stares at the place, and weeps, before it gets angry. */
  private lost = (f: Frame, k: Castle): Castle | undefined => k.shutAt === undefined && k.awake && mindOf(k).grief > 0 ? f.w.castles.find((q) => q !== k && q.region === k.region) : undefined;
  private mood(id: string): Mood { let m = this.moods.get(id); if (!m) this.moods.set(id, m = { x: 0, y: 0.3, wide: 1, start: 0, flash: 0, close: 0, aim: 0 }); return m; }

  draw(f: Frame): void {
    this.c = f.c;
    for (const k of f.w.castles) {
      const out = this.outer(k); if (!inView(f, k.x, k.y, out + 110)) continue; const up = risen(f.w, k.region); if (up <= 0) continue; const look = LOOKS[k.id] ?? PLAIN; this.g = groundAt(k.region, k.x, k.y);
      this.floor(f, k, look, out, spring(up));
      if (k.shutAt !== undefined) this.flower(f, k, look, out, f.w.time - k.shutAt); else this.walls(f, k, spring(clamp01(up * 1.3 - 0.3)));
      this.eye(f, k, look, spring(up));
    }
  }
  private outer = (k: Castle): number => k.rings.reduce((n, r) => Math.max(n, r.r + r.thick / 2), k.eye.r);

  /** The base the castle stands on. Its outline is the warden's floor plan, and it keeps the plan of every wall, so a gap still shows where a cell stood. */
  private floor(f: Frame, k: Castle, look: Look, out: number, up: number): void {
    const { c } = f; const g = this.g; let edge = this.floors.get(k.id); if (!edge) { const n = 176; edge = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const a = i / n * TAU; const r = out + 3 + look.floor(a); edge[i * 2] = Math.sin(a) * r; edge[i * 2 + 1] = -Math.cos(a) * r; } this.floors.set(k.id, edge); }
    const plate = (dx: number, dy: number, color: string): void => { c.save(); c.translate(k.x + dx, k.y + dy); c.scale(up, up); c.fillStyle = color; poly(c, edge!); c.fill(); c.restore(); };
    const face = mix(g.mid, g.paperShade, 0.42); plate(-LIGHT.x * 34, -LIGHT.y * 34, fade(g.shadow, 0.32)); plate(-LIGHT.x * 22, -LIGHT.y * 22, fade(g.shadow, 0.32)); plate(2.2, 4, tone(face, -0.55)); plate(0, 0, tone(face, 0.4)); plate(0.8, 1.3, face);
    if (k.shutAt === undefined || f.w.time - k.shutAt < 1.5) { c.strokeStyle = tone(face, -0.28); c.lineWidth = 1.2; c.beginPath(); for (const r of k.rings) { const n = r.cells.length; r.cells.forEach((q, i) => { if (q.hp > 0) return; const a = r.angle + i * TAU / n; const h = Math.PI / n - 2.5 / r.r; const o = r.r + r.thick / 2 - 1.5; const j = o - r.thick + 3; const p = a - h - Math.PI / 2; c.moveTo(k.x + Math.cos(p) * o, k.y + Math.sin(p) * o); arc(c, k.x, k.y, o, a - h, a + h); arc(c, k.x, k.y, j, a + h, a - h); c.closePath(); c.moveTo(k.x + Math.sin(a - h) * o, k.y - Math.cos(a - h) * o); c.lineTo(k.x + Math.sin(a + h) * j, k.y - Math.cos(a + h) * j); }); } c.stroke(); }
    if (look.crown) { c.strokeStyle = tone(face, -0.25); c.lineWidth = 1.1; c.beginPath(); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; c.moveTo(k.x + Math.sin(a) * (k.eye.r + 14), k.y - Math.cos(a) * (k.eye.r + 14)); c.lineTo(k.x + Math.sin(a) * (out + 4), k.y - Math.cos(a) * (out + 4)); } c.stroke(); }
  }

  // ---- walls ---------------------------------------------------------------
  private walls(f: Frame, k: Castle, up: number): void {
    const { c, w, cam } = f; const g = this.g; const wear = k.eye.phase / 2; const inner = k.rings.length - 1; const day = w.time;
    interface Block { q: Cell; r: Ring; a: number; half: number; h: number; mid: Vec; top: number[]; foot: number[]; arcN: number; push: number; }
    const all: Block[] = []; const paper = mix(g.paper, g.paperShade, wear * 0.2);
    k.rings.forEach((r, ri) => {
      const n = r.cells.length; const turnNew = -Math.sign(r.speed || 1); const lean = r.warn > 0 ? smooth(1 - r.warn / 0.9) * turnNew * 5.5 : 0; const arcN = Math.max(2, Math.ceil(TAU / n * r.r / 17)); const wob = f.calm ? 0 : wear * 0.9;
      r.cells.forEach((q, i) => {
        if (q.hp <= 0) return; const born = spring((day - q.at) / 0.55); const pop = q.at > 0 && day - q.at < 0.55 ? born : 1; const a = r.angle + i * TAU / n; const half = (Math.PI / n - 1.5 / r.r) * (0.4 + 0.6 * Math.min(1, pop));
        const shake = f.calm ? 0 : q.charge * q.charge * Math.sin(f.t * 60 + i) * 0.8; const push = q.charge * 5 + shake; const h = (24 + (inner - ri) * 5 + q.charge * 9) * up * pop; const o = r.r + r.thick / 2 + push + Math.sin(i * 7.3 + ri) * wob * 1.6; const j = r.r - r.thick / 2 + push;
        const foot: number[] = []; const top: number[] = []; const add = (b: number, d: number): void => { const sn = Math.sin(b); const cs = Math.cos(b); const x = k.x + sn * d; const y = k.y - cs * d; foot.push(x, y); top.push(x + (x - cam.x) * h * LEAN + cs * lean, y + (y - cam.y) * h * LEAN - h * TIP + sn * lean); };
        for (let s = 0; s <= arcN; s++) add(a - half + 2 * half * s / arcN, o); for (let s = arcN; s >= 0; s--) add(a - half + 2 * half * s / arcN, j);
        all.push({ q, r, a, half, h, mid: { x: k.x + Math.sin(a) * (r.r + push), y: k.y - Math.cos(a) * (r.r + push) }, top, foot, arcN, push });
      });
    });
    // Shadows as one shape, then sides by how they face the lamp, then tops: three passes hide every overlap between neighbours.
    c.fillStyle = fade(g.shadow, 0.5); c.beginPath(); for (const b of all) { const s = b.h * 0.72; b.foot.forEach((v, i) => { if (i % 2) return; const x = v - LIGHT.x * s; const y = b.foot[i + 1]! - LIGHT.y * s; if (i) c.lineTo(x, y); else c.moveTo(x, y); }); c.closePath(); } c.fill();
    const sides: (Path2D | undefined)[] = []; for (const b of all) { const p = b.foot; const t = b.top; const n = p.length; for (let i = 0; i < n; i += 2) { const j = (i + 2) % n; const ex = p[j]! - p[i]!; const ey = p[j + 1]! - p[i + 1]!; if ((t[i]! - p[i]!) * ey - (t[i + 1]! - p[i + 1]!) * ex > 0) continue; const d = Math.hypot(ex, ey) || 1; const s = Math.round(((ey * LIGHT.x - ex * LIGHT.y) / d + 1) * 2.5); const q = sides[s] ??= new Path2D(); q.moveTo(p[i]!, p[i + 1]!); q.lineTo(p[j]!, p[j + 1]!); q.lineTo(t[j]!, t[j + 1]!); q.lineTo(t[i]!, t[i + 1]!); q.closePath(); } }
    const flank = mix(paper, g.paperShade, 0.75); sides.forEach((p, i) => { if (p) { c.fillStyle = tone(flank, -0.5 + i * 0.13); c.fill(p); } });
    const faces = [new Path2D(), new Path2D(), new Path2D()]; const rim = new Path2D(); const dim = new Path2D(); for (const b of all) { const t = b.top; const p = faces[b.q.power ? 0 : (Math.round(b.a * 3) & 1) + 1]!; p.moveTo(t[0]!, t[1]!); for (let i = 2; i < t.length; i += 2) p.lineTo(t[i]!, t[i + 1]!); p.closePath(); const n = b.arcN + 1; const lit = Math.sin(b.a) * LIGHT.x - Math.cos(b.a) * LIGHT.y > 0; for (const far of [0, 1]) { const q = (far === 0) === lit ? rim : dim; for (let i = 0; i < n; i++) { const at = (far * n + i) * 2; if (i) q.lineTo(t[at]!, t[at + 1]!); else q.moveTo(t[at]!, t[at + 1]!); } } }
    c.fillStyle = mix(paper, g.paperShade, 0.35); c.fill(faces[0]!); c.fillStyle = paper; c.fill(faces[1]!); c.fillStyle = tone(paper, 0.09); c.fill(faces[2]!);
    c.lineWidth = 1.5; c.strokeStyle = mix(paper, g.paperLit, 0.75); c.stroke(rim); c.strokeStyle = tone(paper, -0.3); c.lineWidth = 1.1; c.stroke(dim);
    this.scars(f, k, all, paper);
    const mends = new Set<Cell>(); for (const v of mindOf(k).volleys) if (v.mend) for (const [r, i] of v.cells) mends.add(k.rings[r]!.cells[i]!);
    for (const b of all) if (b.q.power) this.window(f, k, b, paper, mends.has(b.q));
  }
  /** Chevrons cut in the blank cells show which way a ring turns. Before a reversal they go yellow and swing round. */
  private scars(f: Frame, k: Castle, all: { q: Cell; r: Ring; a: number; h: number; mid: Vec; half: number; push: number }[], paper: string): void {
    const { c } = f; const g = this.g; const way = new Path2D(); const warn = new Path2D(); const crack = new Path2D(); let warned = 0;
    for (const b of all) {
      const { q, r } = b; const p = lift(f, b.mid.x, b.mid.y, b.h); const sn = Math.sin(b.a); const cs = Math.cos(b.a);
      if (!q.power) { const old = Math.sign(r.speed || 1); const flip = r.warn > 0 ? Math.cos(smooth(1 - r.warn / 0.9) * Math.PI) : 1; const d = old * flip; const path = r.warn > 0 ? warn : way; if (r.warn > 0) warned = r.warn; for (const o of [-5, 3]) { const pt = (t: number, v: number): [number, number] => [p.x + cs * (t * d + o) + sn * v, p.y + sn * (t * d + o) - cs * v]; path.moveTo(...pt(-2.5, 5)); path.lineTo(...pt(3, 0)); path.lineTo(...pt(-2.5, -5)); } }
      if (q.hp < q.maxHp) { const n = q.maxHp - q.hp; const seed = r.cells.indexOf(q) * 1.7 + r.r; for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * 13 + Math.sin(seed) * 6; const pt = (u: number, v: number): [number, number] => [p.x + cs * v + sn * u * r.thick, p.y + sn * v - cs * u * r.thick]; const j = (t: number): number => Math.sin(seed * 3.1 + t * 5.3) * 2.6; crack.moveTo(...pt(0.5, o + 5)); crack.lineTo(...pt(0.26, o + 1.5 + j(1))); crack.lineTo(...pt(0.08, o + 4 + j(2))); crack.lineTo(...pt(-0.14, o - 2 + j(3))); crack.lineTo(...pt(-0.3, o + 0.5 + j(4))); crack.lineTo(...pt(-0.5, o - 5)); crack.moveTo(...pt(0.08, o + 4 + j(2))); crack.lineTo(...pt(0.02, o + 11)); crack.lineTo(...pt(0.14, o + 16)); crack.moveTo(...pt(-0.14, o - 2 + j(3))); crack.lineTo(...pt(-0.04, o - 11)); } }
    }
    c.lineCap = 'round'; c.lineWidth = 2; c.strokeStyle = tone(paper, -0.34); c.stroke(way); if (warned) { c.strokeStyle = g.ink; c.lineWidth = 4.6; c.stroke(warn); c.strokeStyle = ROLE.warn; c.lineWidth = 2.6; c.stroke(warn); }
    c.strokeStyle = mix(paper, g.paperLit, 0.8); c.lineWidth = 1.2; c.save(); c.translate(1.2, 1.6); c.stroke(crack); c.restore(); c.strokeStyle = g.ink; c.lineWidth = 2.2; c.stroke(crack); void k;
  }
  /** A cell that holds something: a window cut through the roof with the power lying in it. It swells before it fires and sits small and grey while it refills. */
  private window(f: Frame, k: Castle, b: { q: Cell; r: Ring; a: number; half: number; h: number; mid: Vec; push: number }, paper: string, growing: boolean): void {
    const { c } = f; const g = this.g; const { q, r, a } = b; const p = lift(f, b.mid.x, b.mid.y, b.h); const x = p.x - Math.sin(a) * (r.r + b.push); const y = p.y + Math.cos(a) * (r.r + b.push); const rest = q.reload > 0 ? 1 - Math.min(1, q.reload / 1.2) : 1; const half = b.half * 0.76; const thick = r.thick - 7; const hue = POWER_COLOR[q.power!]; const rr = r.r + b.push;
    const hole = (dx: number, dy: number, grow: number): void => { c.beginPath(); arc(c, x + dx, y + dy, rr + thick / 2 + grow, a - half, a + half); arc(c, x + dx, y + dy, rr - thick / 2 - grow, a + half, a - half); c.closePath(); };
    hole(1, 1.5, 0); c.fillStyle = mix(paper, g.paperLit, 0.8); c.fill(); hole(0, 0, 0); c.fillStyle = mix(g.ink, hue, 0.1 + 0.14 * q.charge); c.fill();
    // Healing is not aiming: leaves unfold from the window and nothing goes yellow.
    if (growing) { const e = spring(q.charge); for (let i = 0; i < 6; i++) { const u = (i % 3 - 1) * 9; const s = i < 3 ? 1 : -1; const l = 13 * e * (1 - Math.abs(i % 3 - 1) * 0.25); const x0 = p.x + Math.cos(a) * u + Math.sin(a) * s * thick * 0.5; const y0 = p.y + Math.sin(a) * u - Math.cos(a) * s * thick * 0.5; const b2 = a + (s < 0 ? Math.PI : 0) + (i % 3 - 1) * 0.6 * s; const dx = Math.sin(b2); const dy = -Math.cos(b2); for (const k2 of [1, -1]) { c.fillStyle = tone(hue, k2 * dy * -0.3 + (k2 * dx > 0 ? -0.28 : 0.06)); c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(x0 + dx * l * 0.5 - dy * k2 * l * 0.42, y0 + dy * l * 0.5 + dx * k2 * l * 0.42, x0 + dx * l, y0 + dy * l); c.closePath(); c.fill(); } } hole(0, 0, 1); c.strokeStyle = tone(hue, -0.2); c.lineWidth = 2; c.stroke(); }
    else if (q.charge > 0) { hole(0, 0, 1.5); c.strokeStyle = ROLE.warn; c.lineWidth = 1.4 + 2.4 * q.charge; c.globalAlpha = f.calm ? 1 : 0.7 + 0.3 * Math.sin(f.t * (18 + 30 * q.charge)); c.stroke(); c.globalAlpha = 1; }
    const size = Math.min(9.6, half * rr * 0.62) * (0.55 + 0.45 * rest) * (1 + 0.5 * q.charge); drawPower(f, q.power!, p.x, p.y, size, { a: growing ? a + smooth(q.charge) * Math.PI / 2 : a, h: 1.5 + q.charge * 7, color: rest < 1 ? mix(hue, g.paperShade, 0.7 * (1 - rest) + 0.15) : hue, shadow: 0.3 }); void k;
  }

  // ---- the Eye -------------------------------------------------------------
  private eye(f: Frame, k: Castle, look: Look, up: number): void {
    const { c, w } = f; const g = this.g; const e = k.eye; const m = this.mood(k.id); const gone = k.shutAt === undefined ? 0 : smooth((w.time - k.shutAt) / 1.4); const jolt = m.flash * Math.sin(m.flash * 9) * 0.14; const breath = f.calm ? 0 : Math.sin(f.t * (gone ? 0.9 : 1.6 + e.phase)) * 0.012; const r = e.r * up * (1 + jolt + breath + m.start * 0.08 * Math.sin(m.start * 12));
    const tall = (30 + k.rings.length * 4) * (1 - gone * 0.7); const p = lift(f, k.x, k.y, tall); const foot = lift(f, k.x, k.y, 3); const rim = r + 8; const skin = mix(g.paper, g.paperShade, 0.25 + e.phase * 0.08);
    c.fillStyle = fade(g.shadow, 0.5); c.beginPath(); c.arc(k.x - LIGHT.x * tall * 0.8, k.y - LIGHT.y * tall * 0.8, rim + 2, 0, TAU); c.fill();
    if (look.crown) this.crown(f, k, p, rim, up); if (look.small) this.vigil(f, k, look, rim, gone);
    // The tower it sits in.
    c.fillStyle = tone(skin, -0.62); c.beginPath(); c.arc(foot.x, foot.y, rim, 0, TAU); c.fill(); for (let i = 1; i < 4; i++) { c.fillStyle = tone(skin, -0.62 + i * 0.08); c.beginPath(); c.arc(foot.x + (p.x - foot.x) * i / 4, foot.y + (p.y - foot.y) * i / 4, rim, 0, TAU); c.fill(); }
    c.fillStyle = mix(skin, g.paperLit, 0.8); c.beginPath(); c.arc(p.x, p.y, rim, 0, TAU); c.fill(); c.fillStyle = skin; c.beginPath(); c.arc(p.x + 1, p.y + 1.4, rim - 1, 0, TAU); c.fill();
    c.fillStyle = g.ink; c.beginPath(); c.arc(p.x, p.y, r + 1.5, 0, TAU); c.fill();
    c.save(); c.translate(p.x, p.y); c.beginPath(); c.arc(0, 0, r, 0, TAU); c.save(); c.clip();
    const shut = clamp01(Math.max(e.lid * 1.2, gone)); if (shut < 1) this.ball(f, k, look, r, m);
    this.lids(f, k, look, r, shut, m, skin); c.restore(); this.lashes(look, r, shut, m, gone); if (this.lost(f, k)) { const u = (f.t * 0.8) % 1; c.fillStyle = mix(g.paperLit, ROLE.ship, 0.5); c.globalAlpha = Math.min(1, (1 - u) * 3); c.beginPath(); const y = r * (0.35 + u * 0.95); c.moveTo(r * 0.3, y - r * 0.24); c.lineTo(r * 0.42, y + r * 0.05); c.lineTo(r * 0.3, y + r * 0.16); c.lineTo(r * 0.18, y + r * 0.05); c.closePath(); c.fill(); c.globalAlpha = 1; } c.restore();
    if (m.flash > 0.45) { c.fillStyle = ROLE.impact; c.globalAlpha = Math.min(1, (m.flash - 0.45) * 2.4); c.beginPath(); c.arc(p.x, p.y, r + 1, 0, TAU); c.fill(); c.globalAlpha = 1; }
  }
  private ball(f: Frame, k: Castle, look: Look, r: number, m: Mood): void {
    const { c } = f; const g = this.g; const e = k.eye; const white = mix(g.paperLit, ROLE.ship, 0.35); c.fillStyle = tone(white, -0.22); c.fillRect(-r, -r, r * 2, r * 2); c.fillStyle = white; c.beginPath(); c.arc(-r * 0.1, -r * 0.13, r * 0.93, 0, TAU); c.fill();
    if (look.veins || e.phase > 0) { const n = look.veins ? 13 : 5 + e.phase * 3; c.strokeStyle = mix(white, g.ink, look.veins ? 0.62 : 0.42); c.lineWidth = 1.3; c.beginPath(); const q = rng(k.eye.maxHp * 71 + (look.veins ? 1 : 2)); for (let i = 0; i < n; i++) { const a = (i + q() * 0.7) / n * TAU; let d = r; let b = a; c.moveTo(Math.sin(b) * d, -Math.cos(b) * d); for (let s = 0; s < 3; s++) { d -= r * (0.09 + q() * 0.08); b += (q() - 0.5) * 0.34; c.lineTo(Math.sin(b) * d, -Math.cos(b) * d); } } c.stroke(); }
    // Iris: a pleated paper fan, tilted the way it looks, so it narrows as it turns aside.
    const d = Math.hypot(m.x, m.y); const a = Math.atan2(m.y, m.x); const ir = r * look.iris; const slide = r * (0.96 - look.iris) * 0.95; c.save(); c.translate(Math.cos(a) * d * slide, Math.sin(a) * d * slide); c.rotate(a); c.scale(1 - 0.2 * d * d, 1); c.rotate(-a);
    const locked = e.aim && e.aim.t >= e.aim.lock; const base = mix(g.near, g.paper, 0.3); const hue = e.aim ? mix(base, locked ? ROLE.lethal : ROLE.warn, locked ? 1 : smooth(e.aim.t / e.aim.lock * 1.6 + 0.35) * m.aim) : base; const n = look.crown ? 24 : 16;
    c.fillStyle = tone(hue, -0.62); c.beginPath(); c.arc(0, 0, ir * 1.07, 0, TAU); c.fill(); for (const odd of [0, 1]) { c.fillStyle = tone(hue, odd ? 0.2 : -0.16); c.beginPath(); for (let i = odd; i < n; i += 2) { const b = i / n * TAU + (f.calm ? 0 : f.t * 0.12); c.moveTo(0, 0); c.arc(0, 0, ir * 0.96, b, b + TAU / n); c.closePath(); } c.fill(); }
    if (look.side) { c.fillStyle = tone(hue, -0.42); c.beginPath(); c.arc(0, 0, ir * 0.96, -Math.PI / 2, Math.PI / 2, look.side < 0); c.closePath(); c.fill(); }
    if (look.crown) { c.strokeStyle = tone(hue, -0.62); c.lineWidth = 2; c.beginPath(); c.arc(0, 0, ir * 0.7, 0, TAU); c.stroke(); }
    // Pupil: a dot when frightened, a slit across the line of fire when aiming.
    const pr = ir * 0.5 * m.wide; c.fillStyle = g.ink; c.save(); if (e.aim) c.rotate(e.gaze); c.beginPath(); c.ellipse(0, 0, Math.max(1.5, pr * (1 - 0.68 * m.aim)), pr * (1 + 0.62 * m.aim), 0, 0, TAU); c.fill(); if (look.heavy && e.aim) { c.strokeStyle = g.ink; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, ir * 0.66, 0, TAU); c.moveTo(0, -ir); c.lineTo(0, -ir * 0.45); c.moveTo(0, ir); c.lineTo(0, ir * 0.45); c.moveTo(-ir, 0); c.lineTo(-ir * 0.45, 0); c.moveTo(ir, 0); c.lineTo(ir * 0.45, 0); c.stroke(); } c.restore();
    if (e.stun > 0) { c.strokeStyle = white; c.lineWidth = 2.2; c.beginPath(); for (let i = 0; i < 26; i++) { const b = i * 0.48 + f.t * 8; const q = pr * i / 27; c.lineTo(Math.cos(b) * q, Math.sin(b) * q); } c.stroke(); }
    c.restore(); c.fillStyle = ROLE.ship; c.save(); c.translate(m.x * slide * 0.8 - ir * 0.36, m.y * slide * 0.8 - ir * 0.42); c.rotate(-0.6); c.fillRect(-ir * 0.15, -ir * 0.12, ir * 0.3, ir * 0.24); c.restore();
  }
  /** Where a lid's edge runs. s is -1 for the upper lid, 1 for the lower; t is how far it has come. */
  private brim(r: number, shut: number, s: number): { x: number; y: number; dip: number } { const t = s < 0 ? shut : shut * 0.9; const y = s < 0 ? -r * 0.62 + r * 0.72 * t : r * 0.66 - r * 0.56 * t; const mid = s < 0 ? -r * 1.02 + r * 1.32 * t : r * 1.03 - r * 0.73 * t; return { x: Math.sqrt(Math.max(0, r * r - y * y)), y, dip: 2 * mid - y }; }
  private lids(f: Frame, k: Castle, look: Look, r: number, shut: number, m: Mood, skin: string): void {
    const { c } = f; const g = this.g; const e = k.eye; const angry = (e.phase > 0 || e.mood === 'angry') && !this.lost(f, k) && k.shutAt === undefined && e.stun <= 0 ? 0.1 + Math.max(1, e.phase) * 0.05 : 0; const face = tone(skin, 0.1);
    for (const s of [1, -1]) {
      const b = this.brim(r, shut, s); const tilt = s < 0 ? angry * Math.sign(m.x || 1) * (1 - shut) : 0; const shape = (dy: number): void => { c.beginPath(); c.moveTo(-r * 1.3, b.y + dy); c.lineTo(-b.x, b.y + dy); c.quadraticCurveTo(0, b.dip + dy + (angry && s < 0 ? r * 0.2 * (1 - shut) : 0), b.x, b.y + dy); c.lineTo(r * 1.3, b.y + dy); c.lineTo(r * 1.3, s * r * 1.5); c.lineTo(-r * 1.3, s * r * 1.5); c.closePath(); };
      c.save(); c.rotate(tilt); if (s < 0) { shape(r * 0.15); c.fillStyle = fade(g.ink, 0.34); c.fill(); shape(r * 0.055); c.fillStyle = tone(skin, -0.6); c.fill(); }
      shape(0); c.fillStyle = s < 0 ? face : tone(skin, -0.14); c.fill(); c.strokeStyle = s < 0 ? mix(skin, g.paperLit, 0.75) : tone(skin, -0.35); c.lineWidth = s < 0 ? 1.6 : 1.3; c.beginPath(); c.moveTo(-b.x, b.y); c.quadraticCurveTo(0, b.dip + (angry && s < 0 ? r * 0.2 * (1 - shut) : 0), b.x, b.y); c.stroke();
      // Folds where the lid has creased over the years. Squint has had a great many.
      const folds = s < 0 ? look.heavy ? 3 : look.crown ? 3 : shut > 0.25 ? 2 : 1 : look.heavy ? 3 : look.veins ? 2 : 0; for (let i = 1; i <= folds; i++) { const o = s * i * r * (look.heavy ? 0.19 : 0.23); c.strokeStyle = tone(face, i % 2 ? -0.32 : -0.2); c.lineWidth = look.heavy ? 2 : 1.4; c.beginPath(); c.moveTo(-b.x, b.y + o); c.quadraticCurveTo(0, b.dip + o, b.x, b.y + o); c.stroke(); }
      if (s < 0 && shut > 0.96) { c.strokeStyle = g.ink; c.lineWidth = Math.max(2.5, r * 0.085); c.beginPath(); c.moveTo(-b.x * 0.96, b.y); c.quadraticCurveTo(0, b.dip, b.x * 0.96, b.y); c.stroke(); } c.restore();
    }
  }
  /** Paper lashes on the upper lid: they stand up when it is open and hang down once it is shut. */
  private lashes(look: Look, r: number, shut: number, m: Mood, gone: number): void {
    const n = look.lashes || (gone > 0 ? 5 : 0); if (!n) return; const c = this.c!; const b = this.brim(r, shut, -1); const grow = look.lashes ? 1 : gone; c.fillStyle = this.g.ink; c.beginPath();
    for (let i = 0; i < n; i++) { const u = n === 1 ? 0 : i / (n - 1) * 1.5 - 0.75; if (look.side && !gone && u * look.side < -0.3) continue; const x = b.x * u; const y = b.y * (0.5 + u * u / 2) + b.dip * (0.5 - u * u / 2); const down = smooth(shut * 1.3 - 0.3); const a = u * 0.95 * (1 - down) + (Math.PI - u * 0.6) * down; const l = r * (0.36 + 0.1 * gone) * grow * (1 - Math.abs(u) * 0.25); const px = Math.cos(a) * r * 0.06; const py = Math.sin(a) * r * 0.06; c.moveTo(x - px, y - py); c.lineTo(x + Math.sin(a) * l, y - Math.cos(a) * l); c.lineTo(x + px, y + py); c.closePath(); }
    c.fill(); void m;
  }
  private c?: CanvasRenderingContext2D;
  /** The Great Eye's rays: a paper sun, turning. */
  private crown(f: Frame, k: Castle, p: Vec, r: number, up: number): void { const { c } = f; const g = this.g; const turn = f.calm ? 0 : f.t * 0.07 * (1 + k.eye.phase); for (const [n, l, color, dy] of [[16, 27, tone(g.paperShade, -0.25), 3], [16, 23, mix(g.paper, g.paperShade, 0.4), 0]] as const) { c.fillStyle = color; c.beginPath(); for (let i = 0; i < n; i++) { const a = (i + (dy ? 0.5 : 0)) / n * TAU + turn; const h = 0.13; c.moveTo(p.x + Math.sin(a - h) * r, p.y - Math.cos(a - h) * r + dy); c.lineTo(p.x + Math.sin(a) * (r + l * up), p.y - Math.cos(a) * (r + l * up) + dy); c.lineTo(p.x + Math.sin(a + h) * r, p.y - Math.cos(a + h) * r + dy); } c.fill(); } }
  /** The Sleepless has spares. They never all close at once. */
  private vigil(f: Frame, k: Castle, look: Look, r: number, gone: number): void {
    const { c, w } = f; const g = this.g; const s = w.ship; for (let i = 0; i < look.small; i++) { const a = (i + 0.5) / look.small * TAU; const d = r + 11; const p = lift(f, k.x + Math.sin(a) * d, k.y - Math.cos(a) * d, 13 * (1 - gone * 0.6)); const q = 8.5; const open = Math.max(0, 1 - gone * 1.4) * (k.awake ? Math.min(1, Math.abs(Math.sin(f.t * 0.9 + i * 2.1)) * 6) : i % 3 ? 0 : 0.6);
      c.fillStyle = tone(g.paperShade, -0.5); c.beginPath(); c.arc(p.x + 1, p.y + 3, q + 2.5, 0, TAU); c.fill(); c.fillStyle = mix(g.paper, g.paperShade, 0.3); c.beginPath(); c.arc(p.x, p.y, q + 2.5, 0, TAU); c.fill();
      if (open > 0.1) { c.fillStyle = mix(g.paperLit, ROLE.ship, 0.2); c.beginPath(); c.ellipse(p.x, p.y, q, q * open, 0, 0, TAU); c.fill(); const l = Math.atan2(s.y - p.y, s.x - p.x); c.fillStyle = g.ink; c.beginPath(); c.arc(p.x + Math.cos(l) * q * 0.4, p.y + Math.sin(l) * q * 0.4 * open, q * 0.45 * open, 0, TAU); c.fill(); } else { c.strokeStyle = g.ink; c.lineWidth = 1.6; c.beginPath(); c.arc(p.x, p.y - q * 0.4, q * 0.85, 0.5, Math.PI - 0.5); c.stroke(); } }
  }

  // ---- opening -------------------------------------------------------------
  /** Every wall falls outward along its own foot, outer ring first, and what was a fortress lies there as a flower. Broken cells leave torn, shorter petals. */
  private flower(f: Frame, k: Castle, look: Look, out: number, age: number): void {
    const { c, cam } = f; const g = this.g; const n = k.rings.length; const room = Math.min(...k.grooves) - 20 - out; const air = age > 5 && !f.calm ? 1 : 0; const bloom = mix(g.paperLit, ROLE.ship, 0.35);
    /** One petal: hinge radius, bearing, half-width, length, how open, colour, layer. */
    const petal = (hinge: number, a: number, half: number, long: number, e: number, color: string, z0: number, kind: Look['petal'] | 'torn', seed: number, sign?: Cell['power']): void => {
      const th = Math.PI / 2 * Math.min(1.1, e) - air * (0.07 + 0.05 * Math.sin(f.t * 0.8 + seed * 1.3)); const sn = Math.sin(a); const cs = Math.cos(a); const flat = Math.sin(th); const high = Math.cos(th) * 0.8;
      const at = (u: number, v: number): [number, number, number] => { const d = hinge + v * long * flat; const curl = air * v * v * 0.05 * long; return [k.x + sn * d + cs * u * half, k.y - cs * d + sn * u * half, z0 + Math.max(0, v * long * high) + curl]; };
      const shape = PETALS[kind]; const up: number[] = []; const low: number[] = []; for (const [u, v] of shape) { const [x, y, h] = at(u, v); up.push(x + (x - cam.x) * h * LEAN, y + (y - cam.y) * h * LEAN - h * TIP); low.push(x - LIGHT.x * (h * 0.7 + 5), y - LIGHT.y * (h * 0.7 + 5)); }
      const soft = kind !== 'torn' && kind !== 'chip'; const trace = (p: number[], dx: number, dy: number): void => { if (!soft) { poly(c, p, dx, dy); return; } c.beginPath(); c.moveTo(p[0]! + dx, p[1]! + dy); const m = p.length; for (let i = 2; i < m - 2; i += 2) { const last = i >= m - 4; const nx = last ? p[i + 2]! : (p[i]! + p[i + 2]!) / 2; const ny = last ? p[i + 3]! : (p[i + 1]! + p[i + 3]!) / 2; c.quadraticCurveTo(p[i]! + dx, p[i + 1]! + dy, nx + dx, ny + dy); } c.closePath(); };
      c.fillStyle = fade(g.shadow, 0.36); trace(low, 0, 0); c.fill(); const face = tone(color, (sn * LIGHT.x - cs * LIGHT.y) * (Math.cos(th) * 0.55 + 0.1) - (1 - Math.min(1, flat)) * 0.22);
      c.fillStyle = tone(face, -0.42); trace(up, 1.1, 1.8); c.fill(); c.fillStyle = tone(face, 0.6); trace(up, 0, 0); c.fill(); c.fillStyle = face; trace(up, 0.8, 1.1); c.fill();
      c.strokeStyle = tone(face, -0.2); c.lineWidth = 1.2; c.beginPath(); for (const [u, v] of kind === 'torn' ? [[0, 0.5]] as const : [[0, 0.72], [-0.42, 0.5], [0.42, 0.5]] as const) { const p0 = lift(f, ...at(u * 0.35, 0.08)); const p1 = lift(f, ...at(u, sign && !u ? 0.4 : v)); c.moveTo(p0.x, p0.y); c.lineTo(p1.x, p1.y); } c.stroke();
      if (sign && e > 0.5) { const q = lift(f, ...at(0, 0.62)); c.save(); c.translate(q.x, q.y); c.rotate(a); c.scale(1, Math.max(0.1, flat)); c.globalAlpha = smooth(e * 2 - 1); c.fillStyle = tone(face, -0.34); powerPath(c, sign, Math.min(7.5, half * 0.36)); c.fill(); c.restore(); }
    };
    const swing = (t: number): number => t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.exp(-5 * t) * Math.cos(7.5 * t); const order = [...k.rings].sort((a, b) => b.r - a.r);
    // Sepals fill the gaps from underneath, in the country's own colour.
    const first = order[0]!; const count = first.cells.length; for (let j = 0; j < count; j++) { const e = swing(clamp01((age - 0.1 - j / count * 0.45) / 0.9)); if (e > 0) petal(first.r + 4, first.angle + (j + 0.5) * TAU / count, Math.PI / count * first.r * 0.72, room + 10, e, tone(g.near, 0.3), 0, 'ray', j + 50); }
    order.forEach((r, level) => {
      const m = r.cells.length; const pale = (level + 1) / (n + 1); const color = mix(tone(g.near, 0.72), bloom, smooth(pale * 1.15) * 0.92); const hinge = r.r + (level ? -4 : 2); const long = level ? Math.min(74, r.r * 0.5 + 16) : room - 2; const half = Math.PI / m * (hinge + long * 0.45) * 1.02;
      for (const odd of [0, 1]) for (let j = odd; j < m; j += 2) { const q = r.cells[j]!; const e = swing(clamp01((age - level * 0.5 - j / m * 0.45) / 1)); const torn = q.hp <= 0 && q.at > 0 && q.at < k.shutAt! - 0.2; petal(hinge, r.angle + j * TAU / m, half, (22 + (long - 22) * smooth(e * 1.2)) * (torn ? 0.8 : 1), e, odd ? tone(color, -0.07) : color, level * 3 + 3 + odd, torn ? 'torn' : look.petal, j + level * 9, q.power); }
    });
    // And a last small ring close about the Eye.
    const m = 14; const e = swing(clamp01((age - n * 0.5) / 1)); if (e > 0) for (let j = 0; j < m; j++) petal(k.eye.r + 2, (j + 0.5) / m * TAU, k.eye.r * 0.3, k.eye.r * 0.95, e, j % 2 ? bloom : tone(bloom, -0.08), n * 3 + 4, 'leaf', j);
  }
}
/** Petal outlines, u across and v along. The soft ones are drawn through as curves. */
const PETALS: Record<Look['petal'] | 'torn', readonly (readonly [number, number])[]> = {
  torn: [[-0.8, 0], [-0.95, 0.6], [-0.6, 0.82], [-0.3, 0.68], [0.1, 1], [0.45, 0.76], [0.9, 0.88], [0.8, 0]],
  round: [[-0.6, 0], [-1.12, 0.55], [-0.95, 1.02], [0, 1.08], [0.95, 1.02], [1.12, 0.55], [0.6, 0]],
  leaf: [[-0.55, 0], [-1.25, 0.5], [-0.42, 0.9], [0, 1.1], [0.42, 0.9], [1.25, 0.5], [0.55, 0]],
  chip: [[-0.7, 0], [-1, 0.5], [-0.94, 0.8], [-0.4, 1], [0.55, 0.96], [0.98, 0.66], [0.96, 0.4], [0.7, 0]],
  thread: [[-0.62, 0], [-1, 0.6], [-1.02, 1.14], [0, 0.96], [1.02, 1.14], [1, 0.6], [0.62, 0]],
  ray: [[-0.75, 0], [-0.95, 0.42], [-0.3, 0.8], [0, 1.14], [0.3, 0.8], [0.95, 0.42], [0.75, 0]],
};
