import './veil.css';
import type { World } from '../../model/index.ts';
import { TOPPLE_TIME } from '../../sim/world/index.ts';
import { makeLive } from '../basics/index.ts';

/** Seconds before you are set upright at which the dark closes. */
const CLOSES_BEFORE = 0.45;

/** Darkness over the moment you are put back. */
export class Veil {
  private readonly veil = makeLive('veil');
  readonly node = this.veil.node;

  constructor() {
    this.veil.show(false);
  }

  update({ phase, phaseTime }: World): void {
    this.veil.show(phase === 'down' && phaseTime > TOPPLE_TIME - CLOSES_BEFORE);
  }
}
