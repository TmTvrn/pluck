// Hands and words. Split into small focused modules; this is the front door for main.ts.
import './ui.css';
export { computeDanger } from './danger.ts';
export { Hands } from './hands.ts';
export { Words } from './words.ts';
export { COUNTED, clock } from './ending.ts';
export { amount, placeFor } from './purse.ts';
export { PAD, PadKeys, Pads, familyOf, stick } from './pad.ts';
export type { PadAct } from './pad.ts';
export { KEY_LABELS, bindKey, keyName, save, saved } from './options.ts';
