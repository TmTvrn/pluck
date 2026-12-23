import './ending-card.css';
import type { World } from '../../model/index.ts';
import type { Device } from '../basics/index.ts';
import { ENDING, KEY_CAPS, logo, makeLive } from '../basics/index.ts';

/** The name again, and this time all of it moves. */
export class EndingCard {
  private readonly screen = makeLive('ending');
  readonly node = this.screen.node;

  constructor() {
    this.screen.show(false);
  }

  get isOpen(): boolean {
    return this.screen.isShown;
  }

  open({ score, time }: World, device: Device): void {
    const spinOn = device === 'touch' ? ENDING.tapToSpinOn : `${KEY_CAPS[device].field} ${ENDING.spinOn}`;
    const facts = [score.toLocaleString('en'), clockTime(time), spinOn];
    this.screen.setHtml(`${logo()}<p>${facts.map((fact) => `<span>${fact}</span>`).join('')}</p>`);
    this.screen.show(true);
  }

  close(): void {
    this.screen.show(false);
  }
}

const clockTime = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
