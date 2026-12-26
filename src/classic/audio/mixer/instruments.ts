// The four ways to make a single sound: strike a small object, move some air, shake the floor, say a word.
import { clamp } from '../../../math/index.ts';
import type { HoldKind } from '../../model/index.ts';
import type { StruckObject } from '../synthesis/index.ts';
import { vary } from './chance.ts';
import type { Mixer } from './mixer.ts';
import { makeFilter, makeGain } from './nodes.ts';
import { Takes } from './takes.ts';
import type { Rank } from './voice-pool.ts';
import { VoicePool } from './voice-pool.ts';

/** Quieter than this is not worth a voice. */
const INAUDIBLE = 0.004;
/** Nothing is ever only in one ear. */
const WIDEST_PAN = 0.7;

interface SoundOptions {
  gain: number;
  /** Seconds from now. */
  delay?: number;
  /** -1 left, 1 right. */
  pan?: number;
  rank?: Rank;
  /** Big sounds are never ducked and never muffled by slow motion. */
  isBig?: boolean;
  /** Share sent to the room. */
  room?: number;
}

export interface StrikeOptions extends SoundOptions {
  /** Smaller things ring higher. */
  size?: number;
  /** Softens everything above this, in Hz. */
  cutoff?: number;
}

/** A sound made from nothing, moving from one pitch to another. */
interface SweepOptions extends SoundOptions {
  seconds: number;
  from: number;
  to?: number;
  attack?: number;
}

export interface WhooshOptions extends SweepOptions {
  resonance?: number;
  filter?: BiquadFilterType;
}

export type RumbleOptions = SweepOptions;

export class Instruments {
  /** When a sound without a delay begins. Set once a frame. */
  now = 0;
  readonly takes: Takes;
  private readonly mixer: Mixer;
  private readonly context: BaseAudioContext;
  private readonly voices: VoicePool;
  private readonly lastPlayed = new Map<string, number>();

  constructor(mixer: Mixer) {
    this.mixer = mixer;
    this.context = mixer.context;
    this.voices = new VoicePool(this.context);
    this.takes = new Takes(this.context);
  }

  /** True if this kind of sound may play again already, and counts it as played. Keeps crowds from becoming a buzz. */
  isDue(kind: string, gap: number): boolean {
    const now = this.context.currentTime;
    if (now - (this.lastPlayed.get(kind) ?? -9) < gap) return false;
    this.lastPlayed.set(kind, now);
    return true;
  }

  /** Strikes an object. */
  strike(name: StruckObject, options: StrikeOptions): void {
    const start = this.startOf(options);
    if (this.mayPlay(options, start)) this.playBuffer(this.takes.pick(name), options, start);
  }

  say(kind: HoldKind, word: string, options: StrikeOptions): void {
    const buffer = this.takes.word(kind, word);
    const start = this.startOf(options);
    if (this.mayPlay(options, start)) this.playBuffer(buffer, options, start);
  }

  /** Moving air. */
  whoosh(options: WhooshOptions): void {
    const start = this.startOf(options);
    if (!this.mayPlay(options, start)) return;
    const { context, mixer } = this;
    const source = context.createBufferSource();
    source.buffer = mixer.noise;
    source.loop = true;
    source.playbackRate.value = vary(0.8, 0.1);
    const filter = context.createBiquadFilter();
    filter.type = options.filter ?? 'bandpass';
    filter.Q.value = options.resonance ?? 0.8;
    filter.frequency.setValueAtTime(vary(options.from), start);
    if (options.to) filter.frequency.exponentialRampToValueAtTime(options.to, start + options.seconds);
    source.connect(filter);
    const gain = this.swell(options, start, options.attack ?? 0.02);
    source.start(start, Math.random() * mixer.noise.duration);
    this.send(source, filter, gain, options, start, options.seconds);
  }

  /** Weight: felt more than heard. */
  rumble(options: RumbleOptions): void {
    const start = this.startOf(options);
    if (!this.mayPlay(options, start)) return;
    const source = this.context.createOscillator();
    const pitch = vary(1, 0.03);
    source.frequency.setValueAtTime(options.from * pitch, start);
    if (options.to)
      source.frequency.exponentialRampToValueAtTime(options.to * pitch, start + options.seconds * 0.7);
    const gain = this.swell(options, start, options.attack ?? 0.006);
    source.start(start);
    this.send(source, source, gain, options, start, options.seconds);
  }

  private startOf(options: SoundOptions): number {
    return Math.max(this.context.currentTime, this.now + (options.delay ?? 0));
  }

  private mayPlay(options: SoundOptions, start: number): boolean {
    return options.gain >= INAUDIBLE && this.voices.makeRoom(options.rank ?? 'normal', start);
  }

  private playBuffer(buffer: AudioBuffer, options: StrikeOptions, start: number): void {
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    const playbackRate = vary(1 / (options.size ?? 1), 0.045);
    source.playbackRate.value = playbackRate;
    let output: AudioNode = source;
    if (options.cutoff) {
      output = makeFilter(this.context, 'lowpass', options.cutoff, 0.5);
      source.connect(output);
    }
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(vary(options.gain, 0.1), start);
    source.start(start);
    this.send(source, output, gain, options, start, buffer.duration / playbackRate);
  }

  /** A gain that rises over the attack and dies away over the rest of the sound. */
  private swell({ gain, seconds }: SweepOptions, start: number, longestAttack: number): GainNode {
    const node = this.context.createGain();
    const attack = Math.min(seconds * 0.6, longestAttack);
    node.gain.setValueAtTime(0, start);
    node.gain.linearRampToValueAtTime(gain, start + attack);
    node.gain.setTargetAtTime(0, start + attack, Math.max(0.004, (seconds - attack) / 5.5));
    return node;
  }

  /** Places a sound left or right, sends it out and to the room, and gives it a voice. */
  private send(
    source: AudioScheduledSourceNode,
    output: AudioNode,
    gain: GainNode,
    options: SoundOptions,
    start: number,
    seconds: number,
  ): void {
    const { context, mixer } = this;
    const nodes: AudioNode[] = [source, output, gain];
    output.connect(gain);
    let end: AudioNode = gain;
    if (options.pan) {
      const panner = context.createStereoPanner();
      panner.pan.value = clamp(options.pan, -WIDEST_PAN, WIDEST_PAN);
      gain.connect(panner);
      nodes.push(panner);
      end = panner;
    }
    end.connect(options.isBig ? mixer.big : mixer.small);
    if (options.room) {
      const send = makeGain(context, options.room, mixer.room);
      end.connect(send);
      nodes.push(send);
    }
    this.voices.add(source, gain, nodes, options.rank ?? 'normal', start, seconds);
  }
}
