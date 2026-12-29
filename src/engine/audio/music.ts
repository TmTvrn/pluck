// Music that plays along, in G, the key of the hit chimes, so that every hit you land fits the tune. It is sparse while
// you wander, picks up a bass and a beat as thieves close in, and drives through the fight in the minor. Every land has a
// song of its own: see songs.ts.
// Notes are chosen by plain functions here and only then given to the browser, so tests can read the score.
import { TAU, clamp, seededRandom } from '../../math/index.ts';
import type { World } from '../model/index.ts';
import { PLACE } from '../model/index.ts';
import { duelOf } from '../sim/index.ts';
import type { Making } from './bakery.ts';
import { SLICE, finish } from './bakery.ts';
import type { Mode, Note, Song, Tone } from './songs.ts';
import { SONGS, WHITE_SONG } from './songs.ts';

export type { Mode, Note, Song, Tone } from './songs.ts';

const G = 196;

/** One bar of a song. `energy` 0..1 lets the players in one after the other. */
export function barOf(bar: number, energy: number, mode: Mode, song: Song = WHITE_SONG): Note[] {
  const notes: Note[] = [];
  const chord = song.chords[mode][bar % 4]!;
  const { steps, lead, pad, drive, beat } = song;
  const random = seededRandom(900 + (bar % 16));
  const add = (tone: Tone, step: number, pitch: number, level: number): void => {
    notes.push({ tone, step, pitch, level });
  };
  song.phrase[bar % 4]!.forEach((which, step) => {
    if (which < 0) return;
    // Every other time round it leaves something out, so that it never wears.
    if (bar % 8 > 3 && energy < 0.5 && random() < 0.3) return;
    add(lead, step, chord[which]! + 12, 0.75 + 0.25 * random());
  });
  if (bar % 4 === 0) add(pad, 0, chord[2]! + 12, 0.5);
  if (bar % 4 === 2) add(pad, steps / 2, chord[4]! + 12, 0.4);
  if (song.roll) song.roll.forEach((which, step) => which >= 0 && add('harp', step, chord[which]!, 0.42));
  if (energy > 0.22) {
    add('bass', 0, chord[0]!, 1);
    add('bass', energy > 0.5 ? beat.bass[0] : beat.bass[1], chord[0]!, 0.7);
    if (energy > 0.5) add('bass', beat.bass[2], chord[0]! + (bar % 2 ? 7 : 12), 0.75);
  }
  if (energy > 0.4) {
    for (const step of beat.shaker) add('shaker', step, 0, 0.8);
    beat.kick.forEach((step, i) => add('kick', step, 0, i ? 0.85 : 1));
  }
  if (energy > 0.6) {
    for (let step = 0; step < steps; step++)
      if (!beat.shaker.includes(step)) add('shaker', step, 0, step % 2 ? 0.28 : 0.45);
    for (const step of beat.clack) add('clack', step, 0, 0.9);
    add('kick', beat.push[bar % 2]!, 0, 0.6);
  }
  if (energy > 0.74)
    drive.forEach((which, step) =>
      add(song.driver, step, chord[which]! + (which ? 0 : 12), beat.strong.includes(step) ? 0.5 : 0.3),
    );
  if (energy > 0.92) for (const step of beat.more) add('kick', step, 0, 0.7);
  // A roll into the next phrase.
  if (energy > 0.6 && bar % 8 === 7)
    for (let i = 0; i < 3; i++) add('clack', steps - 3 + i, 0, 0.4 + i * 0.2);
  return notes;
}

/** How much is going on, 0 to 1, and in which mood. Below 0 the players hold their breath. */
export function energyOf(world: World): {
  energy: number;
  mode: Mode;
} {
  const { phase, top, boss, foes, thrown, chain, paint } = world;
  const duel = duelOf(world);
  if (phase === 'title') return { energy: -1, mode: 'wander' };
  if (phase === 'won') return { energy: 0.3, mode: 'wander' };
  if (boss.mood === 'freed') return { energy: boss.since < 3 ? -1 : 0.45, mode: 'wander' };
  if (top.down >= 0) return { energy: -1, mode: 'wander' };
  if (boss.mood === 'drinking') return { energy: -1, mode: 'fight' };
  if (duel && (duel.mood === 'bows' || duel.mood === 'fights'))
    return { energy: duel.mood === 'bows' ? 0.5 : 0.95 - 0.06 * duel.lives, mode: 'fight' };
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
export const paceOf = (energy: number, mode: Mode, { pace }: Song = WHITE_SONG): number =>
  mode === 'fight'
    ? pace.fight + 18 * clamp((energy - 0.76) / 0.24, 0, 1)
    : pace.wander + 10 * clamp(energy, 0, 1);

const LONG: Record<Tone, number> = {
  marimba: 0.7,
  glass: 2.4,
  bass: 0.6,
  kick: 0.26,
  shaker: 0.07,
  clack: 0.12,
  flute: 0.95,
  harp: 1.5,
  string: 1.3,
  bowed: 2.6,
};
const LOUD: Record<Tone, number> = {
  marimba: 0.3,
  glass: 0.16,
  bass: 0.42,
  kick: 0.62,
  shaker: 0.1,
  clack: 0.22,
  flute: 0.2,
  harp: 0.14,
  string: 0.25,
  bowed: 0.13,
};

/** Seconds until a note is at its loudest. Whatever is struck is there at once. */
const RISE: Partial<Record<Tone, number>> = { glass: 0.02, flute: 0.05, bowed: 0.22 };

/** One struck note at the pitch of the G; other notes play it faster or slower. */
export const renderTone = (tone: Tone, rate: number): Float32Array => finish(makeTone(tone, rate));
export const ALL_TONES = Object.keys(LONG) as Tone[];

export function* makeTone(tone: Tone, rate: number): Making {
  const out = new Float32Array(Math.ceil(LONG[tone] * rate));
  const random = seededRandom(31);
  let [phase, last] = [0, 0];
  // A plucked string is a handful of noise going round and round, softer every time.
  const isPlucked = tone === 'harp' || tone === 'string';
  const string = Float32Array.from({ length: Math.round(rate / G - 0.5) }, () => random() * 2 - 1);
  if (isPlucked)
    for (let round = 0; round < (tone === 'harp' ? 5 : 2); round++)
      string.forEach((x, i) => (string[i] = (x + string[(i + 1) % string.length]!) / 2));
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
    } else if (isPlucked) {
      const k = i % string.length;
      s = string[k]! * 1.5;
      string[k] = (string[k]! + string[(k + 1) % string.length]!) * (tone === 'harp' ? 0.4985 : 0.4965);
      if (tone === 'string') s += 0.3 * Math.sin(hz) * Math.exp(-t * 6);
    } else if (tone === 'flute') {
      // Air first, then the note, which begins to sway.
      last += (noise - last) * 0.2;
      const sway = 0.09 * Math.min(1, t * 2.5) * Math.sin(TAU * 5.2 * t);
      s =
        (0.7 * Math.sin(hz + sway) + 0.16 * Math.sin(2 * (hz + sway)) + 0.3 * last * Math.exp(-t * 9)) *
        Math.exp(-t * 2.6);
    } else if (tone === 'bowed') {
      const sway = 0.12 * Math.sin(TAU * 4.6 * t);
      for (let k = 1; k < 7; k++) s += Math.sin(k * (hz + sway) + k) / (k * k ** 0.7);
      s *= 0.5 * Math.exp(-t * 1.1);
    } else {
      // Bright noise: what is left once the slow part is taken out.
      last += (noise - last) * 0.45;
      s = (noise - last) * Math.exp(-t * (tone === 'shaker' ? 70 : 42)) * 0.8;
      if (tone === 'clack') s += Math.sin(TAU * 1180 * t) * Math.exp(-t * 55) * 0.6;
    }
    const [rise, end] = [
      Math.min(1, t / (RISE[tone] ?? 0.002)),
      (out.length - 1 - i) / ((tone === 'bowed' ? 0.4 : tone === 'flute' ? 0.12 : 0.012) * rate),
    ];
    out[i] = Math.tanh(s * rise * Math.min(1, end));
    if (i % SLICE === SLICE - 1) yield;
  }
  return out;
}

const SPEED = (pitch: number): number => 2 ** (pitch / 12);
/** Seconds of notes handed over in advance, so that a slow frame never drops one. */
const AHEAD = 0.16;

export class Music {
  private readonly out: GainNode;
  /** Its instruments, or nothing as long as one is still being made. */
  private readonly tones: () => Record<Tone, AudioBuffer> | undefined;
  private nextAt = -1;
  private step = 0;
  private bar = 0;
  private energy = 0;
  private mode: Mode = 'wander';
  private notes: Note[] = [];
  private song = WHITE_SONG;
  private readonly context: BaseAudioContext;

  /** 0 to 1, as you set it. */
  loud = 1;

  constructor(context: BaseAudioContext, to: AudioNode, tones: () => Record<Tone, AudioBuffer> | undefined) {
    this.context = context;
    this.tones = tones;
    this.out = context.createGain();
    this.out.gain.value = 0;
    this.out.connect(to);
  }

  update(world: World): void {
    const { context } = this;
    const now = context.currentTime;
    const tones = this.tones();
    if (!tones) return;
    const wanted = energyOf(world);
    // Turned off it plays no notes at all.
    const isHushed = wanted.energy < 0 || this.loud <= 0;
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
        this.song = SONGS[PLACE.id] ?? WHITE_SONG;
        // Up at once, down by degrees, and only ever at the bar.
        this.energy =
          wanted.energy > this.energy ? wanted.energy : this.energy + (wanted.energy - this.energy) * 0.4;
        this.mode = wanted.mode;
        this.notes = barOf(this.bar, this.energy, this.mode, this.song);
      }
      for (const note of this.notes)
        if (note.step === this.step) this.play(note, tones[note.tone], Math.max(now, this.nextAt));
      this.nextAt += 15 / paceOf(this.energy, this.mode, this.song);
      this.step = (this.step + 1) % this.song.steps;
      if (this.step === 0) this.bar++;
    }
  }

  private play({ tone, pitch, level }: Note, sound: AudioBuffer, at: number): void {
    const source = this.context.createBufferSource();
    source.buffer = sound;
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
  song: Song = WHITE_SONG,
): Float32Array {
  const tones = new Map<Tone, Float32Array>();
  const long = parts.reduce(
    (sum, { bars, energy, mode }) => sum + (bars * 15 * song.steps) / paceOf(energy, mode, song),
    0,
  );
  const out = new Float32Array(Math.ceil((long + 2.5) * rate));
  let [at, bar] = [0, 0];
  for (const { bars, energy, mode } of parts)
    for (let i = 0; i < bars; i++, bar++) {
      const step = 15 / paceOf(energy, mode, song);
      for (const note of barOf(bar, energy, mode, song)) {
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
      at += step * song.steps;
    }
  return out;
}
