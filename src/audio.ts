// Everything heard. No samples: a music box, a night, and the space between.
import { HEART, HIGH, LOW, MID } from './score.ts';
import type { Voice } from './score.ts';
import type { GameEvent } from './sim.ts';

const hz = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12);

export class Sound {
  muted = false;
  private ctx: AudioContext | undefined;
  private master!: GainNode;
  private music!: GainNode;      // the castle; muffled by open wings and by pain
  private muffle!: BiquadFilterNode;
  private hands!: GainNode;      // the moth's own sounds, never muffled
  private night!: GainNode;      // wind and crickets, heard as the castle quietens
  private noise!: AudioBuffer;
  private offset: number | undefined;
  private kept: GainNode | undefined; // the morning's replay, on its own tap
  private nextChirp = 0;
  private quiet = 0;
  private root = 62; // the key everything the moth does is answered in

  unlock(): void {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume(); return; }
    if (!('AudioContext' in window)) return;
    const c = this.ctx = new AudioContext({ latencyHint: 'interactive' });
    this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 0.8;
    const limiter = c.createDynamicsCompressor(); limiter.threshold.value = -14; limiter.ratio.value = 5; limiter.attack.value = 0.004; limiter.release.value = 0.2;
    this.master.connect(limiter).connect(c.destination);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noise.getChannelData(0); let brown = 0;
    for (let i = 0; i < d.length; i++) { brown = brown * 0.97 + (Math.random() * 2 - 1) * 0.12; d[i] = brown; }
    const room = c.createConvolver(); const ir = c.createBuffer(2, c.sampleRate * 2.8, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const x = ir.getChannelData(ch); for (let i = 0; i < x.length; i++) x[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / x.length, 3.2); }
    room.buffer = ir; const wet = c.createGain(); wet.gain.value = 0.2; room.connect(wet).connect(this.master);
    this.muffle = c.createBiquadFilter(); this.muffle.type = 'lowpass'; this.muffle.frequency.value = 9000; this.muffle.Q.value = 0.4;
    this.music = c.createGain(); this.music.gain.value = 0.9; this.music.connect(this.muffle);
    this.muffle.connect(this.master); this.muffle.connect(room);
    this.hands = c.createGain(); this.hands.connect(this.master); this.hands.connect(room);
    this.night = c.createGain(); this.night.gain.value = 0; this.night.connect(this.master);
    const wind = c.createBufferSource(); wind.buffer = this.noise; wind.loop = true;
    const band = c.createBiquadFilter(); band.type = 'bandpass'; band.frequency.value = 420; band.Q.value = 0.5;
    const gust = c.createOscillator(); gust.frequency.value = 0.09; const depth = c.createGain(); depth.gain.value = 170; gust.connect(depth).connect(band.frequency); gust.start();
    wind.connect(band).connect(this.night); wind.start();
  }

  toggle(): boolean { this.muted = !this.muted; if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.8, this.ctx.currentTime, 0.03); return this.muted; }
  suspend(): void { void this.ctx?.suspend(); }
  resume(): void { this.offset = undefined; void this.ctx?.resume(); }
  get now(): number { return this.ctx?.currentTime ?? 0; }

  /** Per frame: keep the audio clock aligned with the game clock; mix the night in as the song thins. */
  frame(gameTime: number, quiet: number, wingsOpen: boolean, hurt: number, dawn: boolean, root: number): void {
    this.root = root + 12;
    const c = this.ctx; if (!c || c.state !== 'running') return;
    const o = c.currentTime - gameTime;
    this.offset = this.offset === undefined || Math.abs(o - this.offset) > 0.07 ? o : this.offset + (o - this.offset) * 0.04;
    this.quiet = quiet;
    this.night.gain.setTargetAtTime(0.02 + quiet * 0.3, c.currentTime, 0.8);
    this.muffle.frequency.setTargetAtTime(hurt > 0.4 ? 380 : wingsOpen ? 2100 : 9000, c.currentTime, 0.05);
    if (c.currentTime > this.nextChirp) {
      this.nextChirp = c.currentTime + 0.5 + Math.random() * (dawn ? 1.2 : 2.2);
      if (dawn) this.bird(); else if (quiet > 0.25) this.cricket();
    }
  }

  events(list: readonly GameEvent[]): void {
    const c = this.ctx; if (!c || c.state !== 'running') return;
    const t = c.currentTime;
    for (const e of list) switch (e.type) {
      case 'cue': this.pluck(e.voice, e.pitch, Math.max(t, e.at + (this.offset ?? t - e.at)), this.music, 1); break;
      case 'open': this.puff(t, 900, 0.10, 0.10); break;
      case 'fold': this.puff(t, 500, 0.08, 0.06); break;
      case 'catch':
        this.puff(t, 1500, 0.05, 0.12);
        this.pluck(HIGH, 74 + ((e.pitch - 74) % 12), t, this.hands, 0.55);
        // A run of clean catches climbs.
        if (e.clean) this.pluck(HIGH, this.root + 12 + [0, 4, 7, 12, 16, 19, 24][Math.min(6, e.streak - 1)]!, t + 0.045, this.hands, 0.6);
        break;
      case 'full': [0, 7, 12].forEach((n, i) => this.pluck(MID, this.root + n, t + 0.05 + i * 0.05, this.hands, 0.45)); break;
      case 'throw': this.puff(t, 700, 0.18, 0.2 + e.power * 0.03); this.swoop(t, 260 + e.power * 40, 90, 0.22, 0.1); break;
      case 'mend': e.notes.forEach((n, i) => this.pluck(MID, this.root + [12, 7, 0][i]!, t + i * 0.09, this.hands, 0.5 + (n.clean ? 0.1 : 0))); this.puff(t + 0.05, 420, 0.3, 0.25); this.pluck(HIGH, this.root + 24, t + 0.32, this.hands, 0.6); break;
      case 'dart': this.puff(t, 1300, 0.14, 0.22); break;
      case 'answer':
        this.knock(t, 150 + e.wall * 40, 0.34); this.puff(t + 0.16, 260, 0.12, 0.3); // tips, then lands
        if (e.rang) [0, 7, 12, 19].forEach((n, i) => this.pluck(HIGH, this.root + n, t + 0.06 + i * 0.055, this.hands, 0.4));
        if (e.pitch >= 0) { this.pluck(e.wall as Voice, e.pitch, t, this.hands, 0.7); this.pluck(e.wall as Voice, e.pitch - 5, t + 0.11, this.hands, 0.35); }
        break;
      case 'blink': this.knock(t, 90, 0.5); break;
      case 'heart': [0, 7, 12, 16].forEach((n, i) => this.pluck(MID, this.root + n, t + i * 0.07, this.hands, 0.7)); this.knock(t, 80, 0.5); break;
      case 'coda': for (let i = 0; i < 14; i++) { this.knock(t + 0.12 + i * 0.075, 210 - i * 9, 0.2); this.puff(t + 0.2 + i * 0.075, 240, 0.1, 0.12); } break;
      case 'bat-aim': for (let i = 0; i < 7; i++) this.swoop(t + i * (0.2 - i * 0.012), 5200, 2600, 0.035, 0.05); break;
      case 'bat-swoop': this.puff(t, 480, 0.42, 0.5); break;
      case 'bat-lost': this.swoop(t, 900, 1500, 0.12, 0.06); this.pluck(MID, this.root + 7, t + 0.1, this.hands, 0.5); break;
      case 'reverse-soon': for (let i = 0; i < 4; i++) this.swoop(t + i * 0.13, 130 + i * 22, 170 + i * 22, 0.11, 0.07); break;
      case 'brush': this.knock(t, 80, 0.4); break;
      case 'hit': this.knock(t, 60, 0.7); [0, 1, 6].forEach((n) => this.pluck(MID, 50 + n, t, this.hands, 0.5)); break;
      case 'wake': [0, 1, 3, 6].forEach((n, i) => this.pluck(LOW, 45 - n, t + 0.1 + i * 0.16, this.hands, 0.9)); break;
      case 'hush': case 'dawn': this.puff(t, 330, 2.6, 0.5); this.pad([-12, -5, 0, 4].map((n) => this.root + n), t + 0.35, 5); break;
      default: break;
    }
  }

  /** One note of the song you kept, on the audio clock. */
  replay(pitch: number, voice: Voice, clean: boolean, at: number): void {
    if (!this.ctx) return;
    if (!this.kept) { this.kept = this.ctx.createGain(); this.kept.connect(this.hands); }
    this.pluck(voice === HEART ? MID : voice, voice === HEART ? pitch + (pitch < 58 ? 12 : 0) : pitch, at, this.kept, clean ? 0.95 : 0.65);
  }
  stopReplay(): void { if (!this.ctx || !this.kept) return; const k = this.kept; this.kept = undefined; k.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08); setTimeout(() => k.disconnect(), 800); }

  private env(at: number, peak: number, attack: number, decay: number, out: AudioNode): GainNode {
    const g = this.ctx!.createGain(); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(peak, at + attack); g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay); g.connect(out); return g;
  }
  private tone(f: number, type: OscillatorType, at: number, length: number, to: AudioNode, gain = 1): OscillatorNode {
    const o = this.ctx!.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, at);
    let end: AudioNode = o; if (gain !== 1) { const g = this.ctx!.createGain(); g.gain.value = gain; o.connect(g); end = g; }
    end.connect(to); o.start(at); o.stop(at + length + 0.05); return o;
  }

  private pluck(voice: Voice, midi: number, at: number, out: AudioNode, level: number): void {
    const f = hz(midi);
    if (voice === HIGH) { // a music-box comb: near-harmonic partials, long ring
      const g = this.env(at, 0.17 * level, 0.002, 1.5, out); this.tone(f, 'sine', at, 1.5, g); this.tone(f * 3.01, 'sine', at, 0.5, this.env(at, 0.045 * level, 0.001, 0.4, out)); this.tone(f * 5.4, 'sine', at, 0.15, this.env(at, 0.03 * level, 0.001, 0.09, out));
    } else if (voice === MID) { // a thumb piano
      const g = this.env(at, 0.2 * level, 0.003, 0.8, out); this.tone(f, 'sine', at, 0.8, g); this.tone(f * 2, 'triangle', at, 0.3, this.env(at, 0.05 * level, 0.002, 0.22, out)); this.tone(f * 6.3, 'sine', at, 0.06, this.env(at, 0.03 * level, 0.001, 0.05, out));
    } else if (voice === LOW) { // a felted bass string
      const g = this.env(at, 0.34 * level, 0.006, 1.2, out); this.tone(f, 'sine', at, 1.2, g); this.tone(f * 2, 'triangle', at, 0.7, this.env(at, 0.09 * level, 0.004, 0.5, out));
    } else { // the heart: two soft thumps, and a pitch once it sings alone
      this.knock(at, 62, 0.55); this.knock(at + 0.14, 54, 0.35);
      if (midi > 58) this.pluck(MID, midi, at, out, level);
    }
  }
  private knock(at: number, f: number, level: number): void {
    const o = this.tone(f * 1.7, 'sine', at, 0.2, this.env(at, level, 0.002, 0.18, this.hands)); o.frequency.exponentialRampToValueAtTime(f, at + 0.06);
  }
  private swoop(at: number, from: number, to: number, length: number, level: number): void { const o = this.tone(from, 'triangle', at, length, this.env(at, level, 0.008, length, this.hands)); o.frequency.exponentialRampToValueAtTime(to, at + length); }
  private puff(at: number, f: number, length: number, level: number): void {
    const c = this.ctx!; const s = c.createBufferSource(); s.buffer = this.noise; const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = 0.8;
    s.connect(b).connect(this.env(at, level * 3, 0.015, length, this.hands)); s.start(at, Math.random()); s.stop(at + length + 0.1);
  }
  private pad(notes: number[], at: number, length: number): void {
    for (const n of notes) { const g = this.ctx!.createGain(); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.055, at + 1); g.gain.linearRampToValueAtTime(0, at + length); g.connect(this.hands); this.tone(hz(n), 'sine', at, length, g); this.tone(hz(n) * 1.003, 'triangle', at, length, g, 0.25); }
  }
  private cricket(): void {
    const t = this.ctx!.currentTime; const f = 3900 + Math.random() * 700; const n = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) this.tone(f, 'sine', t + i * 0.055, 0.04, this.env(t + i * 0.055, 0.012 * this.quiet, 0.008, 0.03, this.master));
  }
  private bird(): void {
    const t = this.ctx!.currentTime; const f = 2300 + Math.random() * 1200;
    for (let i = 0; i < 3; i++) { const at = t + i * 0.12; const o = this.tone(f, 'sine', at, 0.09, this.env(at, 0.022, 0.01, 0.08, this.master)); o.frequency.linearRampToValueAtTime(f * (1.15 + Math.random() * 0.2), at + 0.07); }
  }
}
