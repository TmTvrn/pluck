import './pause-card.css';
import type { Device } from '../basics/index.ts';
import { KEY_CAPS, MUTE_KEY, PAUSE, keyCap, legend, makeLive } from '../basics/index.ts';

/** The controls again, over a stopped game. */
export class PauseCard {
  private readonly screen = makeLive('pause');
  readonly node = this.screen.node;

  constructor() {
    this.screen.show(false);
  }

  open(device: Device): void {
    this.screen.setHtml(
      `<div class="card moulded"><h2>${PAUSE.heading}</h2>${legend(device)}<p>${waysOn(device)}</p></div>`,
    );
    this.screen.show(true);
  }

  close(): void {
    this.screen.show(false);
  }
}

function waysOn(device: Device): string {
  if (device === 'touch') return PAUSE.tapToGoOn;
  const goOn = `<span>${KEY_CAPS[device].field} ${PAUSE.goOn}</span>`;
  return device === 'keys' ? `${goOn}<span>${keyCap(MUTE_KEY)} ${PAUSE.sound}</span>` : goOn;
}
