// Sound made from nothing. Pre-renders porcelain voice variants in small batches so live play never stalls.
import { clamp } from '../../math/index.ts';
import type { GameEvent, World } from '../model/index.ts';
import type { VoiceKind } from './synth.ts';
import { ALL_VOICES, gainForEvent, renderVoice, voiceForEvent } from './synth.ts';

const MASTER_GAIN = 0.34;
const MAX_VOICES = 24;
const VARIANTS = 2;

export class Sound {
  isMuted = false;
  private volume = 1;
  private context?: BaseAudioContext;
  private out?: GainNode;
  private duck?: GainNode;
  private humOsc?: OscillatorNode;
  private humGain?: GainNode;
  private bedGain?: GainNode;
  private activeUntil: number[] = [];
  private readonly cache = new Map<string, AudioBuffer[]>();
  private readonly pending: VoiceKind[] = [];
  private pick = 0;
  private courierAlive = false;
  private courierFleeing = false;
  private courierChirpAt = -1;

  /** Browsers keep quiet until a key is pressed. */
  unlock(): void {
    if (!this.context) this.attach(new AudioContext());
    if ('resume' in this.context!) void (this.context as AudioContext).resume();
  }

  /** Attaches any BaseAudioContext (real or mock) and queues pre-rendering across upcoming frames. */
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

    // Continuous top & groove hum (rises smoothly with spin and groove speed).
    this.humOsc = context.createOscillator();
    this.humOsc.type = 'sine';
    this.humOsc.frequency.value = 140;
    this.humGain = context.createGain();
    this.humGain.gain.value = 0;
    this.humOsc.connect(this.humGain).connect(this.duck);
    this.humOsc.start();

    // Living colour chord bed: silent on blank porcelain, blooms into a warm open chord as colour returns.
    this.bedGain = context.createGain();
    this.bedGain.gain.value = 0;
    this.bedGain.connect(this.duck);
    for (const hz of [196, 293.66, 392, 493.88]) {
      const osc = context.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = hz;
      const g = context.createGain();
      g.gain.value = 0.04;
      osc.connect(g).connect(this.bedGain);
      osc.start();
    }
  }

  /** Sets 0–1 master volume; safe to call before or after unlock(). */
  setVolume(level: number): void {
    this.volume = Number.isFinite(level) ? clamp(level, 0, 1) : 1;
    this.applyMasterGain();
  }

  toggle(): void {
    this.isMuted = !this.isMuted;
    this.applyMasterGain();
  }

  private applyMasterGain(): void {
    if (this.out) this.out.gain.value = this.isMuted ? 0 : MASTER_GAIN * this.volume;
  }

  update(world: World, events: readonly GameEvent[]): void {
    if (!this.context || !this.duck || this.isMuted || this.volume <= 0) return;
    // Pre-build 2 voice kinds per frame after unlock so heavy voices like drink/freed never hitch mid-play.
    this.warmCache(2);
    const now = this.context.currentTime;
    this.updateBeds(world, now);
    this.updateCourier(world, now);

    // Coalesce up to 36 simultaneous arc-shed events into one glorious ceramic collapse.
    let sawShed = false;
    for (const event of events) {
      if (event.type === 'boss-blast') this.duckForBlast(now);
      if (event.type === 'arc-shed') {
        if (sawShed) continue;
        sawShed = true;
      }
      const kind = voiceForEvent(event);
      if (!kind) continue;
      const chain =
        event.type === 'arc-shed'
          ? 3 - (event.ring ?? 0)
          : event.type === 'catch'
            ? (event.n ?? 1)
            : world.chain;
      this.playVoice(kind, chain, gainForEvent(event), now, event.size, event.type === 'boss-blast');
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

  /** Voices A5's orchard courier (id -109): leaf-bell trill when startled/fleeing, colour-cache chime on burst. */
  private updateCourier(world: World, now: number): void {
    const courier = world.foes.find((f) => f.id === -109);
    const alive = !!courier && courier.life > 0;
    if (this.courierAlive && !alive) {
      this.playVoice('courierBurst', 1, 0.78, now);
      this.courierAlive = false;
      this.courierFleeing = false;
      return;
    }
    this.courierAlive = alive;
    if (!alive || !courier) return;
    const fleeing = courier.angle < 0 && courier.mood === 'idle';
    const near = Math.hypot(world.top.x - courier.x, world.top.y - courier.y) < 620;
    if (fleeing && (!this.courierFleeing || (near && world.time - this.courierChirpAt > 1.25))) {
      this.playVoice('courierFlee', 1, 0.56, now);
      this.courierChirpAt = world.time;
    }
    this.courierFleeing = fleeing;
  }

  private warmCache(budget: number): void {
    for (let i = 0; i < budget && this.pending.length; i++) {
      const kind = this.pending.shift()!;
      this.ensureCached(kind, kind, 1, 0.7);
    }
  }

  private getBuffer(kind: VoiceKind, chain: number, size?: number): AudioBuffer {
    const pitched =
      kind === 'ding' ||
      kind === 'catch' ||
      kind === 'glazeTap' ||
      kind === 'glazeCrack' ||
      kind === 'glazeBurst' ||
      kind === 'shedCollapse';
    const step = pitched ? Math.min(12, Math.max(1, chain)) : 1;
    const key = pitched ? `${kind}:${step}` : kind;
    const list = this.ensureCached(key, kind, step, size ?? 0.7);
    return list[this.pick++ % list.length]!;
  }

  private ensureCached(key: string, kind: VoiceKind, chain: number, size: number): AudioBuffer[] {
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

  private updateBeds({ top, boss, paint, phase }: World, now: number): void {
    // Breath of silence right before the big blast hits.
    const preBlastHush =
      boss.mood === 'warning' && boss.act === 'blast' && boss.isLocked && boss.since > 1.12;
    if (this.humOsc && this.humGain) {
      const speed = Math.hypot(top.vx, top.vy);
      const inGroove = top.groove >= 0;
      const grooveShare = inGroove ? clamp(speed / 800, 0, 1) : 0;
      const targetHz = 120 + top.spin * 110 + (inGroove ? 120 + grooveShare * 210 : speed * 0.08);
      const targetLevel =
        preBlastHush || phase !== 'play' || top.down >= 0
          ? 0
          : inGroove
            ? 0.075 + grooveShare * 0.08
            : clamp(speed / 1200, 0, 0.04);
      this.humOsc.frequency.setTargetAtTime(targetHz, now, 0.05);
      this.humGain.gain.setTargetAtTime(targetLevel, now, 0.05);
    }
    if (this.bedGain) {
      // Silence on blank porcelain; soft living chord grows as colour returns, blooming wide on win.
      const awake = clamp((paint.share - 0.1) / 0.85, 0, 1);
      const moodBoost = boss.mood === 'freed' || phase === 'won' ? 1.45 : 1 + 0.12 * boss.wounds;
      const level = preBlastHush || phase === 'title' ? 0 : awake * awake * 0.22 * moodBoost;
      this.bedGain.gain.setTargetAtTime(level, now, preBlastHush ? 0.04 : 0.25);
    }
  }

  /** The big blast swallows all other sound for a moment, then lets it breathe back in. */
  private duckForBlast(now: number): void {
    if (!this.duck) return;
    this.duck.gain.cancelScheduledValues(now);
    this.duck.gain.setValueAtTime(0.18, now);
    this.duck.gain.linearRampToValueAtTime(1, now + 0.65);
  }
}
