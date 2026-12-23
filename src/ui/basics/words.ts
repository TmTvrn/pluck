// Every word the player reads, except the few the Holds say themselves: those belong to their behaviour, in the simulation.
import type { Input } from '../../input/index.ts';
import type { LandId, Power } from '../../model/index.ts';

export type Device = Input['device'];

/** What the player can do, whatever they hold in their hands. */
export type Verb = 'move' | 'field' | 'surge' | 'wear';

/** What to press for each. Without a name for moving, the arrow keys are drawn. */
export const KEY_NAMES: Record<Device, Record<Exclude<Verb, 'move'>, string> & { move?: string }> = {
  keys: { surge: 'Z', field: 'X', wear: 'C' },
  pad: { move: 'Stick', surge: 'B', field: 'A', wear: 'Y' },
  touch: { move: 'Left thumb', surge: 'Tap right', field: 'Hold right', wear: 'Second finger' },
};
export const MUTE_KEY = 'M';

export const TITLE = {
  name: 'Unstill',
  pitch: 'Something is holding everything still. It missed you.',
  begin: 'Begin',
  resume: 'Continue',
  beginAgain: 'Begin again',
};

export const LEGEND: Record<Verb, string> = {
  move: 'ride, steer',
  surge: 'surge, flip',
  field: 'catch, let go to throw',
  wear: 'wear it instead',
};

export const PAUSE = {
  heading: 'Paused',
  goOn: 'go on',
  sound: 'sound',
  tapToGoOn: 'Tap to go on',
};

export const ENDING = {
  spinOn: 'spin on',
  tapToSpinOn: 'Tap to spin on',
};

/** Read aloud by screen readers. */
export const LABELS = {
  spin: 'Spin',
  holdStrength: 'Hold',
};

export const LAND_NAMES: Record<LandId, string> = {
  suede: 'Suede',
  gill: 'Gill',
  pith: 'Pith',
  marrow: 'Marrow',
  tendon: 'Tendon',
  plaster: 'Plaster',
};

/** What each crystal does when worn. */
export const WORN_NAMES: Record<Power, string> = {
  push: 'shell',
  split: 'blades',
  bore: 'dash',
  burst: 'shockwave',
  mend: 'wind up',
};
export const wornNow = (power: Power): string => `${WORN_NAMES[power]} on`;

export const inTheAir = (count: string): string => `${count} in the air`;

/** What is understood as each Hold lets go. The last is left for the end. */
export const THOUGHTS: Record<string, string> = {
  looker: 'It only wanted to keep you in sight.',
  listener: 'It was afraid of missing the last sound.',
  gulper: 'It was never hungry. Only empty.',
  throb: 'It thought that to rest was to stop.',
  clutch: 'An open hand can still be held.',
};
export const LAST_THOUGHT = 'Nothing was lost. It only moved.';

/** How to draw the key for each verb. */
export type KeyCaps = Record<Verb, string>;

/** Lessons, with the keys drawn into them. */
export const HINTS = {
  move: (key: KeyCaps) => `${key.move} swing round the rail`,
  throw: (key: KeyCaps) => `Let go of ${key.field} to throw it back`,
  catch: (key: KeyCaps) => `Hold ${key.field} to catch crystal. Never black glass`,
  flip: (key: KeyCaps) => `${key.surge} flip`,
  open: () => 'Shut tight. Strike when the lamps round it light up',
  wear: (key: KeyCaps) => `Still holding ${key.field}, press ${key.wear} to wear it`,
  'lane-change': () => 'Push in or out to change rails',
  'let-go': () => 'Push outward to let go of the rail',
  surge: (key: KeyCaps) => `${key.surge} surge. Bounce off everything`,
} satisfies Record<string, (key: KeyCaps) => string>;
