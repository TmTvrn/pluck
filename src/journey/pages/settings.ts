// How loud, how calm, how big, and which keys. Every change is written down at once.
import { KEY_LABELS, PAD, bindKey, keyName } from '../../engine/ui/index.ts';
import type { PadAct } from '../../engine/ui/index.ts';
import type { Picture } from '../../engine/view/index.ts';
import type { Shell } from '../shell.ts';
import { button } from './html.ts';

const PICTURES: Record<Picture, string> = { auto: 'Auto', low: 'Low', high: 'High' };
const LAYOUTS: Record<string, string> = { thumbs: 'Thumbs', fingers: 'Fingers', own: 'Your own' };
const PAD_LABELS: Record<PadAct, string> = { shoot: 'Shoot', hold: 'Catch', dash: 'Dash' };
/** What can be put on a key. M is for the sound. */
const FREE = /^(Key[A-LN-Z]|Digit[0-9]|Arrow(Up|Down|Left|Right)|Space|Shift(Left|Right))$/;

/** What the next key, or the next gamepad button, is for. */
interface Waits {
  key?: string;
  act?: PadAct;
}

export function showSettings(
  shell: Shell,
  back: () => void,
  start = '[name=volume]',
  waits: Waits = {},
): void {
  const { pages, settings } = shell;
  const redraw = (start: string): void => showSettings(shell, back, start, waits);
  const slider = (name: 'volume' | 'music' | 'shake' | 'rumble', label: string): string =>
    `<label>${label}<input type="range" name="${name}" min="0" max="100" step="5" value="${settings[name]}" style="--v:${settings[name]}"></label>`;
  const tick = (name: 'isCalm' | 'isBig', label: string): string =>
    `<label>${label}<input type="checkbox" name="${name}" ${settings[name] ? 'checked' : ''}></label>`;
  const key = ([code, label]: [string, string]): string =>
    `<button data-do="key" data-code="${code}"><i>${label}</i>${waits.key === code ? '…' : keyName(code)}</button>`;
  const act = ([act, label]: [string, string]): string => {
    const names = PAD.of(act as PadAct).map((each) => `<b>${PAD.name(each)}</b>`);
    return `<button data-do="act" data-act="${act}"><i>${label}</i>${waits.act === act ? '…' : names.join('')}</button>`;
  };
  pages.show(
    {
      name: 'settings sheet',
      html: `<section>
        <h2>Settings</h2>
        <div class="sliders">
          ${slider('volume', 'Sound')}${slider('music', 'Music')}${slider('shake', 'Screen shake')}${slider('rumble', 'Rumble')}
          <label>Picture${button('picture', PICTURES[settings.picture])}</label>
          ${tick('isCalm', 'Calm motion')}${tick('isBig', 'Bigger words')}
          ${canFill() ? `<label>Full screen${button('full', isFull() ? 'On' : 'Off')}</label>` : ''}
        </div>
        <div class="keys">${Object.entries(KEY_LABELS).map(key).join('')}</div>
        <div class="keys pads">
          <button data-do="layout"><i>Layout</i>${LAYOUTS[PAD.layout]}</button>${Object.entries(PAD_LABELS).map(act).join('')}</div>
        ${button('back', 'Done', { isMain: true })}
      </section>`,
      on: {
        back,
        full: (pressed) => {
          void toggleFull()
            .then((isOn) => (pressed.textContent = isOn ? 'On' : 'Off'))
            .catch(() => {});
        },
        picture: (pressed) => {
          const all = Object.keys(PICTURES) as Picture[];
          settings.choosePicture(all[(all.indexOf(settings.picture) + 1) % all.length]!);
          pressed.textContent = PICTURES[settings.picture];
        },
        layout: () => {
          PAD.turn();
          redraw('[data-do=layout]');
        },
        act: ({ dataset }) => {
          waits.act = dataset.act as PadAct;
          redraw(`[data-act=${dataset.act}]`);
        },
        key: ({ dataset }) => {
          waits.key = dataset.code!;
          redraw(`[data-code=${dataset.code}]`);
        },
      },
      back,
      pad: (pressed) => {
        const { act } = waits;
        if (!act) return false;
        delete waits.act;
        PAD.bind(act, pressed);
        redraw(`[data-act=${act}]`);
        return true;
      },
      key: ({ code }) => {
        const { key } = waits;
        if (!key) return false;
        delete waits.key;
        if (FREE.test(code)) bindKey(key, code);
        redraw(`[data-code=${key}]`);
        return true;
      },
    },
    start,
  );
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
