import './thought.css';
import type { World } from '../../model/index.ts';
import { FREEING_TIME } from '../../sim/world/index.ts';
import { LAST_THOUGHT, THOUGHTS, makeLive } from '../basics/index.ts';

/** Seconds into a freeing at which the thought comes, and before its end at which it goes. */
const COMES_AFTER = 1.3;
const GOES_BEFORE = 0.35;
/** Seconds into the ending at which the last one comes. */
const LAST_COMES_AFTER = 5.5;

/** One sentence, understood as a Hold lets go. */
export class Thought {
  private readonly line = makeLive('thought', '', 'p');
  readonly node = this.line.node;
  private text = '';

  constructor() {
    this.line.setAttribute('role', 'status');
    this.line.show(false);
  }

  reset(): void {
    this.setText('');
    this.line.show(false);
  }

  hide(): void {
    this.line.show(false);
  }

  prepare(holdId: string): void {
    this.setText(THOUGHTS[holdId] ?? '');
  }

  update({ phase, phaseTime }: World): void {
    if (phase === 'ending') {
      const isTime = phaseTime > LAST_COMES_AFTER;
      if (isTime) this.setText(LAST_THOUGHT);
      this.line.show(isTime);
    } else {
      const isTime = phase === 'freeing' && phaseTime > COMES_AFTER && phaseTime < FREEING_TIME - GOES_BEFORE;
      this.line.show(isTime && this.text !== '');
    }
  }

  private setText(text: string): void {
    this.text = text;
    this.line.setHtml(text);
  }
}
