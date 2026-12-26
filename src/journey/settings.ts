// How loud, how calm, how big, and which keys. Kept apart from the journey, so that a new journey changes none of it.
import { KEY_LABELS, PAD, bindKey, keyName, save, saved } from '../engine/ui/index.ts';
import type { PadAct } from '../engine/ui/index.ts';
import type { Picture } from '../engine/view/index.ts';
import type { Page } from './pages.ts';

interface Hears {
  setVolume(level: number): void;
  setMusic(level: number): void;
}

export class Settings {
  volume = percent('volume', 100);
  music = percent('music', 100);
  shake = percent('shake', 100);
  rumble = percent('rumble', 100);
  /** Auto finds the best picture the machine keeps up with. */
  picture = pictureOf(saved('picture'));
  onPicture: (picture: Picture) => void = () => {};
  /** So that the hand can tell how strong it is now. */
  onRumble: () => void = () => {};
  isCalm = (saved('calm') ?? String(matchMedia('(prefers-reduced-motion: reduce)').matches)) === 'true';
  isBig = saved('big') === 'true';
  private before = 100;
  private choosing?: string;
  private choosingPad?: PadAct;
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
    const slider = (name: 'volume' | 'music' | 'shake' | 'rumble', label: string): string =>
      `<label>${label}<input type="range" name="${name}" min="0" max="100" step="5" value="${this[name]}" style="--at:${this[name] / 100}"></label>`;
    const tick = (name: 'isCalm' | 'isBig', label: string): string =>
      `<label>${label}<input type="checkbox" name="${name}" ${this[name] ? 'checked' : ''}></label>`;
    const page: Page = {
      name: 'settings sheet',
      html: `<section>
        <h2>Settings</h2>
        <div class="sliders">
          ${slider('volume', 'Sound')}${slider('music', 'Music')}${slider('shake', 'Screen shake')}${slider('rumble', 'Rumble')}
          <label>Picture<button data-do="picture">${PICTURES[this.picture]}</button></label>
          ${tick('isCalm', 'Calm motion')}${tick('isBig', 'Bigger words')}
          ${canFill() ? `<label>Full screen<button data-do="full">${isFull() ? 'On' : 'Off'}</button></label>` : ''}
        </div>
        <div class="keys">${keys
          .map(
            (code) =>
              `<button data-do="key" data-code="${code}"><i>${KEY_LABELS[code as keyof typeof KEY_LABELS]}</i>${this.choosing === code ? '…' : keyName(code)}</button>`,
          )
          .join('')}</div>
        <div class="keys pads">
          <button data-do="layout"><i>Layout</i>${LAYOUT_NAMES[PAD.layout]}</button>${(
            Object.keys(PAD_LABELS) as PadAct[]
          )
            .map(
              (act) =>
                `<button data-do="act" data-act="${act}"><i>${PAD_LABELS[act]}</i>${
                  this.choosingPad === act
                    ? '…'
                    : PAD.of(act)
                        .map((button) => PAD.name(button))
                        .join(' ')
                }</button>`,
            )
            .join('')}</div>
        <button class="main" data-do="back">Done</button>
      </section>`,
      on: {
        back: () => page.back!(),
        full: (button) => {
          void toggleFull()
            .then((isOn) => (button.textContent = isOn ? 'On' : 'Off'))
            .catch(() => {});
        },
        picture: (button) => {
          const all = Object.keys(PICTURES) as Picture[];
          this.picture = all[(all.indexOf(this.picture) + 1) % all.length]!;
          button.textContent = PICTURES[this.picture];
          save('picture', this.picture);
          this.onPicture(this.picture);
        },
        layout: () => {
          PAD.turn();
          redraw(this.page(back, redraw), '[data-do=layout]');
        },
        act: ({ dataset }) => {
          this.choosingPad = dataset.act as PadAct;
          redraw(this.page(back, redraw), `[data-act=${dataset.act}]`);
        },
        key: ({ dataset }) => {
          this.choosing = dataset.code!;
          redraw(this.page(back, redraw), `[data-code=${dataset.code}]`);
        },
      },
      back: () => {
        delete this.choosing;
        delete this.choosingPad;
        back();
      },
      pad: (button) => {
        const { choosingPad } = this;
        if (!choosingPad) return false;
        delete this.choosingPad;
        PAD.bind(choosingPad, button);
        redraw(this.page(back, redraw), `[data-act=${choosingPad}]`);
        return true;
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
    if (name === 'volume' || name === 'music' || name === 'shake' || name === 'rumble') {
      input.style.setProperty('--at', String(Number(value) / 100));
      this[name] = Number(value);
      save(name, value);
      if (name === 'rumble') this.onRumble();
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

/** The desktop game has a window of its own to fill the screen with. */
const canFill = (): boolean => !!window.pluckDesktop || document.fullscreenEnabled;
const isFull = (): boolean => window.pluckDesktop?.isFull() ?? !!document.fullscreenElement;
async function toggleFull(): Promise<boolean> {
  if (window.pluckDesktop) return window.pluckDesktop.toggleFull();
  if (document.fullscreenElement) await document.exitFullscreen();
  else await document.documentElement.requestFullscreen();
  return isFull();
}
const PICTURES: Record<Picture, string> = { auto: 'Auto', low: 'Low', high: 'High' };
const LAYOUT_NAMES: Record<string, string> = { thumbs: 'Thumbs', fingers: 'Fingers', own: 'Your own' };
const PAD_LABELS: Record<PadAct, string> = { shoot: 'Shoot', hold: 'Catch', dash: 'Dash' };
const pictureOf = (kept: string | null): Picture => (kept === 'low' || kept === 'high' ? kept : 'auto');

function percent(key: string, otherwise: number): number {
  const kept = saved(key);
  const value = Number(kept);
  return kept === null || !Number.isFinite(value) ? otherwise : Math.min(100, Math.max(0, value));
}
