// A word, said by something without a mouth for it.
// Breath and a slack string pass through three moving resonances, heard through an inch of rubber.
import { TAU } from '../../../math/index.ts';
import type { HoldKind } from '../../model/index.ts';
import type { Random } from './tape.ts';
import { normalize } from './tape.ts';

/** A sound of speech. */
interface Phone {
  /** Where the throat rings, in Hz. */
  throat: readonly [number, number, number];
  voice: number;
  breath: number;
  seconds: number;
}

const PHONES: Record<string, Phone> = {
  a: { throat: [700, 1120, 2350], voice: 1, breath: 0.12, seconds: 0.26 },
  e: { throat: [500, 1750, 2400], voice: 1, breath: 0.12, seconds: 0.22 },
  i: { throat: [290, 2150, 2800], voice: 0.9, breath: 0.12, seconds: 0.26 },
  o: { throat: [520, 860, 2300], voice: 1, breath: 0.12, seconds: 0.28 },
  u: { throat: [310, 820, 2200], voice: 0.9, breath: 0.12, seconds: 0.24 },
  U: { throat: [620, 1180, 2350], voice: 1, breath: 0.16, seconds: 0.22 },
  m: { throat: [240, 900, 2000], voice: 0.6, breath: 0.02, seconds: 0.2 },
  n: { throat: [250, 1250, 2100], voice: 0.5, breath: 0.02, seconds: 0.2 },
  l: { throat: [340, 1100, 2400], voice: 0.7, breath: 0.04, seconds: 0.12 },
  r: { throat: [380, 1180, 1500], voice: 0.7, breath: 0.05, seconds: 0.16 },
  s: { throat: [1700, 3300, 4300], voice: 0, breath: 0.5, seconds: 0.17 },
  S: { throat: [1300, 2200, 3000], voice: 0, breath: 0.75, seconds: 0.42 },
  h: { throat: [600, 1200, 2300], voice: 0.05, breath: 0.6, seconds: 0.13 },
  f: { throat: [900, 1500, 2900], voice: 0, breath: 0.4, seconds: 0.15 },
  z: { throat: [300, 1900, 3300], voice: 0.4, breath: 0.3, seconds: 0.22 },
  '.': { throat: [400, 1400, 2400], voice: 0, breath: 0.02, seconds: 0.07 },
  k: { throat: [900, 1700, 2500], voice: 0, breath: 0.7, seconds: 0.045 },
  t: { throat: [1500, 2600, 3500], voice: 0, breath: 0.5, seconds: 0.04 },
  p: { throat: [450, 900, 2000], voice: 0, breath: 0.6, seconds: 0.045 },
  g: { throat: [300, 1500, 2300], voice: 0.4, breath: 0.3, seconds: 0.05 },
};
/** Said in place of any letter without a sound of its own. */
const MUMBLE: Phone = PHONES.U!;

/** The words the Holds know, spelled as they sound. */
const SPELLING: Record<string, string> = {
  stay: 's.tei',
  keep: '.kii.p',
  mine: 'main',
  hush: 'hUSS',
  who: 'huu',
  closer: '.klouzU',
  no: 'noou',
  more: 'moor',
  rest: 'res.t',
  listen: 'lisUn',
  full: 'fuul',
  go: '.goou',
  please: '.pliiz',
  let: 'le.t',
};

interface Speaker {
  hz: number;
  breath: number;
  /** Stretches every sound. */
  slowness: number;
  voice: number;
  /** Pitches sounding together, as multiples of hz. */
  strings: readonly number[];
}
const ONE_THROAT = [1, 1.004];
const MANY_THROATS = [1, 1.498, 0.502, 1.007];
const SPEAKERS: Record<HoldKind, Speaker> = {
  looker: { hz: 86, breath: 0.9, slowness: 1.1, voice: 1, strings: ONE_THROAT },
  listener: { hz: 118, breath: 2.6, slowness: 1.35, voice: 0.35, strings: ONE_THROAT },
  gulper: { hz: 57, breath: 0.9, slowness: 1.35, voice: 1, strings: ONE_THROAT },
  throb: { hz: 72, breath: 0.8, slowness: 1.2, voice: 1, strings: ONE_THROAT },
  clutch: { hz: 97, breath: 1.1, slowness: 1.1, voice: 0.9, strings: ONE_THROAT },
  still: { hz: 64, breath: 1.4, slowness: 1.8, voice: 0.8, strings: MANY_THROATS },
};

/** Samples between two reshapings of the throat. */
const RESHAPE_EVERY = 32;
/** Seconds the throat takes to reach a new shape. */
const THROAT_LAG = 0.045;
/** Everything above this, in Hz, is lost in the rubber. */
const RUBBER_CUTOFF = 2100;
/** Loudness of the three resonances, lowest first. */
const RESONANCE_GAIN = [1.6, 1.1, 0.6] as const;
/** Seconds of quiet left for the word to die away in. */
const TAIL = 0.12;

/** One place in the throat that rings. */
class Resonance {
  private hz: number;
  private feedback = 0;
  private damping = 0;
  private input = 0;
  private last = 0;
  private beforeLast = 0;

  constructor(hz: number) {
    this.hz = hz;
  }

  reshape(sampleRate: number, hz: number, share: number, sharpness: number): void {
    this.hz += (hz - this.hz) * share;
    const radius = Math.exp((-Math.PI * this.hz) / sharpness / sampleRate);
    this.feedback = 2 * radius * Math.cos((TAU * this.hz) / sampleRate);
    this.damping = -radius * radius;
    this.input = 1 - radius;
  }

  ring(sample: number): number {
    const output = this.feedback * this.last + this.damping * this.beforeLast + sample * this.input;
    this.beforeLast = this.last;
    this.last = output;
    return output;
  }
}

export function word(sampleRate: number, random: Random, text: string, kind: HoldKind): Float32Array {
  const speaker = SPEAKERS[kind];
  const phones = phonesOf(text);
  const total = phones.reduce((sum, phone) => sum + phone.seconds, 0) * speaker.slowness;
  const samples = new Float32Array(Math.ceil(sampleRate * (total + TAIL)));
  const stringPhases = speaker.strings.map(() => random());
  const throat = phones[0]!.throat.map((hz) => new Resonance(hz));
  const reshapeShare = 1 - Math.exp(-RESHAPE_EVERY / sampleRate / THROAT_LAG);
  const rubber = 1 - Math.exp((-TAU * RUBBER_CUTOFF) / sampleRate);
  let voice = 0;
  let breath = 0;
  let air = 0;
  let throughRubber = 0;
  let throughMoreRubber = 0;
  let phoneIndex = 0;
  let phoneStart = 0;

  for (let i = 0; i < samples.length; i++) {
    const time = i / sampleRate;
    while (
      phoneIndex < phones.length - 1 &&
      time > phoneStart + phones[phoneIndex]!.seconds * speaker.slowness
    )
      phoneStart += phones[phoneIndex++]!.seconds * speaker.slowness;

    if (i % RESHAPE_EVERY === 0) {
      const phone = phones[phoneIndex]!;
      const isOver = time > total;
      throat.forEach((resonance, n) =>
        resonance.reshape(sampleRate, phone.throat[n]!, reshapeShare, 6 + n * 3),
      );
      voice += ((isOver ? 0 : phone.voice * speaker.voice) - voice) * reshapeShare;
      breath += ((isOver ? 0 : phone.breath * speaker.breath) - breath) * reshapeShare * 1.4;
    }

    const hz =
      speaker.hz *
      (1.06 - (0.16 * time) / total) *
      (1 + 0.012 * Math.sin(time * 27) + 0.02 * Math.sin(time * 6.1));
    const strings = pluckStrings(speaker.strings, stringPhases, hz, sampleRate);
    air += (random() * 2 - 1 - air) * 0.6;
    const source = (strings - 0.31) * voice * 2 + air * breath * 0.55;

    let sound = 0;
    for (let n = 0; n < throat.length; n++) sound += throat[n]!.ring(source) * RESONANCE_GAIN[n]!;
    sound += strings * voice * 0.12;
    throughRubber += (sound - throughRubber) * rubber;
    throughMoreRubber += (throughRubber - throughMoreRubber) * rubber;
    samples[i] =
      throughMoreRubber * Math.min(1, time * 30) * Math.min(1, (samples.length - i) / (sampleRate * 0.1));
  }
  return normalize(samples);
}

function phonesOf(text: string): Phone[] {
  const spelling =
    SPELLING[text] ??
    text
      .replace(/sh/g, 'S')
      .replace(/[bdcq]/g, 'g')
      .replace(/[^a-zUS.]/g, '');
  return spelling.split('').map((letter) => PHONES[letter] ?? MUMBLE);
}

/** Moves every slack string on by one sample. Each touches for part of its swing, then hangs loose. */
function pluckStrings(strings: readonly number[], phases: number[], hz: number, sampleRate: number): number {
  let sum = 0;
  for (let n = 0; n < strings.length; n++) {
    const phase = (phases[n]! + (hz * strings[n]!) / sampleRate) % 1;
    phases[n] = phase;
    sum += (phase < 0.62 ? Math.sin((Math.PI * phase) / 0.62) ** 2 : 0) / strings.length;
  }
  return sum;
}
