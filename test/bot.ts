// OWNER: Anatomist. A player who rides, catches, waits for a clear line and lets go. Not clever, but honest:
// it sees the world late, by `react` seconds, and its hands are only as good as its skill.
import { TAU, angleOf, pointAt, mod, seededRandom, shortestTurn } from '../src/types.ts';
import type { GameEvent, Rail, Hold, Intent, Shot, World } from '../src/types.ts';
import { Game, STILL, TICK } from '../src/game.ts';
import { traceHold } from '../src/sim/holds/index.ts';
import { railRadiusAt } from '../src/sim/top.ts';
import { HOLDS } from '../src/sim/places.ts';
export interface Skill {
  name: string;
  /** Seconds between looking and doing. */ react: number;
  /** Error in judging when to open the field. */ sloppy: number;
  /** Chance to notice danger at all. */ wary: number;
  /** Does it look for the open line, and wait for the organ to open? */ aims: boolean;
  /** Does it know what a surge is for? */ surges: boolean;
}
export const SKILLS: Skill[] = [
  { name: 'new', react: 0.36, sloppy: 0.17, wary: 0.5, aims: false, surges: false },
  { name: 'able', react: 0.25, sloppy: 0.08, wary: 0.8, aims: true, surges: true },
  { name: 'sharp', react: 0.17, sloppy: 0.035, wary: 0.96, aims: true, surges: true },
];
interface Seen {
  way: number;
  field: boolean;
  throwNow: boolean;
  wear: boolean;
  surge: boolean;
  out: boolean;
  at: number;
}
export class Bot {
  private random: () => number;
  private plan: Seen[] = [];
  private now: Seen = { way: 0, field: false, throwNow: false, wear: false, surge: false, out: false, at: 0 };
  private way = 0;
  private keyX = 0;
  private keyY = 0;
  private lookIn = 0;
  private skill: Skill;
  private slop = 0;
  private seen = new Map<string, boolean>();
  private held = 0;
  private pressed = 0;
  private tapped = false;
  private out = 0;
  constructor(skill: Skill, seed = 1) {
    this.skill = skill;
    this.random = seededRandom(seed);
  }
  intent(w: World): Intent {
    if ((this.lookIn -= TICK) <= 0) {
      this.lookIn = 0.05;
      const p = this.look(w);
      if (p) {
        p.at = w.time + this.skill.react;
        this.plan.push(p);
      }
    }
    while (this.plan.length && this.plan[0]!.at <= w.time) {
      this.now = this.plan.shift()!;
      this.tapped = false;
    }
    const s = w.top;
    const p = this.now;
    if (s.mode !== 'rail') return this.home(w);
    const surge = p.surge && !this.tapped;
    if (surge) this.tapped = true;
    if (p.out && this.out <= 0) this.out = 0.3;
    if (this.out > 0) {
      this.out -= TICK;
      this.way = 9;
      this.keyX = this.keyY = 0;
      const o = this.out > 0.2 ? { x: 0, y: 0 } : { x: Math.sin(s.angle), y: -Math.cos(s.angle) };
      return { ...o, field: this.netting(w, p), surge: false, wear: false };
    }
    let x = this.keyX;
    let y = this.keyY;
    if (p.way !== this.way) {
      this.way = p.way;
      if (!p.way) x = y = 0;
      else {
        const tx = Math.cos(s.angle) * p.way;
        const ty = Math.sin(s.angle) * p.way;
        if (Math.abs(tx) > Math.abs(ty)) {
          x = Math.sign(tx);
          y = 0;
        } else {
          x = 0;
          y = Math.sign(ty);
        }
        if (x === this.keyX && y === this.keyY) {
          this.keyX = this.keyY = 0;
          this.way = 9;
          return { x: 0, y: 0, field: this.netting(w, p), surge, wear: false };
        }
      }
      this.keyX = x;
      this.keyY = y;
    }
    return { x, y, field: this.netting(w, p), surge, wear: p.wear };
  }
  /** Holds X from the catch until the throw. */
  private netting(w: World, p: Seen): boolean {
    if (w.top.held.length > this.held) this.pressed = w.time;
    this.held = w.top.held.length;
    return this.held ? !p.throwNow : p.field;
  }
  /** Loose: back to a rail, unless something is breathing in. */
  private home(w: World): Intent {
    const s = w.top;
    let g: Rail | undefined;
    let near = Infinity;
    for (const q of w.rails) {
      if (!q.holdId || q.spiral) continue;
      const d = Math.abs(Math.hypot(q.x - s.x, q.y - s.y) - q.r);
      if (d < near) {
        near = d;
        g = q;
      }
    }
    if (!g) return STILL;
    const d = Math.hypot(g.x - s.x, g.y - s.y);
    let a = angleOf(g.x - s.x, g.y - s.y);
    if (d < g.r) a += Math.PI;
    const wild = Math.floor(w.time * 2) % 2;
    if (s.mode === 'held') return { ...STILL, x: wild ? 1 : -1, surge: this.random() < 0.05 };
    const h = w.holds.find((q) => q.id === g!.holdId);
    const sucked = this.skill.surges && h && h.pull > 300 && d < g.r;
    return {
      x: Math.sin(a),
      y: -Math.cos(a),
      field: s.held.length > 0,
      surge: Boolean(sucked && s.surgeCooldown <= 0 && this.random() < 0.02),
      wear: false,
    };
  }
  private look(w: World): Seen | undefined {
    const s = w.top;
    const g = w.rails.find((q) => q.id === s.railId);
    const h = w.holds.find((q) => q.id === g?.holdId);
    if (!g || !h) return undefined;
    const r = railRadiusAt(g, s.angle);
    const k = this.skill;
    const p: Seen = { way: 0, field: false, throwNow: false, wear: false, surge: false, out: false, at: 0 };
    const me = angleOf(s.x - h.x, s.y - h.y);
    let flee = 0;
    let stay = false;
    const notice = (id: string): boolean => {
      if (!this.seen.has(id)) this.seen.set(id, this.random() < k.wary);
      return this.seen.get(id)!;
    };
    const turn = `${h.id}${h.organ.act}${Math.round((w.time - h.memory.t!) * 5)}`;
    // What cannot be caught, first.
    if (h.aim && h.aim.elapsed > h.aim.lock - 0.12 && notice(turn))
      flee ||= this.dodge(w, h.x, h.y, h.aim.angle, h.aim.pattern === 'spread' ? 50 : 56, g);
    for (const q of w.shots)
      if (!q.fromPlayer && !q.power && !q.ring && notice(`s${q.id}`))
        flee ||= this.dodge(w, q.x, q.y, angleOf(q.vx, q.vy), 48, g);
    for (const q of w.shots)
      if (q.ring && notice(`r${q.id}`)) {
        const d = Math.hypot(s.x - q.x, s.y - q.y);
        const eta = (d - q.r) / q.ring.speed;
        if (eta < -0.05 || eta > 1.1) continue;
        const a = angleOf(s.x - q.x, s.y - q.y) + s.orbit * 0.16;
        const gaps = q.ring.gaps.map((o) => ({ a: o.angle, half: o.halfAngle }));
        for (const c of h.cells)
          if (c.hp > 0 && c.kind === 'gem' && c.r >= 24) {
            const e = Math.hypot(c.x - q.x, c.y - q.y);
            if (e > q.r) gaps.push({ a: angleOf(c.x - q.x, c.y - q.y), half: (c.r + 14) / e });
          }
        let to = 9;
        for (const o of gaps) {
          const off = shortestTurn(a, o.a);
          if (Math.abs(off) < o.half * 0.6) {
            to = 0;
            break;
          }
          if (Math.abs(off) < Math.abs(to)) to = off;
        }
        if (Math.abs(to) > 0.02 && to !== 9) flee ||= Math.sign(to);
        else if (!to && eta < 0.7) {
          flee = 0;
          stay = true;
        }
        if (k.surges && Math.abs(to) * r > 440 * eta + 25 && eta < k.react + 0.12 && s.surgeCooldown <= 0)
          p.surge = true;
      }
    for (const d of w.minions)
      if (d.mode === 'hunting' && Math.hypot(d.x - s.x, d.y - s.y) < 170 && notice(`m${d.id}`)) {
        if (k.surges && s.surgeCooldown <= 0 && Math.hypot(d.x - s.x, d.y - s.y) < 110) p.surge = true;
        flee ||= shortestTurn(angleOf(d.x - g.x, d.y - g.y), me) > 0 ? 1 : -1;
      }
    const act = h.organ.act;
    const m = h.memory;
    const locked = h.organ.windUp > 0.6 || (m.going! > 0 && m.t! < 0.35);
    if ((act === 'tap' || act === 'reach') && locked && !m.grip && notice(turn)) {
      const off = shortestTurn(angleOf(m.tx! - h.x, m.ty! - h.y), me);
      if (Math.abs(off) * r < 85) flee ||= Math.abs(s.orbit) > 0.3 ? Math.sign(s.orbit) : Math.sign(off) || 1;
    }
    if (act === 'sweep' && notice(turn)) flee ||= m.dir!;
    if (act === 'pinch' && k.surges && notice(turn) && h.organ.windUp > 0.2) p.out = true;
    if (act === 'inhale' && Math.abs(shortestTurn(h.organ.facing, me)) < 0.62 && r < 300 && notice(turn))
      flee ||= shortestTurn(h.organ.facing, me) > 0 ? 1 : -1;
    if (h.kind === 'listener' && h.memory.sure! > 0.3 && k.aims) {
      const off = shortestTurn(angleOf(h.joints[0]!.x - h.x, h.joints[0]!.y - h.y), me);
      if (Math.abs(off) < 0.95) flee ||= off > 0 ? 1 : -1;
    } // be somewhere else
    // What can be caught, soonest first.
    let best: Shot | undefined;
    let eta = 9;
    let cross = 0;
    for (const q of w.shots)
      if (!q.fromPlayer && q.power && !q.ring && q.age > 0.05) {
        const t = this.reach(q, h.x, h.y, r);
        if (t !== undefined && t < eta) {
          const a = angleOf(q.x + q.vx * t - h.x, q.y + q.vy * t - h.y);
          const far = Math.abs(shortestTurn(me, a)) * r;
          if (far < 400 * t + 70) {
            eta = t;
            best = q;
            cross = a;
          }
        }
      }
    const full = s.held.length >= 3;
    const lead = s.fieldUp || s.held.length ? 0 : k.react;
    if (best && !full && (!s.held.length || (s.breath > 0.1 && s.fieldUp))) {
      const off = shortestTurn(me, cross) * r;
      const go = off - s.orbit * r * 0.14;
      if (Math.abs(go) > 30) p.way = Math.sign(go);
      if (eta - lead < (k.sloppy > 0.05 ? 0.26 : 0.16) + this.slop) p.field = true;
    } else this.slop = (this.random() * 2 - 1) * k.sloppy;
    // Hands full or out of breath: what cannot be caught must be stepped round.
    if (!flee && k.wary > 0.6 && (full || (s.held.length > 0 && !(s.fieldUp && s.breath > 0.12))))
      for (const q of w.shots)
        if (!q.fromPlayer && q.power && Math.hypot(q.x - s.x, q.y - s.y) < 190)
          flee ||= this.dodge(w, q.x, q.y, angleOf(q.vx, q.vy), 40, g);
    if (flee) p.way = flee;
    else if (stay) {
      p.way = 0;
      if (Math.abs(s.orbit) * r < 60) this.way = 0;
    }
    // Holding something: wait for a line worth having, but not for ever.
    if (s.held.length) {
      const last = s.held[s.held.length - 1]!;
      if (last.power === 'mend' && s.spin < 0.45) {
        p.wear = true;
        return p;
      }
      const line = this.walls(h, me + s.orbit * k.react, r);
      const waited = w.time - this.pressed;
      const open = h.organ.open > 0.4 || last.power === 'mend';
      const coming = best && eta < 0.8 && !full && s.fieldUp;
      const patience = !s.fieldUp ? 1.1 : s.held.length >= 3 ? 1.4 : 3;
      const good = !k.aims
        ? waited > (open ? 0.2 : 1.2)
        : (line === 0 && open) || waited > patience || (line > 0 && waited > 1.3 && !open);
      if (good && waited > 0.12 && !coming) p.throwNow = true;
      else if (k.aims && !flee && !stay && !coming) {
        let to = 0;
        let low = 9;
        for (let q = -12; q <= 12; q++) {
          const n = this.walls(h, me + q * 0.13, r) + Math.abs(q) * 0.06;
          if (n < low) {
            low = n;
            to = q;
          }
        }
        p.way = Math.sign(to);
      }
    }
    // Keep moving when nothing is happening: sitting still draws a lump.
    if (!p.way && !best && !s.held.length && !stay) p.way = Math.floor(w.time / 3) % 2 ? 1 : -1;
    return p;
  }
  /** Cells standing between here and the organ. */
  private walls(h: Hold, angle: number, r: number): number {
    const p = pointAt(h, angle, r);
    const hit = traceHold(h, p.x, p.y, h.x, h.y, 11);
    if (!hit || hit.kind === 'organ') return 0;
    const c = h.cells[hit.cell]!;
    const was = c.hp;
    c.hp = 0;
    const again = traceHold(h, p.x, p.y, h.x, h.y, 11);
    c.hp = was;
    return again?.kind === 'cell' ? 2 : 1;
  }
  private dodge(
    w: World,
    x: number,
    y: number,
    angle: number,
    wide: number,
    g: { x: number; y: number },
  ): number {
    const s = w.top;
    const dx = Math.sin(angle);
    const dy = -Math.cos(angle);
    const px = s.x - x;
    const py = s.y - y;
    if (px * dx + py * dy < 0) return 0;
    const side = px * -dy + py * dx;
    if (Math.abs(side) > wide) return 0;
    const a = angleOf(s.x - g.x, s.y - g.y);
    const k = Math.cos(a) * -dy + Math.sin(a) * dx;
    const now = Math.abs(s.orbit) > 0.4 ? Math.sign(s.orbit) : Math.sign(side * k) || 1;
    return Math.abs(side) < 14 ? now : Math.sign(side * k) || 1;
  }
  private reach(q: Shot, gx: number, gy: number, r: number): number | undefined {
    const x = q.x - gx;
    const y = q.y - gy;
    const a = q.vx * q.vx + q.vy * q.vy;
    const b = x * q.vx + y * q.vy;
    const h = b * b - a * (x * x + y * y - r * r);
    if (h < 0 || a === 0) return undefined;
    const t = (-b + Math.sqrt(h)) / a;
    return t > 0 ? t : undefined;
  }
}
/** Everything a Hold needs freed before it can be reached. */
export const before = (id: string): string[] =>
  id === 'looker' ? [] : id === 'still' ? HOLDS.filter((h) => h.id !== 'still').map((h) => h.id) : ['looker'];
/** The top set down on a Hold's outer rail. */
export function sit(w: World, id: string, angle = Math.PI): void {
  const g = w.rails.filter((q) => q.holdId === id).at(-1)!;
  delete w.top.worn;
  Object.assign(w.top, {
    mode: 'rail',
    railId: g.id,
    angle: mod(angle, TAU),
    orbit: 0,
    vx: 0,
    vy: 0,
    ...pointAt(g, angle, g.r),
  });
}
export function arrive(id: string, angle = Math.PI): { game: Game; w: World; h: Hold } {
  const game = new Game({ freed: before(id), score: 0 });
  const w = game.world;
  game.start();
  sit(w, id, angle);
  return { game, w, h: w.holds.find((q) => q.id === id)! };
}
export interface Bout {
  won: boolean;
  time: number;
  topples: number;
  hits: number;
  caught: number;
  thrown: number;
  blows: number;
  shut: number;
  offered: number;
  broken: number;
  /** What hurt it. */ by: Record<string, number>;
  phases: number[];
}
/** Ends when the Hold lets go, or time is up. A topple sets it down again on the outer rail, as the world does near by. */
export function fight(id: string, skill: Skill, seed: number, limit = 420): Bout {
  const { game, w, h } = arrive(id, Math.PI + seed);
  const bot = new Bot(skill, seed * 131 + 7);
  const out: Bout = {
    won: false,
    time: 0,
    topples: 0,
    hits: 0,
    caught: 0,
    thrown: 0,
    blows: 0,
    shut: 0,
    offered: 0,
    broken: 0,
    by: {},
    phases: [],
  };
  for (let n = 0; n < limit / TICK; n++) {
    game.tick(bot.intent(w));
    out.time += TICK;
    for (const e of game.drain() as GameEvent[]) {
      if (e.type === 'hit') {
        out.hits++;
        out.by[e.from] = (out.by[e.from] ?? 0) + 1;
      } else if (e.type === 'catch') out.caught++;
      else if (e.type === 'throw') out.thrown++;
      else if (e.type === 'organ-hit') out.blows++;
      else if (e.type === 'organ-shut') out.shut++;
      else if (e.type === 'break') out.broken++;
      else if (e.type === 'fire' && e.power) out.offered++;
      else if (e.type === 'topple') out.topples++;
      else if (e.type === 'reset') sit(w, id, Math.PI + seed + out.topples);
      else if (e.type === 'phase') out.phases.push(Math.round(out.time));
      else if (e.type === 'freed' && e.holdId === h.id) {
        out.won = true;
        return out;
      }
    }
  }
  return out;
}
