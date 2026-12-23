// OWNER: Warden. A player who rides, nets, waits for a lane and lets go. Not clever, but honest:
// it sees the world late, by `react` seconds, and its hands are only as good as its skill.
import { angleOf, rng, turnTo } from '../src/types.ts';
import type { Castle, Intent, Shot, World } from '../src/types.ts';
import { Game, TICK } from '../src/game.ts';
export interface Skill { name: string; /** Seconds between looking and doing. */ react: number; /** Error in judging when to open the net. */ sloppy: number; /** Chance to notice red at all. */ wary: number; /** Does it look for the open lane? */ aims: boolean; }
export const SKILLS: Skill[] = [
  { name: 'new', react: 0.34, sloppy: 0.16, wary: 0.5, aims: false },
  { name: 'able', react: 0.24, sloppy: 0.08, wary: 0.8, aims: true },
  { name: 'sharp', react: 0.17, sloppy: 0.035, wary: 0.96, aims: true },
];
interface Seen { way: number; net: boolean; throwNow: boolean; wear: boolean; at: number; }
export class Bot {
  private random: () => number; private plan: Seen[] = []; private now: Seen = { way: 0, net: false, throwNow: false, wear: false, at: 0 };
  private way = 0; private keyX = 0; private keyY = 0; private lookIn = 0; private skill: Skill; private slop = 0; private seen = new Map<number, boolean>(); private held = 0; private pressed = 0;
  constructor(skill: Skill, seed = 1) { this.skill = skill; this.random = rng(seed); }
  intent(w: World): Intent {
    if ((this.lookIn -= TICK) <= 0) { this.lookIn = 0.05; const p = this.look(w); if (p) { p.at = w.time + this.skill.react; this.plan.push(p); } }
    while (this.plan.length && this.plan[0]!.at <= w.time) this.now = this.plan.shift()!;
    const s = w.ship; const p = this.now; if (s.mode !== 'groove') return this.home(w);
    let x = this.keyX; let y = this.keyY;
    if (p.way !== this.way) { this.way = p.way; if (!p.way) x = y = 0; else { const tx = Math.cos(s.angle) * p.way; const ty = Math.sin(s.angle) * p.way; if (Math.abs(tx) > Math.abs(ty)) { x = Math.sign(tx); y = 0; } else { x = 0; y = Math.sign(ty); } if (x === this.keyX && y === this.keyY) { this.keyX = this.keyY = 0; this.way = 9; return { x: 0, y: 0, net: this.netting(w, p), boost: false, wear: false }; } } this.keyX = x; this.keyY = y; }
    return { x, y, net: this.netting(w, p), boost: false, wear: p.wear };
  }
  /** Holds X from the catch until the throw. */
  private netting(w: World, p: Seen): boolean {
    if (w.ship.held.length > this.held) this.pressed = w.time; this.held = w.ship.held.length;
    return this.held ? !p.throwNow : p.net;
  }
  private home(w: World): Intent { const g = w.grooves.filter((q) => q.castle).sort((a, b) => Math.hypot(a.x - w.ship.x, a.y - w.ship.y) - Math.hypot(b.x - w.ship.x, b.y - w.ship.y))[0]!; const a = angleOf(g.x - w.ship.x, g.y - w.ship.y); return { x: Math.sin(a), y: -Math.cos(a), net: false, boost: false, wear: false }; }
  private look(w: World): Seen | undefined {
    const s = w.ship; const g = w.grooves.find((q) => q.id === s.groove); const c = w.castles.find((q) => q.id === g?.castle); if (!g || !c) return undefined;
    const p: Seen = { way: 0, net: false, throwNow: false, wear: false, at: 0 };
    // Red first. Step out of its line, the way we are already going if there is a choice.
    let flee = 0; const notice = (id: number): boolean => { if (!this.seen.has(id)) this.seen.set(id, this.random() < this.skill.wary); return this.seen.get(id)!; };
    for (const k of w.castles) if (k.eye.aim && k.eye.aim.t > k.eye.aim.lock - 0.12 && notice(-Math.round((w.time - k.eye.aim.t) * 10) - k.x)) flee ||= this.dodge(w, k.x, k.y, k.eye.aim.angle, k.eye.aim.pattern === 'spread' ? 40 : 46, g);
    for (const q of w.shots) if (!q.mine && !q.power && notice(q.id)) flee ||= this.dodge(w, q.x, q.y, angleOf(q.vx, q.vy), 40, g);
    for (const d of w.drones) if (d.mode === 'hunting' && Math.hypot(d.x - s.x, d.y - s.y) < 150 && notice(d.id)) flee ||= turnTo(angleOf(d.x - g.x, d.y - g.y), s.angle) > 0 ? 1 : -1;
    // What can be caught, soonest first.
    let best: Shot | undefined; let eta = 9; let cross = 0;
    for (const q of w.shots) if (!q.mine && q.power && q.age > 0.05) { const t = this.reach(q, g.x, g.y, g.r); if (t !== undefined && t < eta) { const a = angleOf(q.x + q.vx * t - g.x, q.y + q.vy * t - g.y); const far = Math.abs(turnTo(s.angle, a)) * g.r; if (far < 380 * t + 60) { eta = t; best = q; cross = a; } } }
    const full = s.held.length >= 3; const lead = s.net || s.held.length ? 0 : this.skill.react;
    if (best && !full && (!s.held.length || s.breath > 0.1 && s.net)) { const off = turnTo(s.angle, cross) * g.r; const go = off - s.spin * g.r * 0.12; if (Math.abs(go) > 20) p.way = Math.sign(go); if (eta - lead < (this.skill.sloppy > 0.05 ? 0.24 : 0.15) + this.slop) p.net = true; } else this.slop = (this.random() * 2 - 1) * this.skill.sloppy;
    // Hands full or out of breath: what cannot be caught must be stepped round.
    if (!flee && this.skill.wary > 0.6 && (full || (s.held.length > 0 && !(s.net && s.breath > 0.12)))) for (const q of w.shots) if (!q.mine && q.power && Math.hypot(q.x - s.x, q.y - s.y) < 170) flee ||= this.dodge(w, q.x, q.y, angleOf(q.vx, q.vy), 34, g);
    if (flee) p.way = flee;
    // Holding something: wait for a line worth having, but not for ever.
    if (s.held.length) {
      const last = s.held[s.held.length - 1]!; if (last.power === 'mend' && s.lights < s.maxLights) { p.wear = true; return p; }
      const line = this.walls(c, s.angle + s.spin * this.skill.react); const waited = w.time - this.pressed; const closed = Boolean(c.eye.lid > 0.6 && c.eye.mood !== 'asleep' && ['squint', 'great'].includes(c.id)) && c.eye.phase >= (c.id === 'great' ? 1 : 0);
      const coming = best && eta < 0.8 && !full && s.net; const good = !this.skill.aims || (line === 0 ? !closed || waited > 1.8 : waited > (closed ? 1 : 1.6)); if (good && waited > 0.12 && !coming) p.throwNow = true;
      else if (this.skill.aims && !flee && !coming) { let to = 0; let low = 9; for (let k = -12; k <= 12; k++) { const n = this.walls(c, s.angle + k * 0.13) + Math.abs(k) * 0.06; if (n < low) { low = n; to = k; } } p.way = Math.sign(to); }
    }
    // Keep moving when nothing is happening: sitting still draws a blob.
    if (!p.way && !best && !s.held.length) p.way = Math.floor(w.time / 3) % 2 ? 1 : -1;
    return p;
  }
  /** Cells standing between here and the Eye. */
  private walls(c: Castle, angle: number): number { let n = 0; for (const ring of c.rings) { const k = Math.floor((((angle - ring.angle) / (Math.PI * 2) * ring.cells.length + 0.5) % ring.cells.length + ring.cells.length) % ring.cells.length); if (ring.cells[k]!.hp > 0) n++; } return n; }
  private dodge(w: World, x: number, y: number, angle: number, wide: number, g: { x: number; y: number }): number {
    const s = w.ship; const dx = Math.sin(angle); const dy = -Math.cos(angle); const px = s.x - x; const py = s.y - y; if (px * dx + py * dy < 0) return 0; const side = px * -dy + py * dx; if (Math.abs(side) > wide) return 0;
    // Which way round takes the ship further from the line?
    const tx = Math.cos(angleOf(s.x - g.x, s.y - g.y)); const ty = Math.sin(angleOf(s.x - g.x, s.y - g.y)); const k = tx * -dy + ty * dx; const now = Math.abs(s.spin) > 0.4 ? Math.sign(s.spin) : Math.sign(side * k) || 1; return Math.abs(side) < 12 ? now : Math.sign(side * k) || 1;
  }
  private reach(q: Shot, gx: number, gy: number, r: number): number | undefined { const x = q.x - gx; const y = q.y - gy; const a = q.vx * q.vx + q.vy * q.vy; const b = x * q.vx + y * q.vy; const h = b * b - a * (x * x + y * y - r * r); if (h < 0) return undefined; const t = (-b + Math.sqrt(h)) / a; return t > 0 ? t : undefined; }
}
export interface Bout { won: boolean; time: number; lost: number; caught: number; thrown: number; hits: number; offered: number; red: number; /** What hurt it. */ by: Record<string, number>; }
/** Every region open, the ship set down on one castle's outer groove; ends when all the named Eyes shut, the ship falls, or time is up. */
export function fight(ids: string[], skill: Skill, seed: number, limit = 240): Bout {
  const before = ['blink', 'left', 'right', 'squint', 'sleepless'].filter((id) => ids[0] === 'great' || (id === 'blink' && ids[0] !== 'blink')); const game = new Game({ shut: before, scraps: [] }); const w = game.w; game.start(); if (ids[0] === 'great') w.ship.lights = w.ship.maxLights = 5; // half the scraps found by then
  const sit = (id: string, angle: number): void => { const gs = w.grooves.filter((q) => q.castle === id); const g = gs[gs.length - 1]!; Object.assign(w.ship, { mode: 'groove', groove: g.id, angle, spin: 0, x: g.x + Math.sin(angle) * g.r, y: g.y - Math.cos(angle) * g.r }); };
  sit(ids[0]!, Math.PI + seed); const bot = new Bot(skill, seed * 131 + 7); const out: Bout = { won: false, time: 0, lost: 0, caught: 0, thrown: 0, hits: 0, offered: 0, red: 0, by: {} }; const left = [...ids];
  for (let n = 0; n < limit / TICK; n++) {
    const near = w.shots.filter((q) => !q.mine).map((q) => ({ d: Math.hypot(q.x - w.ship.x, q.y - w.ship.y), k: q.power ? (w.ship.net ? 'power/net' : w.ship.held.length ? 'power/held' : 'power') : 'red' })); for (const d of w.drones) if (d.mode !== 'docked') near.push({ d: Math.hypot(d.x - w.ship.x, d.y - w.ship.y), k: d.kind });
    game.tick(bot.intent(w)); out.time += TICK;
    for (const e of game.drain()) {
      if (e.type === 'hit') { out.lost++; const k = near.sort((a, b) => a.d - b.d)[0]?.k ?? '?'; out.by[k] = (out.by[k] ?? 0) + 1; } else if (e.type === 'catch') out.caught++; else if (e.type === 'throw') out.thrown++; else if (e.type === 'eye-hit') out.hits++; else if (e.type === 'fire') out.offered++; else if (e.type === 'snipe') out.red++;
      else if (e.type === 'fall') return out; else if (e.type === 'shut') { const k = left.indexOf(e.castle); if (k >= 0) left.splice(k, 1); if (!left.length) { out.won = true; return out; } sit(left[0]!, Math.PI + seed); }
    }
  }
  return out;
}
