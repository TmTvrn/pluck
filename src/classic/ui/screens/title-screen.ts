import './title-screen.css';
import type { Input } from '../../input/index.ts';
import type { Device } from '../basics/index.ts';
import { KEY_CAPS, TITLE, legend, logo, makeLive } from '../basics/index.ts';

type Choice = 'new' | 'continue';
const LABELS: Record<Choice, string> = { new: TITLE.beginAgain, continue: TITLE.resume };

/** The name, what it is about, and where to begin. */
export class TitleScreen {
  private readonly screen = makeLive('title');
  readonly node = this.screen.node;
  private readonly input: Input;
  private choices: readonly Choice[] = ['new'];
  private picked = 0;
  private drawnFor: Device | undefined;

  constructor(input: Input) {
    this.input = input;
    this.screen.show(false);
  }

  get choice(): Choice {
    return this.choices[this.picked]!;
  }

  open(hasSave: boolean): void {
    this.choices = hasSave ? ['continue', 'new'] : ['new'];
    this.picked = 0;
    this.screen.show(true);
    this.draw();
  }

  close(): void {
    this.screen.show(false);
  }

  /** Draws the keys anew if the player has picked up something else. */
  update(): void {
    if (this.drawnFor !== this.input.device) this.draw();
  }

  moveChoice(): void {
    this.pick((this.picked + 1) % this.choices.length);
  }

  private draw(): void {
    const { device } = this.input;
    this.drawnFor = device;
    const key = device === 'touch' ? '' : KEY_CAPS[device].field;
    const buttons = this.choices.map((choice) => {
      const label = this.choices.length > 1 ? LABELS[choice] : TITLE.begin;
      return `<button class="moulded"><span>${label}</span>${key}</button>`;
    });
    this.node.innerHTML = `${logo()}<p>${TITLE.pitch}</p><nav>${buttons.join('')}</nav>${legend(device)}`;
    this.buttons().forEach((button, i) => {
      button.addEventListener('pointerenter', () => this.pick(i));
      button.addEventListener('click', () => {
        this.pick(i);
        this.input.onPress();
      });
    });
    this.markPicked();
  }

  private pick(index: number): void {
    if (index === this.picked) return;
    this.picked = index;
    this.markPicked();
  }

  private markPicked(): void {
    this.buttons().forEach((button, i) => {
      if (i === this.picked) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
    });
  }

  private buttons(): NodeListOf<HTMLButtonElement> {
    return this.node.querySelectorAll('button');
  }
}
