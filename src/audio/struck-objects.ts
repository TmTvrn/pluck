// Small objects, struck. Each is the sum of the few ways it can ring, plus the touch that set it off.
// Pure arithmetic: samples in, samples out, so every sound can be measured without a browser.
import type { HoldKind } from '../model/index.ts';
type Rand = () => number;
/** Hz, strength, seconds to die away (to a thousandth), and how far it starts above its pitch: soft things sag as they ring. */
type Mode = readonly [f: number, a: number, t: number, sag?: number];
interface Touch {
  /** Milliseconds of contact. Longer is softer. */ ms: number;
  a: number;
  /** Hz: how bright the contact is. */ hz: number;
}
const TAU = Math.PI * 2;

class Tape {
  readonly d: Float32Array;
  readonly rate: number;
  readonly r: Rand;
  constructor(rate: number, seconds: number, r: Rand) {
    this.rate = rate;
    this.r = r;
    this.d = new Float32Array(Math.ceil(rate * seconds));
  }
  vary(v: number, by: number): number {
    return v * (1 + (this.r() * 2 - 1) * by);
  }
  /** Rings a set of modes at a time, each a little off, as no two blows land alike. */
  ring(at: number, gain: number, modes: readonly Mode[], attack = 0.0008, wild = 0.025): this {
    const { d, rate } = this;
    const from = Math.floor(at * rate);
    for (const [f, a, t, sag] of modes) {
      const w = (this.vary(f, wild) * TAU) / rate;
      if (w > 2.4) continue;
      const fall = Math.exp(-6.9 / (this.vary(t, 0.15) * rate));
      let e = gain * this.vary(a, 0.25);
      let p = 0;
      let drop = sag ?? 0;
      const settle = Math.exp(-1 / (0.022 * rate));
      const rise = Math.max(1, attack * rate);
      for (let i = from, n = 0; i < d.length && e > 1e-5; i++, n++) {
        d[i] = d[i]! + Math.sin(p) * e * (n < rise ? n / rise : 1);
        p += w * (1 + drop);
        drop *= settle;
        e *= fall;
      }
    }
    return this;
  }
  /** The touch itself: a breath of noise under a rounded window. */
  touch(at: number, gain: number, o: Touch): this {
    const { d, rate } = this;
    const from = Math.floor(at * rate);
    const n = Math.max(8, Math.floor((o.ms * rate) / 1000));
    const k = 1 - Math.exp((-TAU * o.hz) / rate);
    let y = 0;
    let z = 0;
    for (let i = 0; i < n && from + i < d.length; i++) {
      const x = (i + 1) / n;
      y += (this.r() * 2 - 1 - y) * k;
      z += (y - z) * k;
      d[from + i] =
        d[from + i]! + z * gain * o.a * Math.sin((Math.min(1, x * 6) * Math.PI) / 2) * (1 - x) ** 2 * 2.4;
    }
    return this;
  }
  /** Noise through a throat that changes shape. */
  gurgle(
    at: number,
    long: number,
    gain: number,
    hz: (x: number) => number,
    q: number,
    shape: (x: number) => number,
  ): this {
    const { d, rate } = this;
    const from = Math.floor(at * rate);
    const n = Math.floor(long * rate);
    let lo = 0;
    let bd = 0;
    for (let i = 0; i < n && from + i < d.length; i++) {
      const x = i / n;
      const f = 2 * Math.sin(Math.PI * Math.min(0.22, hz(x) / rate));
      lo += f * bd;
      const hi = this.r() * 2 - 1 - lo - bd / q;
      bd += f * hi;
      d[from + i] = d[from + i]! + bd * gain * shape(x) * Math.min(1, x * 40) * Math.min(1, (1 - x) * 40);
    }
    return this;
  }
  /** A bubble: a small round tone that rises as it closes. */
  bubble(at: number, f: number, long: number, gain: number, up = 1.8): this {
    const { d, rate } = this;
    const from = Math.floor(at * rate);
    const n = Math.floor(long * rate);
    let p = 0;
    for (let i = 0; i < n && from + i < d.length; i++) {
      const x = i / n;
      p += (TAU * f * (1 + (up - 1) * x * x)) / rate;
      d[from + i] = d[from + i]! + Math.sin(p) * gain * Math.min(1, x * 12) * (1 - x) ** 2;
    }
    return this;
  }
  /** Stick and slip: hide, rope, a hinge. A run of tiny pulls through a body with a voice of its own. */
  creak(at: number, long: number, gain: number, hz: (x: number) => number, body: readonly Mode[]): this {
    let t = 0;
    while (t < long) {
      const x = t / long;
      const e = Math.sin(Math.PI * Math.min(1, x * 1.02)) ** 0.8;
      this.ring(at + t, gain * e * this.vary(1, 0.45), body, 0.0012, 0.05);
      t += 1 / this.vary(hz(x), 0.22);
    }
    return this;
  }
  /** Ends on nothing and peaks at one. */
  done(): Float32Array {
    const { d, rate } = this;
    let m = 0;
    let dc = 0;
    let x1 = 0;
    for (let i = 0; i < d.length; i++) {
      const x = d[i]!;
      dc = x - x1 + 0.9985 * dc;
      x1 = x;
      d[i] = dc;
    }
    const tail = Math.min(d.length, Math.floor(rate * 0.012));
    for (let i = 0; i < tail; i++) d[d.length - 1 - i] = (d[d.length - 1 - i]! * i) / tail;
    for (const x of d) m = Math.max(m, Math.abs(x));
    if (m > 0) for (let i = 0; i < d.length; i++) d[i] = d[i]! / m;
    return d;
  }
}
// A free bar and a small thick plate: near enough to a cut stone, and neither is a chord.
const STONE = (f: number, long: number): Mode[] => [
  [f, 1, long],
  [f * 1.007, 0.5, long * 0.8],
  [f * 2.32, 0.42, long * 0.5],
  [f * 2.76, 0.3, long * 0.42],
  [f * 4.25, 0.2, long * 0.24],
  [f * 5.4, 0.12, long * 0.16],
];
const PLATE = (f: number, long: number): Mode[] => [
  [f, 1, long],
  [f * 1.51, 0.7, long * 0.8],
  [f * 2.33, 0.5, long * 0.55],
  [f * 3.07, 0.35, long * 0.4],
  [f * 4.62, 0.2, long * 0.25],
];
const RUBBER = (f: number, long: number): Mode[] => [
  [f, 1, long * 1.7, 0.7],
  [f * 1.62, 0.4, long, 0.5],
  [f * 2.5, 0.18, long * 0.6, 0.3],
];

export const STRUCK_OBJECTS = {
  /** Rubber on rubber. */ thunk: (n: number, r: Rand) =>
    new Tape(n, 0.38, r).ring(0, 1, RUBBER(88, 0.2), 0.0015).touch(0, 0.8, { ms: 26, a: 1, hz: 620 }).done(),
  /** A bumper: solenoid, skirt, ring, all at once. */ pop: (n: number, r: Rand) =>
    new Tape(n, 0.26, r)
      .touch(0, 0.5, { ms: 5, a: 1, hz: 2600 })
      .ring(0, 0.3, [
        [318, 1, 0.07],
        [521, 0.8, 0.055],
        [1240, 0.35, 0.03],
      ])
      .ring(0.004, 1, RUBBER(104, 0.16), 0.0015)
      .ring(0.03, 0.16, [
        [410, 1, 0.05],
        [905, 0.5, 0.03],
      ])
      .done(),
  /** A flipper thrown to its stop, and the wobble of its return. */ clack: (n: number, r: Rand) =>
    new Tape(n, 0.34, r)
      .touch(0, 0.45, { ms: 6, a: 1, hz: 1900 })
      .ring(0, 0.8, RUBBER(132, 0.12), 0.001)
      .ring(0.012, 0.6, [
        [430, 1, 0.055],
        [985, 0.6, 0.04],
        [1710, 0.3, 0.025],
      ])
      .ring(0.13 + r() * 0.03, 0.2, [
        [360, 1, 0.05],
        [820, 0.5, 0.03],
      ])
      .touch(0.13, 0.12, { ms: 8, a: 1, hz: 1200 })
      .done(),
  /** A target going down into its slot. */ clunk: (n: number, r: Rand) =>
    new Tape(n, 0.34, r)
      .ring(0, 0.8, [
        [212, 1, 0.15, 0.2],
        [540, 0.6, 0.09],
        [1130, 0.25, 0.035],
      ])
      .touch(0, 0.4, { ms: 9, a: 1, hz: 1500 })
      .ring(0.055 + r() * 0.02, 0.7, [
        [146, 1, 0.2, 0.2],
        [392, 0.45, 0.1],
        [760, 0.2, 0.04],
      ])
      .touch(0.06, 0.3, { ms: 12, a: 1, hz: 900 })
      .done(),
  /** A stretched band let go against rubber. */ snap: (n: number, r: Rand) =>
    new Tape(n, 0.3, r)
      .touch(0, 0.6, { ms: 8, a: 1, hz: 1700 })
      .ring(
        0,
        1,
        [
          [150, 1, 0.26, 1.5],
          [226, 0.6, 0.16, 1.2],
          [470, 0.35, 0.06, 0.8],
        ],
        0.001,
      )
      .done(),
  /** A spinner running down: flicks that come slower and slower. */ whirr: (n: number, r: Rand) => {
    const t = new Tape(n, 1.15, r);
    let at = 0;
    let gap = 0.024;
    let g = 1;
    while (at < 1) {
      t.ring(
        at,
        g * t.vary(0.7, 0.3),
        [
          [1180, 1, 0.022],
          [2050, 0.4, 0.014],
          [610, 0.7, 0.03],
        ],
        0.0009,
        0.05,
      ).touch(at, g * 0.25, { ms: 4, a: 1, hz: 1700 });
      at += t.vary(gap, 0.08);
      gap *= 1.09;
      g *= 0.945;
    }
    return t.done();
  },
  /** Steel touched by steel. */ steel: (n: number, r: Rand) =>
    new Tape(n, 0.45, r)
      .ring(0, 1, PLATE(1180, 0.34), 0.0014)
      .touch(0, 0.2, { ms: 4, a: 1, hz: 1500 })
      .done(),
  /** A heavy wheel dropping onto a rail. */ clank: (n: number, r: Rand) =>
    new Tape(n, 0.55, r)
      .ring(0, 0.8, PLATE(430, 0.42), 0.0012)
      .ring(0, 1, [[118, 1, 0.22, 0.4]], 0.0015)
      .touch(0, 0.4, { ms: 10, a: 1, hz: 1300 })
      .ring(0.04 + r() * 0.02, 0.25, PLATE(610, 0.2), 0.0012)
      .done(),
  /** A chip of glass. */ glass: (n: number, r: Rand) =>
    new Tape(n, 0.4, r)
      .ring(0, 1, STONE(1560, 0.42), 0.0012, 0.04)
      .touch(0, 0.12, { ms: 3, a: 1, hz: 2400 })
      .done(),
  /** A whole cut stone knocked by another. */ gem: (n: number, r: Rand) =>
    new Tape(n, 0.6, r)
      .ring(0, 1, STONE(820, 0.44), 0.0012)
      .ring(0.018 + r() * 0.012, 0.35, STONE(1130, 0.24), 0.0012)
      .touch(0, 0.2, { ms: 5, a: 1, hz: 1500 })
      .done(),
  /** One stone hanging in air, brushed. */ chime: (n: number, r: Rand) =>
    new Tape(n, 2.4, r)
      .ring(0, 1, STONE(760, 2.1), 0.007, 0.03)
      .ring(0.03 + r() * 0.1, 0.35, STONE(1010 + r() * 260, 1.4), 0.008)
      .done(),
  /** A wet finger round a rim. */ rim: (n: number, r: Rand) => {
    const t = new Tape(n, 1.8, r);
    const f = 540;
    let a = 0;
    let b = 0;
    for (let i = 0; i < t.d.length; i++) {
      const x = i / t.d.length;
      const e = Math.min(1, x * 5) ** 2 * (1 - x) ** 1.6;
      const w = 1 + 0.0025 * Math.sin(x * 38 + r() * 0.02);
      a += (TAU * f * w) / n;
      b += (TAU * f * 2.314 * w) / n;
      t.d[i] = e * (Math.sin(a) * (0.8 + 0.2 * Math.sin(x * 31)) + 0.07 * Math.sin(b));
    }
    return t
      .gurgle(
        0,
        1.6,
        0.16,
        () => 1300,
        4,
        (x) => (1 - x) * Math.min(1, x * 5),
      )
      .done();
  },
  /** A crystal bursting: one crack, then its pieces finding the floor. */ smash: (n: number, r: Rand) => {
    const t = new Tape(n, 0.95, r)
      .ring(0, 1, STONE(690, 0.2), 0.001)
      .touch(0, 0.9, { ms: 16, a: 1, hz: 2300 })
      .ring(0, 0.7, RUBBER(140, 0.09));
    for (let i = 0; i < 15; i++)
      t.ring(
        0.012 + r() ** 1.9 * 0.62,
        0.42 * (1 - i / 20) * r(),
        STONE(1100 + r() * 2300, 0.09 + r() * 0.16),
        0.001,
        0.05,
      );
    return t.done();
  },
  /** Only the pieces. */ spill: (n: number, r: Rand) => {
    const t = new Tape(n, 1.1, r);
    for (let i = 0; i < 17; i++)
      t.ring(
        r() ** 1.5 * 0.75,
        0.25 + 0.6 * r() * (1 - i / 22),
        STONE(1000 + r() * 2100, 0.1 + r() * 0.22),
        0.0016,
        0.05,
      );
    return t.done();
  },
  /** Rubber crumbs. */ crumble: (n: number, r: Rand) => {
    const t = new Tape(n, 0.6, r).touch(0, 0.5, { ms: 34, a: 1, hz: 760 });
    for (let i = 0; i < 11; i++)
      t.ring(r() ** 1.6 * 0.42, 0.25 + 0.5 * r(), RUBBER(150 + r() * 210, 0.05 + r() * 0.04), 0.0014, 0.05);
    return t.done();
  },
  /** Black glass let go: dry, short, close. */ crack: (n: number, r: Rand) =>
    new Tape(n, 0.5, r)
      .touch(0, 1.3, { ms: 13, a: 1, hz: 3000 })
      .ring(
        0,
        0.8,
        [
          [205, 1, 0.22, 1.4],
          [388, 0.6, 0.08, 0.8],
        ],
        0.0008,
      )
      .ring(0.006, 0.3, STONE(930, 0.16), 0.001)
      .touch(0.045, 0.3, { ms: 90, a: 1, hz: 700 })
      .done(),
  /** A cork, a lip, a socket giving something up. */ cork: (n: number, r: Rand) =>
    new Tape(n, 0.18, r).bubble(0, 210, 0.075, 1, 2.1).touch(0, 0.35, { ms: 7, a: 1, hz: 1200 }).done(),
  /** Caught in soft hands. */ cup: (n: number, r: Rand) =>
    new Tape(n, 0.24, r)
      .ring(
        0,
        1,
        [
          [172, 1, 0.19, -0.25],
          [262, 0.35, 0.12, -0.2],
        ],
        0.004,
      )
      .touch(0, 0.5, { ms: 30, a: 1, hz: 520 })
      .done(),
  /** A blow into jelly: it gives, then wobbles. */ jelly: (n: number, r: Rand) => {
    const t = new Tape(n, 0.6, r)
      .touch(0, 0.7, { ms: 30, a: 1, hz: 900 })
      .ring(0, 1, RUBBER(76, 0.34), 0.002);
    let p = 0;
    const f = t.vary(96, 0.08);
    for (let i = 0; i < t.d.length; i++) {
      const x = i / n;
      p += (TAU * f * (1 + 0.28 * Math.sin(TAU * 11 * x) * Math.exp(-x * 5))) / n;
      t.d[i] = t.d[i]! + 0.55 * Math.sin(p) * Math.exp(-x * 9) * Math.min(1, x * 90);
    }
    return t
      .gurgle(
        0.02,
        0.2,
        0.22,
        (x) => 380 + 900 * Math.sin(x * Math.PI),
        5,
        (x) => (1 - x) ** 1.5,
      )
      .done();
  },
  /** A lid coming unstuck, a swallow. */ wet: (n: number, r: Rand) => {
    const t = new Tape(n, 0.34, r).gurgle(
      0,
      0.16,
      0.6,
      (x) => 320 + 950 * x ** 1.6,
      7,
      (x) => Math.sin(x * Math.PI) ** 0.7,
    );
    for (let i = 0; i < 4; i++)
      t.bubble(0.02 + r() * 0.16, 260 + r() * 420, 0.03 + r() * 0.04, 0.35 + 0.4 * r(), 1.6 + r());
    return t.done();
  },
  drip: (n: number, r: Rand) =>
    new Tape(n, 0.4, r)
      .bubble(0, 520 + r() * 160, 0.05, 0.8, 1.9)
      .bubble(0.07 + r() * 0.05, 820 + r() * 200, 0.06, 0.4, 1.5)
      .done(),
  /** Foam giving back a breath. */ puff: (n: number, r: Rand) =>
    new Tape(n, 0.6, r)
      .gurgle(
        0,
        0.55,
        0.5,
        (x) => 620 - 330 * x,
        1.4,
        (x) => Math.sin((Math.min(1, x * 3) * Math.PI) / 2) * (1 - x) ** 1.6,
      )
      .done(),
  /** Bone, hollow. */ tock: (n: number, r: Rand) =>
    new Tape(n, 0.24, r)
      .ring(
        0,
        1,
        [
          [345, 1, 0.14],
          [812, 0.45, 0.08],
          [1390, 0.2, 0.03],
        ],
        0.0016,
      )
      .ring(
        0.09 + r() * 0.03,
        0.3,
        [
          [372, 1, 0.07],
          [860, 0.4, 0.04],
        ],
        0.0016,
      )
      .done(),
  creak: (n: number, r: Rand) =>
    new Tape(n, 1, r)
      .creak(0, 0.8, 0.4, (x) => 34 + 46 * Math.sin(x * 2.4), [
        [236, 1, 0.045],
        [508, 0.6, 0.03],
        [905, 0.25, 0.02],
      ])
      .done(),
  /** Something big and rubber pulled tight. */ stretch: (n: number, r: Rand) =>
    new Tape(n, 0.85, r)
      .creak(0, 0.66, 0.4, (x) => 46 + 90 * x * x, [
        [158, 1, 0.06],
        [340, 0.5, 0.04],
        [610, 0.2, 0.025],
      ])
      .gurgle(
        0,
        0.7,
        0.12,
        (x) => 240 + 420 * x,
        5,
        (x) => Math.sin(x * Math.PI),
      )
      .done(),
  /** A cell filling. */ swell: (n: number, r: Rand) => {
    const t = new Tape(n, 0.6, r).gurgle(
      0,
      0.52,
      0.4,
      (x) => 260 + 620 * x * x,
      6,
      (x) => x ** 1.4 * (1 - x ** 12),
    );
    for (let i = 0; i < 5; i++)
      t.ring(0.12 + i * 0.09 + r() * 0.03, 0.06 + 0.03 * i, STONE(900 + r() * 700, 0.08), 0.004);
    return t.done();
  },
  /** Two soft blows from inside. */ heart: (n: number, r: Rand) =>
    new Tape(n, 0.62, r)
      .ring(
        0,
        1,
        [
          [50, 1, 0.42, 0.35],
          [83, 0.35, 0.24, 0.3],
        ],
        0.012,
      )
      .ring(
        0.235,
        0.62,
        [
          [60, 1, 0.34, 0.3],
          [97, 0.3, 0.2, 0.2],
        ],
        0.01,
      )
      .done(),
  /** A top running down on a table: round and round, lower, faster, still. */ settle: (
    n: number,
    r: Rand,
  ) => {
    const t = new Tape(n, 1.7, r);
    let at = 0;
    let gap = 0.15;
    let g = 1;
    while (at < 1.55 && gap > 0.012) {
      t.ring(
        at,
        g * t.vary(0.8, 0.25),
        [
          [690, 1, 0.05],
          [1210, 0.5, 0.035],
          [260, 0.8, 0.06],
        ],
        0.0014,
        0.03,
      ).touch(at, g * 0.2, { ms: 5, a: 1, hz: 1200 });
      at += gap;
      gap *= 0.925;
      g *= 0.955;
    }
    return t.done();
  },
} satisfies Record<string, (rate: number, r: Rand) => Float32Array>;
export type StruckObject = keyof typeof STRUCK_OBJECTS;
export const noise = (rate: number, seconds: number): Float32Array => {
  const d = new Float32Array(Math.round(rate * seconds));
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const n = Math.floor(rate * 0.05);
  for (let i = 0; i < n; i++) {
    const k = i / n;
    d[d.length - n + i] = d[d.length - n + i]! * Math.sqrt(1 - k) + d[i]! * Math.sqrt(k);
  }
  return d.slice(n);
};

// ---- a word, said by something without a mouth for it -----------------------------------------
/** Where the throat rings: three heights, then how much voice, how much breath, how long. */
interface Phone {
  f: readonly [number, number, number];
  v: number;
  h: number;
  t: number;
}
const PH: Record<string, Phone> = {
  a: { f: [700, 1120, 2350], v: 1, h: 0.12, t: 0.26 },
  e: { f: [500, 1750, 2400], v: 1, h: 0.12, t: 0.22 },
  i: { f: [290, 2150, 2800], v: 0.9, h: 0.12, t: 0.26 },
  o: { f: [520, 860, 2300], v: 1, h: 0.12, t: 0.28 },
  u: { f: [310, 820, 2200], v: 0.9, h: 0.12, t: 0.24 },
  U: { f: [620, 1180, 2350], v: 1, h: 0.16, t: 0.22 },
  m: { f: [240, 900, 2000], v: 0.6, h: 0.02, t: 0.2 },
  n: { f: [250, 1250, 2100], v: 0.5, h: 0.02, t: 0.2 },
  l: { f: [340, 1100, 2400], v: 0.7, h: 0.04, t: 0.12 },
  r: { f: [380, 1180, 1500], v: 0.7, h: 0.05, t: 0.16 },
  s: { f: [1700, 3300, 4300], v: 0, h: 0.5, t: 0.17 },
  S: { f: [1300, 2200, 3000], v: 0, h: 0.75, t: 0.42 },
  h: { f: [600, 1200, 2300], v: 0.05, h: 0.6, t: 0.13 },
  f: { f: [900, 1500, 2900], v: 0, h: 0.4, t: 0.15 },
  z: { f: [300, 1900, 3300], v: 0.4, h: 0.3, t: 0.22 },
  '.': { f: [400, 1400, 2400], v: 0, h: 0.02, t: 0.07 },
  k: { f: [900, 1700, 2500], v: 0, h: 0.7, t: 0.045 },
  t: { f: [1500, 2600, 3500], v: 0, h: 0.5, t: 0.04 },
  p: { f: [450, 900, 2000], v: 0, h: 0.6, t: 0.045 },
  g: { f: [300, 1500, 2300], v: 0.4, h: 0.3, t: 0.05 },
};
const SPELL: Record<string, string> = {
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
const VOICE: Record<HoldKind, { hz: number; air: number; slow: number; long: number }> = {
  looker: { hz: 86, air: 0.9, slow: 1.1, long: 1 },
  listener: { hz: 118, air: 2.6, slow: 1.35, long: 0.35 },
  gulper: { hz: 57, air: 0.9, slow: 1.35, long: 1 },
  throb: { hz: 72, air: 0.8, slow: 1.2, long: 1 },
  clutch: { hz: 97, air: 1.1, slow: 1.1, long: 0.9 },
  still: { hz: 64, air: 1.4, slow: 1.8, long: 0.8 },
};
const ring3 = (rate: number, f: number, q: number): [number, number, number] => {
  const r = Math.exp((-Math.PI * f) / q / rate);
  return [2 * r * Math.cos((TAU * f) / rate), -r * r, 1 - r];
};
/** Breath and a slack string through three moving resonances, heard through an inch of rubber. */
export function word(rate: number, r: Rand, text: string, kind: HoldKind): Float32Array {
  const c = VOICE[kind];
  const said = (
    SPELL[text] ??
    text
      .replace(/sh/g, 'S')
      .replace(/[bdcq]/g, 'g')
      .replace(/[^a-zUS.]/g, '')
  )
    .split('')
    .map((k) => PH[k] ?? PH.U!);
  const total = said.reduce((n, p) => n + p.t, 0) * c.slow;
  const d = new Float32Array(Math.ceil(rate * (total + 0.12)));
  const voices = kind === 'still' ? [1, 1.498, 0.502, 1.007] : [1, 1.004];
  const phase = voices.map(() => r());
  const F = [...said[0]!.f];
  let v = 0;
  let h = 0;
  const y = [0, 0, 0, 0, 0, 0];
  let C = F.map((f) => ring3(rate, f, 7));
  let lp = 0;
  let lq = 0;
  let n1 = 0;
  const cut = 1 - Math.exp((-TAU * 2100) / rate);
  let at = 0;
  let k = 0;
  let mx = 0;
  for (let i = 0; i < d.length; i++) {
    const s = i / rate;
    while (k < said.length - 1 && s > at + said[k]!.t * c.slow) at += said[k++]!.t * c.slow;
    const p = said[k]!;
    const over = s > total;
    if (i % 32 === 0) {
      const g = 1 - Math.exp(-32 / rate / 0.045);
      for (let j = 0; j < 3; j++) F[j] = F[j]! + (p.f[j]! - F[j]!) * g;
      v += ((over ? 0 : p.v * c.long) - v) * g;
      h += ((over ? 0 : p.h * c.air) - h) * g * 1.4;
      C = F.map((f, j) => ring3(rate, f, 6 + j * 3));
    }
    const hz = c.hz * (1.06 - (0.16 * s) / total) * (1 + 0.012 * Math.sin(s * 27) + 0.02 * Math.sin(s * 6.1));
    let src = 0;
    for (let j = 0; j < voices.length; j++) {
      phase[j] = (phase[j]! + (hz * voices[j]!) / rate) % 1;
      const q = phase[j]!;
      src += (q < 0.62 ? Math.sin((Math.PI * q) / 0.62) ** 2 : 0) / voices.length;
    }
    n1 += (r() * 2 - 1 - n1) * 0.6;
    const x = (src - 0.31) * v * 2 + n1 * h * 0.55;
    let out = 0;
    for (let j = 0; j < 3; j++) {
      const [a, b, g] = C[j]!;
      const z = a * y[j * 2]! + b * y[j * 2 + 1]! + x * g;
      y[j * 2 + 1] = y[j * 2]!;
      y[j * 2] = z;
      out += z * [1.6, 1.1, 0.6][j]!;
    }
    out += src * v * 0.12;
    lp += (out - lp) * cut;
    lq += (lp - lq) * cut;
    d[i] = lq * Math.min(1, s * 30) * Math.min(1, (d.length - i) / (rate * 0.1));
    mx = Math.max(mx, Math.abs(d[i]!));
  }
  if (mx > 0) for (let i = 0; i < d.length; i++) d[i] = d[i]! / mx;
  return d;
}
