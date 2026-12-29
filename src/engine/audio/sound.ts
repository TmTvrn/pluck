// Sound made from nothing. It reads the world and its events and never changes them.
import { clamp } from '../../math/index.ts';
import type { GameEvent, World } from '../model/index.ts';
import { Beds } from './beds.ts';
import { cueFor, stepFor } from './cues.ts';
import { FirstThieves } from './first-thieves.ts';
import { Music } from './music.ts';
import type { VoiceKind } from './voices/render.ts';
import { ALL_VOICES, isTuned, renderVoice } from './voices/render.ts';

const MASTER_GAIN = 0.34;
const MAX_VOICES = 24;
const VARIANTS = 2;

export class Sound {
  isMuted = false;
  private volume = 1;
  private musicVolume = 1;
  private context?: BaseAudioContext;
  private out?: GainNode;
  private duck?: GainNode;
  /** For the pages: it can be heard while the land holds its breath. */
  private pageOut?: GainNode;
  private beds?: Beds;
  private music?: Music;
  private readonly thieves = new FirstThieves();
  private activeUntil: number[] = [];
  private readonly cache = new Map<string, AudioBuffer[]>();
  private readonly pending: VoiceKind[] = [];
  private pick = 0;
  private wasThrown = false;

  /** Browsers keep quiet until a key is pressed. */
  unlock(): void {
    if (!this.context) this.attach(new AudioContext());
    if ('resume' in this.context!) void (this.context as AudioContext).resume();
  }

  /** The real one, or one for a test. */
  attach(context: BaseAudioContext): void {
    this.context = context;
    this.cache.clear();
    this.pending.length = 0;
    this.pending.push(...ALL_VOICES);

    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -6;
    limiter.knee.value = 12;
    limiter.ratio.value = 12;
    this.duck = context.createGain();
    this.duck.gain.value = 1;
    this.out = context.createGain();
    this.applyMasterGain();
    this.duck.connect(this.out).connect(limiter).connect(context.destination);

    this.beds = new Beds(context, this.duck, this.variants('brookLoop', 1, 0.7)[0]!);
    this.music = new Music(context, this.duck);
    this.music.loud = this.musicVolume;

    this.pageOut = context.createGain();
    this.pageOut.connect(limiter);
    this.applyMasterGain();
  }

  /** 0 to 1, also before anything can be heard. */
  setVolume(level: number): void {
    this.volume = Number.isFinite(level) ? clamp(level, 0, 1) : 1;
    this.applyMasterGain();
  }

  /** The music on its own, 0 to 1. */
  setMusic(level: number): void {
    this.musicVolume = Number.isFinite(level) ? clamp(level, 0, 1) : 1;
    if (this.music) this.music.loud = this.musicVolume;
  }

  toggle(): void {
    this.isMuted = !this.isMuted;
    this.applyMasterGain();
  }

  private applyMasterGain(): void {
    if (this.out) this.out.gain.value = this.isMuted ? 0 : MASTER_GAIN * this.volume;
    if (this.pageOut) this.pageOut.gain.value = MASTER_GAIN * this.volume;
  }

  /** On a page: a tap of glaze as you move along the buttons, a small bell when you press one. */
  tap(isPress: boolean, step = 1): void {
    if (!this.context || !this.pageOut || this.volume <= 0) return;
    const src = this.context.createBufferSource();
    src.buffer = this.getBuffer(isPress ? 'ding' : 'glazeTap', step, 0.5);
    const gain = this.context.createGain();
    gain.gain.value = isPress ? 0.4 : 0.22;
    src.connect(gain).connect(this.pageOut);
    src.start(this.context.currentTime);
  }

  update(world: World, events: readonly GameEvent[]): void {
    if (!this.context || !this.duck || this.isMuted || this.volume <= 0) return;
    // Two voices a picture are made in advance, so that nothing has to be made in the middle of a fight.
    for (const kind of this.pending.splice(0, 2)) this.variants(kind, 1, 0.7);
    const now = this.context.currentTime;
    this.beds?.update(world, now);
    this.music?.update(world);
    this.thieves.update(world, (voice, level) => this.playVoice(voice, 1, level, now));

    const isThrown = world.thrown >= 0;
    if (isThrown && !this.wasThrown && world.flight.lasts > 2) this.playVoice('launchFlight', 1, 0.84, now);
    this.wasThrown = isThrown;

    // However many pieces of a ring come off at once, it is one great crash.
    let sawShed = false;
    for (const event of events) {
      if (isThrown && event.type === 'stalk' && event.size === 1) continue;
      if (event.type === 'boss-blast') this.duckForBlast(now);
      if (event.type === 'arc-shed') {
        if (sawShed) continue;
        sawShed = true;
      }
      const cue = cueFor(event);
      if (!cue) continue;
      const isBlast = event.type === 'boss-blast';
      this.playVoice(cue.voice, stepFor(event, world.chain), cue.level, now, event.size, isBlast);
    }
  }

  private playVoice(
    kind: VoiceKind,
    chain: number,
    level: number,
    now: number,
    size?: number,
    bypassDuck = false,
  ): void {
    if (!this.context || !this.duck || !this.out) return;
    this.activeUntil = this.activeUntil.filter((until) => until > now);
    if (this.activeUntil.length >= MAX_VOICES) return;
    const buffer = this.getBuffer(kind, chain, size);
    const src = this.context.createBufferSource();
    src.buffer = buffer;
    const gain = this.context.createGain();
    gain.gain.value = level;
    src.connect(gain).connect(bypassDuck ? this.out : this.duck);
    src.start(now);
    src.stop(now + buffer.duration);
    this.activeUntil.push(now + buffer.duration);
  }

  /** One of its variants, the next one every time. */
  private getBuffer(kind: VoiceKind, chain: number, size = 0.7): AudioBuffer {
    const step = isTuned(kind) ? Math.min(12, Math.max(1, chain)) : 1;
    const list = this.variants(kind, step, size);
    return list[this.pick++ % list.length]!;
  }

  private variants(kind: VoiceKind, chain: number, size: number): AudioBuffer[] {
    const key = `${kind}:${chain}`;
    const existing = this.cache.get(key);
    if (existing) return existing;
    const rate = Math.min(22050, this.context!.sampleRate);
    const built: AudioBuffer[] = [];
    for (let v = 0; v < VARIANTS; v++) {
      const data = renderVoice(kind, rate, { chain, size, seed: v * 17 + chain * 3 + 1 });
      const buffer = this.context!.createBuffer(1, data.length, rate);
      buffer.getChannelData(0).set(data);
      built.push(buffer);
    }
    this.cache.set(key, built);
    return built;
  }

  /** The big blast swallows all other sound for a moment, then lets it breathe back in. */
  private duckForBlast(now: number): void {
    if (!this.duck) return;
    this.duck.gain.cancelScheduledValues(now);
    this.duck.gain.setValueAtTime(0.18, now);
    this.duck.gain.linearRampToValueAtTime(1, now + 0.65);
  }
}
