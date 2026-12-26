import './spin-dial.css';
import { TAU } from '../../../math/index.ts';
import type { World } from '../../model/index.ts';
import { spinMultiplier } from '../../sim/table/index.ts';
import { SPIN } from '../../sim/top/index.ts';
import { LABELS, LiveElement, makeLive, prefersCalm } from '../basics/index.ts';

const RADIUS = 46;
/** The dial covers three quarters of a circle. */
const SWEEP_DEGREES = 270;
const ARC_LENGTH = TAU * RADIUS * (SWEEP_DEGREES / 360);
/** Below this the dial warns. */
const LOW_SPIN = 0.2;
/** The spin shown moves in steps this many to a full dial. */
const STEPS = 200;
/** Turns of the knob for one turn of the top, which spins far too fast to follow. */
const KNOB_GEARING = 0.16;

const mark = (spin: number): string =>
  `<rect x="-2" y="-57.5" width="4" height="7" rx="2" transform="rotate(${spin * SWEEP_DEGREES - SWEEP_DEGREES / 2})"/>`;

const PICTURE = `
<svg viewBox="-64 -64 128 128">
  <circle class="base" r="61"/>
  <circle class="track" r="${RADIUS}" pathLength="4"/>
  <circle class="fill" r="${RADIUS}"/>
  <g class="mark">${mark(SPIN.rest)}${mark(SPIN.sing)}</g>
  <g class="knob"><circle r="33"/><path d="M0-33V-22M28.6 16.5L19 11M-28.6 16.5L-19 11"/></g>
</svg>
<b></b>`;

/** Your spin, and what it multiplies. */
export class SpinDial {
  private readonly dial = makeLive('dial', PICTURE);
  readonly node = this.dial.node;
  private readonly fill = new LiveElement(this.node.querySelector<SVGElement>('.fill')!);
  private readonly knob = new LiveElement(this.node.querySelector<SVGElement>('.knob')!);
  private readonly multiplier = new LiveElement(this.node.querySelector('b')!);

  constructor() {
    this.dial.setAttribute('role', 'meter');
    this.dial.setAttribute('aria-label', LABELS.spin);
  }

  update(world: World): void {
    const { spin, totalTurn } = world.top;
    const shownSpin = Math.round(spin * STEPS) / STEPS;
    const knobTurn = prefersCalm() ? 0 : totalTurn * KNOB_GEARING;
    this.fill.setStyle('stroke-dasharray', `${(shownSpin * ARC_LENGTH).toFixed(1)} 999`);
    this.knob.setStyle('transform', `rotate(${((knobTurn * 57.3) % 360).toFixed(0)}deg)`);
    this.multiplier.setHtml(`<small>×</small>${spinMultiplier(world)}`);
    this.dial.setData('state', spin >= SPIN.sing ? 'singing' : spin < LOW_SPIN ? 'low' : '');
    this.dial.setAttribute('aria-valuenow', String(Math.round(shownSpin * 100)));
  }

  showHit(): void {
    this.dial.replay('hurt');
  }

  showSinging(): void {
    this.dial.replay('sing');
  }
}
