// Everything is read as four keys, so a stick rolled round the ring behaves like fingers rolling over the arrows.
// A key is understood once, when it goes down, from where the top is then.
import type { Vec } from '../../../math/index.ts';
import type { Intent } from '../../model/index.ts';
import type { ArrowAxis, MotionNotes } from '../top/index.ts';

/** How far a stick must lean to count as an arrow, and to go on counting as one. */
const LEAN = { begin: 0.46, keep: 0.3 } as const;

export interface Press extends Vec {
  /** This arrow was held all along and its opposite has lifted: it means the swing it meant before. */
  resumedSwing?: number;
  /** A stick, or two arrows struck as one: the direction itself is what was meant. */
  isWhole?: boolean;
}
const NO_PRESSES: readonly Press[] = [];

/** The arrows that went down this tick. */
export function readArrows({ arrows, swing }: MotionNotes, intent: Intent): readonly Press[] {
  const x = arrowUnder(intent.x, arrows.x.held);
  const y = arrowUnder(intent.y, arrows.y.held);
  if (x === arrows.x.held && y === arrows.y.held) return NO_PRESSES;

  const wasLoose = !arrows.x.held && !arrows.y.held;
  const presses: Press[] = [];
  const pressX = moveAxis(arrows.x, x, swing.way);
  if (pressX) presses.push({ x, y: 0, ...pressX });
  const pressY = moveAxis(arrows.y, y, swing.way);
  if (pressY) presses.push({ x: 0, y, ...pressY });

  const isStick =
    intent.x !== 0 && intent.y !== 0 && Math.abs(Math.abs(intent.x) - Math.abs(intent.y)) >= 1e-6;
  const isChord = wasLoose && x !== 0 && y !== 0;
  const hasNewPress = presses.some((press) => press.resumedSwing === undefined);
  if (!hasNewPress || !(isStick || isChord)) return presses;
  const size = Math.hypot(intent.x, intent.y);
  return [{ x: intent.x / size, y: intent.y / size, isWhole: true }];
}

function arrowUnder(lean: number, held: number): number {
  const sign = Math.sign(lean);
  return Math.abs(lean) > (sign === held ? LEAN.keep : LEAN.begin) ? sign : 0;
}

/** Notes what an axis holds now. Returns what was pressed on it, if anything was. */
function moveAxis(axis: ArrowAxis, now: number, swingWay: number): Pick<Press, 'resumedSwing'> | undefined {
  const before = axis.held;
  if (now === before) return undefined;
  axis.held = now;
  if (!now) {
    axis.covered = 0;
    return undefined;
  }
  if (before && axis.covered === now) {
    axis.covered = 0;
    return { resumedSwing: axis.coveredSwing };
  }
  axis.covered = before;
  axis.coveredSwing = swingWay;
  return {};
}
