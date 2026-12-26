// The gamepad: whose it is and what is written on its buttons, which button does what, and what it holds right now.
import { save, saved } from './options.ts';

export type PadAct = 'shoot' | 'hold' | 'dash';
type Buttons = Record<PadAct, readonly number[]>;

/** Two ways to hold it. Every other one you make yourself, button by button. */
export const LAYOUTS: Readonly<Record<string, Buttons>> = {
  thumbs: { dash: [0], hold: [2, 6], shoot: [1, 7] },
  fingers: { dash: [0, 6], hold: [4], shoot: [5, 7] },
};
/** What may be given something to do. The cross moves you, and the menu button always stops the game. */
const FREE = new Set([0, 1, 2, 3, 4, 5, 6, 7, 10, 11]);

const NAMES = {
  xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'LS', 'RS'],
  playstation: ['✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'Create', 'Options', 'L3', 'R3'],
  deck: ['A', 'B', 'X', 'Y', 'L1', 'R1', 'L2', 'R2', 'View', 'Menu', 'L3', 'R3'],
  // The same places, other letters.
  nintendo: ['B', 'A', 'Y', 'X', 'L', 'R', 'ZL', 'ZR', '−', '+', 'LS', 'RS'],
} as const;
export type PadFamily = keyof typeof NAMES;

/** From what it calls itself. Through Steam everything calls itself an Xbox pad, except on the Deck, where the wrapper says so. */
export function familyOf(id: string, isDeck = false): PadFamily {
  if (/054c|playstation|dualsense|dualshock|sony|^wireless controller/i.test(id)) return 'playstation';
  if (/057e|nintendo|switch|joy-con/i.test(id)) return 'nintendo';
  // 11ff is what Steam puts in the place of any gamepad on Linux. That one is a Deck only when the wrapper says so.
  if (isDeck || (/28de|steam|valve/i.test(id) && !/11ff/i.test(id))) return 'deck';
  return 'xbox';
}

export class PadKeys {
  family: PadFamily = 'xbox';
  layout = 'thumbs';
  private buttons: Buttons = LAYOUTS.thumbs!;
  private readonly keep: (value: string) => void;

  constructor(kept = saved('pad'), keep = (value: string) => save('pad', value)) {
    this.keep = keep;
    if (kept && LAYOUTS[kept]) this.choose(kept);
    else if (kept) {
      const [dash, hold, shoot] = kept.split(',').map(Number);
      if ([dash, hold, shoot].every((button) => FREE.has(button!))) {
        this.layout = 'own';
        this.buttons = { dash: [dash!], hold: [hold!], shoot: [shoot!] };
      }
    }
  }

  of(act: PadAct): readonly number[] {
    return this.buttons[act];
  }

  /** The next way to hold it. */
  turn(): void {
    const all = Object.keys(LAYOUTS);
    this.choose(all[(all.indexOf(this.layout) + 1) % all.length]!);
    this.keep(this.layout);
  }

  private choose(layout: string): void {
    this.layout = layout;
    this.buttons = LAYOUTS[layout]!;
  }

  /** From now on this button does it. Whatever it did before takes the old one. */
  bind(act: PadAct, button: number): boolean {
    if (!FREE.has(button)) return false;
    const first = { dash: this.of('dash')[0]!, hold: this.of('hold')[0]!, shoot: this.of('shoot')[0]! };
    const other = (Object.keys(first) as PadAct[]).find((each) => first[each] === button);
    if (other) first[other] = first[act];
    first[act] = button;
    this.layout = 'own';
    this.buttons = { dash: [first.dash], hold: [first.hold], shoot: [first.shoot] };
    this.keep([first.dash, first.hold, first.shoot].join());
    return true;
  }

  name(button: number): string {
    return NAMES[this.family][button] ?? String(button);
  }

  nameOf(act: PadAct): string {
    return this.name(this.of(act)[0]!);
  }
}
export const PAD = new PadKeys();

/** Nothing below this, everything from the other on: a worn stick rests a little off its middle and never quite reaches the rim. */
const [REST, RIM] = [0.18, 0.94];
export function stick(x: number, y: number): { x: number; y: number } {
  const far = Math.hypot(x, y);
  if (far < REST) return { x: 0, y: 0 };
  const push = Math.min(1, (far - REST) / (RIM - REST));
  return { x: (x / far) * push, y: (y / far) * push };
}

/** A press of the stick counts again and again while it is held: [seconds before the second one, and between the others]. */
const AGAIN = [0.36, 0.11] as const;

/** Tells presses from holding, one gamepad at a time: the one you touched last. */
export class Pads {
  private readonly held = new Set<number>();
  private at = -1;
  private steer = -1;
  private steerFor = 0;

  /** The one in use, and which of its buttons have just gone down. The stick and the cross count as 12 to 15. */
  read(all: readonly (Gamepad | null)[], dt: number): { pad?: Gamepad; fresh: number[]; isTouched: boolean } {
    // Wheels, throttles and some keyboards say they are gamepads too, with a stick that lies at its end for ever. Only
    // when there is no proper one do they count.
    const any = all.filter((each): each is Gamepad => !!each?.connected);
    const proper = any.filter(({ mapping }) => mapping === 'standard');
    const here = proper.length ? proper : any;
    const isBusy = ({ axes, buttons }: Gamepad): boolean =>
      Math.hypot(axes[0] ?? 0, axes[1] ?? 0) > 0.4 || buttons.some(({ pressed }) => pressed);
    const pad =
      here.find((each) => each.index !== this.at && isBusy(each) && !this.held.size) ??
      here.find(({ index }) => index === this.at) ??
      here[0];
    if (!pad) {
      this.held.clear();
      this.at = -1;
      return { fresh: [], isTouched: false };
    }
    this.at = pad.index;
    const [px = 0, py = 0] = pad.axes;
    const now = new Set(pad.buttons.flatMap(({ pressed }, i) => (pressed ? [i] : [])));
    if (Math.abs(py) > 0.6 && Math.abs(py) >= Math.abs(px)) now.add(py < 0 ? 12 : 13);
    else if (Math.abs(px) > 0.6) now.add(px < 0 ? 14 : 15);
    const fresh = [...now].filter((button) => !this.held.has(button));
    const steer = [12, 13, 14, 15].find((button) => now.has(button)) ?? -1;
    if (steer !== this.steer) [this.steer, this.steerFor] = [steer, 0];
    else if (steer >= 0) {
      this.steerFor += dt;
      if (this.steerFor > AGAIN[0] + AGAIN[1]) {
        this.steerFor = AGAIN[0];
        fresh.push(steer);
      }
    }
    this.held.clear();
    for (const button of now) this.held.add(button);
    return { pad, fresh, isTouched: now.size > 0 || Math.hypot(px, py) > 0.3 };
  }
}
