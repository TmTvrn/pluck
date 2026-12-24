// Hands and words. Keys become one Intent; the few words there are go on the page.
import type { Intent, World } from '../model/index.ts';
import './ui.css';

const ARROWS: Record<string, readonly [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  KeyD: [1, 0],
  KeyW: [0, -1],
  KeyS: [0, 1],
};

export class Hands {
  onPress: () => void = () => {};
  onKey: (code: string) => void = () => {};
  private readonly held = new Set<string>();
  private isDashing = false;
  private wasPadDash = false;

  constructor() {
    addEventListener('keydown', (event) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.code in ARROWS || event.code === 'Space') event.preventDefault();
      if (event.repeat) return;
      this.held.add(event.code);
      if (event.code === 'KeyZ' || event.code === 'Space') this.isDashing = true;
      if (['KeyZ', 'KeyX', 'KeyC', 'Space', 'Enter'].includes(event.code)) this.onPress();
      else this.onKey(event.code);
    });
    addEventListener('keyup', (event) => this.held.delete(event.code));
    addEventListener('blur', () => this.held.clear());
    addEventListener('pointerdown', () => this.onPress());
  }

  read(): Intent {
    let x = 0;
    let y = 0;
    for (const code of this.held) {
      x += ARROWS[code]?.[0] ?? 0;
      y += ARROWS[code]?.[1] ?? 0;
    }
    let shoot = this.held.has('KeyC');
    let hold = this.held.has('KeyX');
    const pad = navigator.getGamepads?.().find((each) => each?.connected);
    if (pad) {
      const [px = 0, py = 0] = pad.axes;
      if (!x && !y && Math.hypot(px, py) > 0.25) [x, y] = [px, py];
      const pressed = (button: number): boolean => pad.buttons[button]?.pressed ?? false;
      if (pressed(0) && !this.wasPadDash) {
        this.isDashing = true;
        this.onPress();
      }
      this.wasPadDash = pressed(0);
      hold ||= pressed(2) || pressed(6);
      shoot ||= pressed(1) || pressed(7);
    }
    const length = Math.max(1, Math.hypot(x, y));
    return { x: x / length, y: y / length, shoot, hold, dash: this.isDashing };
  }

  /** The simulation has acted on the last dash. */
  spent(): void {
    this.isDashing = false;
  }
}

export class Words {
  private readonly title: HTMLElement;
  private readonly share: HTMLElement;
  private readonly ending: HTMLElement;
  private last = '';

  constructor(root: HTMLElement) {
    root.innerHTML = `
      <div class="title"><h1>Pluck</h1><p><b>Arrows</b> move <b>C</b> shoot <b>X</b> hold to catch, let go to throw <b>Z</b> dash</p></div>
      <div class="share"></div>
      <div class="ending"><h2>Awake</h2></div>`;
    [this.title, this.share, this.ending] = ['.title', '.share', '.ending'].map((name) =>
      root.querySelector<HTMLElement>(name)!,
    ) as [HTMLElement, HTMLElement, HTMLElement];
  }

  update({ phase, paint }: World): void {
    const now = `${phase} ${Math.floor(paint.share * 100)}`;
    if (now === this.last) return;
    this.last = now;
    this.title.classList.toggle('on', phase === 'title');
    this.share.classList.toggle('on', phase === 'play');
    this.ending.classList.toggle('on', phase === 'won');
    this.share.style.setProperty('--share', String(paint.share));
  }
}
