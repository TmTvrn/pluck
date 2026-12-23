// Plays the whole game: the Anatomist's bot does the fighting, and this finds the road between.
import type { Vec } from '../../src/math/index.ts';
import { angleOf, shortestTurn } from '../../src/math/index.ts';
import type { Intent, World } from '../../src/model/index.ts';
import { ROADS } from '../../src/sim/layout/index.ts';
import { nextHold, routeTo } from '../../src/sim/world/index.ts';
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
  intent(world: World): Intent {
    const top = world.top;
    const goal = nextHold(world) ?? world.holds.find((hold) => hold.freedAt === undefined);
    const rail = world.rails.find((otherRail) => otherRail.id === top.railId);
    const none = { field: false, surge: false, wear: false };
    if (!goal || Math.hypot(goal.x - top.x, goal.y - top.y) < 560 || rail?.holdId === goal.id) {
      this.key = undefined;
      return this.bot.intent(world);
    }
    if ((this.stuck += 1 / 120) > 4) {
      if (Math.hypot(top.x - this.was.x, top.y - this.was.y) < 260) this.jitter = 1.2;
      this.was = { x: top.x, y: top.y };
      this.stuck = 0;
    }
    const aim = this.ahead(world, goal);
    const to = angleOf(aim.x - top.x, aim.y - top.y) + (this.jitter > 0 ? 1.4 * Math.sin(this.seed) : 0);
    if ((this.jitter -= 1 / 120) < 0 && this.jitter > -0.01) this.seed++;
    if (top.mode !== 'rail') {
      this.key = undefined;
      const lost = Math.abs(shortestTurn(angleOf(top.vx, top.vy), to)) < 0.4;
      return {
        ...none,
        x: Math.sin(to),
        y: -Math.cos(to),
        surge: lost && top.surgeCooldown <= 0 && top.surgeLeft <= 0 && Math.floor(world.time * 3) % 4 === 0,
      };
    }
    // On a rail: ride until facing the way, let the keys go, then lean out.
    const off = shortestTurn(top.angle, to);
    if (Math.abs(off) < 0.35) {
      if (this.key) {
        this.key = undefined;
        this.wait = 0.06;
      }
      if ((this.wait -= 1 / 120) > 0) return { ...none, x: 0, y: 0 };
      if (this.wait < -0.25) this.wait = 0.06;
      return { ...none, x: Math.sin(top.angle), y: -Math.cos(top.angle) };
    }
    this.key ??= { x: Math.cos(top.angle) * Math.sign(off), y: Math.sin(top.angle) * Math.sign(off) };
    return { ...none, ...this.key };
  }
  /** The next bend of the road we have not reached. */
  private ahead(world: World, goal: Vec & { land: World['currentLand'] }): Vec {
    const step = routeTo(world, world.currentLand, goal.land)[0];
    if (step === undefined) return goal;
    const r = ROADS[step < 0 ? ~step : step]!;
    const pts = step < 0 ? [...r.points].reverse() : r.points;
    let near = 0;
    let best = Infinity;
    pts.forEach((p, i) => {
      const d = Math.hypot(p.x - world.top.x, p.y - world.top.y);
      if (d < best) {
        best = d;
        near = i;
      }
    });
    return pts[Math.min(pts.length - 1, near + 1)]!;
  }
}
