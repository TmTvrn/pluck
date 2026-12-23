// Where every sound goes on its way out:
//   small sounds → muffle ─┐
//   big sounds ────────────┼→ master → softened treble → rumble filter → limiter → ceiling → speakers
//   room echo ─────────────┘
import { loopingNoise, roomEcho } from '../synthesis/index.ts';
import { glide, makeBuffer, makeFilter, makeGain } from './nodes.ts';

/** Volume of everything. */
const MASTER_LEVEL = 0.85;
const NOISE_SECONDS = 2.7;
const ROOM_SECONDS = 1.5;
const ROOM_LEVEL = 0.5;
/** Sound louder than this is bent, never cut, on its way to full scale. */
const CEILING_KNEE = 0.6;
/** How far past the knee it may still climb: the loudest sound possible is their sum. */
const CEILING_HEADROOM = 0.3;
const CEILING_POINTS = 1025;

/** A stream of filtered noise that never stops, silent until its gain is raised. */
export interface NoiseBand {
  gain: GainNode;
  filter: BiquadFilterNode;
}

export class Mixer {
  readonly context: BaseAudioContext;
  /** For sounds that duck, and that slow motion muffles. */
  readonly small: GainNode;
  /** For sounds that must always come through. */
  readonly big: GainNode;
  /** What is sent here comes back as echo. */
  readonly room: GainNode;
  readonly noise: AudioBuffer;
  private readonly master: GainNode;
  private readonly muffle: BiquadFilterNode;

  constructor(context: BaseAudioContext, isMuted: boolean) {
    this.context = context;
    this.master = makeGain(context, isMuted ? 0 : MASTER_LEVEL, makeOutput(context));
    this.big = makeGain(context, 1, this.master);
    this.muffle = makeFilter(context, 'lowpass', 18000, 0.4);
    this.muffle.connect(this.master);
    this.small = makeGain(context, 1, this.muffle);
    this.noise = makeBuffer(context, loopingNoise(context.sampleRate, NOISE_SECONDS, Math.random));
    this.room = makeGain(context, ROOM_LEVEL, makeRoom(context, this.master));
  }

  setMuted(isMuted: boolean, glideTime: number): void {
    glide(this.master.gain, isMuted ? 0 : MASTER_LEVEL, this.context.currentTime, glideTime);
  }

  /** The slower the world runs, 1 down to 0, the more it sounds as if under water. */
  setPace(pace: number, at: number): void {
    glide(this.muffle.frequency, 700 + 17300 * pace ** 3, at, 0.03);
  }

  /** Drops the small sounds to `level` for a moment, to leave room for something that matters. */
  duck(level: number, seconds: number): void {
    const now = this.context.currentTime;
    const { gain } = this.small;
    gain.cancelScheduledValues(now);
    glide(gain, level, now, 0.012);
    glide(gain, 1, now + 0.1 + seconds * 0.3, seconds * 0.4);
  }

  /** Endless noise from a random place in the loop, so that no two streams move together. */
  startNoise(playbackRate: number): AudioBufferSourceNode {
    const source = this.context.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    source.playbackRate.value = playbackRate;
    source.start(0, Math.random() * this.noise.duration);
    return source;
  }

  startNoiseBand(playbackRate: number, hz: number, resonance: number): NoiseBand {
    const gain = makeGain(this.context, 0, this.small);
    const filter = makeFilter(this.context, 'bandpass', hz, resonance);
    this.startNoise(playbackRate).connect(filter);
    filter.connect(gain);
    return { gain, filter };
  }
}

/** Last in line: a limiter, then a curve that cannot pass full scale whatever arrives. */
function makeOutput(context: BaseAudioContext): AudioNode {
  const ceiling = context.createWaveShaper();
  ceiling.curve = ceilingCurve();
  ceiling.connect(context.destination);
  const limiter = context.createDynamicsCompressor();
  limiter.threshold.value = -13;
  limiter.knee.value = 8;
  limiter.ratio.value = 14;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.2;
  limiter.connect(ceiling);
  const rumbleFilter = makeFilter(context, 'highpass', 36, 0.7);
  rumbleFilter.connect(limiter);
  // Everything is heard through soft things.
  const treble = makeFilter(context, 'highshelf', 4600, 0.7);
  treble.gain.value = -5;
  treble.connect(rumbleFilter);
  return treble;
}

function ceilingCurve(): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(CEILING_POINTS);
  for (let i = 0; i < CEILING_POINTS; i++) {
    const input = i / 512 - 1;
    const loudness = Math.abs(input);
    curve[i] =
      Math.sign(input) *
      (loudness < CEILING_KNEE
        ? loudness
        : CEILING_KNEE + CEILING_HEADROOM * Math.tanh((loudness - CEILING_KNEE) / CEILING_HEADROOM));
  }
  return curve;
}

function makeRoom(context: BaseAudioContext, destination: AudioNode): AudioNode {
  const length = Math.round(context.sampleRate * ROOM_SECONDS);
  const room = context.createConvolver();
  room.buffer = makeBuffer(context, roomEcho(length, Math.random), roomEcho(length, Math.random));
  room.connect(destination);
  return room;
}
