import './key-caps.css';
import type { Device, KeyCaps } from './words.ts';
import { KEY_NAMES, LEGEND } from './words.ts';

const ARROW = 'M-7.5 0L1-8V-3H7.5V3H1V8z';
const ARROW_KEYS = `<svg viewBox="0 0 84 20" class="arrows">${[0, 90, 180, 270]
  .map((angle, i) => `<path transform="translate(${10 + i * 21.3} 10) rotate(${angle})" d="${ARROW}"/>`)
  .join('')}</svg>`;

export const keyCap = (label: string): string => `<kbd>${label}</kbd>`;

const capsFor = (device: Device): KeyCaps => {
  const { move = ARROW_KEYS, field, surge, wear } = KEY_NAMES[device];
  return { move: keyCap(move), field: keyCap(field), surge: keyCap(surge), wear: keyCap(wear) };
};

/** The keys, buttons or fingers for each thing you can do, drawn as key caps. */
export const KEY_CAPS: Record<Device, KeyCaps> = {
  keys: capsFor('keys'),
  pad: capsFor('pad'),
  touch: capsFor('touch'),
};

/** The controls, as a short list. */
export function legend(device: Device): string {
  const rows = (['move', 'surge', 'field', 'wear'] as const).map(
    (verb) => `<li>${KEY_CAPS[device][verb]}<span>${LEGEND[verb]}</span></li>`,
  );
  return `<ul class="legend">${rows.join('')}</ul>`;
}
