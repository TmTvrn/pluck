import './actions.css';
import type { Power, Top } from '../../model/index.ts';
import { POWER_COLOR } from '../../theme/index.ts';
import type { Device } from '../basics/index.ts';
import { KEY_CAPS, WORN_NAMES, makeElement, makeLive, wornNow } from '../basics/index.ts';

/** Seconds from one surge to the next. */
const SURGE_COOLDOWN = 2.2;
/** Steps in which the surge key is seen to fill. */
const FILL_STEPS = 24;

/** Crystals that go on working while worn. The others are spent at once. */
const lastingPower = ({ worn }: Top): Power | undefined =>
  worn && worn.power !== 'bore' && worn.power !== 'burst' ? worn.power : undefined;

/** What your other two keys would do now: surge, and wear what you hold. */
export class Actions {
  readonly node = makeElement('actions');
  private readonly surge = makeLive('action surge', KEY_CAPS.keys.surge);
  private readonly wear = makeLive('action wear');

  constructor() {
    this.node.append(this.surge.node, this.wear.node);
  }

  update(top: Top, device: Device): void {
    this.updateSurge(top, device);
    this.updateWear(top, device);
  }

  /** Not yet. */
  refuseSurge(): void {
    this.surge.replay('no');
  }

  private updateSurge(top: Top, device: Device): void {
    if (device !== 'touch') this.surge.setHtml(KEY_CAPS[device].surge);
    const charge = 1 - Math.min(1, top.surgeCooldown / SURGE_COOLDOWN);
    const shownCharge = Math.round(charge * FILL_STEPS) / FILL_STEPS;
    this.surge.setStyle('--ready', String(shownCharge));
    this.surge.setData('state', shownCharge >= 1 ? 'ready' : '');
  }

  private updateWear(top: Top, device: Device): void {
    const inHand = top.held[top.held.length - 1]?.power;
    const worn = lastingPower(top);
    const key = device === 'touch' ? '' : KEY_CAPS[device].wear;
    if (inHand) this.showWear('ready', POWER_COLOR[inHand], `${key}<span>${WORN_NAMES[inHand]}</span>`);
    else if (worn) this.showWear('worn', POWER_COLOR[worn], `<span>${wornNow(worn)}</span>`);
    else this.showWear('', 'transparent', key);
  }

  private showWear(state: string, color: string, html: string): void {
    this.wear.setData('state', state);
    this.wear.setStyle('--color', color);
    this.wear.setHtml(html);
  }
}
