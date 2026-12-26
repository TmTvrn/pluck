// One page of buttons at a time, for keys, pad, mouse and touch alike. The arrows go to the nearest button that way, so a
// row, a column and a grid all work without saying which they are.
import { PAD as BUTTONS } from '../../engine/ui/index.ts';

export interface Page {
  name: string;
  html: string;
  /** What each `data-do` button does. */
  on: Record<string, (button: HTMLElement) => void>;
  /** Escape, or B. */
  back?: () => void;
  /** Left and right, for pages that turn. Then the arrows up and down go through the buttons. */
  turn?: (step: number) => void;
  /** Any other key. True when it was used. */
  key?: (event: KeyboardEvent) => boolean;
  /** The same for a gamepad button. */
  pad?: (button: number) => boolean;
  /** The button you are on now. */
  onto?: (button: HTMLElement) => void;
}

type Way = 'up' | 'down' | 'left' | 'right';
const KEYS: Record<string, Way> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  KeyW: 'up',
  KeyS: 'down',
  KeyA: 'left',
  KeyD: 'right',
};
const PAD: Record<number, Way> = { 12: 'up', 13: 'down', 14: 'left', 15: 'right' };

export class Pages {
  open?: Page;
  /** You moved to another button, or pressed one: for the sound of it. */
  onTap: (isPress: boolean, step: number) => void = () => {};
  /** A page is on its way out: nothing can be pressed. */
  isShut = false;
  private readonly box: HTMLElement;
  private at?: HTMLElement;

  constructor(root: HTMLElement) {
    this.box = document.createElement('div');
    this.box.className = 'page';
    root.append(this.box);
    addEventListener('keydown', (event) => this.key(event), true);
    this.box.addEventListener('click', (event) => {
      const button = (event.target as Element).closest<HTMLElement>('[data-do]');
      if (button) this.press(button);
    });
    this.box.addEventListener('pointermove', (event) => {
      // What comes to lie under an arrow that rests was not meant.
      if (event.pointerType !== 'mouse' || !(event.movementX || event.movementY)) return;
      const button = (event.target as Element).closest<HTMLElement>('button');
      if (button) this.to(button);
    });
    this.box.addEventListener('focusin', (event) => this.mark(event.target as HTMLElement));
  }

  show(page: Page, start = '.main'): void {
    this.open = page;
    this.box.className = 'page on ' + page.name;
    this.box.innerHTML = page.html + '<p class="legend" aria-hidden="true"></p>';
    this.legend();
    document.body.dataset.page = page.name;
    this.to(this.box.querySelector<HTMLElement>(start) ?? this.all()[0]);
  }

  /** What the gamepad you hold calls the buttons that count here. */
  legend(): void {
    const { open } = this;
    const box = this.box.querySelector('.legend');
    if (!open || !box) return;
    const row: [string, string][] = [[BUTTONS.name(0), 'Choose']];
    if (open.back) row.push([BUTTONS.name(1), 'Back']);
    if (open.turn) row.push([`${BUTTONS.name(4)} ${BUTTONS.name(5)}`, 'Turn']);
    const text = row.map(([button, what]) => `<b>${button}</b>${what}`).join('');
    if (box.innerHTML !== text) box.innerHTML = text;
  }

  close(): void {
    if (!this.open) return;
    delete this.open;
    delete this.at;
    this.box.className = 'page';
    this.box.innerHTML = '';
    delete document.body.dataset.page;
  }

  find<T extends HTMLElement>(which: string): T | null {
    return this.box.querySelector<T>(which);
  }

  /** As if the button you are on were pressed. */
  press(button = this.at): void {
    if (!this.open || this.isShut || !button) return;
    this.onTap(true, button.classList.contains('main') ? 6 : 3);
    if (button instanceof HTMLInputElement) {
      if (button.type === 'checkbox') button.click();
      return;
    }
    this.open.on[button.dataset.do ?? '']?.(button);
  }

  back(): void {
    if (this.isShut || !this.open?.back) return;
    this.onTap(true, 1);
    this.open.back();
  }

  /** A gamepad button, the stick counting as 12 to 15. */
  pad(button: number): void {
    if (!this.isShut && this.open?.pad?.(button)) return;
    const way = PAD[button];
    if (way) this.go(way);
    else if (button === 4 || button === 5) {
      if (!this.isShut) this.open?.turn?.(button === 4 ? -1 : 1);
    } else if (button === 0) this.press();
    else if (button === 1 || button === 9) this.back();
  }

  private key(event: KeyboardEvent): void {
    const { open } = this;
    if (!open || event.metaKey || event.ctrlKey || event.altKey) return;
    // Tab still goes round as it does on any page.
    if (event.code === 'Tab') return;
    event.stopImmediatePropagation();
    document.body.classList.remove('touch', 'pad');
    if (/^F\d+$/.test(event.code)) return;
    event.preventDefault();
    if (this.isShut) return;
    if (open.key?.(event)) return;
    const way = KEYS[event.code];
    if (way) this.go(way);
    else if (event.repeat) return;
    else if (['Enter', 'NumpadEnter', 'Space', 'KeyZ', 'KeyC'].includes(event.code)) this.press();
    else if (['Escape', 'Backspace', 'KeyX', 'KeyP'].includes(event.code)) this.back();
  }

  private go(way: Way): void {
    const { open } = this;
    if (!open || this.isShut) return;
    const step = way === 'left' || way === 'up' ? -1 : 1;
    const isAcross = way === 'left' || way === 'right';
    if (isAcross && open.turn) return open.turn(step);
    const { at } = this;
    if (isAcross && at instanceof HTMLInputElement && at.type === 'range') {
      at[step < 0 ? 'stepDown' : 'stepUp'](2);
      at.dispatchEvent(new Event('input', { bubbles: true }));
      this.onTap(false, 1 + Math.round(Number(at.value) / 10));
      return;
    }
    const all = this.all();
    if (!at || !all.includes(at)) return this.to(all[0]);
    // Left and right move a slider, so up and down go through all of them, wherever they stand.
    if (!isAcross && at.closest('.sliders'))
      return this.to(all[(all.indexOf(at) + step + all.length) % all.length]);
    const from = middle(at);
    let best: HTMLElement | undefined;
    let least = Infinity;
    for (const each of all) {
      if (each === at) continue;
      const to = middle(each);
      const [dx, dy] = [to.x - from.x, to.y - from.y];
      const [along, aside] = isAcross ? [dx * step, Math.abs(dy)] : [dy * step, Math.abs(dx)];
      if (along < 6) continue;
      const cost = along + aside * 2.4;
      if (cost < least) [best, least] = [each, cost];
    }
    // Past the end you come in again at the other side.
    this.to(best ?? all[(all.indexOf(at) + step + all.length) % all.length]);
  }

  private to(button?: HTMLElement): void {
    if (!button) return;
    this.mark(button);
    button.focus({ preventScroll: false });
  }

  private mark(button: HTMLElement): void {
    if (!button.matches('button, input') || this.at === button) return;
    // Not when a page has only just come up.
    if (this.at?.isConnected) this.onTap(false, 1 + Math.max(0, this.all().indexOf(button)));
    this.at?.classList.remove('at');
    this.at = button;
    button.classList.add('at');
    this.open?.onto?.(button);
  }

  private all(): HTMLElement[] {
    return [...this.box.querySelectorAll<HTMLElement>('button, input')].filter(
      (each) => each.offsetParent && !(each as HTMLButtonElement).disabled,
    );
  }
}

function middle(it: HTMLElement): { x: number; y: number } {
  const { left, top, width, height } = it.getBoundingClientRect();
  return { x: left + width / 2, y: top + height / 2 };
}
