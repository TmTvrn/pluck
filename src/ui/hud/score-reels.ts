import './score-reels.css';
import { makeElement, makeLive } from '../basics/index.ts';

const DIGITS = 7;
const HIGHEST = 10 ** DIGITS - 1;
const REEL = `<i>${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].join('<br>')}</i>`;
/** The slowest the reels climb, in points a second. */
const SLOWEST_CLIMB = 600;
/** Share of what is missing that is added each second. */
const CATCH_UP = 5;
/** Close enough to stop climbing. */
const CLOSE = 12;

/** Points, on reels that spin up after what you have earned. */
export class ScoreReels {
  readonly node = makeElement('reels');
  private readonly reels = Array.from({ length: DIGITS }, () => makeLive('reel', REEL, 'span'));
  private shown = 0;

  constructor() {
    this.node.append(...this.reels.map((reel) => reel.node));
  }

  /** Jumps straight to a score. */
  reset(score: number): void {
    this.shown = score;
    this.turnTo(score);
  }

  update(score: number, dt: number): void {
    if (this.shown >= score) return;
    const missing = score - this.shown;
    if (missing < CLOSE) {
      this.reset(score);
      return;
    }
    this.shown = Math.min(
      score,
      this.shown + Math.max(SLOWEST_CLIMB * dt, missing * Math.min(1, dt * CATCH_UP)),
    );
    // Every score is a whole ten, so the last reel stays at rest.
    this.turnTo(Math.floor(this.shown / 10) * 10);
  }

  private turnTo(score: number): void {
    const digits = String(Math.min(HIGHEST, Math.floor(score))).padStart(DIGITS, '0');
    const firstDigit = digits.search(/[1-9]/);
    this.reels.forEach((reel, i) => {
      reel.setStyle('--digit', digits[i]!);
      reel.setData('dim', firstDigit < 0 || i < firstDigit ? '1' : '0');
    });
  }
}
