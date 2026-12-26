// What picture and sound ask about the top that no event tells them, read from the state alone.
import type { Hold, Shot, World } from '../../model/index.ts';

const GRASPS = new Set(['tap', 'sweep', 'reach', 'pinch']);
/** A grasp this far off was never meant for you. */
const GRASP_REACH = 420;
/** Rings outlive their ids; forget them all now and then. */
const MOST_RINGS = 24;

/** Did the top itself strike here, at speed? Nothing else says so: a throw lands far from you. */
export const rammed = (world: World, x: number, y: number): boolean => {
  const top = world.top;
  return top.mode === 'free' && Math.hypot(top.x - x, top.y - y) < 95 && Math.hypot(top.vx, top.vy) > 200;
};

/** Notices the two close calls the game rewards without saying so: slipping through a pulse ring's gap, and a finger closing on nothing. Whoever wants to know keeps a watch of its own. */
export class NearMissWatch {
  /** Radius of each ring when last seen, by shot id. */
  private rings = new Map<number, number>();
  /** The grasp each Hold is in the middle of, by hold id. */
  private grasps = new Map<string, string>();

  reset(): void {
    this.rings.clear();
    this.grasps.clear();
  }

  /** True on the frame you got away with it. */
  check(world: World): boolean {
    const top = world.top;
    const couldBeHurt =
      world.phase === 'play' && top.safeFor <= 0 && top.mode !== 'down' && top.mode !== 'held';
    let gotAway = false;
    for (const shot of world.shots)
      if (shot.ring && this.ringPassed(world, shot) && couldBeHurt && top.surgeLeft <= 0) gotAway = true;
    if (this.rings.size > MOST_RINGS) this.rings.clear();
    for (const hold of world.holds)
      if ((hold.kind === 'clutch' || hold.kind === 'still') && this.graspMissed(world, hold) && couldBeHurt)
        gotAway = true;
    return gotAway;
  }

  private ringPassed(world: World, ring: Shot): boolean {
    const distance = Math.hypot(world.top.x - ring.x, world.top.y - ring.y);
    const before = this.rings.get(ring.id);
    this.rings.set(ring.id, ring.r);
    return before !== undefined && distance > before && distance <= ring.r;
  }

  private graspMissed(world: World, hold: Hold): boolean {
    const top = world.top;
    const act = hold.organ.act;
    const before = this.grasps.get(hold.id);
    if (act && GRASPS.has(act) && hold.memory.going) this.grasps.set(hold.id, act);
    else this.grasps.delete(hold.id);
    return (
      Boolean(before) &&
      act !== before &&
      top.mode === 'rail' &&
      hold.awake &&
      hold.organ.stunLeft <= 0 &&
      Math.hypot(top.x - hold.x, top.y - hold.y) < GRASP_REACH
    );
  }
}
