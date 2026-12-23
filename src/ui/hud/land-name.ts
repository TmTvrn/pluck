import './land-name.css';
import type { LandId } from '../../model/index.ts';
import { LAND_LOOK } from '../../theme/index.ts';
import { LAND_NAMES, makeLive } from '../basics/index.ts';

const SECONDS_SHOWN = 2.8;

/** The name of a land, for a moment, as you come into it. */
export class LandName {
  private readonly name = makeLive('land-name');
  readonly node = this.name.node;
  private secondsLeft = 0;

  constructor() {
    this.name.show(false);
  }

  reset(): void {
    this.secondsLeft = 0;
    this.name.show(false);
  }

  announce(land: LandId): void {
    this.name.setHtml(LAND_NAMES[land]);
    this.name.setStyle('--color', LAND_LOOK[land].ridge);
    this.name.show(true);
    this.secondsLeft = SECONDS_SHOWN;
  }

  update(dt: number): void {
    if (this.secondsLeft <= 0) return;
    this.secondsLeft -= dt;
    if (this.secondsLeft <= 0) this.name.show(false);
  }
}
