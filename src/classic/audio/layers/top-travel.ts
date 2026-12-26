import { clamp } from '../../../math/index.ts';
import type { Mixer, NoiseBand } from '../mixer/index.ts';
import { glide, makeFilter, makeGain } from '../mixer/index.ts';
import type { Moment } from './moment.ts';

/** Units a second at which the sounds of speed are at full strength. They may grow a little beyond it. */
const FULL_SPEED = 640;
/** A top slower than this makes no sound on a rail. */
const ROLLING_SPEED = 14;

/** Steel rolling on steel under you, and air rushing past. */
export class TopTravel {
  private readonly rush: NoiseBand;
  private readonly rollGain: GainNode;
  private readonly rollBody: BiquadFilterNode;
  private readonly rollEdge: BiquadFilterNode;

  constructor(mixer: Mixer) {
    const { context } = mixer;
    this.rush = mixer.startNoiseBand(0.8, 500, 0.8);
    this.rollGain = makeGain(context, 0, mixer.small);
    this.rollBody = makeFilter(context, 'bandpass', 300, 2.6);
    this.rollEdge = makeFilter(context, 'bandpass', 900, 5);
    const noise = mixer.startNoise(0.9);
    noise.connect(this.rollBody);
    noise.connect(this.rollEdge);
    this.rollBody.connect(this.rollGain);
    this.rollEdge.connect(makeGain(context, 0.45, this.rollGain));
  }

  update(moment: Moment): void {
    const { now, sag, isTopSilent } = moment;
    const { top } = moment.world;
    const loudness = moment.loudness();
    const velocity = Math.hypot(top.vx, top.vy);
    const speed = clamp(velocity / FULL_SPEED, 0, 1.3);
    const isRolling = top.mode === 'rail' && !isTopSilent && velocity > ROLLING_SPEED;

    glide(this.rollGain.gain, isRolling ? (0.03 + 0.2 * speed) * loudness : 0, now, 0.045);
    glide(this.rollBody.frequency, 150 + 420 * speed * sag, now, 0.05);
    glide(this.rollEdge.frequency, 520 + 1500 * speed * sag, now, 0.05);

    const rushGain = 0.07 * speed ** 1.8 * (isRolling ? 0.5 : 1) + (top.fieldUp ? 0.012 : 0);
    glide(this.rush.gain.gain, isTopSilent ? 0 : rushGain * loudness, now, 0.08);
    glide(this.rush.filter.frequency, 240 + 760 * speed + (top.surgeLeft > 0 ? 400 : 0), now, 0.07);
  }
}
