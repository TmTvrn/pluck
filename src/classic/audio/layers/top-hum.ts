import { clamp } from '../../../math/index.ts';
import type { Mixer, NoiseBand } from '../mixer/index.ts';
import { glide, makeFilter, makeGain } from '../mixer/index.ts';
import type { Moment } from './moment.ts';

/** Hz with no spin, and what full spin adds. */
const LOWEST = 54;
const RANGE = 62;

/** You: two soft reeds a hair apart, an octave above them, and air over it all. Warm, and never quite still. */
export class TopHum {
  private readonly gain: GainNode;
  private readonly warmth: BiquadFilterNode;
  private readonly reed: OscillatorNode;
  private readonly secondReed: OscillatorNode;
  private readonly octave: OscillatorNode;
  private readonly air: NoiseBand;
  /** Seconds of humming, for the slow drift in pitch. */
  private elapsed = 0;

  constructor(mixer: Mixer) {
    const { context } = mixer;
    this.gain = makeGain(context, 0, mixer.small);
    this.warmth = makeFilter(context, 'lowpass', 240, 0.4);
    this.warmth.connect(this.gain);
    this.reed = this.startNote(context, 'triangle', 66, 0.5);
    this.secondReed = this.startNote(context, 'triangle', 66.4, 0.4);
    this.octave = this.startNote(context, 'sine', 133, 0.22);
    this.air = mixer.startNoiseBand(0.7, 700, 6);
  }

  update(moment: Moment): void {
    const { now, world, isTopSilent } = moment;
    this.elapsed += moment.dt;
    const spin = clamp(world.top.spin, 0, 1);
    const drift = 1 + 0.012 * Math.sin(this.elapsed * 0.37) + 0.008 * Math.sin(this.elapsed * 0.91);
    const hz = (LOWEST + RANGE * spin) * drift * moment.sag;
    glide(this.reed.frequency, hz, now, 0.12);
    glide(this.secondReed.frequency, hz * 1.006 + 0.3, now, 0.12);
    glide(this.octave.frequency, hz * 2.003, now, 0.12);
    glide(this.air.filter.frequency, hz * 7, now, 0.15);
    glide(this.warmth.frequency, 150 + 260 * spin, now, 0.2);

    // A wobbling top is heard to lean away and back.
    const wobble =
      1 - 0.55 * clamp(world.top.wobble, 0, 1) * (0.5 + 0.5 * Math.sin(this.elapsed * (9 + 8 * spin)));
    const loudness = moment.loudness();
    const airGain = 0.003 + 0.014 * spin ** 2 + (spin > 0.8 ? 0.01 : 0);
    glide(this.gain.gain, isTopSilent ? 0 : (0.009 + 0.02 * spin) * wobble * loudness, now, 0.05);
    glide(this.air.gain.gain, isTopSilent ? 0 : airGain * wobble * loudness, now, 0.08);
  }

  private startNote(
    context: BaseAudioContext,
    type: OscillatorType,
    hz: number,
    level: number,
  ): OscillatorNode {
    const note = context.createOscillator();
    note.type = type;
    note.frequency.value = hz;
    note.connect(makeGain(context, level, this.warmth));
    note.start();
    return note;
  }
}
