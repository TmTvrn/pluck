import { followShare } from '../../../math/index.ts';

/** Seconds a frame may take before the machine counts as slow, very slow, or as having hiccuped. */
const SLOW = 0.0225;
const VERY_SLOW = 0.05;
const HITCH = 0.09;
const SMOOTH = 0.016;
/** Frame times are averaged over about this many seconds. */
const MEMORY = 0.7;
const LOWEST = 0.5;

/** Watches how long real frames take. Lasting slowness steps the quality down, once at a time; a hitch or a hidden tab does nothing, and it never climbs back to try again. */
export class AdaptiveQuality {
  /** 1 at best, 0.5 at worst. */
  level = 1;
  private frameTime = SMOOTH;
  private sinceStep = 0;
  private wasLate = false;

  /** Returns true if the level has just gone down. */
  watch(seconds: number): boolean {
    // One long frame is a hitch or a tab coming back; two running is a slow machine.
    const isLate = seconds > HITCH;
    const isHitch = isLate && !this.wasLate;
    this.wasLate = isLate;
    if (isHitch) return false;

    const dt = Math.min(0.5, seconds);
    this.sinceStep += dt;
    this.frameTime += (dt - this.frameTime) * followShare(1 / MEMORY, dt);
    const isVerySlow = this.frameTime > VERY_SLOW;
    const patience = isVerySlow ? 1.2 : 2.5;
    if (this.sinceStep < patience || this.frameTime < SLOW || this.level <= LOWEST) return false;

    this.level = Math.max(LOWEST, this.level * (isVerySlow ? 0.62 : 0.82));
    this.sinceStep = 0;
    this.frameTime = SMOOTH;
    return true;
  }
}
