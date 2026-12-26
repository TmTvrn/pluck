// By finger: a stick wherever you put your left thumb, and three buttons at the right.
import type { PadAct } from './pad.ts';

/** Pixels from where the thumb came down: below the first it rests, from the second on it is pushed all the way. */
const [REST, RIM] = [10, 48];
const NAMES: readonly (readonly [PadAct, string])[] = [
  ['shoot', 'Shoot'],
  ['hold', 'Catch'],
  ['dash', 'Dash'],
];

export class Touch {
  move = { x: 0, y: 0 };
  onTap: (act: PadAct) => void = () => {};
  /** Which fingers are on which button. */
  private readonly fingers: Record<PadAct, Set<number>> = {
    shoot: new Set(),
    hold: new Set(),
    dash: new Set(),
  };
  private thumb = -1;
  private from = { x: 0, y: 0 };

  constructor() {
    addEventListener('pointermove', (event) => {
      if (event.pointerType === 'touch' && event.pointerId === this.thumb) this.push(event);
    });
    const end = ({ pointerId }: PointerEvent): void => {
      if (pointerId === this.thumb) this.letGo();
    };
    addEventListener('pointerup', end);
    addEventListener('pointercancel', end);
    this.mount();
  }

  isDown(act: PadAct): boolean {
    return this.fingers[act].size > 0;
  }

  release(): void {
    this.letGo();
    for (const fingers of Object.values(this.fingers)) fingers.clear();
  }

  /** A finger has come down on the picture. */
  start({ clientX: x, clientY: y, pointerId }: PointerEvent): void {
    document.body.classList.remove('pad');
    document.body.classList.add('touch');
    if (x >= innerWidth * 0.5 || this.thumb >= 0) return;
    this.thumb = pointerId;
    this.from = { x, y };
  }

  private letGo(): void {
    this.thumb = -1;
    this.move = { x: 0, y: 0 };
  }

  private push({ clientX, clientY }: PointerEvent): void {
    const [dx, dy] = [clientX - this.from.x, clientY - this.from.y];
    const far = Math.hypot(dx, dy);
    const share = far < REST ? 0 : Math.min(1, far / RIM) / far;
    this.move = { x: dx * share, y: dy * share };
  }

  private mount(): void {
    const box = document.createElement('div');
    box.className = 'touch-pad';
    for (const [act, name] of NAMES) {
      const button = document.createElement('button');
      Object.assign(button, { type: 'button', className: 'touch-btn', textContent: name });
      button.dataset.act = act;
      button.addEventListener('pointerdown', (event) => {
        event.stopPropagation();
        if (event.isTrusted) button.setPointerCapture(event.pointerId);
        this.onTap(act);
        this.fingers[act].add(event.pointerId);
      });
      const release = ({ pointerId }: PointerEvent): void => void this.fingers[act].delete(pointerId);
      for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
        button.addEventListener(type, release);
      box.append(button);
    }
    document.querySelector('#ui')?.append(box);
  }
}
