// Sound made from nothing. Pre-renders porcelain voice variants in small batches so live play never stalls.
import { TAU, clamp, seededRandom } from '../../math/index.ts';
import type { GameEvent, Paint, World } from '../model/index.ts';
import { BOUNDS, LAND, PLACE, outside, perLand } from '../model/index.ts';
import { Music } from './music.ts';
import type { VoiceKind } from './voices/render.ts';
import { ALL_VOICES, gainForEvent, renderVoice, voiceForEvent } from './voices/render.ts';
import { LAND_TUNED } from './voices/lands.ts';

const MASTER_GAIN = 0.34;
const MAX_VOICES = 24;
const VARIANTS = 2;

const BROOK_TRY = [-1.12, -2.2, -0.42, -2.75, -1.62, 0.12, 3.05, -0.05, 2.8, -2.45];

/** Brook foot & floor-wake spots matching view/water.ts, derived purely from model/land.ts. */
const brookSpots = perLand<readonly { x: number; y: number; fx: number; fy: number }[]>(() =>
  // Only a land with a lake has brooks.
  LAND.filter(({ ax, ay, bx, by, r }) => PLACE.lake && ax === bx && ay === by && r > 380).flatMap(
    ({ ax, ay, r }, hollow) => {
      const random = seededRandom(300 + hollow);
      const found: { x: number; y: number; fx: number; fy: number }[] = [];
      for (const angle of BROOK_TRY) {
        if (found.length === 3) break;
        const [sway, turn] = [40 + random() * 34, random() * TAU];
        let ok = true;
        let footX = ax;
        let footY = ay;
        for (let i = 0; i < 27; i++) {
          const share = i / 26;
          const out = 415 - 274 * share;
          const aside = Math.sin(share * 5.5 + turn) * sway * Math.min(1, (1 - share) * 2 + 0.25);
          const x = ax + Math.cos(angle) * (r + out) - Math.sin(angle) * aside;
          const y = ay + Math.sin(angle) * (r + out) + Math.cos(angle) * aside;
          if (outside(x, y) <= (i === 26 ? 58 * 1.95 : 27 + 50)) {
            ok = false;
            break;
          }
          if (i === 26) {
            footX = x;
            footY = y;
          }
        }
        if (!ok) continue;
        found.push({
          x: footX,
          y: footY,
          fx: ax + Math.cos(angle) * (r - 70),
          fy: ay + Math.sin(angle) * (r - 70),
        });
      }
      return found;
    },
  ),
);

function paintSample(paint: Paint, x: number, y: number): number {
  const col = clamp(Math.floor((x - BOUNDS.x0) / paint.cell), 0, paint.columns - 1);
  const row = clamp(Math.floor((y - BOUNDS.y0) / paint.cell), 0, paint.rows - 1);
  return paint.amount[row * paint.columns + col] ?? 0;
}

export class Sound {
  isMuted = false;
  private volume = 1;
  private musicVolume = 1;
  private context?: BaseAudioContext;
  private out?: GainNode;
  private duck?: GainNode;
  /** For the pages: it can be heard while the land holds its breath. */
  private pageOut?: GainNode;
  private humOsc?: OscillatorNode;
  private humGain?: GainNode;
  private bedGain?: GainNode;
  private snoreOsc?: OscillatorNode;
  private snoreGain?: GainNode;
  private brookGain?: GainNode;
  private music?: Music;
  private activeUntil: number[] = [];
  private readonly cache = new Map<string, AudioBuffer[]>();
  private readonly pending: VoiceKind[] = [];
  private readonly foeMoods = new Map<number, string>();
  private pick = 0;
  private wasThrown = false;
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

    // Sleeping breath/snore bed on the title screen, locked to A2's sin(time * 1.85)^3 cycle.
    this.snoreOsc = context.createOscillator();
    this.snoreOsc.type = 'sine';
    this.snoreOsc.frequency.value = 78;
    this.snoreGain = context.createGain();
    this.snoreGain.gain.value = 0;
    this.snoreOsc.connect(this.snoreGain).connect(this.duck);
    this.snoreOsc.start();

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

    // Soft brook bed: loops quietly and rises when near an awake hollow's running water.
    this.brookGain = context.createGain();
    this.brookGain.gain.value = 0;
    this.brookGain.connect(this.duck);
    const brookBuf = this.ensureCached('brookLoop', 'brookLoop', 1, 0.7)[0]!;
    const brookSrc = context.createBufferSource();
    brookSrc.buffer = brookBuf;
    brookSrc.loop = true;
    brookSrc.connect(this.brookGain);
    brookSrc.start(context.currentTime);

    this.music = new Music(context, this.duck);
    this.music.loud = this.musicVolume;

    this.pageOut = context.createGain();
    this.pageOut.connect(limiter);
    this.applyMasterGain();
  }

  /** Sets 0–1 master volume; safe to call before or after unlock(). */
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
    // Pre-build 2 voice kinds per frame after unlock so heavy voices like drink/freed never hitch mid-play.
    this.warmCache(2);
    const now = this.context.currentTime;
    this.updateBeds(world, now);
    this.music?.update(world);
    this.updateFoes(world, now);

    // Trigger the 2.6 s grunt -> wrist flick -> wind rush flight sound once when launch() begins.
    const isThrown = world.thrown >= 0;
    if (isThrown && !this.wasThrown && world.flight.lasts > 2) this.playVoice('launchFlight', 1, 0.84, now);
    this.wasThrown = isThrown;

    // Coalesce up to 36 simultaneous arc-shed events into one glorious ceramic collapse.
    let sawShed = false;
    for (const event of events) {
      if (isThrown && event.type === 'stalk' && event.size === 1) continue;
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
          : event.type === 'thread-hum' ||
              event.type === 'thread-snap' ||
              event.type === 'catch' ||
              event.type === 'drop' ||
              event.type === 'chime' ||
              event.type === 'hum-turns' ||
              event.type === 'coin'
            ? (event.n ?? 1)
            : // Up and up, until the last stitch is off.
              event.type === 'unravel'
              ? 13 - (event.n ?? 1)
              : world.chain;
      // The heart answers a ram as loudly as you struck it.
      const level =
        gainForEvent(event) * (event.type === 'ram' ? 0.55 + 0.45 * Math.min(1, (event.n ?? 12) / 12) : 1);
      this.playVoice(kind, chain, level, now, event.size, event.type === 'boss-blast');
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

  /** Voices A5's orchard courier (-109) and A4's three country encounters (-110 Poppy, -116 Honey, -123/-125 Fern). */
  private updateFoes(world: World, now: number): void {
    let courier: World['foes'][number] | undefined;
    for (const foe of world.foes) {
      if (foe.id === -109) courier = foe;
      const prev = this.foeMoods.get(foe.id);
      if (foe.life > 0 && foe.mood === 'warning' && prev !== 'warning') {
        if (foe.id === -110) this.playVoice('poppyPull', 1, 0.62, now);
        else if (foe.id === -116) this.playVoice('honeyGuard', 1, 0.66, now);
        else if (foe.id === -123 || foe.id === -125) this.playVoice('fernCall', 1, 0.58, now);
      }
      this.foeMoods.set(foe.id, foe.life > 0 ? foe.mood : 'dead');
    }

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
      kind === 'silk' ||
      kind === 'silkSnap' ||
      kind === 'unpick' ||
      kind === 'glazeTap' ||
      kind === 'glazeCrack' ||
      kind === 'glazeBurst' ||
      kind === 'shedCollapse' ||
      LAND_TUNED.includes(kind);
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

  private updateBeds({ top, boss, paint, phase, thrown, time }: World, now: number): void {
    // Breath of silence right before the big blast hits.
    const preBlastHush =
      boss.mood === 'warning' && boss.act === 'blast' && boss.isLocked && boss.since > 1.12;
    const inFlight = thrown >= 0;

    if (this.snoreOsc && this.snoreGain) {
      const snore = phase === 'title' ? Math.max(0, Math.sin(time * 1.85)) ** 3 : 0;
      const hz = 76 + 14 * snore + 4 * Math.sin(time * 34) * snore;
      this.snoreOsc.frequency.setTargetAtTime(hz, now, 0.04);
      this.snoreGain.gain.setTargetAtTime(snore * 0.065, now, 0.06);
    }

    if (this.humOsc && this.humGain) {
      const speed = Math.hypot(top.vx, top.vy);
      const inGroove = top.groove >= 0;
      const grooveShare = inGroove ? clamp(speed / 800, 0, 1) : 0;
      // Whirling up to a ram whines higher; once loaded it trembles.
      const wound = clamp(top.charge, 0, 1);
      const tremble = top.charge > 1 ? 34 * Math.sin(time * 38) : 0;
      const targetHz =
        120 +
        top.spin * 110 +
        190 * wound * wound +
        tremble +
        (inGroove ? 120 + grooveShare * 210 : speed * 0.08);
      const targetLevel =
        preBlastHush || inFlight || phase !== 'play' || top.down >= 0
          ? 0
          : inGroove
            ? 0.075 + grooveShare * 0.08 + 0.03 * wound
            : clamp(speed / 1200, 0, 0.04);
      this.humOsc.frequency.setTargetAtTime(targetHz, now, 0.05);
      this.humGain.gain.setTargetAtTime(targetLevel, now, 0.05);
    }

    if (this.bedGain) {
      // Silence on blank porcelain; soft living chord grows as colour returns, blooming wide on win.
      const awake = clamp((paint.share - 0.1) / 0.85, 0, 1);
      const moodBoost = boss.mood === 'freed' || phase === 'won' ? 1.45 : 1 + 0.12 * boss.wounds;
      const level = preBlastHush || inFlight || phase === 'title' ? 0 : awake * awake * 0.22 * moodBoost;
      this.bedGain.gain.setTargetAtTime(level, now, preBlastHush ? 0.04 : 0.25);
    }

    if (this.brookGain) {
      let brookLevel = 0;
      if (!preBlastHush && !inFlight && phase !== 'title') {
        for (const spot of brookSpots()) {
          const dist = Math.hypot(top.x - spot.x, top.y - spot.y);
          if (dist >= 920) continue;
          const wake = clamp((paintSample(paint, spot.fx, spot.fy) - 0.08) / 0.65, 0, 1);
          const prox = clamp(1 - dist / 920, 0, 1);
          const strength = prox * prox * (0.18 + 0.82 * wake);
          if (strength > brookLevel) brookLevel = strength;
        }
      }
      this.brookGain.gain.setTargetAtTime(brookLevel * 0.2, now, 0.12);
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
