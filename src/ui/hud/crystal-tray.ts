import './crystal-tray.css';
import type { Held } from '../../model/index.ts';
import { GEM_PICTURES, makeElement, makeLive } from '../basics/index.ts';

const SLOTS = 3;

/** The crystals you carry, oldest first. */
export class CrystalTray {
  readonly node = makeElement('tray moulded');
  private readonly slots = Array.from({ length: SLOTS }, () => makeLive('slot'));

  constructor() {
    this.node.append(...this.slots.map((slot) => slot.node));
  }

  update(held: readonly Held[]): void {
    this.slots.forEach((slot, i) => {
      const crystal = held[i];
      const contents = crystal ? crystal.power + (crystal.hot ? '!' : '') : '';
      if (slot.data('gem') === contents) return;
      slot.setData('gem', contents);
      slot.setHtml(crystal ? GEM_PICTURES[crystal.power] : '');
      slot.setData('hot', crystal?.hot ? '1' : '0');
      if (crystal) slot.replay('in');
    });
  }
}
