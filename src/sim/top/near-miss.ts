// The game rewards two close calls without saying so: riding a pulse ring's gap, and a finger closing on nothing.
// This notices both from the state alone, so the picture and the sound can say it. Each keeps its own watch.
import type { World } from '../../model/index.ts';
const GRASP = new Set(['tap', 'sweep', 'reach', 'pinch']);
export class NearMissWatch {
  private rings = new Map<number, number>();
  private acts = new Map<string, string>();
  reset(): void {
    this.rings.clear();
    this.acts.clear();
  }
  /** True on the frame you got away with it. */
  check(world: World): boolean {
    const top = world.top;
    const safe = world.phase === 'play' && top.safeFor <= 0 && top.mode !== 'down' && top.mode !== 'held';
    let yes = false;
    for (const shot of world.shots)
      if (shot.ring) {
        const d = Math.hypot(top.x - shot.x, top.y - shot.y);
        const was = this.rings.get(shot.id);
        if (was !== undefined && safe && top.surgeLeft <= 0 && d > was && d <= shot.r) yes = true;
        this.rings.set(shot.id, shot.r);
      }
    if (this.rings.size > 24) this.rings.clear();
    for (const hold of world.holds) {
      if (hold.kind !== 'clutch' && hold.kind !== 'still') continue;
      const act = hold.organ.act;
      const was = this.acts.get(hold.id);
      if (
        was &&
        act !== was &&
        safe &&
        top.mode === 'rail' &&
        hold.awake &&
        hold.organ.stunLeft <= 0 &&
        Math.hypot(top.x - hold.x, top.y - hold.y) < 420
      )
        yes = true;
      if (act && GRASP.has(act) && hold.memory.going) this.acts.set(hold.id, act);
      else this.acts.delete(hold.id);
    }
    return yes;
  }
}
