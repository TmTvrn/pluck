import './speech.css';
import { clamp } from '../../../math/index.ts';
import type { Hold } from '../../model/index.ts';
import { LAND_LOOK } from '../../theme/index.ts';
import type { LiveElement } from '../basics/index.ts';
import { makeLive } from '../basics/index.ts';
import type { Project } from './project.ts';

/** Seconds a word is heard, and the last of them in which it fades. */
const SECONDS_SHOWN = 1.9;
const FADE = 0.3;
/** Seconds a word lives on once its speaker has said another. */
const CUT_SHORT = 0.25;
/** Height above a Hold at which its words stand. */
const HEIGHT = 150;
/** Pixels kept free between a word and the edges of the screen. */
const SIDE_INSET = 130;
const TOP_INSET = 120;

interface Word {
  element: LiveElement;
  speaker: Hold;
  secondsLeft: number;
}

/** What the Holds say: one word at a time, standing over whoever said it. */
export class Speech {
  private readonly parent: HTMLElement;
  private words: Word[] = [];

  constructor(parent: HTMLElement) {
    this.parent = parent;
  }

  reset(): void {
    for (const word of this.words) word.element.node.remove();
    this.words = [];
  }

  say(speaker: Hold, text: string): void {
    for (const word of this.words)
      if (word.speaker === speaker && word.secondsLeft > CUT_SHORT) {
        word.secondsLeft = CUT_SHORT;
        word.element.show(false);
      }
    const element = makeLive('word', `<b>${text}</b>`);
    element.setStyle('--color', LAND_LOOK[speaker.land].holdGlow);
    element.show(true);
    this.parent.append(element.node);
    this.words.push({ element, speaker, secondsLeft: SECONDS_SHOWN });
  }

  update(dt: number, project: Project): void {
    let isAnyOver = false;
    for (const word of this.words) {
      word.secondsLeft -= dt;
      if (word.secondsLeft > 0) placeWord(word, project);
      else {
        word.element.node.remove();
        isAnyOver = true;
      }
    }
    if (isAnyOver) this.words = this.words.filter((word) => word.secondsLeft > 0);
  }
}

function placeWord({ element, speaker, secondsLeft }: Word, project: Project): void {
  if (secondsLeft < FADE) element.show(false);
  const { x, y } = project(speaker.x, speaker.y, HEIGHT);
  const isInPicture = x > 0 && x < innerWidth && y > -40 && y < innerHeight;
  const shownX = clamp(x, SIDE_INSET, innerWidth - SIDE_INSET);
  const shownY = Math.max(TOP_INSET, y);
  element.setStyle('visibility', isInPicture ? '' : 'hidden');
  element.setStyle('transform', `translate(${shownX.toFixed(1)}px, ${shownY.toFixed(1)}px)`);
}
