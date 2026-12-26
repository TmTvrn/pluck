import { clamp } from '../../../math/index.ts';
import type { World } from '../../model/index.ts';
import type { Instruments, Mixer, NoiseBand } from '../mixer/index.ts';
import { glide, vary } from '../mixer/index.ts';
import type { Moment } from './moment.ts';

/** A Hold is heard at full strength up to 0.3 of this distance, and not at all beyond 1.3 of it. */
const EARSHOT = 760;
/** Nearness, 0..1, at which its heart can first be heard. */
const HEART_NEARNESS = 0.15;

/** What an awake Hold is doing to you: its current dragging, its glass being aimed, its heart. Air under strain, not alarms. */
export class HoldPressure {
  private readonly instruments: Instruments;
  private readonly drag: NoiseBand;
  private readonly strain: NoiseBand;
  private nextHeartbeat = 1;

  // What the strongest Hold in earshot is doing, measured afresh each frame.
  private pull = 0;
  private isPullInward = true;
  private aim = 0;
  private nearness = 0;
  private health = 1;

  constructor(mixer: Mixer, instruments: Instruments) {
    this.instruments = instruments;
    this.drag = mixer.startNoiseBand(0.4, 160, 1.1);
    this.strain = mixer.startNoiseBand(0.6, 300, 5);
  }

  update(moment: Moment): void {
    const { now, sag } = moment;
    const loudness = moment.loudness();
    this.measure(moment.world);
    const drag = clamp((this.pull - 60) / 460, 0, 1);
    const dragHz = this.isPullInward ? 130 + 150 * drag : 260 + 420 * drag;
    glide(this.drag.gain.gain, 0.16 * drag * loudness, now, 0.12);
    glide(this.drag.filter.frequency, dragHz * sag, now, 0.15);
    glide(this.strain.gain.gain, 0.06 * this.aim * loudness, now, 0.05);
    glide(this.strain.filter.frequency, 190 + 380 * this.aim * this.aim, now, 0.05);
    this.beatHeart(moment);
  }

  private measure({ holds, top }: World): void {
    this.pull = this.aim = this.nearness = 0;
    this.isPullInward = true;
    this.health = 1;
    for (const hold of holds) {
      if (hold.freedAt !== undefined || !hold.awake) continue;
      const nearness = clamp(1.3 - Math.hypot(hold.x - top.x, hold.y - top.y) / EARSHOT, 0, 1);
      const pull = Math.abs(hold.pull) * nearness;
      if (pull > this.pull) {
        this.pull = pull;
        this.isPullInward = hold.pull > 0;
      }
      if (nearness > this.nearness) {
        this.nearness = nearness;
        this.health = hold.organ.hp / hold.organ.maxHp;
      }
      if (hold.aim) this.aim = Math.max(this.aim, (hold.aim.elapsed / hold.aim.total) * nearness);
    }
  }

  /** Its heart, or yours: further apart when all is well. */
  private beatHeart({ world, dt, isMuted }: Moment): void {
    if (this.nearness <= HEART_NEARNESS || world.phase !== 'play') return;
    this.nextHeartbeat -= dt;
    if (this.nextHeartbeat > 0) return;
    this.nextHeartbeat = vary(0.75 + 0.75 * this.health, 0.08);
    if (isMuted) return;
    this.instruments.strike('heart', {
      gain: 0.16 * this.nearness * (1.3 - 0.5 * this.health),
      size: vary(1, 0.05),
      rank: 'small',
    });
  }
}
