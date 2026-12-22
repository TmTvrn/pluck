// A crude player for balance checks: goes to where the next hand will strike,
// opens its wings as notes arrive, lets go when the chord has landed.
import { Game, TUNE, polar, turnTo } from '../src/sim.ts';
import type { Intent } from '../src/sim.ts';
import { rng } from '../src/score.ts';

export interface Skill { react: number; slop: number; }
export function bot(skill: Skill, seed = 1): (g: Game) => Intent {
  const r = rng(seed); let release = 0; let delay = 0; let armed = false; let holding = false;
  return (g) => {
    const p = polar(g.moth.x, g.moth.y);
    const eta = (n: (typeof g.notes)[number]): number => (p.r - TUNE.moth.reach - TUNE.thick[n.voice]! - n.r) / n.speed;
    const near = g.notes.filter((n) => Math.abs(turnTo(n.angle, p.angle)) < TUNE.width[n.voice]! + 0.1 && eta(n) > -0.35 && eta(n) < 1.2).sort((a, b) => eta(a) - eta(b));
    const first = near[0];
    if (!holding && first && eta(first) < skill.react) { if (!armed) { armed = true; delay = r() * skill.slop; } delay -= TUNE.tick; if (delay <= 0) { holding = true; release = 0.42; } }
    if (!holding && g.bat?.mode === 'swoop' && g.bat.t < 9 && Math.hypot(g.bat.x - g.moth.x, g.bat.y - g.moth.y) < 130 + skill.slop * 200 * r()) { holding = true; release = 0.25; }
    if (holding) { release -= TUNE.tick; if (release <= 0) { holding = false; armed = false; } }
    // Drift to the nearest upcoming note's angle at the chord radius.
    const target = g.notes.filter((n) => n.r < TUNE.chordRadius - 30).sort((a, b) => Math.abs(turnTo(p.angle, a.angle)) - Math.abs(turnTo(p.angle, b.angle)))[0];
    const angle = target ? target.angle : p.angle;
    const tx = Math.sin(angle) * TUNE.chordRadius; const ty = -Math.cos(angle) * TUNE.chordRadius;
    const dx = tx - g.moth.x; const dy = ty - g.moth.y; const d = Math.hypot(dx, dy);
    return { x: d > 6 ? dx / Math.max(d, 40) : 0, y: d > 6 ? dy / Math.max(d, 40) : 0, hold: holding };
  };
}
export function run(index: number, skill: Skill, seed: number, limit = 400): { won: boolean; time: number; turns: number; g: Game } {
  const g = new Game(); g.start(index); const b = bot(skill, seed); let t = 0;
  while (g.state === 'play' && t < limit) { g.update(TUNE.tick, b(g)); g.drain(); t += TUNE.tick; }
  return { won: g.state === 'hush' || g.state === 'dawn', time: t, turns: g.turns, g };
}
