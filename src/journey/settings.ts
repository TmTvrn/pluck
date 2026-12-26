// How loud, how calm, how big, and which keys. Kept apart from the journey, so that a new journey changes none of it.
import { KEY_LABELS, bindKey, keyName, save, saved } from '../white/ui/index.ts';
import type { Page } from './pages.ts';

interface Hears {
  setVolume(level: number): void;
  setMusic(level: number): void;
}

export class Settings {
  volume = percent('volume', 100);
  music = percent('music', 100);
  shake = percent('shake', 100);
  isCalm = (saved('calm') ?? String(matchMedia('(prefers-reduced-motion: reduce)').matches)) === 'true';
  isBig = saved('big') === 'true';
  private before = 100;
  private choosing?: string;
  private readonly root: HTMLElement;
  private readonly sound: Hears;

  constructor(root: HTMLElement, sound: Hears) {
    this.root = root;
    this.sound = sound;
    this.apply();
  }

  mute(): void {
    if (this.volume) this.before = this.volume;
    this.volume = this.volume ? 0 : this.before;
    save('volume', String(this.volume));
    this.apply();
  }

  /** The page itself. It writes down every change at once. */
  page(back: () => void, redraw: (page: Page, start?: string) => void): Page {
    const keys = Object.keys(KEY_LABELS);
    const slider = (name: 'volume' | 'music' | 'shake', label: string): string =>
      `<label>${label}<input type="range" name="${name}" min="0" max="100" step="5" value="${this[name]}" style="--at:${this[name] / 100}"></label>`;
    const tick = (name: 'isCalm' | 'isBig', label: string): string =>
      `<label>${label}<input type="checkbox" name="${name}" ${this[name] ? 'checked' : ''}></label>`;
    const page: Page = {
      name: 'settings sheet',
      html: `<section>
        <h2>Settings</h2>
        <div class="sliders">
          ${slider('volume', 'Sound')}${slider('music', 'Music')}${slider('shake', 'Screen shake')}
          ${tick('isCalm', 'Calm motion')}${tick('isBig', 'Bigger words')}
          ${document.fullscreenEnabled ? `<label>Full screen<button data-do="full">${document.fullscreenElement ? 'On' : 'Off'}</button></label>` : ''}
        </div>
        <div class="keys">${keys
          .map(
            (code) =>
              `<button data-do="key" data-code="${code}"><i>${KEY_LABELS[code as keyof typeof KEY_LABELS]}</i>${this.choosing === code ? '…' : keyName(code)}</button>`,
          )
          .join('')}</div>
        <button class="main" data-do="back">Done</button>
      </section>`,
      on: {
        back: () => page.back!(),
        full: (button) => {
          const change = document.fullscreenElement
            ? document.exitFullscreen()
            : document.documentElement.requestFullscreen();
          void change
            .then(() => (button.textContent = document.fullscreenElement ? 'On' : 'Off'))
            .catch(() => {});
        },
        key: ({ dataset }) => {
          this.choosing = dataset.code!;
          redraw(this.page(back, redraw), `[data-code=${dataset.code}]`);
        },
      },
      back: () => {
        delete this.choosing;
        back();
      },
      key: (event) => {
        const { choosing } = this;
        if (!choosing) return false;
        delete this.choosing;
        if (/^(Key[A-LN-Z]|Digit[0-9]|Arrow(Up|Down|Left|Right)|Space|Shift(Left|Right))$/.test(event.code))
          bindKey(choosing, event.code);
        redraw(this.page(back, redraw), `[data-code=${choosing}]`);
        return true;
      },
    };
    return page;
  }

  /** Something on the page was moved. */
  hear(input: HTMLInputElement): void {
    const { name, value, checked } = input;
    if (name === 'volume' || name === 'music' || name === 'shake') {
      input.style.setProperty('--at', String(Number(value) / 100));
      this[name] = Number(value);
      save(name, value);
    } else if (name === 'isCalm' || name === 'isBig') {
      this[name] = checked;
      save(name === 'isCalm' ? 'calm' : 'big', String(checked));
    } else return;
    this.apply();
  }

  private apply(): void {
    this.root.classList.toggle('calm', this.isCalm);
    this.root.classList.toggle('big', this.isBig);
    this.sound.setVolume(this.volume / 100);
    this.sound.setMusic(this.music / 100);
  }
}

function percent(key: string, otherwise: number): number {
  const kept = saved(key);
  const value = Number(kept);
  return kept === null || !Number.isFinite(value) ? otherwise : Math.min(100, Math.max(0, value));
}
