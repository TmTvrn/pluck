// OWNER: Coordinator. Plays the whole journey: fights with the Warden's bot, and finds its own way between castles.
import { angleOf, turnTo } from '../src/types.ts';
import type { Intent, World } from '../src/types.ts';
import { nextCastle } from '../src/sim/world.ts';
import { Bot, SKILLS } from './bot.ts';
export class Voyager {
  private bot: Bot; private key = { x: 0, y: 0 }; private hold = 0; private stuck = 0; private lastNear = Infinity; private detour = 0;
  constructor(skill = 2, seed = 1) { this.bot = new Bot(SKILLS[skill]!, seed); }
  intent(w: World): Intent {
    const s = w.ship; const goal = nextCastle(w); const g = w.grooves.find((q) => q.id === s.groove);
    if (!goal || (g?.castle === goal.id && s.mode === 'groove')) return this.bot.intent(w);
    const to = angleOf(goal.x - s.x, goal.y - s.y) + this.detour; const d = Math.hypot(goal.x - s.x, goal.y - s.y);
    if ((this.stuck += 1 / 120) > 12) { this.detour = d > this.lastNear - 150 ? (this.detour ? -this.detour * 1.3 : 0.7) : 0; this.lastNear = d; this.stuck = 0; }
    if (s.mode === 'flight') { this.hold = 0; return { x: Math.sin(to), y: -Math.cos(to), net: false, boost: d > 900, wear: false }; }
    // On a groove: ride until we face the way we want to go, then push off.
    const off = turnTo(s.angle, to);
    if (Math.abs(off) < 0.3) { this.hold = 0; const x = Math.sin(s.angle); const y = -Math.cos(s.angle); const fresh = this.key.x || this.key.y; this.key = { x: 0, y: 0 }; return fresh ? { x: 0, y: 0, net: false, boost: false, wear: false } : { x, y, net: false, boost: false, wear: false }; }
    if (!this.hold) { this.hold = 1; const k = Math.sign(off); this.key = { x: Math.cos(s.angle) * k, y: Math.sin(s.angle) * k }; }
    return { ...this.key, net: false, boost: false, wear: false };
  }
}
