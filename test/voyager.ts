// OWNER: Coordinator. Plays the whole game: the Anatomist's bot does the fighting, and this finds the road between.
import { angleOf, shortestTurn } from '../src/types.ts';
import type { Intent, Vec, World } from '../src/types.ts';
import { ROADS } from '../src/sim/places.ts';
import { nextHold, routeTo } from '../src/sim/world.ts';
import { Bot, SKILLS } from './bot.ts';
export class Voyager {
  private bot: Bot;
  private wait = 0;
  private key: Vec | undefined;
  private stuck = 0;
  private was: Vec = { x: 0, y: 0 };
  private jitter = 0;
  private seed = 7;
  constructor(skill = 1, seed = 1) {
    this.bot = new Bot(SKILLS[skill]!, seed);
    this.seed = seed * 77 + 5;
  }
  intent(w: World): Intent {
    const s = w.top;
    const goal = nextHold(w) ?? w.holds.find((h) => h.freedAt === undefined);
    const g = w.rails.find((q) => q.id === s.railId);
    const none = { field: false, surge: false, wear: false };
    if (!goal || Math.hypot(goal.x - s.x, goal.y - s.y) < 560 || g?.holdId === goal.id) {
      this.key = undefined;
      return this.bot.intent(w);
    }
    if ((this.stuck += 1 / 120) > 4) {
      if (Math.hypot(s.x - this.was.x, s.y - this.was.y) < 260) this.jitter = 1.2;
      this.was = { x: s.x, y: s.y };
      this.stuck = 0;
    }
    const aim = this.ahead(w, goal);
    const to = angleOf(aim.x - s.x, aim.y - s.y) + (this.jitter > 0 ? 1.4 * Math.sin(this.seed) : 0);
    if ((this.jitter -= 1 / 120) < 0 && this.jitter > -0.01) this.seed++;
    if (s.mode !== 'rail') {
      this.key = undefined;
      const lost = Math.abs(shortestTurn(angleOf(s.vx, s.vy), to)) < 0.4;
      return {
        ...none,
        x: Math.sin(to),
        y: -Math.cos(to),
        surge: lost && s.surgeCooldown <= 0 && s.surgeLeft <= 0 && Math.floor(w.time * 3) % 4 === 0,
      };
    }
    // On a rail: ride until facing the way, let the keys go, then lean out.
    const off = shortestTurn(s.angle, to);
    if (Math.abs(off) < 0.35) {
      if (this.key) {
        this.key = undefined;
        this.wait = 0.06;
      }
      if ((this.wait -= 1 / 120) > 0) return { ...none, x: 0, y: 0 };
      if (this.wait < -0.25) this.wait = 0.06;
      return { ...none, x: Math.sin(s.angle), y: -Math.cos(s.angle) };
    }
    this.key ??= { x: Math.cos(s.angle) * Math.sign(off), y: Math.sin(s.angle) * Math.sign(off) };
    return { ...none, ...this.key };
  }
  /** The next bend of the road we have not reached. */
  private ahead(w: World, goal: Vec & { land: World['currentLand'] }): Vec {
    const step = routeTo(w, w.currentLand, goal.land)[0];
    if (step === undefined) return goal;
    const r = ROADS[step < 0 ? ~step : step]!;
    const pts = step < 0 ? [...r.points].reverse() : r.points;
    let near = 0;
    let best = Infinity;
    pts.forEach((p, i) => {
      const d = Math.hypot(p.x - w.top.x, p.y - w.top.y);
      if (d < best) {
        best = d;
        near = i;
      }
    });
    return pts[Math.min(pts.length - 1, near + 1)]!;
  }
}
