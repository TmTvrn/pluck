// OWNER: Spark. The game rewards two close calls without saying so: riding a pulse ring's gap, and a finger closing on nothing.
// This notices both from the state alone, so the picture and the sound can say it. Each keeps its own watch.
import type { World } from '../types.ts';
const GRASP = new Set(['tap', 'sweep', 'reach', 'pinch']);
export class Near {
  private rings = new Map<number, number>();
  private acts = new Map<string, string>();
  reset(): void {
    this.rings.clear();
    this.acts.clear();
  }
  /** True on the frame you got away with it. */
  check(w: World): boolean {
    const t = w.top;
    const safe = w.phase === 'play' && t.safeFor <= 0 && t.mode !== 'down' && t.mode !== 'held';
    let yes = false;
    for (const s of w.shots)
      if (s.ring) {
        const d = Math.hypot(t.x - s.x, t.y - s.y);
        const was = this.rings.get(s.id);
        if (was !== undefined && safe && t.surgeLeft <= 0 && d > was && d <= s.r) yes = true;
        this.rings.set(s.id, s.r);
      }
    if (this.rings.size > 24) this.rings.clear();
    for (const h of w.holds) {
      if (h.kind !== 'clutch' && h.kind !== 'still') continue;
      const act = h.organ.act;
      const was = this.acts.get(h.id);
      if (
        was &&
        act !== was &&
        safe &&
        t.mode === 'rail' &&
        h.awake &&
        h.organ.stunLeft <= 0 &&
        Math.hypot(t.x - h.x, t.y - h.y) < 420
      )
        yes = true;
      if (act && GRASP.has(act) && h.memory.going) this.acts.set(h.id, act);
      else this.acts.delete(h.id);
    }
    return yes;
  }
}
