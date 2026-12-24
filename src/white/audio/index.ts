// Sound made from nothing. It only hears events: nothing else calls it.
import type { GameEvent, World } from '../model/index.ts';

/** A pentatonic climb: twelve steps, so a run of hits always sounds like it is going somewhere. */
const LADDER = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 28];

export class Sound {
  isMuted = false;
  private context?: AudioContext;
  private out?: GainNode;

  /** Browsers keep quiet until a key is pressed. */
  unlock(): void {
    if (!this.context) {
      this.context = new AudioContext();
      const limiter = this.context.createDynamicsCompressor();
      this.out = this.context.createGain();
      this.out.gain.value = 0.32;
      this.out.connect(limiter).connect(this.context.destination);
    }
    void this.context.resume();
  }

  toggle(): void {
    this.isMuted = !this.isMuted;
    if (this.out) this.out.gain.value = this.isMuted ? 0 : 0.32;
  }

  update({ chain }: World, events: readonly GameEvent[]): void {
    if (!this.context || this.isMuted) return;
    const step = LADDER[Math.min(LADDER.length - 1, Math.max(0, chain - 1))]!;
    const hz = 392 * 2 ** (step / 12);
    for (const { type, n = 0, act } of events) {
      if (type === 'arc-hit' || type === 'arc-crack' || type === 'foe-hit') this.ding(hz, 0.22, 0.35);
      else if (type === 'arc-burst' || type === 'foe-burst') this.ding(hz, 0.5, 0.9).crash(0.3, 2600);
      else if (type === 'boss-hit') this.ding(hz / 2, 0.45, 0.5);
      else if (type === 'catch') this.ding(523 * 2 ** (LADDER[Math.min(11, n)]! / 12), 0.3, 0.25);
      else if (type === 'throw') this.sweep(180, 720, 0.18, 0.4);
      else if (type === 'shoot') this.sweep(880, 420, 0.05, 0.07);
      else if (type === 'dash' || type === 'slingshot') this.sweep(140, 560, 0.2, 0.35);
      else if (type === 'stalk') this.sweep(300, 90, 0.35, 0.4);
      else if (type === 'hurt' || type === 'topple') this.sweep(220, 50, 0.4, 0.7).crash(0.25, 700);
      else if (type === 'boss-warn')
        act === 'comet'
          ? this.sweep(70, 300, 0.95, 0.5)
          : this.sweep(90, act === 'blast' ? 420 : 170, 0.6, 0.5);
      else if (type === 'boss-lock') this.ding(1320, 0.18, 0.12);
      else if (type === 'boss-spit') this.sweep(520, 130, 0.16, 0.45);
      else if (type === 'boss-drink') this.sweep(60, 900, 1.7, 0.5);
      else if (type === 'boss-counter') this.ding(1047, 0.5, 1.2).ding(1568, 0.4, 1.4).crash(0.3, 1800);
      else if (type === 'ring-warn') this.sweep(110, 220, 0.8, 0.3);
      else if (type === 'ring-grow') this.sweep(220, 660, 0.25, 0.4).crash(0.15, 1500);
      else if (type === 'rings-warn') this.ding(660, 0.25, 0.2).ding(990, 0.2, 0.3);
      else if (type === 'rings-turn') this.sweep(400, 160, 0.3, 0.4);
      else if (type === 'comet-hit') this.ding(hz / 2, 0.3, 0.25);
      else if (type === 'comet-burst') this.sweep(500, 60, 0.4, 0.6).crash(0.35, 1400);
      else if (type === 'comet-through') this.ding(196, 0.25, 0.6);
      else if (type === 'boss-blast') this.crash(0.7, 1200);
      else if (type === 'blade-back' || type === 'milestone') this.ding(784, 0.4, 0.6).ding(1175, 0.4, 0.9);
      else if (type === 'boss-wound' || type === 'boss-freed') this.crash(0.8, 900).ding(262, 0.6, 2);
    }
  }

  private envelope(level: number, seconds: number): GainNode {
    const { context, out } = this;
    const gain = context!.createGain();
    const now = context!.currentTime;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(level, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + seconds);
    gain.connect(out!);
    return gain;
  }

  private ding(hz: number, level: number, seconds: number): this {
    for (const [times, share] of [
      [1, 1],
      [2.76, 0.35],
      [5.4, 0.14],
    ] as const) {
      const tone = this.context!.createOscillator();
      tone.frequency.value = hz * times;
      tone.connect(this.envelope(level * share, seconds / times ** 0.6));
      tone.start();
      tone.stop(this.context!.currentTime + seconds);
    }
    return this;
  }

  private sweep(from: number, to: number, seconds: number, level: number): this {
    const tone = this.context!.createOscillator();
    tone.type = 'triangle';
    const now = this.context!.currentTime;
    tone.frequency.setValueAtTime(from, now);
    tone.frequency.exponentialRampToValueAtTime(to, now + seconds);
    tone.connect(this.envelope(level, seconds));
    tone.start();
    tone.stop(now + seconds);
    return this;
  }

  private crash(seconds: number, hz: number): this {
    const context = this.context!;
    const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * seconds), context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    const noise = context.createBufferSource();
    noise.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = hz;
    noise.connect(filter).connect(this.envelope(0.6, seconds));
    noise.start();
    return this;
  }
}
