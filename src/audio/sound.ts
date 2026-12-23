// Rubber, glass, steel and air. No tunes, no tempo, no beeps.
// Nearly every sound is a small object struck once: its few ways of ringing are added up in a buffer (audio/objects.ts),
// a handful of takes of each, and never played twice at quite the same size.
import { clamp } from '../math/index.ts';
import type { GameEvent, HoldKind, LandId, Power, World } from '../model/index.ts';
import { Near } from '../sim/top/index.ts';
import type { Thing } from './struck-objects.ts';
import { OBJECTS, noise, word } from './struck-objects.ts';

/** Where a sound goes. big is never ducked and never muffled by slow motion. */
type Bus = 'sfx' | 'big';
interface Voice {
  source: AudioScheduledSourceNode;
  gain: GainNode;
  rank: number;
  from: number;
  to: number;
  /** Already fading to make room. */ gone?: boolean;
}
interface Say {
  t?: number;
  gain: number;
  pan?: number;
  /** 0 small, 3 must be heard. */ rank?: number;
  bus?: Bus;
  /** Share sent to the room. */ room?: number;
}
interface Hit extends Say {
  /** Smaller things ring higher. */ size?: number;
  /** Softens the top. */ cut?: number;
}
interface Air extends Say {
  dur: number;
  from: number;
  to?: number;
  q?: number;
  type?: BiquadFilterType;
  attack?: number;
}
interface Low extends Say {
  dur: number;
  from: number;
  to?: number;
  attack?: number;
}
interface Place {
  pan: number;
  k: number;
}
/** How a land breathes: the middle and width of its air, the sizes its crystals chime at, and what else stirs in it now and then. */
const PLACE: Record<
  LandId,
  {
    air: number;
    q: number;
    chime: readonly [number, number];
    stirs: readonly Thing[];
    size: readonly [number, number];
  }
> = {
  suede: { air: 300, q: 0.6, chime: [0.55, 1.1], stirs: ['creak', 'thunk'], size: [0.7, 1.1] },
  gill: { air: 480, q: 1.2, chime: [0.9, 1.7], stirs: ['wet', 'drip', 'drip'], size: [0.6, 1.2] },
  pith: { air: 380, q: 0.9, chime: [0.7, 1.3], stirs: ['drip', 'puff', 'wet'], size: [0.5, 0.9] },
  marrow: { air: 190, q: 0.9, chime: [0.4, 0.8], stirs: ['heart', 'tock', 'creak'], size: [0.7, 1] },
  tendon: { air: 260, q: 1.4, chime: [0.6, 1.2], stirs: ['creak', 'creak', 'tock'], size: [0.8, 1.4] },
  plaster: { air: 520, q: 0.7, chime: [0.45, 1.4], stirs: ['tock', 'glass'], size: [1.2, 1.8] },
};
/** Did the top itself strike here, at speed? Nothing else says so: a throw lands far from you. */
export const rammed = (world: World, x: number, y: number): boolean => {
  const top = world.top;
  return top.mode === 'free' && Math.hypot(top.x - x, top.y - y) < 95 && Math.hypot(top.vx, top.vy) > 200;
};
const VOICES = 22;
const KEEP = 6; // voices, and how many of them small sounds may never take
const vary = (v: number, by = 0.06): number => v * (1 + (Math.random() * 2 - 1) * by);
const span = (a: number, b: number): number => a + (b - a) * Math.random();

export class Sound {
  muted = false;
  private near = new Near();
  private ctx: BaseAudioContext | undefined;
  private live: AudioContext | undefined;
  private held = false;
  private master!: GainNode;
  private sfx!: GainNode;
  private muffle!: BiquadFilterNode;
  private big!: GainNode;
  private room!: GainNode;
  private white!: AudioBuffer;
  private takes = new Map<string, AudioBuffer[]>();
  private lastTake = new Map<string, number>();
  private voices = new Set<Voice>();
  private last = new Map<string, number>();
  private todo: Thing[] = [];
  private hum!: {
    gain: GainNode;
    cut: BiquadFilterNode;
    notes: OscillatorNode[];
    air: GainNode;
    band: BiquadFilterNode;
  };
  private roll!: { gain: GainNode; low: BiquadFilterNode; high: BiquadFilterNode };
  private rush!: { gain: GainNode; band: BiquadFilterNode };
  private wind!: { gain: GainNode; band: BiquadFilterNode };
  private drag!: { gain: GainNode; band: BiquadFilterNode };
  private strain!: { gain: GainNode; band: BiquadFilterNode };
  private pace = 1;
  private wasTime = 0;
  private run = 0;
  private hush = 0;
  private wake = 0;
  private gust = 0;
  private gustTo = 0;
  private gustIn = 0;
  private chimeIn = 3;
  private stirIn = 6;
  private beatIn = 1;
  private drift = 0;
  private open = 0;
  private loose: { at: number; still: boolean; step: number } | undefined;

  /** From a key press or touch: browsers allow sound only after one. */
  unlock(): void {
    try {
      if (!this.live) {
        const context = new AudioContext({ latencyHint: 'interactive' });
        this.live = context;
        this.attach(context);
      }
      if (!this.held && this.live.state === 'suspended') void this.live.resume();
    } catch {
      this.live = this.ctx = undefined;
    }
  }
  suspend(): void {
    this.held = true;
    const context = this.live;
    if (!context) return;
    this.level(0, 0.02);
    setTimeout(() => {
      if (this.held) void context.suspend();
    }, 90);
  }
  resume(): void {
    this.held = false;
    const context = this.live;
    if (!context) return;
    void context.resume();
    this.level(this.muted ? 0 : 1, 0.08);
  }
  toggle(): boolean {
    this.muted = !this.muted;
    this.level(this.muted ? 0 : 1, 0.02);
    return this.muted;
  }
  private level(v: number, tau: number): void {
    if (this.ctx) this.master.gain.setTargetAtTime(v * 0.85, this.ctx.currentTime, tau);
  }

  /** Builds the whole graph on any context, so the same sound can be rendered offline and measured. */
  attach(ctx: BaseAudioContext): void {
    this.ctx = ctx;
    const gain = (v: number, to: AudioNode): GainNode => {
      const gain = ctx.createGain();
      gain.gain.value = v;
      gain.connect(to);
      return gain;
    };
    const band = (f: number, q: number, type: BiquadFilterType = 'bandpass'): BiquadFilterNode => {
      const b = ctx.createBiquadFilter();
      b.type = type;
      b.frequency.value = f;
      b.Q.value = q;
      return b;
    };
    // Last in line: a limiter, then a curve that cannot pass full scale whatever arrives.
    const ceiling = ctx.createWaveShaper();
    const curve = new Float32Array(1025);
    for (let i = 0; i < 1025; i++) {
      const x = i / 512 - 1;
      const a = Math.abs(x);
      curve[i] = Math.sign(x) * (a < 0.6 ? a : 0.6 + 0.3 * Math.tanh((a - 0.6) / 0.3));
    }
    ceiling.curve = curve;
    ceiling.connect(ctx.destination);
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -13;
    limit.knee.value = 8;
    limit.ratio.value = 14;
    limit.attack.value = 0.002;
    limit.release.value = 0.2;
    limit.connect(ceiling);
    const shelf = band(4600, 0.7, 'highshelf');
    shelf.gain.value = -5;
    const floor = band(36, 0.7, 'highpass');
    floor.connect(limit);
    shelf.connect(floor); // heard through soft things
    this.master = gain(this.muted ? 0 : 0.85, shelf);
    this.big = gain(1, this.master);
    this.muffle = band(18000, 0.4, 'lowpass');
    this.muffle.connect(this.master);
    this.sfx = gain(1, this.muffle);
    const buffer = (data: Float32Array): AudioBuffer => this.buffer(data);
    this.white = buffer(noise(ctx.sampleRate, 2.7));
    const hall = ctx.createConvolver();
    const n = Math.round(ctx.sampleRate * 1.5);
    const ir = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      let y = 0;
      for (let i = 0; i < n; i++) {
        const t = i / n;
        y += (Math.random() * 2 - 1 - y) * (0.42 - 0.36 * t);
        d[i] = y * (1 - t) ** 3.4 * Math.min(1, i / 300);
      }
    }
    hall.buffer = ir;
    hall.connect(this.master);
    this.room = gain(0.5, hall);
    const loop = (rate: number): AudioBufferSourceNode => {
      const s = ctx.createBufferSource();
      s.buffer = this.white;
      s.loop = true;
      s.playbackRate.value = rate;
      s.start(0, Math.random() * this.white.duration);
      return s;
    };
    const chain = (
      rate: number,
      f: number,
      q: number,
      type?: BiquadFilterType,
    ): { gain: GainNode; band: BiquadFilterNode } => {
      const g = gain(0, this.sfx);
      const b = band(f, q, type);
      loop(rate).connect(b);
      b.connect(g);
      return { gain: g, band: b };
    };
    this.wind = chain(0.5, 300, 0.7);
    this.rush = chain(0.8, 500, 0.8);
    this.drag = chain(0.4, 160, 1.1);
    this.strain = chain(0.6, 300, 5);
    // You: two soft reeds a hair apart, an octave of air over them. Warm, and never quite still.
    const cut = band(240, 0.4, 'lowpass');
    const hg = gain(0, this.sfx);
    cut.connect(hg);
    const note = (f: number, type: OscillatorType, v: number): OscillatorNode => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f;
      o.connect(gain(v, cut));
      o.start();
      return o;
    };
    const ha = chain(0.7, 700, 6);
    this.hum = {
      gain: hg,
      cut,
      notes: [note(66, 'triangle', 0.5), note(66.4, 'triangle', 0.4), note(133, 'sine', 0.22)],
      air: ha.gain,
      band: ha.band,
    };
    const rg = gain(0, this.sfx);
    const low = band(300, 2.6);
    const high = band(900, 5);
    const src = loop(0.9);
    src.connect(low);
    low.connect(rg);
    src.connect(high);
    high.connect(gain(0.45, rg));
    this.roll = { gain: rg, low, high };
    this.todo = (Object.keys(OBJECTS) as Thing[]).flatMap((k) => [k, k, k]);
  }
  private buffer(data: Float32Array): AudioBuffer {
    const c = this.ctx!;
    const b = c.createBuffer(1, data.length, c.sampleRate);
    b.getChannelData(0).set(data);
    return b;
  }
  /** One of a few takes of an object, made the first time it is needed. */
  private take(k: Thing): AudioBuffer {
    let l = this.takes.get(k);
    if (!l) this.takes.set(k, (l = []));
    if (l.length < 4 && (l.length === 0 || Math.random() < 0.3)) {
      l.push(this.buffer(OBJECTS[k](this.ctx!.sampleRate, Math.random)));
      this.lastTake.set(k, l.length - 1);
      return l[l.length - 1]!;
    }
    let i = Math.floor(Math.random() * l.length);
    if (l.length > 1 && i === this.lastTake.get(k)) i = (i + 1) % l.length;
    this.lastTake.set(k, i);
    return l[i]!;
  }

  // ---- one-shots -----------------------------------------------------------
  /** Room for one more? Small sounds give way; larger ones fade a smaller one out first. */
  private seat(rank: number, t: number): boolean {
    let n = 0;
    let weakest: Voice | undefined;
    for (const v of this.voices) {
      if (v.gone || v.to <= t || v.from > t + 0.1) continue;
      n++;
      if (
        v.rank < rank &&
        (!weakest || v.rank < weakest.rank || (v.rank === weakest.rank && v.to < weakest.to))
      )
        weakest = v;
    }
    if (n < VOICES - (rank ? 0 : KEEP)) return true;
    if (!rank || !weakest) return false;
    const now = Math.max(this.ctx!.currentTime, weakest.from);
    weakest.gain.gain.cancelScheduledValues(now);
    weakest.gain.gain.setTargetAtTime(0, now, 0.006);
    weakest.gone = true;
    try {
      weakest.source.stop(now + 0.05);
    } catch {
      /* already stopping */
    }
    return true;
  }
  private send(
    source: AudioScheduledSourceNode,
    tail: AudioNode,
    gain: GainNode,
    t: number,
    dur: number,
    o: Say,
  ): void {
    const c = this.ctx!;
    const nodes: AudioNode[] = [source, tail, gain];
    tail.connect(gain);
    let end: AudioNode = gain;
    if (o.pan) {
      const p = c.createStereoPanner();
      p.pan.value = clamp(o.pan, -0.7, 0.7);
      gain.connect(p);
      end = p;
      nodes.push(p);
    }
    end.connect(o.bus === 'big' ? this.big : this.sfx);
    if (o.room) {
      const s = c.createGain();
      s.gain.value = o.room;
      end.connect(s);
      s.connect(this.room);
      nodes.push(s);
    }
    const v: Voice = { source, gain: gain, rank: o.rank ?? 1, from: t, to: t + dur };
    this.voices.add(v);
    source.onended = () => {
      for (const q of nodes) q.disconnect();
      this.voices.delete(v);
    };
    source.stop(t + dur * 1.1 + 0.02);
  }
  /** Strikes an object. */
  private hit(k: Thing | AudioBuffer, o: Hit): void {
    const c = this.ctx!;
    const t = Math.max(c.currentTime, o.t ?? 0);
    if (o.gain < 0.004 || !this.seat(o.rank ?? 1, t)) return;
    const b = typeof k === 'string' ? this.take(k) : k;
    const s = c.createBufferSource();
    s.buffer = b;
    const r = vary(1 / (o.size ?? 1), 0.045);
    s.playbackRate.value = r;
    let tail: AudioNode = s;
    if (o.cut) {
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = o.cut;
      f.Q.value = 0.5;
      s.connect(f);
      tail = f;
    }
    const gain = c.createGain();
    gain.gain.setValueAtTime(vary(o.gain, 0.1), t);
    s.start(t);
    this.send(s, tail, gain, t, b.duration / r, o);
  }
  private envelope(g: GainNode, t: number, dur: number, gain: number, attack = 0.004): void {
    const a = Math.min(dur * 0.6, attack);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + a);
    g.gain.setTargetAtTime(0, t + a, Math.max(0.004, (dur - a) / 5.5));
  }
  /** Moving air. */
  private air(o: Air): void {
    const c = this.ctx!;
    const t = Math.max(c.currentTime, o.t ?? 0);
    if (o.gain < 0.004 || !this.seat(o.rank ?? 1, t)) return;
    const s = c.createBufferSource();
    s.buffer = this.white;
    s.loop = true;
    s.playbackRate.value = vary(0.8, 0.1);
    const f = c.createBiquadFilter();
    f.type = o.type ?? 'bandpass';
    f.Q.value = o.q ?? 0.8;
    f.frequency.setValueAtTime(vary(o.from), t);
    if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + o.dur);
    s.connect(f);
    const gain = c.createGain();
    this.envelope(gain, t, o.dur, o.gain, o.attack ?? 0.02);
    s.start(t, Math.random() * this.white.duration);
    this.send(s, f, gain, t, o.dur, o);
  }
  /** Weight: felt more than heard. */
  private low(o: Low): void {
    const c = this.ctx!;
    const t = Math.max(c.currentTime, o.t ?? 0);
    if (o.gain < 0.004 || !this.seat(o.rank ?? 1, t)) return;
    const s = c.createOscillator();
    const k = vary(1, 0.03);
    s.frequency.setValueAtTime(o.from * k, t);
    if (o.to) s.frequency.exponentialRampToValueAtTime(o.to * k, t + o.dur * 0.7);
    const gain = c.createGain();
    this.envelope(gain, t, o.dur, o.gain, o.attack ?? 0.006);
    s.start(t);
    this.send(s, s, gain, t, o.dur, o);
  }
  private duck(to: number, back: number): void {
    const t = this.ctx!.currentTime;
    const g = this.sfx.gain;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(to, t, 0.012);
    g.setTargetAtTime(1, t + 0.1 + back * 0.3, back * 0.4);
  }
  /** True if this kind of sound may play again already. Keeps crowds from becoming a buzz. */
  private free(key: string, gap: number): boolean {
    const t = this.ctx!.currentTime;
    if (t - (this.last.get(key) ?? -9) < gap) return false;
    this.last.set(key, t);
    return true;
  }

  // ---- every frame ---------------------------------------------------------
  update(world: World, events: readonly GameEvent[], dt: number): void {
    const c = this.ctx;
    if (!c || this.held) return;
    const t = c.currentTime + 0.004;
    if (this.live) {
      const k = this.todo.pop();
      if (k) {
        let l = this.takes.get(k);
        if (!l) this.takes.set(k, (l = []));
        if (l.length < 4) l.push(this.buffer(OBJECTS[k](c.sampleRate, Math.random)));
      }
    } // a take a frame, so the first strike of anything never stutters
    if (dt > 0) {
      const p = clamp((world.time - this.wasTime) / dt, 0, 1);
      this.pace += (p - this.pace) * Math.min(1, dt * 14);
    }
    this.wasTime = world.time;
    if (this.near.check(world) && !this.muted) {
      this.air({ t, from: 700, to: 1900, q: 1.2, dur: 0.16, gain: 0.1, attack: 0.04 });
      this.hit('glass', { t: t + 0.05, gain: 0.07, size: 0.95, room: 0.3 });
    }
    if (!this.muted) for (const event of events) this.on(event, world, t);
    if (dt > 0) {
      if (this.loose) this.letGo(this.loose, world, t);
      this.body(world, dt, t);
      if (!this.muted) this.land(world, dt, t);
    }
  }
  private set(q: AudioParam, x: number, t: number, tau: number): void {
    q.setTargetAtTime(x, t, tau);
  }
  /** What you are: spin, speed, steel underneath, and whatever is dragging at you. */
  private body(world: World, dt: number, t: number): void {
    const top = world.top;
    const v = Math.hypot(top.vx, top.vy);
    const k = clamp(v / 640, 0, 1.3);
    const down = top.mode === 'down' || world.phase === 'title' || world.phase === 'ending';
    this.hush = Math.max(0, this.hush - dt);
    this.wake = Math.min(1, this.wake + dt * 0.6);
    const quiet = (this.hush > 0 ? 0.06 : 1) * this.wake;
    this.drift += dt;
    const sag = 0.7 + 0.3 * this.pace;
    const sway = 1 + 0.012 * Math.sin(this.drift * 0.37) + 0.008 * Math.sin(this.drift * 0.91);
    const spin = clamp(top.spin, 0, 1);
    const f = (54 + 62 * spin) * sway * sag;
    const lean = 1 - 0.55 * clamp(top.wobble, 0, 1) * (0.5 + 0.5 * Math.sin(this.drift * (9 + 8 * spin)));
    const [a, b, h] = this.hum.notes;
    this.set(a!.frequency, f, t, 0.12);
    this.set(b!.frequency, f * 1.006 + 0.3, t, 0.12);
    this.set(h!.frequency, f * 2.003, t, 0.12);
    this.set(this.hum.cut.frequency, 150 + 260 * spin, t, 0.2);
    this.set(this.hum.gain.gain, down ? 0 : (0.009 + 0.02 * spin) * lean * quiet, t, 0.05);
    this.set(
      this.hum.air.gain,
      down ? 0 : (0.003 + 0.014 * spin ** 2 + (spin > 0.8 ? 0.01 : 0)) * lean * quiet,
      t,
      0.08,
    );
    this.set(this.hum.band.frequency, f * 7, t, 0.15);
    const on = top.mode === 'rail' && !down && v > 14;
    this.set(this.roll.gain.gain, on ? (0.03 + 0.2 * k) * quiet : 0, t, 0.045);
    this.set(this.roll.low.frequency, 150 + 420 * k * sag, t, 0.05);
    this.set(this.roll.high.frequency, 520 + 1500 * k * sag, t, 0.05);
    this.set(
      this.rush.gain.gain,
      down ? 0 : (0.07 * k ** 1.8 * (on ? 0.5 : 1) + (top.fieldUp ? 0.012 : 0)) * quiet,
      t,
      0.08,
    );
    this.set(this.rush.band.frequency, 240 + 760 * k + (top.surgeLeft > 0 ? 400 : 0), t, 0.07);
    this.set(this.muffle.frequency, 700 + 17300 * this.pace ** 3, t, 0.03);
    // The current, and glass being aimed. Both are air under strain, not alarms.
    let pull = 0;
    let aim = 0;
    let near = 0;
    let inward = 1;
    let hp = 1;
    for (const hold of world.holds) {
      if (hold.freedAt !== undefined || !hold.awake) continue;
      const d = Math.hypot(hold.x - top.x, hold.y - top.y);
      const c = clamp(1.3 - d / 760, 0, 1);
      if (Math.abs(hold.pull) * c > pull) {
        pull = Math.abs(hold.pull) * c;
        inward = Math.sign(hold.pull);
      }
      if (c > near) {
        near = c;
        hp = hold.organ.hp / hold.organ.maxHp;
      }
      if (hold.aim) aim = Math.max(aim, (hold.aim.elapsed / hold.aim.total) * c);
    }
    const g = clamp((pull - 60) / 460, 0, 1);
    this.set(this.drag.gain.gain, 0.16 * g * quiet, t, 0.12);
    this.set(this.drag.band.frequency, (inward > 0 ? 130 + 150 * g : 260 + 420 * g) * sag, t, 0.15);
    this.set(this.strain.gain.gain, 0.06 * aim * quiet, t, 0.05);
    this.set(this.strain.band.frequency, 190 + 380 * aim * aim, t, 0.05);
    // Its heart, or yours: further apart when all is well.
    if (near > 0.15 && world.phase === 'play' && (this.beatIn -= dt) <= 0) {
      this.beatIn = vary(0.75 + 0.75 * hp, 0.08);
      if (!this.muted)
        this.hit('heart', { t, gain: 0.16 * near * (1.3 - 0.5 * hp), size: vary(1, 0.05), rank: 0 });
    }
  }
  /** A land held still is nearly silent. Freed, it chimes and creaks and breathes, at no fixed times. */
  private land(world: World, dt: number, t: number): void {
    const p = PLACE[world.currentLand];
    const land = world.lands.find((otherLand) => otherLand.id === world.currentLand);
    this.open += ((land?.moving ?? 0) - this.open) * Math.min(1, dt * 0.6);
    const o = this.open;
    const quiet = (this.hush > 0 ? 0.05 : 1) * this.wake;
    if ((this.gustIn -= dt) <= 0) {
      this.gustTo = Math.random() ** 1.4;
      this.gustIn = span(1.6, 5);
    }
    this.gust += (this.gustTo - this.gust) * Math.min(1, dt * 0.6);
    this.set(
      this.wind.gain.gain,
      (0.007 + 0.014 * this.gust + o * (0.014 + 0.05 * this.gust)) * quiet,
      t,
      0.5,
    );
    this.set(this.wind.band.frequency, p.air * (0.8 + 0.6 * this.gust), t, 0.6);
    this.set(this.wind.band.Q, p.q, t, 1);
    if ((this.chimeIn -= dt) <= 0) {
      this.chimeIn = o > 0.25 ? span(2.2, 7.5) : span(14, 30);
      const n = o > 0.25 ? 1 + Math.floor(Math.random() * 2.6) : 1;
      let d = 0;
      for (let i = 0; i < n; i++) {
        this.hit('chime', {
          t: t + d,
          gain: (0.012 + 0.06 * o) * span(0.5, 1) * quiet,
          size: 1 / span(p.chime[0], p.chime[1]),
          pan: span(-0.6, 0.6),
          rank: 0,
          room: 0.8,
          cut: 2600,
        });
        d += span(0.12, 0.9);
      }
    }
    if ((this.stirIn -= dt) <= 0) {
      this.stirIn = span(7, 16) / (0.6 + 0.9 * o);
      const k = p.stirs[Math.floor(Math.random() * p.stirs.length)]!;
      this.hit(k, {
        t,
        gain: (0.022 + 0.05 * o) * quiet,
        size: 1 / span(p.size[0], p.size[1]),
        pan: span(-0.6, 0.6),
        rank: 0,
        room: 0.7,
        cut: 900,
      });
    }
  }

  private on(event: GameEvent, world: World, t: number): void {
    const top = world.top;
    const at = (x: number, y: number): Place => {
      const d = Math.hypot(x - top.x, y - top.y);
      return { pan: clamp((x - top.x) / 620, -1, 1) * 0.6, k: 1 / (1 + (d / 620) ** 2) };
    };
    const of = (id: string): Place & { kind: HoldKind } => {
      const hold = world.holds.find((otherHold) => otherHold.id === id);
      return hold ? { ...at(hold.x, hold.y), kind: hold.kind } : { pan: 0, k: 0, kind: 'looker' };
    };
    switch (event.type) {
      case 'part':
        this.table(event, world, at(event.x, event.y), t);
        break;
      case 'bump': {
        const k = clamp(event.speed / 420, 0.12, 1.2);
        if (this.free('bump', 0.07))
          this.hit('thunk', {
            t,
            gain: 0.05 + 0.13 * k,
            size: 0.85 + 0.35 * k,
            rank: 0,
            cut: 600 + 1200 * k,
          });
        break;
      }
      case 'combo': {
        // a tally, not a tune: rubber, then steel, then glass, each a little smaller than the last
        if (event.count < 3 || !this.free('combo', 0.05)) break;
        const n = Math.min(16, event.count);
        const g = 0.035 + 0.006 * n;
        const size = vary(1.25 * 0.955 ** n, 0.07);
        this.hit(n < 6 ? 'steel' : 'glass', { t: t + 0.02, gain: g, size, room: 0.25, rank: 0 });
        if (n >= 10)
          this.hit('glass', { t: t + 0.06, gain: g * 0.6, size: size * vary(0.8), room: 0.4, rank: 0 });
        if (event.count % 5 === 0) this.hit('spill', { t: t + 0.03, gain: 0.1, size: 1.1, room: 0.3 });
        break;
      }
      case 'bank-cleared':
        this.hit('clunk', { t, gain: 0.3, size: 1.3, rank: 2 });
        this.hit('spill', { t: t + 0.08, gain: 0.24, size: 1.3, rank: 2, room: 0.4 });
        this.hit('spill', { t: t + 0.24, gain: 0.16, size: 0.9, rank: 2, room: 0.5, pan: 0.2 });
        this.air({ t, from: 300, to: 1500, dur: 0.6, gain: 0.12, attack: 0.15, room: 0.4 });
        break;
      case 'surge':
        this.air({ t, from: 320, to: 1500, q: 0.8, dur: 0.28, gain: 0.26, attack: 0.012, rank: 2 });
        this.hit('thunk', { t, gain: 0.24, size: 1.3, rank: 2 });
        break;
      case 'no-surge':
        if (this.free('no', 0.2)) this.hit('thunk', { t, gain: 0.07, size: 0.8, cut: 500, rank: 0 });
        break;
      case 'field-open':
        this.air({ t, from: 420, to: 1500, q: 1, dur: 0.16, gain: 0.13, attack: 0.03 });
        this.hit('steel', { t, gain: 0.05, size: 0.8, rank: 0 });
        break;
      case 'field-close':
        if (this.free('close', 0.05))
          this.air({ t, from: 1200, to: 420, q: 1, dur: 0.1, gain: 0.06, rank: 0 });
        break;
      case 'field-full':
        this.hit('glass', { t, gain: 0.06, size: 1.4 });
        break;
      case 'singing':
        this.air({ t, from: 500, to: 900, q: 5, dur: 0.9, gain: 0.16, attack: 0.3, room: 0.5 });
        this.hit('rim', { t, gain: 0.07, size: vary(1, 0.08), room: 0.5 });
        break;
      case 'lane-change':
        this.hit('steel', { t, gain: 0.1, size: event.out ? 1.15 : 0.95, cut: 2600 });
        break;
      case 'let-go': {
        const k = clamp(event.speed / 420, 0.4, 1.3);
        this.hit('clank', { t, gain: 0.17 * k, size: 0.9, rank: 2, room: 0.2 });
        this.air({ t, from: 260, to: 1200 * k, q: 0.7, dur: 0.4, gain: 0.17 * k, attack: 0.03 });
        break;
      }
      case 'latch': {
        const k = clamp(event.speed / 420, 0.3, 1.3);
        this.hit('clank', { t, gain: 0.24 * k, size: 1.25 - 0.15 * k, rank: 2, room: 0.2 });
        this.hit('thunk', { t, gain: 0.14 * k, size: 1.1 });
        break;
      }
      // ---- crystal ----
      case 'catch': {
        this.run = event.hot ? Math.min(6, this.run + 1) : 0;
        const z = 1.1 * 0.9 ** (event.count - 1) * 0.96 ** this.run;
        this.hit('gem', { t, gain: event.hot ? 0.3 : 0.17, size: z, rank: 2, room: 0.2 });
        this.hit('cup', { t, gain: event.hot ? 0.3 : 0.17, size: 1 });
        if (event.hot) {
          this.duck(0.55, 0.16);
          this.low({ t, from: 105, to: 62, dur: 0.2, gain: 0.34, rank: 2 });
          this.hit('spill', { t: t + 0.03, gain: 0.12, size: 0.8, room: 0.35 });
        }
        break;
      }
      case 'throw':
        this.hurl(event.power, event.hot, t);
        break;
      case 'wear':
        this.hit('cup', { t, gain: 0.24, size: 1.3, rank: 2 });
        this.hit('gem', { t: t + 0.06, gain: 0.2, size: 1.3, room: 0.3 });
        this.air({ t, from: 900, to: 380, dur: 0.24, gain: 0.12, attack: 0.05 });
        if (event.power === 'mend') this.hit('rim', { t: t + 0.1, gain: 0.09, size: 1.3, room: 0.5 });
        break;
      case 'worn-out':
        this.hit('spill', { t, gain: 0.1, size: 1.4, cut: 2400 });
        break;
      case 'blocked':
        this.hit('thunk', { t, gain: 0.34, size: 1, rank: 2 });
        this.hit('smash', { t, gain: 0.28, size: 1, rank: 2, room: 0.3 });
        break;
      // ---- harm ----
      case 'hit':
        this.run = 0;
        this.duck(0.25, 0.4);
        this.hit('thunk', { t, gain: 0.62, size: 1.7, rank: 3, bus: 'big', room: 0.25 });
        this.hit('clank', { t, gain: 0.26, size: 1.2, rank: 3, bus: 'big', cut: 2600 });
        this.low({ t, from: 90, to: 40, dur: 0.34, gain: 0.5, rank: 3, bus: 'big' });
        break;
      case 'topple':
        this.run = 0;
        this.hush = 1.3;
        this.duck(0.08, 1.7);
        this.low({ t, from: 120, to: 32, dur: 1.1, gain: 0.6, attack: 0.02, rank: 3, bus: 'big' });
        this.hit('clank', { t, gain: 0.32, size: 1.5, rank: 3, bus: 'big', room: 0.4, cut: 2200 });
        this.hit('settle', { t: t + 0.18, gain: 0.3, size: 1, rank: 3, bus: 'big', room: 0.3 });
        break; // a coin on a table, coming to rest
      case 'reset':
        this.air({ t, from: 260, to: 900, dur: 0.5, gain: 0.16, attack: 0.25 });
        this.hit('clank', { t: t + 0.3, gain: 0.13, size: 1, room: 0.2 });
        break;
      // ---- Holds ----
      case 'wake': {
        const q = of(event.holdId);
        this.low({ t, from: 38, to: 58, dur: 1.2, gain: 0.24 * q.k, attack: 0.3, rank: 2, room: 0.4 });
        this.hit('stretch', { t: t + 0.1, gain: 0.2 * q.k, size: 1.4, rank: 2, room: 0.4, pan: q.pan });
        this.hit('wet', { t: t + 0.5, gain: 0.2 * q.k, size: 1.6, rank: 2, pan: q.pan });
        break;
      }
      case 'charge':
        if (this.free('charge', 0.09)) {
          const q = of(event.holdId);
          this.hit('swell', { t, gain: 0.13 * q.k, size: span(0.8, 1.25), pan: q.pan });
        }
        break;
      case 'fire': {
        const q = at(event.x, event.y);
        if (event.power) {
          if (this.free('fire', 0.04)) {
            this.hit('cork', { t, gain: 0.2 * q.k, size: span(0.8, 1.2), pan: q.pan });
            this.hit('glass', { t: t + 0.01, gain: 0.05 * q.k, size: 1.1, pan: q.pan, rank: 0 });
          }
        } else if (this.free('glass', 0.05)) {
          this.hit('crack', { t, gain: 0.5 * q.k, size: 1, rank: 3, bus: 'big', pan: q.pan, room: 0.35 });
          this.low({ t, from: 150, to: 44, dur: 0.26, gain: 0.46 * q.k, rank: 3, bus: 'big' });
          this.duck(0.5, 0.22);
        }
        break;
      }
      case 'aim': {
        const q = of(event.holdId);
        this.hit('stretch', { t, gain: 0.2 * q.k, size: 0.7, rank: 2, pan: q.pan });
        this.hit('clunk', { t, gain: 0.16 * q.k, size: 1.1, rank: 2, pan: q.pan });
        break;
      }
      case 'lock': {
        const q = of(event.holdId);
        this.hit('clack', { t, gain: 0.42 * q.k, size: 1.35, rank: 3, pan: q.pan, room: 0.2 });
        break;
      }
      case 'act':
        this.act(event.act, of(event.holdId), at(event.x, event.y), t);
        break;
      case 'grab':
        this.duck(0.4, 0.4);
        this.hit('wet', { t, gain: 0.4, size: 1.8, rank: 3, bus: 'big' });
        this.hit('thunk', { t, gain: 0.42, size: 1.5, rank: 3, bus: 'big' });
        this.hit('stretch', { t: t + 0.06, gain: 0.22, size: 1.2, rank: 2 });
        break;
      case 'fling':
        this.hit('snap', { t, gain: 0.4, size: 1.6, rank: 3 });
        this.air({ t, from: 260, to: 1700, dur: 0.5, gain: 0.32, attack: 0.03, rank: 2 });
        this.low({ t, from: 130, to: 52, dur: 0.24, gain: 0.4, rank: 2 });
        break;
      case 'crack': {
        const q = at(event.x, event.y);
        this.ram(event.x, event.y, world, t);
        if (this.free('crack', 0.035)) {
          this.hit('thunk', { t, gain: 0.16 * q.k, size: 0.75, pan: q.pan });
          this.hit('gem', { t, gain: 0.09 * q.k, size: 1.3, pan: q.pan, rank: 0 });
        }
        break;
      }
      case 'break': {
        const q = at(event.x, event.y);
        this.ram(event.x, event.y, world, t);
        if (!this.free('break', 0.03)) break;
        this.hit('thunk', { t, gain: 0.32 * q.k, size: span(1, 1.3), rank: 2, pan: q.pan, room: 0.2 });
        this.hit(event.power ? 'smash' : 'crumble', {
          t,
          gain: 0.3 * q.k,
          size: span(0.85, 1.25),
          rank: 2,
          pan: q.pan,
          room: 0.3,
        });
        this.hit('crumble', { t: t + span(0.1, 0.2), gain: 0.1 * q.k, size: 0.8, rank: 0, pan: q.pan });
        break;
      }
      case 'regrow': {
        const q = at(event.x, event.y);
        if (this.free('regrow', 0.08))
          this.hit('swell', { t, gain: 0.09 * q.k, size: 0.8, pan: q.pan, rank: 0 });
        break;
      }
      case 'organ-hit': {
        const q = at(event.x, event.y);
        const k = clamp(0.8 + event.damage * 0.12, 0.9, 1.25) * q.k;
        this.ram(event.x, event.y, world, t);
        this.duck(0.35, 0.3);
        this.hit('jelly', { t, gain: 0.62 * k, size: 1.15, rank: 3, bus: 'big', room: 0.25 });
        this.low({ t, from: 118, to: 46, dur: 0.36, gain: 0.55 * k, rank: 3, bus: 'big' });
        this.hit('wet', { t: t + 0.05, gain: 0.2 * k, size: 1.5, rank: 2, bus: 'big' });
        if (event.counter) {
          this.hit('smash', { t: t + 0.02, gain: 0.34, size: 1.5, rank: 3, bus: 'big', room: 0.5 });
          this.low({ t: t + 0.09, from: 74, to: 30, dur: 0.6, gain: 0.55, rank: 3, bus: 'big' });
          this.hit('stretch', { t: t + 0.1, gain: 0.26, size: 1.7, rank: 2, bus: 'big', room: 0.4 });
        }
        break;
      }
      case 'organ-shut': {
        const q = at(event.x, event.y);
        if (this.free('lid', 0.08)) {
          this.hit('thunk', { t, gain: 0.26 * q.k, size: 1.1, cut: 420, rank: 2, pan: q.pan });
          this.hit('thunk', { t: t + 0.09, gain: 0.2 * q.k, size: 1.4, cut: 340, rank: 2, pan: q.pan });
        }
        break;
      } // no: two flat knocks, going down
      case 'phase':
        if (of(event.holdId).kind === 'still' && event.phase >= 3) {
          this.hush = 1.6;
          this.duck(0.2, 2);
          this.air({
            t,
            from: 420,
            to: 150,
            q: 0.9,
            dur: 2.6,
            gain: 0.2,
            attack: 0.5,
            rank: 3,
            bus: 'big',
            room: 0.6,
          });
          break;
        }
        this.duck(0.25, 0.9);
        this.low({ t, from: 82, to: 34, dur: 1.1, gain: 0.4, attack: 0.03, rank: 3, bus: 'big', room: 0.3 });
        this.hit('stretch', { t, gain: 0.28, size: 2.1, rank: 3, bus: 'big', room: 0.5 });
        this.air({
          t,
          type: 'lowpass',
          from: 300,
          to: 1100,
          dur: 0.9,
          gain: 0.2,
          attack: 0.3,
          rank: 3,
          bus: 'big',
          room: 0.3,
        });
        break;
      case 'freed': {
        const still = of(event.holdId).kind === 'still';
        this.loose = { at: world.time, still, step: 0 };
        this.hush = 9;
        this.duck(0.05, 5);
        if (!still) {
          this.hit('thunk', { t, gain: 0.7, size: 1.5, rank: 3, bus: 'big' });
          this.low({ t, from: 100, to: 36, dur: 0.4, gain: 0.6, rank: 3, bus: 'big' });
        }
        this.air({
          t: t + 0.12,
          from: 180,
          to: 620,
          q: 1.4,
          dur: still ? 3 : 1.4,
          gain: still ? 0.16 : 0.24,
          attack: still ? 2 : 1,
          rank: 3,
          bus: 'big',
          room: 0.4,
        });
        break;
      } // the last blow, then a breath drawn in
      case 'word': {
        if (!this.free('word', 0.3)) break;
        const q = of(event.holdId);
        const key = `${q.kind}:${event.word}`;
        let l = this.takes.get(key);
        if (!l)
          this.takes.set(
            key,
            (l = [this.buffer(word(this.ctx!.sampleRate, Math.random, event.word, q.kind))]),
          );
        this.hit(l[0]!, {
          t: t + 0.05,
          gain: 0.27 * Math.max(0.45, q.k),
          size: vary(1, 0.03),
          rank: 3,
          bus: 'big',
          pan: q.pan * 0.6,
          room: q.kind === 'still' ? 0.9 : 0.4,
        });
        break;
      }
      // ---- the rest ----
      case 'blast': {
        const q = at(event.x, event.y);
        this.duck(0.4, 0.35);
        this.low({ t, from: 130, to: 34, dur: 0.6, gain: 0.7 * q.k, rank: 3, bus: 'big' });
        this.air({
          t,
          type: 'lowpass',
          from: 1900,
          to: 140,
          q: 0.5,
          dur: 0.45,
          gain: 0.42 * q.k,
          attack: 0.004,
          rank: 2,
          bus: 'big',
          pan: q.pan,
        });
        this.hit('smash', {
          t: t + 0.02,
          gain: 0.26 * q.k,
          size: 1.4,
          rank: 2,
          bus: 'big',
          pan: q.pan,
          room: 0.4,
        });
        break;
      }
      case 'ricochet': {
        const q = at(event.x, event.y);
        if (this.free('ric', 0.035))
          this.hit('glass', { t, gain: 0.08 * q.k, size: span(0.8, 1.3), pan: q.pan, rank: 0 });
        break;
      }
      case 'clear-glass':
        this.air({ t, from: 240, to: 1400, dur: 0.36, gain: 0.3, attack: 0.03, rank: 2 });
        this.hit('smash', { t: t + 0.05, gain: 0.26, size: 0.8, rank: 2, room: 0.3 });
        this.low({ t, from: 110, to: 50, dur: 0.3, gain: 0.4, rank: 2 });
        break;
      case 'minion-out': {
        const q = at(event.x, event.y);
        this.hit(event.kind === 'burr' ? 'tock' : 'cork', {
          t,
          gain: 0.16 * q.k,
          size: event.kind === 'lump' ? 1.9 : event.kind === 'burr' ? 1 : 0.8,
          pan: q.pan,
        });
        break;
      }
      case 'minion-hit': {
        const q = at(event.x, event.y);
        this.hit('jelly', { t, gain: 0.2 * q.k, size: 0.7, pan: q.pan });
        break;
      }
      case 'minion-die': {
        const q = at(event.x, event.y);
        this.hit('jelly', {
          t,
          gain: 0.28 * q.k,
          size: event.kind === 'lump' ? 1.1 : 0.62,
          rank: 2,
          pan: q.pan,
        });
        this.hit(event.kind === 'burr' ? 'smash' : 'crumble', {
          t: t + 0.01,
          gain: 0.18 * q.k,
          size: 0.8,
          pan: q.pan,
          room: 0.2,
        });
        break;
      }
      case 'open-land':
        if (!this.free('open', 2)) break;
        this.hit('stretch', { t, gain: 0.2, size: 2.2, rank: 3, bus: 'big', room: 0.5 });
        this.low({ t, from: 44, to: 58, dur: 2, gain: 0.2, attack: 0.8, rank: 3, bus: 'big' });
        for (let i = 0; i < 4; i++)
          this.hit('thunk', {
            t: t + 0.4 + i * 0.3 + Math.random() * 0.12,
            gain: 0.14,
            size: 1.5 + i * 0.12,
            rank: 2,
            bus: 'big',
            pan: i % 2 ? 0.4 : -0.4,
            room: 0.5,
          });
        break;
      case 'enter':
        this.gustTo = 1;
        this.gustIn = 2.5;
        this.air({
          t,
          from: 220,
          to: PLACE[event.land].air * 1.4,
          dur: 1.5,
          gain: 0.12,
          attack: 0.6,
          room: 0.4,
        });
        break;
      case 'ending':
        this.air({ t, from: 160, to: 600, dur: 5, gain: 0.22, attack: 2.2, rank: 3, bus: 'big', room: 0.6 });
        for (let i = 0; i < 7; i++)
          this.hit('chime', {
            t: t + 0.8 + i * span(0.5, 0.8),
            gain: 0.07,
            size: span(0.8, 2.2),
            pan: span(-0.6, 0.6),
            rank: 2,
            bus: 'big',
            room: 1,
            cut: 2600,
          });
        break;
      default:
        break;
    }
  }
  private table(e: Extract<GameEvent, { type: 'part' }>, world: World, q: Place, t: number): void {
    const k = clamp(e.speed / 620, 0.35, 1.2);
    const hot = Math.min(1, world.combo / 12);
    const pan = q.pan;
    const g = (0.55 + 0.45 * k) * q.k;
    switch (e.kind) {
      case 'bumper':
        if (this.free(e.id, 0.05)) {
          this.hit('pop', { t, gain: 0.24 * g, size: vary(1.15 - 0.2 * hot, 0.08), pan, rank: 2 });
          this.hit('thunk', { t, gain: 0.17 * g, size: 1.05, pan });
        }
        break;
      case 'sling':
        this.hit('snap', { t, gain: 0.22 * g, size: 1, pan });
        this.hit('pop', { t, gain: 0.11 * g, size: 0.8, pan, rank: 0 });
        break;
      case 'flipper':
        if (e.speed < 40) {
          if (this.free('flap', 0.05)) {
            this.hit('clack', { t, gain: 0.13 * q.k, size: 0.85, pan });
            this.air({ t, from: 300, to: 800, dur: 0.12, gain: 0.05, rank: 0 });
          }
          break;
        }
        this.hit('clack', { t, gain: 0.3 * q.k, size: 1, pan, rank: 2 });
        this.hit('thunk', { t, gain: 0.2 * q.k, size: 0.9, pan });
        break;
      case 'spinner':
        if (this.free('spin', 0.18))
          this.hit('whirr', { t, gain: 0.13 * g, size: 1.2 / (0.6 + 0.6 * k), pan });
        break;
      case 'drop':
        this.hit('clunk', { t, gain: 0.24 * g, size: vary(1, 0.08), pan });
        break;
      case 'saucer':
        if (e.speed < 800) this.hit('settle', { t, gain: 0.14 * q.k, size: 0.6, pan });
        else {
          this.hit('pop', { t, gain: 0.36 * q.k, size: 1.4, pan, rank: 2 });
          this.hit('thunk', { t, gain: 0.26 * q.k, size: 1.2, pan });
        }
        break;
      case 'post':
        if (this.free('post', 0.05)) this.hit('thunk', { t, gain: 0.13 * g, size: 0.6, pan, rank: 0 });
        break;
      case 'wall':
      case 'gate':
        if (this.free('wall', 0.07))
          this.hit('clank', { t, gain: 0.09 * g, size: 0.85, pan, cut: 2400, rank: 0 });
        break;
      case 'lane':
        this.hit('steel', { t, gain: 0.09 * q.k, size: 0.7, pan, room: 0.2 });
        break;
      case 'well':
        this.air({ t, from: 500, to: 190, q: 1.4, dur: 0.5, gain: 0.12, attack: 0.1 });
        break;
      case 'crystal':
        this.hit('smash', { t, gain: 0.13 * q.k, size: 0.8, pan, room: 0.3 });
        break;
    }
  }
  /** You, thrown bodily into it: steel first, then everything loose falling out. */
  private ram(x: number, y: number, world: World, t: number): void {
    if (!rammed(world, x, y) || !this.free('ram', 0.25)) return;
    this.duck(0.4, 0.3);
    this.hit('clank', { t, gain: 0.42, size: 1.35, rank: 3, bus: 'big', room: 0.3 });
    this.hit('pop', { t, gain: 0.34, size: 1.5, rank: 3, bus: 'big' });
    this.hit('spill', { t: t + 0.07, gain: 0.24, size: 1.1, rank: 2, bus: 'big', room: 0.4 });
    this.low({ t, from: 120, to: 44, dur: 0.3, gain: 0.45, rank: 3, bus: 'big' });
  }
  /** Bodies at work. The plain name is the wind-up, quiet and stretched; the shout is the thing itself. */
  private act(name: string, h: Place, p: Place, t: number): void {
    const go = name.endsWith('!');
    const k = h.k;
    const pan = h.pan;
    switch (name) {
      case 'inhale':
        this.air({ t, from: 200, to: 420, q: 2, dur: 0.9, gain: 0.36 * k, attack: 0.6, pan });
        break;
      case 'inhale!':
        this.air({
          t,
          from: 300,
          to: 900,
          q: 1.6,
          dur: 2.6,
          gain: 0.7 * k,
          attack: 0.6,
          rank: 2,
          pan,
          room: 0.3,
        });
        break;
      case 'blow':
        this.hit('stretch', { t, gain: 0.2 * k, size: 1.6, pan });
        break;
      case 'blow!':
        this.air({
          t,
          from: 900,
          to: 240,
          q: 0.7,
          dur: 1.8,
          gain: 0.4 * k,
          attack: 0.05,
          rank: 2,
          bus: 'big',
          pan,
          room: 0.3,
        });
        this.low({ t, from: 90, to: 40, dur: 0.8, gain: 0.3 * k, rank: 2 });
        break;
      case 'chew!':
      case 'spit!':
        this.hit('wet', { t, gain: 0.34 * k, size: 1.5, rank: 2, pan });
        this.hit('clack', { t, gain: 0.26 * k, size: 1.8, rank: 2, pan });
        break;
      case 'draw!':
        this.hit('heart', { t, gain: 0.5 * k, size: 1, rank: 2 });
        break;
      case 'pulse!':
      case 'race!':
        this.hit('heart', { t, gain: 0.6 * k, size: 0.85, rank: 2, bus: 'big' });
        this.low({ t, from: 70, to: 34, dur: 0.5, gain: 0.45 * k, rank: 2, bus: 'big' });
        break;
      case 'skip':
        this.air({ t, from: 500, to: 200, dur: 0.5, gain: 0.12 * k, attack: 0.1, pan });
        break;
      case 'prick':
        this.hit('wet', { t, gain: 0.14 * k, size: 0.8, pan });
        this.duck(0.6, 0.5);
        break;
      case 'yank':
        this.hit('stretch', { t, gain: 0.26 * k, size: 1.1, rank: 2, pan });
        break;
      case 'yank!':
        this.hit('snap', { t, gain: 0.34 * k, size: 1.8, rank: 2, pan: p.pan });
        this.air({ t, from: 900, to: 220, dur: 0.5, gain: 0.26 * k, rank: 2 });
        break;
      case 'shriek!':
        this.air({
          t,
          from: 1300,
          to: 420,
          q: 4,
          dur: 0.7,
          gain: 0.44 * k,
          attack: 0.02,
          rank: 3,
          bus: 'big',
          room: 0.5,
        });
        this.low({ t, from: 110, to: 40, dur: 0.5, gain: 0.4 * k, rank: 2 });
        break;
      case 'tap!':
      case 'fist!':
        this.hit('thunk', {
          t,
          gain: 0.5 * p.k,
          size: name === 'fist!' ? 2 : 1.6,
          rank: 3,
          bus: 'big',
          pan: p.pan,
          room: 0.3,
        });
        this.low({ t, from: 100, to: 38, dur: 0.34, gain: 0.45 * p.k, rank: 2, bus: 'big' });
        break;
      case 'sweep!':
      case 'reach!':
      case 'fling!':
        this.air({ t, from: 220, to: 760, q: 0.8, dur: 0.6, gain: 0.28 * k, attack: 0.12, rank: 2, pan });
        break;
      case 'offer':
        this.hit('chime', { t: t + 0.1, gain: 0.045, size: span(1.2, 1.7), room: 0.9, cut: 2200 });
        this.air({ t, from: 240, to: 420, q: 1.5, dur: 1.4, gain: 0.05, attack: 0.6, room: 0.4 });
        break;
      default:
        if (!go && name !== 'aim' && name !== 'glare' && this.free('wind', 0.12))
          this.hit('stretch', { t, gain: 0.17 * k, size: span(1.1, 1.6), pan });
        break;
    }
  }
  /** Each crystal leaves in its own way. */
  private hurl(power: Power, hot: boolean, t: number): void {
    const g = hot ? 1.3 : 1;
    const z = hot ? 1.15 : 1;
    if (hot) this.low({ t, from: 110, to: 56, dur: 0.18, gain: 0.26, rank: 2 });
    this.hit('cork', { t, gain: 0.2 * g, size: z * (power === 'burst' ? 1.5 : 1), rank: 2 });
    if (power === 'push') this.air({ t, from: 500, to: 1300, dur: 0.16, gain: 0.16 * g, attack: 0.01 });
    else if (power === 'split')
      for (let i = 0; i < 3; i++)
        this.hit('glass', {
          t: t + i * 0.028,
          gain: 0.1 * g,
          size: z * (1.15 - i * 0.14),
          pan: (i - 1) * 0.3,
        });
    else if (power === 'bore')
      this.air({ t, from: 400, to: 2300, q: 3.5, dur: 0.32, gain: 0.3 * g, attack: 0.02, rank: 2 });
    else if (power === 'burst')
      this.air({ t, from: 200, to: 560, q: 0.8, dur: 0.34, gain: 0.24 * g, attack: 0.03 });
    else {
      this.air({ t, from: 900, to: 420, q: 0.7, dur: 0.32, gain: 0.1 * g, attack: 0.05, room: 0.4 });
      this.hit('rim', { t, gain: 0.06 * g, size: 1.2, room: 0.4 });
    }
  }
  /** In step with the picture, however slowly it runs: the breath, ring after ring of crystal bursting free, the wave, and then a land that sounds alive. */
  private letGo(q: { at: number; still: boolean; step: number }, world: World, t: number): void {
    const age = world.time - q.at;
    const o = { rank: 3, bus: 'big' as Bus };
    const burst = q.still ? 0.9 : 0.55;
    const beat = q.still ? 0.42 : 0.085;
    const rings = 5;
    const wave = q.still ? 1.7 : 1;
    while (q.step < rings && age >= burst + q.step * beat) {
      const i = q.step++;
      if (q.still) {
        this.hit('rim', { ...o, t, gain: 0.03, size: span(0.8, 2), room: 1, pan: span(-0.5, 0.5) });
        this.hit('chime', { ...o, t, gain: 0.1, size: 1.9 - i * 0.2, room: 0.8, pan: span(-0.6, 0.6) });
        continue;
      }
      if (!i) {
        this.low({ ...o, t, from: 96, to: 30, dur: 1.3, gain: 0.44, attack: 0.012 });
        this.hit('stretch', { ...o, t, gain: 0.24, size: 2.2, room: 0.4 });
        this.air({
          ...o,
          t,
          type: 'lowpass',
          from: 2200,
          to: 120,
          q: 0.5,
          dur: 0.9,
          gain: 0.2,
          attack: 0.006,
        });
      }
      this.hit('smash', {
        ...o,
        t,
        gain: 0.22 - i * 0.02,
        size: 1.5 - i * 0.16,
        room: 0.5,
        pan: (i % 2 ? 1 : -1) * 0.4,
      });
      this.hit('crumble', { ...o, rank: 2, t: t + 0.12, gain: 0.2, size: 1.5, pan: (i % 2 ? -1 : 1) * 0.4 });
    }
    if (q.step === rings && age >= wave) {
      q.step++;
      this.low({
        ...o,
        t,
        from: 30,
        to: 46,
        dur: q.still ? 3.4 : 2,
        gain: q.still ? 0.16 : 0.26,
        attack: 0.5,
      });
      this.air({
        ...o,
        t,
        from: 150,
        to: 900,
        q: 0.5,
        dur: q.still ? 4.5 : 2.6,
        gain: q.still ? 0.2 : 0.3,
        attack: q.still ? 1.6 : 0.7,
        room: 0.5,
      });
    }
    if (q.step === rings + 1 && age >= wave + 1) {
      q.step++;
      for (let i = 0; i < 9; i++)
        this.hit('chime', {
          ...o,
          rank: 2,
          t: t + i * span(0.22, 0.5),
          gain: 0.085 * (1 - i * 0.06),
          size: 1 / span(0.5, 1.5),
          room: 0.9,
          pan: span(-0.6, 0.6),
          cut: 3000,
        });
      this.hush = 0.8;
      this.chimeIn = 4;
    } // crystals coming down, and then the land goes on by itself
    if (age > 9 || age < 0) this.loose = undefined;
  }
}
