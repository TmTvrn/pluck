// OWNER: Spark. Effects and atmosphere, synthesised. No tunes, no tempo.
// Two materials make almost everything: crackle (thousands of tiny snaps, which is what paper is) and a plucked cord for the grooves.
import { clamp } from './types.ts';
import { guarded } from './sim/castles.ts';
import type { GameEvent, Power, RegionId, World } from './types.ts';

/** Where a sound goes. big is never ducked and never muffled by slow motion. */
type Bus = 'sfx' | 'big';
interface Voice { source: AudioScheduledSourceNode; gain: GainNode; rank: number; from: number; to: number; /** Already fading to make room. */ gone?: boolean; }
interface Say { t?: number; dur: number; gain: number; attack?: number; pan?: number; rank?: number; bus?: Bus; /** Share sent to the room. */ room?: number; }
interface Grain extends Say { from: number; to?: number; type?: BiquadFilterType; q?: number; rate?: number; rateTo?: number; stuff?: 'white' | 'crackle' | 'cord'; }
interface Tone extends Say { from: number; to?: number; type?: OscillatorType; soft?: number; }
/** Wind's middle and width, the two low notes under it, and how much paper stirs in it. */
const PLACE: Record<RegionId, { wind: number; q: number; low: number; high: number; stir: number; air: number }> = {
  harbor: { wind: 420, q: 0.7, low: 55, high: 82.6, stir: 0.35, air: 1 }, twins: { wind: 620, q: 1.5, low: 61.7, high: 73.6, stir: 0.45, air: 0.8 },
  belt: { wind: 270, q: 0.9, low: 46.2, high: 69.5, stir: 0.8, air: 1.25 }, loom: { wind: 340, q: 2.2, low: 51.9, high: 77.9, stir: 1, air: 0.75 }, center: { wind: 200, q: 1.2, low: 38.9, high: 58.4, stir: 0.3, air: 1.1 },
};
const VOICES = 22; const KEEP = 6; // voices, and how many of them small sounds may never take
const vary = (v: number, by = 0.05): number => v * (1 + (Math.random() * 2 - 1) * by);

export class Sound {
  muted = false;
  private ctx: BaseAudioContext | undefined; private live: AudioContext | undefined; private held = false;
  private master!: GainNode; private sfx!: GainNode; private muffle!: BiquadFilterNode; private big!: GainNode; private room!: GainNode;
  private stuff!: Record<'white' | 'crackle' | 'cord', AudioBuffer>; private voices = new Set<Voice>(); private last = new Map<string, number>();
  private wind!: { gain: GainNode; band: BiquadFilterNode }; private stir!: { gain: GainNode; src: AudioBufferSourceNode }; private low!: { gain: GainNode; cut: BiquadFilterNode; notes: OscillatorNode[]; sour: GainNode };
  private ride!: { gain: GainNode; band: BiquadFilterNode; src: AudioBufferSourceNode }; private rush!: { gain: GainNode; band: BiquadFilterNode }; private strain!: { gain: GainNode; osc: OscillatorNode };
  private danger = 0; private calm = 0; private gust = 0; private gustTo = 0; private gustIn = 0; private wasTime = 0; private pace = 1; private run = 0; private hush = 0; private wake = 0;

  /** From a key press or touch: browsers allow sound only after one. */
  unlock(): void {
    try {
      if (!this.live) { const a = new AudioContext({ latencyHint: 'interactive' }); this.live = a; this.attach(a); }
      if (!this.held && this.live.state === 'suspended') void this.live.resume();
    } catch { this.live = this.ctx = undefined; }
  }
  suspend(): void { this.held = true; const a = this.live; if (!a) return; this.level(0, 0.02); setTimeout(() => { if (this.held) void a.suspend(); }, 90); }
  resume(): void { this.held = false; const a = this.live; if (!a) return; void a.resume(); this.level(this.muted ? 0 : 1, 0.08); }
  toggle(): boolean { this.muted = !this.muted; this.level(this.muted ? 0 : 1, 0.02); return this.muted; }
  private level(v: number, tau: number): void { if (this.ctx) this.master.gain.setTargetAtTime(v * 0.8, this.ctx.currentTime, tau); }

  /** Builds the whole graph on any context, so the same sound can be rendered offline and measured. */
  attach(ctx: BaseAudioContext): void {
    this.ctx = ctx; const gain = (v: number, to: AudioNode): GainNode => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
    // Last in line: a fast limiter, then a curve that cannot pass full scale whatever arrives.
    const ceiling = ctx.createWaveShaper(); const curve = new Float32Array(1025); for (let i = 0; i < 1025; i++) { const x = i / 512 - 1; const a = Math.abs(x); curve[i] = Math.sign(x) * (a < 0.6 ? a : 0.6 + 0.3 * Math.tanh((a - 0.6) / 0.3)); } ceiling.curve = curve; ceiling.connect(ctx.destination);
    const limit = ctx.createDynamicsCompressor(); limit.threshold.value = -13; limit.knee.value = 8; limit.ratio.value = 14; limit.attack.value = 0.002; limit.release.value = 0.2; limit.connect(ceiling);
    const shelf = ctx.createBiquadFilter(); shelf.type = 'highshelf'; shelf.frequency.value = 5200; shelf.gain.value = -5; shelf.connect(limit); // paper, not glass
    this.master = gain(this.muted ? 0 : 0.8, shelf); this.big = gain(1, this.master); this.muffle = ctx.createBiquadFilter(); this.muffle.type = 'lowpass'; this.muffle.frequency.value = 18000; this.muffle.Q.value = 0.4; this.muffle.connect(this.master); this.sfx = gain(1, this.muffle);
    this.stuff = { white: this.buffer(2.7, () => Math.random() * 2 - 1), crackle: this.crackle(3.1), cord: this.cord(1.4) };
    const hall = ctx.createConvolver(); const n = Math.round(ctx.sampleRate * 1.1); const ir = ctx.createBuffer(2, n, ctx.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let y = 0; for (let i = 0; i < n; i++) { const t = i / n; y += (Math.random() * 2 - 1 - y) * (0.5 - 0.42 * t); d[i] = y * (1 - t) ** 3.2; } } hall.buffer = ir; hall.connect(this.master); this.room = gain(0.5, hall);
    const loop = (b: AudioBuffer, rate = 1): AudioBufferSourceNode => { const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.playbackRate.value = rate; s.start(0, Math.random() * b.duration); return s; };
    const band = (f: number, q: number, type: BiquadFilterType = 'bandpass'): BiquadFilterNode => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
    const chain = (src: AudioNode, f: BiquadFilterNode): { gain: GainNode; band: BiquadFilterNode } => { const g = gain(0, this.sfx); src.connect(f).connect(g); return { gain: g, band: f }; };
    this.wind = chain(loop(this.stuff.white, 0.6), band(400, 0.8)); this.rush = chain(loop(this.stuff.white, 0.8), band(500, 0.9));
    const stir = loop(this.stuff.crackle, 0.5); this.stir = { gain: chain(stir, band(1500, 0.6)).gain, src: stir }; const ride = loop(this.stuff.crackle, 0.7); this.ride = { ...chain(ride, band(900, 0.8)), src: ride };
    const cut = band(150, 0.5, 'lowpass'); const lg = gain(0, this.sfx); cut.connect(lg); const sour = gain(0, cut); const note = (f: number, type: OscillatorType, v: number, to: AudioNode): OscillatorNode => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.connect(gain(v, to)); o.start(); return o; };
    this.low = { gain: lg, cut, sour, notes: [note(55, 'triangle', 0.5, cut), note(55.3, 'triangle', 0.42, cut), note(82.6, 'sine', 0.3, cut), note(58.3, 'triangle', 0.6, sour)] };
    const sg = gain(0, this.sfx); const sc = band(620, 0.6, 'lowpass'); sc.connect(sg); this.strain = { gain: sg, osc: note(70, 'sawtooth', 0.5, sc) };
  }
  private buffer(seconds: number, at: (i: number) => number): AudioBuffer { const c = this.ctx!; const n = Math.round(c.sampleRate * seconds); const b = c.createBuffer(1, n, c.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = at(i); return b; }
  /** Paper: snaps of every size, thick and thin by turns, each a splinter of noise that dies in a millisecond. */
  private crackle(seconds: number): AudioBuffer { const rate = this.ctx!.sampleRate; let e = 0; let fall = 0.99; let y = 0; return this.buffer(seconds, (i) => { const t = i / rate; const thick = 0.35 + 0.65 * Math.abs(Math.sin(t * 7.3) * Math.sin(t * 2.03 + 1)); if (Math.random() < 520 * thick / rate) { e = Math.max(e, 0.12 + Math.random() ** 4 * 0.88); fall = Math.exp(-1 / (rate * (0.0003 + Math.random() * 0.0016))); } e *= fall; y += ((Math.random() * 2 - 1) * e - y) * 0.75; return y; }); }
  /** A plucked cord (Karplus-Strong), at 110 Hz. The groove is strung like an instrument, but only ever plucked. */
  private cord(seconds: number): AudioBuffer { const rate = this.ctx!.sampleRate; const n = Math.round(rate / 110); const line = Float32Array.from({ length: n }, (_, i) => (Math.random() * 2 - 1) * 0.5 + Math.sin(i / n * Math.PI * 2) * 0.5); return this.buffer(seconds, (i) => { const k = i % n; const v = line[k]!; line[k] = (v + line[(k + 1) % n]!) * 0.4965; return v; }); }

  // ---- one-shots -----------------------------------------------------------
  /** Room for one more? Small sounds give way; larger ones fade a smaller one out first. */
  private seat(rank: number, t: number): boolean {
    let n = 0; let weakest: Voice | undefined; for (const v of this.voices) { if (v.gone || v.to <= t || v.from > t + 0.1) continue; n++; if (v.rank < rank && (!weakest || v.rank < weakest.rank || v.rank === weakest.rank && v.to < weakest.to)) weakest = v; }
    if (n < VOICES - (rank ? 0 : KEEP)) return true; if (!rank || !weakest) return false;
    const now = Math.max(this.ctx!.currentTime, weakest.from); weakest.gain.gain.cancelScheduledValues(now); weakest.gain.gain.setTargetAtTime(0, now, 0.006); weakest.gone = true; try { weakest.source.stop(now + 0.05); } catch { /* already stopping */ } return true;
  }
  private send(source: AudioScheduledSourceNode, tail: AudioNode, o: Say): void {
    const c = this.ctx!; const t = Math.max(c.currentTime, o.t ?? 0); const g = c.createGain(); const a = Math.min(o.dur * 0.5, o.attack ?? 0.003); const nodes: AudioNode[] = [source, tail, g];
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(o.gain, t + a); g.gain.setTargetAtTime(0, t + a, Math.max(0.004, (o.dur - a) / 5.5)); // exponential, so it lands on silence without a click
    tail.connect(g); let end: AudioNode = g; if (o.pan) { const p = c.createStereoPanner(); p.pan.value = clamp(o.pan, -0.7, 0.7); g.connect(p); end = p; nodes.push(p); } end.connect(o.bus === 'big' ? this.big : this.sfx); if (o.room) { const s = c.createGain(); s.gain.value = o.room; end.connect(s).connect(this.room); nodes.push(s); }
    const stop = t + o.dur * 1.1 + 0.02; const v: Voice = { source, gain: g, rank: o.rank ?? 1, from: t, to: t + o.dur }; this.voices.add(v); source.onended = () => { for (const q of nodes) q.disconnect(); this.voices.delete(v); }; source.stop(stop);
  }
  private grain(o: Grain): void {
    const c = this.ctx; if (!c) return; const t = Math.max(c.currentTime, o.t ?? 0); if (!this.seat(o.rank ?? 1, t)) return; const b = this.stuff[o.stuff ?? 'white']; const s = c.createBufferSource(); s.buffer = b; s.loop = o.stuff !== 'cord'; const r = vary(o.rate ?? 1, 0.03); s.playbackRate.setValueAtTime(r, t); if (o.rateTo) s.playbackRate.exponentialRampToValueAtTime(o.rateTo, t + o.dur);
    const f = c.createBiquadFilter(); f.type = o.type ?? 'bandpass'; f.Q.value = o.q ?? 0.8; f.frequency.setValueAtTime(vary(o.from), t); if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + o.dur); s.connect(f); s.start(t, o.stuff === 'cord' ? 0 : Math.random() * b.duration); this.send(s, f, { ...o, t });
  }
  private tone(o: Tone): void {
    const c = this.ctx; if (!c) return; const t = Math.max(c.currentTime, o.t ?? 0); if (!this.seat(o.rank ?? 1, t)) return; const s = c.createOscillator(); s.type = o.type ?? 'sine'; const k = vary(1, 0.02); s.frequency.setValueAtTime(o.from * k, t); if (o.to) s.frequency.exponentialRampToValueAtTime(o.to * k, t + o.dur * 0.8); let tail: AudioNode = s;
    if (o.soft) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.soft; s.connect(f); tail = f; } s.start(t); this.send(s, tail, { ...o, t });
  }
  // The vocabulary.
  /** A sheet flicked taut. */
  private snap(t: number, g: number, o: { f?: number; pan?: number; rank?: number; bus?: Bus } = {}): void { const f = o.f ?? 2600; this.grain({ ...o, t, from: f, to: f * 0.55, q: 0.9, dur: 0.035, gain: g, attack: 0.001 }); this.grain({ ...o, t: t + 0.006, stuff: 'crackle', from: f * 0.8, q: 0.5, rate: 1.3, dur: 0.09, gain: g * 1.5, rank: 0 }); }
  /** A soft blow on cardboard: a dull body that drops, and the skin of it. */
  private thunk(t: number, f: number, dur: number, g: number, o: { pan?: number; rank?: number; bus?: Bus; room?: number } = {}): void { this.tone({ ...o, t, type: 'triangle', soft: 520 + f * 2, from: f * 2.3, to: f, dur, gain: g, attack: 0.002 }); this.grain({ ...o, t, type: 'lowpass', from: f * 9, to: f * 3, q: 0.6, dur: dur * 0.45, gain: g * 0.7, attack: 0.001 }); }
  /** Paper torn over a time. */
  private tear(t: number, dur: number, g: number, from: number, to: number, o: { pan?: number; rank?: number; bus?: Bus; room?: number; attack?: number } = {}): void { this.grain({ ...o, t, stuff: 'crackle', from, to, q: 0.55, rate: 1.5, rateTo: 0.7, dur, gain: g * 2.2, attack: o.attack ?? 0.012 }); this.grain({ ...o, t, from: from * 0.8, to: to * 0.8, q: 0.7, dur: dur * 0.85, gain: g * 0.32, attack: o.attack ?? 0.012 }); }
  /** The groove's cord, let go. */
  private pluck(t: number, f: number, dur: number, g: number, o: { pan?: number; rank?: number; bend?: number; soft?: number } = {}): void { this.grain({ ...o, t, stuff: 'cord', type: 'lowpass', from: o.soft ?? 1500, to: 260, q: 1.1, rate: f / 110 * (o.bend ?? 1.12), rateTo: f / 110, dur, gain: g, attack: 0.002, room: 0.2 }); }
  private duck(to: number, back: number): void { const t = this.ctx!.currentTime; const g = this.sfx.gain; g.cancelScheduledValues(t); g.setTargetAtTime(to, t, 0.012); g.setTargetAtTime(1, t + 0.1 + back * 0.3, back * 0.4); }
  /** True if this kind of sound may play again already. Keeps crowds from becoming a buzz. */
  private free(key: string, gap: number): boolean { const t = this.ctx!.currentTime; if (t - (this.last.get(key) ?? -9) < gap) return false; this.last.set(key, t); return true; }

  // ---- every frame ---------------------------------------------------------
  update(w: World, events: readonly GameEvent[], dt: number): void {
    const c = this.ctx; if (!c || this.held) return; const t = c.currentTime + 0.004;
    if (dt > 0) { const p = clamp((w.time - this.wasTime) / dt, 0, 1); this.pace += (p - this.pace) * Math.min(1, dt * 14); } this.wasTime = w.time;
    if (!this.muted) for (const e of events) this.on(e, w, t);
    if (dt > 0) this.weather(w, dt, t);
  }
  private weather(w: World, dt: number, t: number): void {
    const s = w.ship; const v = Math.hypot(s.vx, s.vy); const p = PLACE[w.here]; let near = 0; let aim = 0; const set = (q: AudioParam, x: number, tau: number): void => { q.setTargetAtTime(x, t, tau); };
    for (const k of w.castles) { if (k.shutAt !== undefined || !k.awake) continue; const d = Math.hypot(k.x - s.x, k.y - s.y); near = Math.max(near, clamp(1.4 - d / 700, 0, 1) * (0.55 + 0.45 * (1 - k.eye.hp / k.eye.maxHp))); if (k.eye.aim && d < 900) aim = Math.max(aim, k.eye.aim.t / k.eye.aim.total); }
    this.danger += (near - this.danger) * Math.min(1, dt * (near > this.danger ? 1.2 : 0.7)); this.calm = Math.max(0, this.calm - dt / 9); this.hush = Math.max(0, this.hush - dt); this.wake = Math.min(1, this.wake + dt * 0.5);
    if ((this.gustIn -= dt) <= 0) { this.gustTo = Math.random() ** 1.4; this.gustIn = 1.2 + Math.random() * 3.8; } this.gust += (this.gustTo - this.gust) * Math.min(1, dt * 0.8);
    const quiet = (this.hush > 0 ? 0.05 : 1) * this.wake; const sag = 0.72 + 0.28 * this.pace;
    set(this.wind.gain.gain, (0.03 + 0.04 * this.gust) * p.air * quiet, 0.4); set(this.wind.band.frequency, p.wind * (0.75 + 0.75 * this.gust) * sag, 0.5); set(this.wind.band.Q, p.q, 1);
    set(this.stir.gain.gain, (0.008 + 0.05 * this.gust ** 2 + 0.03 * this.danger) * p.stir * quiet, 0.3); set(this.stir.src.playbackRate, 0.35 + 0.3 * this.gust + 0.2 * this.danger, 0.6);
    const [a, b, h, x] = this.low.notes; set(a!.frequency, p.low * sag, 0.8); set(b!.frequency, p.low * (1.006 + 0.012 * this.danger) * sag, 0.8); set(h!.frequency, p.high * sag, 0.8); set(x!.frequency, p.low * 1.062, 0.8);
    set(this.low.gain.gain, (0.04 + 0.06 * this.danger + 0.055 * this.calm) * quiet, 0.5); set(this.low.cut.frequency, 130 + 190 * this.danger + 60 * this.calm, 0.6); set(this.low.sour.gain, 0.65 * this.danger * (1 - this.calm), 0.8); // danger leans a second note against the first
    // Speed you can hear: the notches of the groove ticking under you, or the air alone when you let go.
    const on = s.mode === 'groove' && w.phase !== 'fallen'; const k = clamp(v / 560, 0, 1.2); set(this.ride.gain.gain, on && k > 0.04 ? 0.05 + 0.13 * k : 0, 0.05); set(this.ride.src.playbackRate, 0.3 + 1.1 * k, 0.05); set(this.ride.band.frequency, 480 + 1300 * k, 0.06);
    set(this.rush.gain.gain, (w.phase === 'fallen' ? 0 : 0.11 * k ** 1.6 * (on ? 0.6 : 1.25)) + (s.net ? 0.02 : 0), 0.09); set(this.rush.band.frequency, 260 + 820 * k + (s.boost > 0 ? 500 : 0), 0.07);
    set(this.strain.gain.gain, aim > 0 ? 0.02 + 0.05 * aim : 0, 0.05); set(this.strain.osc.frequency, 62 + 74 * aim * aim, 0.05); set(this.muffle.frequency, 700 + 17300 * this.pace ** 3, 0.03);
  }

  private on(e: GameEvent, w: World, t: number): void {
    const s = w.ship; const at = (x: number, y: number): { pan: number; k: number } => { const d = Math.hypot(x - s.x, y - s.y); return { pan: clamp((x - s.x) / 620, -1, 1) * 0.6, k: 1 / (1 + (d / 620) ** 2) }; };
    const castle = (id: string): { pan: number; k: number } => { const c = w.castles.find((q) => q.id === id); return c ? at(c.x, c.y) : { pan: 0, k: 0 }; };
    switch (e.type) {
      case 'net-open': this.grain({ t, stuff: 'crackle', from: 900, to: 3000, q: 0.7, rate: 1.1, rateTo: 2, dur: 0.13, gain: 3 }); this.grain({ t, from: 500, to: 1500, q: 0.8, dur: 0.11, gain: 0.34, attack: 0.02 }); break;
      case 'net-close': if (this.free('close', 0.05)) this.grain({ t, stuff: 'crackle', from: 2200, to: 700, q: 0.7, rate: 1.5, dur: 0.08, gain: 0.7, rank: 0 }); break;
      case 'net-full': this.thunk(t + 0.05, 150, 0.09, 0.12); break;
      case 'no-boost': if (this.free('no', 0.2)) this.thunk(t, 95, 0.06, 0.12, { rank: 0 }); break;
      case 'catch': {
        // A tuned knock that climbs with what you carry and with a run of hot ones. Not a tune: a tally.
        this.run = e.hot ? this.run + 1 : 0; const f = 250 * 1.16 ** (e.count - 1 + Math.min(5, this.run) * 0.75); this.snap(t, e.hot ? 0.5 : 0.34, { f: e.hot ? 3000 : 2300 }); this.tone({ t, from: f * 1.35, to: f, dur: 0.11, gain: 0.26, attack: 0.002, room: 0.15 }); this.tone({ t, type: 'triangle', from: f * 2.76, dur: 0.05, gain: 0.06 });
        if (e.hot) { this.thunk(t, 78, 0.17, 0.42, { rank: 2, room: 0.25 }); this.tone({ t: t + 0.012, from: f * 2.02, to: f * 2, dur: 0.24, gain: 0.11, room: 0.35 }); this.duck(0.55, 0.16); } break;
      }
      case 'throw': this.hurl(e.power, e.hot, t); break;
      case 'wear': this.tear(t, 0.16, 0.2, 1100, 2600); this.thunk(t + 0.14, 130, 0.14, 0.32, { room: 0.2 }); this.snap(t + 0.14, 0.16); if (e.power === 'mend') this.tone({ t: t + 0.12, from: 330, to: 392, dur: 0.5, gain: 0.12, attack: 0.08, room: 0.5 }); break;
      case 'worn-out': this.grain({ t, stuff: 'crackle', from: 1800, to: 500, rate: 0.9, dur: 0.22, gain: 0.25 }); break;
      case 'boost': this.grain({ t, from: 380, to: 1900, q: 0.8, dur: 0.3, gain: 0.34, attack: 0.012, rank: 2 }); this.grain({ t, stuff: 'crackle', from: 2600, to: 900, rate: 2, dur: 0.2, gain: 0.45 }); this.thunk(t, 62, 0.2, 0.42, { rank: 2 }); break;
      case 'lane': this.pluck(t, e.out ? 98 : 131, 0.24, 0.24, { bend: e.out ? 1.2 : 0.86 }); break;
      case 'castoff': { const k = clamp(e.speed / 420, 0.4, 1.3); this.pluck(t, 74, 0.6, 0.42 * k, { bend: 1.5, soft: 2200, rank: 2 }); this.grain({ t, from: 300, to: 1500 * k, q: 0.7, dur: 0.42, gain: 0.26 * k, attack: 0.03 }); break; }
      case 'latch': { const k = clamp(e.speed / 420, 0.3, 1.3); this.thunk(t, 88, 0.13, 0.36 * k, { rank: 2, room: 0.2 }); this.pluck(t + 0.01, 110 + 26 * k, 0.45, 0.34 * k, { bend: 0.8 }); this.grain({ t, stuff: 'crackle', from: 1400, to: 700, rate: 1.7, rateTo: 0.6, dur: 0.2, gain: 0.5 * k }); break; }
      case 'bump': { const k = clamp(e.speed / 420, 0.15, 1.2); if (this.free('bump', 0.06)) { this.thunk(t, 112 - 30 * k, 0.1, 0.14 + 0.28 * k, { rank: 1 }); this.grain({ t, stuff: 'crackle', from: 1300, dur: 0.07, gain: 0.32 * k, rank: 0 }); } break; }
      case 'hit': this.run = 0; this.duck(0.25, 0.4); this.thunk(t, 54, 0.36, 0.75, { rank: 3, bus: 'big', room: 0.3 }); this.tear(t, 0.34, 0.5, 2400, 500, { rank: 3, bus: 'big' }); this.snap(t, 0.4, { f: 1900, rank: 3, bus: 'big' }); break;
      case 'blocked': this.thunk(t, 118, 0.2, 0.55, { rank: 2, room: 0.3 }); this.thunk(t + 0.03, 176, 0.11, 0.26, { rank: 2 }); this.snap(t, 0.24, { f: 1700 }); break;
      case 'fall': this.run = 0; this.hush = 1.4; this.duck(0.08, 1.8); this.thunk(t, 46, 0.6, 0.85, { rank: 3, bus: 'big', room: 0.4 }); this.tear(t, 0.9, 0.55, 2600, 260, { rank: 3, bus: 'big', room: 0.3 }); this.tone({ t: t + 0.05, from: 128, to: 34, dur: 1.4, gain: 0.45, attack: 0.03, rank: 3, bus: 'big' }); this.grain({ t: t + 0.5, stuff: 'crackle', from: 1600, to: 700, rate: 0.45, dur: 1.2, gain: 0.35, attack: 0.2, bus: 'big' }); break;
      case 'respawn': this.grain({ t, stuff: 'crackle', from: 500, to: 2400, rate: 0.8, rateTo: 1.8, dur: 0.4, gain: 0.45, attack: 0.1 }); this.pluck(t + 0.34, 98, 0.4, 0.24); break;
      case 'wake': { const q = castle(e.castle); this.tone({ t, from: 42, to: 66, dur: 1.1, gain: 0.42 * q.k, attack: 0.22, rank: 2, room: 0.5, type: 'triangle', soft: 260 }); this.tear(t + 0.1, 0.8, 0.26 * q.k, 380, 1300, { rank: 2, room: 0.4, attack: 0.2, pan: q.pan }); this.thunk(t + 0.75, 60, 0.3, 0.5 * q.k, { rank: 2, room: 0.4 }); break; }
      case 'charge': if (this.free('charge', 0.07)) { const q = castle(e.castle); this.grain({ t, stuff: 'crackle', from: 420, to: 1500, q: 0.8, rate: 0.55, rateTo: 1.5, dur: 0.5, gain: 2 * q.k, attack: 0.25, pan: q.pan }); this.tone({ t, type: 'triangle', from: 92, to: 138, dur: 0.52, gain: 0.15 * q.k, attack: 0.3, soft: 700, pan: q.pan }); } break;
      case 'fire': { const q = at(e.x, e.y); if (this.free('fire', 0.03)) { this.thunk(t, 145, 0.09, 0.26 * q.k, { pan: q.pan }); this.grain({ t, from: 1500, to: 600, q: 0.7, dur: 0.09, gain: 0.16 * q.k, pan: q.pan }); } break; }
      // Pump, slam, crack. You know it before you see it.
      case 'aim': { const q = castle(e.castle); this.grain({ t, from: 1500, to: 620, q: 1.4, dur: 0.075, gain: 0.6 * q.k, rank: 2, pan: q.pan }); this.thunk(t + 0.055, 190, 0.07, 0.42 * q.k, { rank: 2, pan: q.pan }); break; }
      case 'lock': { const q = castle(e.castle); this.grain({ t, from: 750, to: 2100, q: 1.4, dur: 0.05, gain: 0.55 * q.k, rank: 3, pan: q.pan }); this.thunk(t + 0.04, 240, 0.08, 0.55 * q.k, { rank: 3, pan: q.pan, room: 0.2 }); this.snap(t + 0.04, 0.26 * q.k, { f: 3000, rank: 3, pan: q.pan }); break; }
      case 'snipe': if (this.free('snipe', 0.05)) { const q = at(e.x, e.y); this.grain({ t, type: 'lowpass', from: 6500, to: 420, q: 0.7, dur: 0.2, gain: 0.55 * q.k, attack: 0.001, rank: 3, bus: 'big', pan: q.pan, room: 0.4 }); this.tone({ t, type: 'triangle', from: 880, to: 120, dur: 0.07, gain: 0.26 * q.k, rank: 3, bus: 'big', pan: q.pan }); this.tone({ t, from: 165, to: 40, dur: 0.3, gain: 0.6 * q.k, rank: 3, bus: 'big' }); this.duck(0.45, 0.25); } break;
      case 'crack': { const q = at(e.x, e.y); if (this.free('crack', 0.035)) { this.thunk(t, 205, 0.07, 0.26 * q.k, { pan: q.pan }); this.snap(t, 0.17 * q.k, { f: 2000, pan: q.pan }); } break; }
      case 'break': { const q = at(e.x, e.y); if (!this.free('break', 0.03)) break; const f = 92 * (1 + e.ring * 0.13); this.thunk(t, f, 0.2, 0.5 * q.k, { rank: 2, pan: q.pan, room: 0.25 }); this.tear(t, 0.24, 0.32 * q.k, 2100, 520, { pan: q.pan }); this.thunk(t + 0.07 + Math.random() * 0.05, f * 1.6, 0.07, 0.16 * q.k, { rank: 0, pan: q.pan }); this.thunk(t + 0.17 + Math.random() * 0.08, f * 1.9, 0.06, 0.1 * q.k, { rank: 0, pan: q.pan }); break; }
      case 'regrow': { const q = at(e.x, e.y); if (this.free('regrow', 0.05)) this.grain({ t, stuff: 'crackle', from: 600, to: 2000, rate: 0.8, rateTo: 1.6, dur: 0.2, gain: 0.32 * q.k, attack: 0.08, pan: q.pan, rank: 0 }); break; }
      case 'reverse-soon': { const q = castle(e.castle); for (let i = 0; i < 4; i++) this.thunk(t + i * 0.2 - i * i * 0.012, 120 + i * 18, 0.07, (0.16 + i * 0.05) * q.k, { rank: 2, pan: q.pan }); this.grain({ t, stuff: 'crackle', from: 500, to: 1300, rate: 0.4, rateTo: 1.1, dur: 0.85, gain: 0.35 * q.k, attack: 0.4, pan: q.pan }); break; } // a ratchet, closing up
      case 'reverse': { const q = castle(e.castle); this.thunk(t, 66, 0.28, 0.55 * q.k, { rank: 2, pan: q.pan, room: 0.35 }); this.pluck(t, 65, 0.4, 0.3 * q.k, { bend: 1.4, pan: q.pan }); break; }
      case 'eye-hit': {
        const q = at(e.x, e.y); const k = clamp(0.8 + e.damage * 0.14, 0.9, 1.3); this.duck(0.35, 0.3); this.thunk(t, 62, 0.34, 0.75 * k * q.k, { rank: 3, bus: 'big', room: 0.35 }); this.tone({ t, from: 250, to: 78, dur: 0.24, gain: 0.32 * q.k, type: 'triangle', soft: 1200, rank: 3, bus: 'big' }); this.tear(t, 0.26, 0.4 * q.k, 1500, 420, { rank: 2, bus: 'big', pan: q.pan }); this.snap(t, 0.32 * q.k, { f: 2300, rank: 2, bus: 'big' });
        if (e.counter) { this.thunk(t + 0.09, 48, 0.5, 0.7, { rank: 3, bus: 'big', room: 0.5 }); this.tone({ t: t + 0.03, from: 196, to: 392, dur: 0.42, gain: 0.17, attack: 0.02, rank: 3, bus: 'big', room: 0.5 }); this.tone({ t: t + 0.03, from: 294, to: 588, dur: 0.4, gain: 0.1, attack: 0.02, rank: 3, bus: 'big', room: 0.5 }); } break;
      }
      case 'phase': this.duck(0.25, 0.9); this.tone({ t, type: 'sawtooth', from: 98, to: 41, dur: 1, gain: 0.4, attack: 0.03, soft: 420, rank: 3, bus: 'big', room: 0.5 }); this.tear(t, 0.7, 0.42, 700, 1900, { rank: 3, bus: 'big', room: 0.3 }); this.thunk(t, 50, 0.5, 0.65, { rank: 3, bus: 'big' }); break;
      case 'shut': this.closing(t, e.castle === 'great'); break;
      case 'blast': { const q = at(e.x, e.y); this.duck(0.4, 0.35); this.thunk(t, 50, 0.45, 0.8 * q.k, { rank: 3, bus: 'big', room: 0.4 }); this.grain({ t, type: 'lowpass', from: 2400, to: 160, q: 0.5, dur: 0.42, gain: 0.5 * q.k, rank: 2, bus: 'big', pan: q.pan }); this.tear(t + 0.03, 0.4, 0.25 * q.k, 1600, 400, { pan: q.pan }); break; }
      case 'ricochet': { const q = at(e.x, e.y); if (w.castles.some((c) => Math.hypot(e.x - c.x, e.y - c.y) < c.eye.r + 16 && guarded(c))) { if (this.free('lid', 0.06)) { this.thunk(t, 98, 0.09, 0.5 * q.k, { rank: 2, pan: q.pan }); this.thunk(t + 0.085, 74, 0.12, 0.42 * q.k, { rank: 2, pan: q.pan }); } break; } // no: two flat knocks, going down
        if (this.free('ric', 0.03)) { const f = vary(420, 0.2); this.tone({ t, type: 'triangle', from: f * 1.5, to: f, dur: 0.05, gain: 0.12 * q.k, pan: q.pan, rank: 0 }); this.snap(t, 0.4 * q.k, { f: 2700, pan: q.pan, rank: 0 }); } break; }
      case 'clear-shots': this.grain({ t, from: 260, to: 1700, q: 0.7, dur: 0.34, gain: 0.42, attack: 0.02, rank: 2 }); this.thunk(t, 70, 0.25, 0.5, { rank: 2 }); break;
      case 'drone-out': { const q = at(e.x, e.y); const f = e.kind === 'blob' ? 74 : e.kind === 'kite' ? 210 : 260; this.grain({ t, stuff: 'crackle', from: 900, to: 2200, rate: 1, rateTo: 1.9, dur: 0.18, gain: 0.35 * q.k, pan: q.pan }); this.tone({ t: t + 0.05, type: 'triangle', from: f, to: f * 1.3, dur: 0.16, gain: 0.16 * q.k, soft: 900, pan: q.pan }); break; }
      case 'drone-hit': { const q = at(e.x, e.y); this.thunk(t, 132, 0.12, 0.36 * q.k, { pan: q.pan }); this.snap(t, 0.17 * q.k, { f: 1800, pan: q.pan }); break; }
      case 'drone-die': { const q = at(e.x, e.y); const f = e.kind === 'blob' ? 64 : e.kind === 'kite' ? 104 : 128; this.thunk(t, f, 0.2, 0.46 * q.k, { rank: 2, pan: q.pan, room: 0.2 }); this.tear(t, 0.26, 0.34 * q.k, 2300, 480, { pan: q.pan }); break; }
      case 'scrap': this.grain({ t, stuff: 'crackle', from: 800, to: 2800, rate: 0.7, rateTo: 1.5, dur: 0.6, gain: 0.5, attack: 0.05, rank: 2, room: 0.4 }); for (let i = 0; i < 3; i++) this.thunk(t + 0.08 + i * 0.13, 150 + i * 26, 0.1, 0.18, { rank: 2, room: 0.3 }); this.tone({ t: t + 0.4, from: 294, dur: 0.9, gain: 0.09, attack: 0.12, room: 0.7 }); break;
      case 'unfold': this.tear(t, 2.2, 0.32, 260, 1500, { rank: 3, bus: 'big', attack: 0.7, room: 0.6 }); this.tone({ t, from: 44, to: 58, dur: 2.6, gain: 0.4, attack: 0.8, rank: 3, bus: 'big' }); for (let i = 0; i < 5; i++) this.thunk(t + 0.35 + i * 0.36, 74 - i * 5, 0.3, 0.32, { rank: 2, bus: 'big', pan: (i % 2 ? 1 : -1) * 0.4, room: 0.5 }); break;
      case 'enter': this.gustTo = 1; this.gustIn = 2.5; this.grain({ t, from: 240, to: 700, q: 0.6, dur: 1.4, gain: 0.16, attack: 0.5, room: 0.4 }); break;
      case 'say': if (this.free('say', 0.25)) this.snap(t, 0.2, { f: 1500, rank: 0 }); break;
      case 'ending': this.calm = 1; this.tone({ t, from: 36, to: 55, dur: 5, gain: 0.35, attack: 1.8, rank: 3, bus: 'big', room: 0.6 }); this.tear(t, 3.6, 0.2, 300, 1500, { rank: 3, bus: 'big', attack: 1.4, room: 0.6 }); break;
      default: break;
    }
  }
  /** Each power leaves the hand in its own way. */
  private hurl(p: Power, hot: boolean, t: number): void {
    const g = hot ? 1.3 : 1; if (hot) this.thunk(t, 66, 0.18, 0.34, { rank: 2 });
    if (p === 'slug') { this.thunk(t, 122, 0.13, 0.4 * g, { rank: 2 }); this.grain({ t, from: 900, to: 2000, q: 0.8, dur: 0.12, gain: 0.24 * g }); }
    else if (p === 'split') for (let i = 0; i < 3; i++) { this.snap(t + i * 0.03, 0.42 * g, { f: 2100 + i * 420, pan: (i - 1) * 0.3 }); if (!i) this.tone({ t, type: 'triangle', from: 390, to: 260, dur: 0.09, gain: 0.26 * g }); }
    else if (p === 'drill') { this.grain({ t, stuff: 'crackle', from: 600, to: 2600, q: 1.1, rate: 0.7, rateTo: 3, dur: 0.34, gain: 2.1 * g, rank: 2 }); this.tone({ t, type: 'sawtooth', from: 85, to: 230, dur: 0.28, gain: 0.3 * g, soft: 900 }); }
    else if (p === 'bomb') { this.thunk(t, 58, 0.26, 0.55 * g, { rank: 2, room: 0.2 }); this.grain({ t, from: 300, to: 760, q: 0.7, dur: 0.32, gain: 0.26 * g, attack: 0.03 }); }
    else { this.grain({ t, from: 1200, to: 480, q: 0.6, dur: 0.3, gain: 0.2 * g, attack: 0.04, room: 0.4 }); this.tone({ t, from: 262, to: 330, dur: 0.34, gain: 0.14 * g, attack: 0.05, room: 0.5 }); }
  }
  /** An Eye closing. A held breath, the tear, the floor dropping away, the wave going over, and then air. */
  private closing(t: number, great: boolean): void {
    const k = great ? 1.45 : 1; const g = great ? 1.12 : 1; const o = { rank: 3, bus: 'big' as Bus }; this.hush = 1.7 * k; this.calm = 1; this.danger = 0; this.duck(0.04, 2.6 * k); const a = t + (great ? 0.18 : 0.12);
    this.snap(t, 0.5, { ...o, f: 2600 }); this.thunk(t, 84, 0.14, 0.6, o); // the blow, then nothing for as long as the picture holds
    this.thunk(a, 40, 0.8, 0.8 * g, { ...o, room: 0.5 }); this.tone({ ...o, t: a, from: 104, to: 25, dur: 2 * k, gain: 0.62 * g, attack: 0.02 }); this.tear(a, 1.3 * k, 0.55, 2700, 260, { ...o, room: 0.4 }); this.grain({ ...o, t: a, type: 'lowpass', from: 3400, to: 110, q: 0.5, dur: 1.1 * k, gain: 0.42, room: 0.4 });
    [0.2, 0.42, 0.6, 0.82, 1.05, 1.28].forEach((d, i) => { const f = 86 - i * 6; this.thunk(a + d * k, f, 0.3, 0.42 * (1 - i * 0.07), { ...o, rank: 2, pan: (i % 2 ? 1 : -1) * 0.45, room: 0.4 }); this.tear(a + d * k, 0.22, 0.2, 1900 - i * 170, 420, { ...o, rank: 2, pan: (i % 2 ? 1 : -1) * 0.45 }); });
    const v = a + 1.5 * k; this.thunk(v, 36, 0.9, 0.7 * g, { ...o, room: 0.5 }); this.grain({ ...o, t: v, from: 180, to: 1500, q: 0.45, dur: 1.5 * k, gain: 0.5, attack: 0.28, room: 0.4 }); this.grain({ ...o, t: v, stuff: 'crackle', from: 700, to: 2400, q: 0.5, rate: 0.9, rateTo: 1.7, dur: 1.5 * k, gain: 0.7, attack: 0.35 });
    this.grain({ ...o, rank: 2, t: v + 1 * k, stuff: 'crackle', from: 2000, to: 1100, q: 0.6, rate: 0.5, rateTo: 0.25, dur: 3.2, gain: 0.3, attack: 0.6, room: 0.5 }); // scraps coming down
  }
}
