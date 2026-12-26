import './touch-stick.css';
import type { Input } from '../../input/index.ts';
import { LiveElement, makeLive } from '../basics/index.ts';

/** Pixels the knob moves when the thumb is all the way out. */
const TRAVEL = 40;

/** The stick that appears wherever the left thumb lands. */
export class TouchStick {
  private readonly stick = makeLive('stick', '<i></i>');
  readonly node = this.stick.node;
  private readonly knob = new LiveElement(this.node.querySelector('i')!);

  constructor() {
    this.stick.show(false);
  }

  update(thumb: Input['stick']): void {
    this.stick.show(thumb !== undefined);
    if (!thumb) return;
    this.stick.setStyle('transform', `translate(${thumb.x}px, ${thumb.y}px)`);
    this.knob.setStyle('transform', `translate(${thumb.dx * TRAVEL}px, ${thumb.dy * TRAVEL}px)`);
  }
}
