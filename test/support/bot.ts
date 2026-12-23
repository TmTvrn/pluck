// A player who rides, catches, waits for a clear line and lets go. Not clever, but honest:
// it sees the world late, by `react` seconds, and its hands are only as good as its skill.
import { TAU, angleOf, pointAt, mod, seededRandom, shortestTurn } from '../../src/math/index.ts';
import type { GameEvent, Rail, Hold, Intent, Shot, World } from '../../src/model/index.ts';
import { Game, NO_INTENT, TICK } from '../../src/sim/game.ts';
import { traceHold } from '../../src/sim/holds/index.ts';
import { HOLD_SPECS } from '../../src/sim/layout/index.ts';
import { railRadiusAt } from '../../src/sim/top/index.ts';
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
  intent(world: World): Intent {
    if ((this.lookIn -= TICK) <= 0) {
      this.lookIn = 0.05;
      const p = this.look(world);
      if (p) {
        p.at = world.time + this.skill.react;
        this.plan.push(p);
      }
    }
    while (this.plan.length && this.plan[0]!.at <= world.time) {
      this.now = this.plan.shift()!;
      this.tapped = false;
    }
    const top = world.top;
    const p = this.now;
    if (top.mode !== 'rail') return this.home(world);
    const surge = p.surge && !this.tapped;
    if (surge) this.tapped = true;
    if (p.out && this.out <= 0) this.out = 0.3;
    if (this.out > 0) {
      this.out -= TICK;
      this.way = 9;
      this.keyX = this.keyY = 0;
      const o = this.out > 0.2 ? { x: 0, y: 0 } : { x: Math.sin(top.angle), y: -Math.cos(top.angle) };
      return { ...o, field: this.netting(world, p), surge: false, wear: false };
    }
    let x = this.keyX;
    let y = this.keyY;
    if (p.way !== this.way) {
      this.way = p.way;
      if (!p.way) x = y = 0;
      else {
        const tx = Math.cos(top.angle) * p.way;
        const ty = Math.sin(top.angle) * p.way;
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
          return { x: 0, y: 0, field: this.netting(world, p), surge, wear: false };
        }
      }
      this.keyX = x;
      this.keyY = y;
    }
    return { x, y, field: this.netting(world, p), surge, wear: p.wear };
  }
  /** Holds X from the catch until the throw. */
  private netting(world: World, p: Seen): boolean {
    if (world.top.held.length > this.held) this.pressed = world.time;
    this.held = world.top.held.length;
    return this.held ? !p.throwNow : p.field;
  }
  /** Loose: back to a rail, unless something is breathing in. */
  private home(world: World): Intent {
    const top = world.top;
    let rail: Rail | undefined;
    let near = Infinity;
    for (const otherRail of world.rails) {
      if (!otherRail.holdId || otherRail.spiral) continue;
      const d = Math.abs(Math.hypot(otherRail.x - top.x, otherRail.y - top.y) - otherRail.r);
      if (d < near) {
        near = d;
        rail = otherRail;
      }
    }
    if (!rail) return NO_INTENT;
    const d = Math.hypot(rail.x - top.x, rail.y - top.y);
    let a = angleOf(rail.x - top.x, rail.y - top.y);
    if (d < rail.r) a += Math.PI;
    const wild = Math.floor(world.time * 2) % 2;
    if (top.mode === 'held') return { ...NO_INTENT, x: wild ? 1 : -1, surge: this.random() < 0.05 };
    const hold = world.holds.find((otherHold) => otherHold.id === rail!.holdId);
    const sucked = this.skill.surges && hold && hold.pull > 300 && d < rail.r;
    return {
      x: Math.sin(a),
      y: -Math.cos(a),
      field: top.held.length > 0,
      surge: Boolean(sucked && top.surgeCooldown <= 0 && this.random() < 0.02),
      wear: false,
    };
  }
  private look(world: World): Seen | undefined {
    const top = world.top;
    const rail = world.rails.find((otherRail) => otherRail.id === top.railId);
    const hold = world.holds.find((otherHold) => otherHold.id === rail?.holdId);
    if (!rail || !hold) return undefined;
    const r = railRadiusAt(rail, top.angle);
    const k = this.skill;
    const p: Seen = { way: 0, field: false, throwNow: false, wear: false, surge: false, out: false, at: 0 };
    const me = angleOf(top.x - hold.x, top.y - hold.y);
    let flee = 0;
    let stay = false;
    const notice = (id: string): boolean => {
      if (!this.seen.has(id)) this.seen.set(id, this.random() < k.wary);
      return this.seen.get(id)!;
    };
    const turn = `${hold.id}${hold.organ.act}${Math.round((world.time - hold.memory.t!) * 5)}`;
    // What cannot be caught, first.
    if (hold.aim && hold.aim.elapsed > hold.aim.lock - 0.12 && notice(turn))
      flee ||= this.dodge(
        world,
        hold.x,
        hold.y,
        hold.aim.angle,
        hold.aim.pattern === 'spread' ? 50 : 56,
        rail,
      );
    for (const shot of world.shots)
      if (!shot.fromPlayer && !shot.power && !shot.ring && notice(`s${shot.id}`))
        flee ||= this.dodge(world, shot.x, shot.y, angleOf(shot.vx, shot.vy), 48, rail);
    for (const shot of world.shots)
      if (shot.ring && notice(`r${shot.id}`)) {
        const d = Math.hypot(top.x - shot.x, top.y - shot.y);
        const eta = (d - shot.r) / shot.ring.speed;
        if (eta < -0.05 || eta > 1.1) continue;
        const a = angleOf(top.x - shot.x, top.y - shot.y) + top.orbit * 0.16;
        const gaps = shot.ring.gaps.map((o) => ({ a: o.angle, half: o.halfAngle }));
        for (const cell of hold.cells)
          if (cell.hp > 0 && cell.kind === 'gem' && cell.r >= 24) {
            const e = Math.hypot(cell.x - shot.x, cell.y - shot.y);
            if (e > shot.r)
              gaps.push({ a: angleOf(cell.x - shot.x, cell.y - shot.y), half: (cell.r + 14) / e });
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
        if (k.surges && Math.abs(to) * r > 440 * eta + 25 && eta < k.react + 0.12 && top.surgeCooldown <= 0)
          p.surge = true;
      }
    for (const minion of world.minions)
      if (
        minion.mode === 'hunting' &&
        Math.hypot(minion.x - top.x, minion.y - top.y) < 170 &&
        notice(`m${minion.id}`)
      ) {
        if (k.surges && top.surgeCooldown <= 0 && Math.hypot(minion.x - top.x, minion.y - top.y) < 110)
          p.surge = true;
        flee ||= shortestTurn(angleOf(minion.x - rail.x, minion.y - rail.y), me) > 0 ? 1 : -1;
      }
    const act = hold.organ.act;
    const m = hold.memory;
    const locked = hold.organ.windUp > 0.6 || (m.going! > 0 && m.t! < 0.35);
    if ((act === 'tap' || act === 'reach') && locked && !m.grip && notice(turn)) {
      const off = shortestTurn(angleOf(m.tx! - hold.x, m.ty! - hold.y), me);
      if (Math.abs(off) * r < 85)
        flee ||= Math.abs(top.orbit) > 0.3 ? Math.sign(top.orbit) : Math.sign(off) || 1;
    }
    if (act === 'sweep' && notice(turn)) flee ||= m.dir!;
    if (act === 'pinch' && k.surges && notice(turn) && hold.organ.windUp > 0.2) p.out = true;
    if (act === 'inhale' && Math.abs(shortestTurn(hold.organ.facing, me)) < 0.62 && r < 300 && notice(turn))
      flee ||= shortestTurn(hold.organ.facing, me) > 0 ? 1 : -1;
    if (hold.kind === 'listener' && hold.memory.sure! > 0.3 && k.aims) {
      const off = shortestTurn(angleOf(hold.joints[0]!.x - hold.x, hold.joints[0]!.y - hold.y), me);
      if (Math.abs(off) < 0.95) flee ||= off > 0 ? 1 : -1;
    } // be somewhere else
    // What can be caught, soonest first.
    let best: Shot | undefined;
    let eta = 9;
    let cross = 0;
    for (const shot of world.shots)
      if (!shot.fromPlayer && shot.power && !shot.ring && shot.age > 0.05) {
        const t = this.reach(shot, hold.x, hold.y, r);
        if (t !== undefined && t < eta) {
          const a = angleOf(shot.x + shot.vx * t - hold.x, shot.y + shot.vy * t - hold.y);
          const far = Math.abs(shortestTurn(me, a)) * r;
          if (far < 400 * t + 70) {
            eta = t;
            best = shot;
            cross = a;
          }
        }
      }
    const full = top.held.length >= 3;
    const lead = top.fieldUp || top.held.length ? 0 : k.react;
    if (best && !full && (!top.held.length || (top.breath > 0.1 && top.fieldUp))) {
      const off = shortestTurn(me, cross) * r;
      const go = off - top.orbit * r * 0.14;
      if (Math.abs(go) > 30) p.way = Math.sign(go);
      if (eta - lead < (k.sloppy > 0.05 ? 0.26 : 0.16) + this.slop) p.field = true;
    } else this.slop = (this.random() * 2 - 1) * k.sloppy;
    // Hands full or out of breath: what cannot be caught must be stepped round.
    if (!flee && k.wary > 0.6 && (full || (top.held.length > 0 && !(top.fieldUp && top.breath > 0.12))))
      for (const shot of world.shots)
        if (!shot.fromPlayer && shot.power && Math.hypot(shot.x - top.x, shot.y - top.y) < 190)
          flee ||= this.dodge(world, shot.x, shot.y, angleOf(shot.vx, shot.vy), 40, rail);
    if (flee) p.way = flee;
    else if (stay) {
      p.way = 0;
      if (Math.abs(top.orbit) * r < 60) this.way = 0;
    }
    // Holding something: wait for a line worth having, but not for ever.
    if (top.held.length) {
      const last = top.held[top.held.length - 1]!;
      if (last.power === 'mend' && top.spin < 0.45) {
        p.wear = true;
        return p;
      }
      const line = this.walls(hold, me + top.orbit * k.react, r);
      const waited = world.time - this.pressed;
      const open = hold.organ.open > 0.4 || last.power === 'mend';
      const coming = best && eta < 0.8 && !full && top.fieldUp;
      const patience = !top.fieldUp ? 1.1 : top.held.length >= 3 ? 1.4 : 3;
      const good = !k.aims
        ? waited > (open ? 0.2 : 1.2)
        : (line === 0 && open) || waited > patience || (line > 0 && waited > 1.3 && !open);
      if (good && waited > 0.12 && !coming) p.throwNow = true;
      else if (k.aims && !flee && !stay && !coming) {
        let to = 0;
        let low = 9;
        for (let q = -12; q <= 12; q++) {
          const n = this.walls(hold, me + q * 0.13, r) + Math.abs(q) * 0.06;
          if (n < low) {
            low = n;
            to = q;
          }
        }
        p.way = Math.sign(to);
      }
    }
    // Keep moving when nothing is happening: sitting still draws a lump.
    if (!p.way && !best && !top.held.length && !stay) p.way = Math.floor(world.time / 3) % 2 ? 1 : -1;
    return p;
  }
  /** Cells standing between here and the organ. */
  private walls(hold: Hold, angle: number, r: number): number {
    const p = pointAt(hold, angle, r);
    const hit = traceHold(hold, p.x, p.y, hold.x, hold.y, 11);
    if (!hit || hit.kind === 'organ') return 0;
    const cell = hold.cells[hit.cell]!;
    const was = cell.hp;
    cell.hp = 0;
    const again = traceHold(hold, p.x, p.y, hold.x, hold.y, 11);
    cell.hp = was;
    return again?.kind === 'cell' ? 2 : 1;
  }
  private dodge(
    world: World,
    x: number,
    y: number,
    angle: number,
    wide: number,
    g: { x: number; y: number },
  ): number {
    const top = world.top;
    const dx = Math.sin(angle);
    const dy = -Math.cos(angle);
    const px = top.x - x;
    const py = top.y - y;
    if (px * dx + py * dy < 0) return 0;
    const side = px * -dy + py * dx;
    if (Math.abs(side) > wide) return 0;
    const a = angleOf(top.x - g.x, top.y - g.y);
    const k = Math.cos(a) * -dy + Math.sin(a) * dx;
    const now = Math.abs(top.orbit) > 0.4 ? Math.sign(top.orbit) : Math.sign(side * k) || 1;
    return Math.abs(side) < 14 ? now : Math.sign(side * k) || 1;
  }
  private reach(shot: Shot, gx: number, gy: number, r: number): number | undefined {
    const x = shot.x - gx;
    const y = shot.y - gy;
    const a = shot.vx * shot.vx + shot.vy * shot.vy;
    const b = x * shot.vx + y * shot.vy;
    const h = b * b - a * (x * x + y * y - r * r);
    if (h < 0 || a === 0) return undefined;
    const t = (-b + Math.sqrt(h)) / a;
    return t > 0 ? t : undefined;
  }
}
/** Everything a Hold needs freed before it can be reached. */
export const before = (id: string): string[] =>
  id === 'looker'
    ? []
    : id === 'still'
      ? HOLD_SPECS.filter((spec) => spec.id !== 'still').map((spec) => spec.id)
      : ['looker'];
/** The top set down on a Hold's outer rail. */
export function sit(world: World, id: string, angle = Math.PI): void {
  const rail = world.rails.filter((otherRail) => otherRail.holdId === id).at(-1)!;
  delete world.top.worn;
  Object.assign(world.top, {
    mode: 'rail',
    railId: rail.id,
    angle: mod(angle, TAU),
    orbit: 0,
    vx: 0,
    vy: 0,
    ...pointAt(rail, angle, rail.r),
  });
}
export function arrive(id: string, angle = Math.PI): { game: Game; w: World; h: Hold } {
  const game = new Game({ freed: before(id), score: 0 });
  const world = game.world;
  game.start();
  sit(world, id, angle);
  return { game, w: world, h: world.holds.find((hold) => hold.id === id)! };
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
  const { game, w: world, h: hold } = arrive(id, Math.PI + seed);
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
    game.tick(bot.intent(world));
    out.time += TICK;
    for (const event of game.takeEvents() as GameEvent[]) {
      if (event.type === 'hit') {
        out.hits++;
        out.by[event.from] = (out.by[event.from] ?? 0) + 1;
      } else if (event.type === 'catch') out.caught++;
      else if (event.type === 'throw') out.thrown++;
      else if (event.type === 'organ-hit') out.blows++;
      else if (event.type === 'organ-shut') out.shut++;
      else if (event.type === 'break') out.broken++;
      else if (event.type === 'fire' && event.power) out.offered++;
      else if (event.type === 'topple') out.topples++;
      else if (event.type === 'reset') sit(world, id, Math.PI + seed + out.topples);
      else if (event.type === 'phase') out.phases.push(Math.round(out.time));
      else if (event.type === 'freed' && event.holdId === hold.id) {
        out.won = true;
        return out;
      }
    }
  }
  return out;
}
