import './point-pops.css';
import type { LiveElement } from '../basics/index.ts';
import { makeLive } from '../basics/index.ts';
import type { Project } from './project.ts';

const MOST_AT_ONCE = 5;
/** Only winnings this large are worth a number in the air. */
const WORTH_SHOWING = 1500;
const SECONDS_SHOWN = 1;
/** Height above the ground at which a number appears. */
const HEIGHT = 70;

interface Pop {
  element: LiveElement;
  secondsLeft: number;
}

/** Large winnings, shown where they were won. */
export class PointPops {
  private readonly pops: readonly Pop[] = Array.from({ length: MOST_AT_ONCE }, () => ({
    element: makeLive('pop', '', 'span'),
    secondsLeft: 0,
  }));

  constructor(parent: HTMLElement) {
    parent.append(...this.pops.map((pop) => pop.element.node));
  }

  reset(): void {
    for (const pop of this.pops) {
      pop.secondsLeft = 0;
      pop.element.show(false);
    }
  }

  add(points: number, x: number, y: number, project: Project): void {
    if (points < WORTH_SHOWING) return;
    const pop = this.pops.reduce((a, b) => (a.secondsLeft <= b.secondsLeft ? a : b));
    const place = project(x, y, HEIGHT);
    pop.secondsLeft = SECONDS_SHOWN;
    pop.element.setHtml(points.toLocaleString('en'));
    pop.element.setStyle('--x', `${Math.round(place.x)}px`);
    pop.element.setStyle('--y', `${Math.round(place.y)}px`);
    pop.element.showAgain();
  }

  update(dt: number): void {
    for (const pop of this.pops) {
      if (pop.secondsLeft <= 0) continue;
      pop.secondsLeft -= dt;
      if (pop.secondsLeft <= 0) pop.element.show(false);
    }
  }
}
