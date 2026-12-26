// Finds the best picture this machine can keep up with, and stays there. It measures seconds, not frames, needs two bad
// ones in a row to step down, a good while to try a step up, and after a try that failed it waits much longer before the
// next one. So it settles, and never swings between two.

/** What the player asked for. */
export type Picture = 'auto' | 'low' | 'high';

export interface QualitySettings {
  /** Pixels of the picture for each point of the screen, at most. The screen itself always keeps all of its own. */
  readonly ratio: number;
  readonly shadowSize: number;
  readonly useBloom: boolean;
  /** Softness of the far edge. */
  readonly useDepth: boolean;
  readonly samples: number;
}

/** From the least to the most. Neighbours look nearly alike, so that a step is not noticed. */
export const STEPS: readonly QualitySettings[] = [
  { ratio: 0.55, shadowSize: 1024, useBloom: false, useDepth: false, samples: 0 },
  { ratio: 0.7, shadowSize: 1024, useBloom: false, useDepth: false, samples: 0 },
  { ratio: 0.85, shadowSize: 1024, useBloom: true, useDepth: false, samples: 0 },
  { ratio: 1, shadowSize: 1024, useBloom: true, useDepth: true, samples: 2 },
  { ratio: 1, shadowSize: 2048, useBloom: true, useDepth: true, samples: 4 },
  { ratio: 1.3, shadowSize: 2048, useBloom: true, useDepth: true, samples: 4 },
  { ratio: 1.6, shadowSize: 2048, useBloom: true, useDepth: true, samples: 4 },
  { ratio: 2, shadowSize: 2048, useBloom: true, useDepth: true, samples: 4 },
];
const TOP = STEPS.length - 1;
/** Where Low stays, and where a machine nobody knows yet begins. */
const LOW = 1;
const FIRST = 5;
/** From here up it goes for all the frames the screen can show. Below, sixty a second are enough. */
const COMFORT = 4;

const SIXTY = 1 / 60;
const FASTEST = 1 / 120;
/** One frame this long is a hitch, two in a row are a slow machine. */
const HITCH = 0.1;
/** Seconds that are measured together. */
const SPELL = 1;
/** So many frames in a row tell how fast the screen is. */
const ROW = 12;
/** Late by this much on average, it is too much for the machine. By this much, far too much. */
const LATE = 1.18;
const FAR_LATE = 1.9;
/** Good spells before it tries a step up, and how long it waits after the first try that failed. */
const GOOD = 5;
const WAIT = 45;
/** A step up may cost this share of a frame of the card's time, where that can be measured. */
const ROOM = 0.72;

/** How much more work a step is than another. Pixels count, and what is done for each of them. */
const weight = ({ ratio, samples, shadowSize, useBloom }: QualitySettings, density: number): number =>
  Math.min(ratio, density) ** 2 * (1 + samples * 0.07 + (useBloom ? 0.08 : 0)) + shadowSize / 8192;

export class AdaptiveQuality {
  /** Into STEPS. */
  step: number;
  private asked: Picture = 'auto';
  /** Pixels the screen has for each point. Steps that ask for more than that are all the same. */
  private readonly density: number;
  private sum = 0;
  private many = 0;
  /** The time between two pictures, over the quickest few in a row there have been: what the screen can do. One frame alone
   * says nothing, because it wobbles by a few milliseconds even on a machine that has all the time in the world. */
  private refresh = SIXTY;
  private readonly row: number[] = [];
  private bad = 0;
  private good = 0;
  private wasLate = false;
  private rests = 0.5;
  /** Seconds since it last went up. */
  private sinceUp = Infinity;
  /** This step was too much, for so many seconds more. Up to there it may go at any time. */
  private tooMuch = STEPS.length;
  private blocked = 0;
  private patience = WAIT;
  private card = 0;

  constructor(asked: Picture = 'auto', from = FIRST, density = 1) {
    this.density = density;
    this.step = Math.min(this.most, Math.max(0, Math.round(from)));
    this.ask(asked);
  }

  get settings(): QualitySettings {
    return STEPS[this.step]!;
  }

  /** The first step that has every pixel of this screen. */
  private get most(): number {
    const all = STEPS.findIndex(({ ratio, samples }) => ratio >= this.density && samples === 4);
    return all < 0 ? TOP : all;
  }

  /** True when the picture has to change for it. */
  ask(asked: Picture): boolean {
    const before = this.step;
    this.asked = asked;
    if (asked === 'low') this.step = LOW;
    if (asked === 'high') this.step = this.most;
    this.begin();
    return this.step !== before;
  }

  private begin(): void {
    this.sum = this.many = this.bad = this.good = 0;
    this.row.length = 0;
    // What is made anew takes a moment, and is no reason to change again.
    this.rests = 0.5;
  }

  /** The time between two pictures, and how long the card worked at one, if it says. True when quality has just changed. */
  watch(seconds: number, card = 0): boolean {
    if (this.asked !== 'auto' || seconds <= 0) return false;
    // One long frame is a hitch or a returning tab; two in a row is a slow machine.
    const isLate = seconds > HITCH;
    const isHitch = isLate && !this.wasLate;
    this.wasLate = isLate;
    if (isHitch) return false;
    const dt = Math.min(0.5, seconds);
    this.sinceUp += dt;
    this.blocked -= dt;
    if (card > 0) this.card += (card - this.card) * (this.card ? 0.1 : 1);
    if ((this.rests -= dt) > 0) return false;
    this.sum += dt;
    this.many++;
    this.time(dt);
    if (this.sum < SPELL) return false;
    const mean = this.sum / this.many;
    this.sum = this.many = 0;
    return this.judge(mean);
  }

  private time(dt: number): void {
    const { row } = this;
    row.push(dt);
    if (row.length < ROW) return;
    if (row.length > ROW) row.shift();
    let sum = 0;
    for (const each of row) sum += each;
    this.refresh = Math.min(this.refresh, Math.max(FASTEST, sum / ROW));
  }

  private judge(mean: number): boolean {
    const goal = this.step >= COMFORT ? this.refresh : SIXTY;
    if (mean > goal * LATE) {
      this.good = 0;
      const isFar = mean > SIXTY * FAR_LATE;
      if (++this.bad < 2 && !isFar) return false;
      // The card is idle half of the time: fewer pixels would not help.
      if (this.card > 0 && this.card < goal * 0.45) return false;
      if (this.step === 0) return false;
      // It has just been tried, and was too much. The one before was not.
      const isTry = this.sinceUp < 12;
      if (isTry) this.patience *= 3;
      this.tooMuch = this.step;
      this.blocked = this.patience;
      this.sinceUp = Infinity;
      this.go(this.step - (isFar && !isTry && this.step > 2 ? 2 : 1));
      return true;
    }
    this.bad = 0;
    if (mean > goal * 1.06) this.good = 0;
    else this.good++;
    const next = this.step + 1;
    if (this.good < GOOD || next > this.most || (this.blocked > 0 && next >= this.tooMuch)) return false;
    const then = next >= COMFORT ? this.refresh : SIXTY;
    if (this.card > 0) {
      const more = weight(STEPS[next]!, this.density) / weight(this.settings, this.density);
      if (this.card * more > then * ROOM) return false;
    }
    this.go(next);
    this.sinceUp = 0;
    return true;
  }

  private go(step: number): void {
    this.step = Math.max(0, Math.min(this.most, step));
    this.card = 0;
    this.begin();
  }
}

/** Reads an optional `?quality=high|low|auto` when running in a browser. */
export function qualityOverride(): Picture | undefined {
  if (typeof location === 'undefined') return undefined;
  const raw = new URLSearchParams(location.search).get('quality');
  return raw === 'high' || raw === 'low' || raw === 'auto' ? raw : undefined;
}
