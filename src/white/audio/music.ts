// Music that plays along: glass and wood in G, the key of the hit chimes, so that every hit you land fits the tune. It is
// sparse while you wander, picks up a bass and a beat as thieves close in, and drives through the fight in the minor.
// Notes are chosen by plain functions here and only then given to the browser, so tests can read the score.
import { TAU, clamp, seededRandom } from '../../math/index.ts';
import type { World } from '../model/index.ts';

export type Tone = 'marimba' | 'glass' | 'bass' | 'kick' | 'shaker' | 'clack';
export interface Note {
  tone: Tone;
  /** Sixteenths from the start of the bar. */
  step: number;
  /** Semitones above the G below middle C. */
  pitch: number;
  level: number;
}
export type Mode = 'wander' | 'fight';

const G = 196;
/** Roots and the notes that go with them: always from the five of the chimes, or a passing neighbour. */
const CHORDS: Record<Mode, readonly (readonly number[])[]> = {
  // G, Em, C with its ninth, D without its third.
  wander: [
    [0, 4, 7, 12, 16],
    [-3, 4, 7, 9, 16],
    [-7, 4, 9, 14, 16],
    [-5, 2, 7, 14, 19],
  ],
  // Em, C, Em, D: darker, and it keeps leaning forward.
  fight: [
    [-3, 4, 9, 16, 21],
    [-7, 4, 9, 14, 21],
    [-3, 7, 9, 16, 19],
    [-5, 2, 7, 14, 19],
  ],
};
/** Which step of the bar plays which note of the chord: a phrase of four bars that answers itself. -1 rests. */
const PHRASE: readonly (readonly number[])[] = [
  [1, -1, -1, 2, -1, -1, 3, -1, -1, -1, 2, -1, 4, -1, -1, -1],
  [1, -1, -1, 2, -1, -1, 3, -1, 2, -1, -1, -1, -1, -1, 1, -1],
  [2, -1, -1, 3, -1, -1, 4, -1, -1, -1, 3, -1, 2, -1, 3, -1],
  [4, -1, -1, 3, -1, -1, 2, -1, 1, -1, -1, -1, -1, -1, -1, -1],
];
/** The restless figure under a fight. */
const DRIVE = [0, 1, 2, 1, 3, 1, 2, 1, 0, 1, 2, 1, 4, 2, 3, 1];

/** One bar of the score. `energy` 0..1 lets the players in one after the other. */
export function barOf(bar: number, energy: number, mode: Mode): Note[] {
  const notes: Note[] = [];
  const chord = CHORDS[mode][bar % 4]!;
  const random = seededRandom(900 + (bar % 16));
  const add = (tone: Tone, step: number, pitch: number, level: number): void => {
    notes.push({ tone, step, pitch, level });
  };
  PHRASE[bar % 4]!.forEach((which, step) => {
    if (which < 0) return;
    // Every other time round it leaves something out, so that it never wears.
    if (bar % 8 > 3 && energy < 0.5 && random() < 0.3) return;
    add('marimba', step, chord[which]! + 12, 0.75 + 0.25 * random());
  });
  if (bar % 4 === 0) add('glass', 0, chord[2]! + 12, 0.5);
  if (bar % 4 === 2) add('glass', 8, chord[4]! + 12, 0.4);
  if (energy > 0.22) {
    add('bass', 0, chord[0]!, 1);
    add('bass', energy > 0.5 ? 6 : 10, chord[0]!, 0.7);
    if (energy > 0.5) add('bass', 12, chord[0]! + (bar % 2 ? 7 : 12), 0.75);
  }
  if (energy > 0.4) {
    for (let step = 2; step < 16; step += 4) add('shaker', step, 0, 0.8);
    add('kick', 0, 0, 1);
    add('kick', 8, 0, 0.85);
  }
  if (energy > 0.6) {
    for (let step = 0; step < 16; step++) if (step % 4 !== 2) add('shaker', step, 0, step % 2 ? 0.28 : 0.45);
    for (const step of [4, 12]) add('clack', step, 0, 0.9);
    add('kick', bar % 2 ? 11 : 6, 0, 0.6);
  }
  if (energy > 0.74)
    DRIVE.forEach((which, step) =>
      add('marimba', step, chord[which]! + (which ? 0 : 12), step % 4 ? 0.3 : 0.5),
    );
  if (energy > 0.92) for (const step of [4, 12, 14]) add('kick', step, 0, 0.7);
  // A roll into the next phrase.
  if (energy > 0.6 && bar % 8 === 7)
    for (const step of [13, 14, 15]) add('clack', step, 0, 0.4 + (step - 13) * 0.2);
  return notes;
}

/** How much is going on, 0 to 1, and in which mood. Below 0 the players hold their breath. */
export function energyOf({ phase, top, boss, foes, thrown, chain, paint }: World): {
  energy: number;
  mode: Mode;
} {
  if (phase === 'title') return { energy: -1, mode: 'wander' };
  if (phase === 'won') return { energy: 0.3, mode: 'wander' };
  if (boss.mood === 'freed') return { energy: boss.since < 3 ? -1 : 0.45, mode: 'wander' };
  if (top.down >= 0) return { energy: -1, mode: 'wander' };
  if (boss.mood === 'drinking') return { energy: -1, mode: 'fight' };
  if (boss.mood !== 'asleep' && Math.hypot(top.x - boss.x, top.y - boss.y) < 1250) {
    if (boss.mood === 'warning' && boss.act === 'blast') return { energy: 0.5, mode: 'fight' };
    return { energy: 0.76 + 0.09 * boss.wounds + 0.05 * Math.min(1, chain / 12), mode: 'fight' };
  }
  let near = 0;
  for (const foe of foes) {
    const away = Math.hypot(foe.x - top.x, foe.y - top.y);
    if (away < 900) near += (1 - away / 900) * (foe.mood === 'idle' ? 0.6 : 1);
  }
  const energy = 0.12 + 0.16 * paint.share + 0.4 * Math.min(1, near / 1.3) + 0.16 * Math.min(1, chain / 10);
  return { energy: thrown >= 0 ? Math.max(0.45, energy) : energy, mode: 'wander' };
}

/** Beats a minute. */
export const paceOf = (energy: number, mode: Mode): number =>
  mode === 'fight' ? 126 + 18 * clamp((energy - 0.76) / 0.24, 0, 1) : 100 + 10 * clamp(energy, 0, 1);

const LONG: Record<Tone, number> = {
  marimba: 0.7,
  glass: 2.4,
  bass: 0.6,
  kick: 0.26,
  shaker: 0.07,
  clack: 0.12,
};
const LOUD: Record<Tone, number> = {
  marimba: 0.3,
  glass: 0.16,
  bass: 0.42,
  kick: 0.62,
  shaker: 0.1,
  clack: 0.22,
};

/** One struck note at the pitch of the G; other notes play it faster or slower. */
export function renderTone(tone: Tone, rate: number): Float32Array {
  const out = new Float32Array(Math.ceil(LONG[tone] * rate));
  const random = seededRandom(31);
  let [phase, last] = [0, 0];
  for (let i = 0; i < out.length; i++) {
    const t = i / rate;
    const hz = G * t * TAU;
    const noise = random() * 2 - 1;
    let s = 0;
    if (tone === 'marimba')
      s =
        Math.sin(hz) * Math.exp(-t * 7) +
        0.32 * Math.sin(hz * 3.93) * Math.exp(-t * 24) +
        0.1 * Math.sin(hz * 9.2) * Math.exp(-t * 60);
    else if (tone === 'glass')
      s =
        (Math.sin(hz) + 0.5 * Math.sin(hz * 2.003) + 0.2 * Math.sin(hz * 5.4) * Math.exp(-t * 5)) *
        Math.exp(-t * 1.7) *
        0.6;
    else if (tone === 'bass')
      // An octave below, round, with a little wood in it so that small speakers have something to say.
      s =
        (Math.sin(hz / 2) + 0.45 * Math.sin(hz) * Math.exp(-t * 9) + 0.18 * Math.sin(hz * 1.5)) *
        Math.exp(-t * 5.5) *
        0.75;
    else if (tone === 'kick') {
      phase += (TAU * (52 + 110 * Math.exp(-t * 34))) / rate;
      s = Math.sin(phase) * Math.exp(-t * 15);
    } else {
      // Bright noise: what is left once the slow part is taken out.
      last += (noise - last) * 0.45;
      s = (noise - last) * Math.exp(-t * (tone === 'shaker' ? 70 : 42)) * 0.8;
      if (tone === 'clack') s += Math.sin(TAU * 1180 * t) * Math.exp(-t * 55) * 0.6;
    }
    const [rise, end] = [
      Math.min(1, t / (tone === 'glass' ? 0.02 : 0.002)),
      (out.length - 1 - i) / (0.012 * rate),
    ];
    out[i] = Math.tanh(s * rise * Math.min(1, end));
  }
  return out;
}

const SPEED = (pitch: number): number => 2 ** (pitch / 12);
/** Seconds of notes handed over in advance, so that a slow frame never drops one. */
const AHEAD = 0.16;

export class Music {
  private readonly out: GainNode;
  private readonly tones = new Map<Tone, AudioBuffer>();
  private readonly waiting: Tone[] = ['marimba', 'glass', 'bass', 'kick', 'shaker', 'clack'];
  private nextAt = -1;
  private step = 0;
  private bar = 0;
  private energy = 0;
  private mode: Mode = 'wander';
  private notes: Note[] = [];
  private readonly context: BaseAudioContext;

  /** 0 to 1, as you set it. */
  loud = 1;

  constructor(context: BaseAudioContext, to: AudioNode) {
    this.context = context;
    this.out = context.createGain();
    this.out.gain.value = 0;
    this.out.connect(to);
  }

  update(world: World): void {
    const { context } = this;
    const now = context.currentTime;
    // One instrument is made each frame, so that nothing stalls.
    const tone = this.waiting.shift();
    if (tone) {
      const rate = Math.min(22050, context.sampleRate);
      const data = renderTone(tone, rate);
      const buffer = context.createBuffer(1, data.length, rate);
      buffer.getChannelData(0).set(data);
      this.tones.set(tone, buffer);
      return;
    }
    const wanted = energyOf(world);
    const isHushed = wanted.energy < 0;
    this.out.gain.setTargetAtTime(isHushed ? 0 : 0.62 * this.loud, now, isHushed ? 0.12 : 0.05);
    if (isHushed) {
      // The next entry is a fresh start on the first beat.
      this.nextAt = -1;
      return;
    }
    if (this.nextAt < now - 0.3) {
      [this.nextAt, this.step, this.bar] = [now + AHEAD + 0.1, 0, 0];
      [this.energy, this.mode] = [wanted.energy, wanted.mode];
    }
    while (this.nextAt < now + AHEAD) {
      if (this.step === 0) {
        // Up at once, down by degrees, and only ever at the bar.
        this.energy =
          wanted.energy > this.energy ? wanted.energy : this.energy + (wanted.energy - this.energy) * 0.4;
        this.mode = wanted.mode;
        this.notes = barOf(this.bar, this.energy, this.mode);
      }
      for (const note of this.notes) if (note.step === this.step) this.play(note, Math.max(now, this.nextAt));
      this.nextAt += 15 / paceOf(this.energy, this.mode);
      this.step = (this.step + 1) % 16;
      if (this.step === 0) this.bar++;
    }
  }

  private play({ tone, pitch, level }: Note, at: number): void {
    const source = this.context.createBufferSource();
    source.buffer = this.tones.get(tone)!;
    source.playbackRate.value = SPEED(pitch);
    const gain = this.context.createGain();
    gain.gain.value = level * LOUD[tone];
    source.connect(gain).connect(this.out);
    source.start(at);
  }
}

/** Plays a stretch of the score into an array: for listening to it, and for tests. */
export function renderScore(
  parts: readonly { bars: number; energy: number; mode: Mode }[],
  rate: number,
): Float32Array {
  const tones = new Map<Tone, Float32Array>();
  const long = parts.reduce((sum, { bars, energy, mode }) => sum + (bars * 240) / paceOf(energy, mode), 0);
  const out = new Float32Array(Math.ceil((long + 2.5) * rate));
  let [at, bar] = [0, 0];
  for (const { bars, energy, mode } of parts)
    for (let i = 0; i < bars; i++, bar++) {
      const step = 15 / paceOf(energy, mode);
      for (const note of barOf(bar, energy, mode)) {
        if (!tones.has(note.tone)) tones.set(note.tone, renderTone(note.tone, rate));
        const data = tones.get(note.tone)!;
        const from = Math.round((at + note.step * step) * rate);
        const speed = SPEED(note.pitch);
        for (let k = 0; k * speed < data.length - 1 && from + k < out.length; k++) {
          const place = k * speed;
          const low = Math.floor(place);
          const value = data[low]! + (data[low + 1]! - data[low]!) * (place - low);
          out[from + k]! += value * note.level * LOUD[note.tone];
        }
      }
      at += step * 16;
    }
  return out;
}
