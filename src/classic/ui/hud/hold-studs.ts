import './hold-studs.css';
import type { Hold, World } from '../../model/index.ts';
import { LAND_LOOK } from '../../theme/index.ts';
import { LABELS, makeElement, makeLive } from '../basics/index.ts';

/** Seconds the empty row stays after a Hold has let go. */
const FAREWELL = 1.8;

/** What a Hold has left: a row of studs along the top, one for each blow it can take. */
export class HoldStuds {
  private readonly row = makeLive('studs');
  readonly node = this.row.node;
  private studs: HTMLElement[] = [];
  private drawnFor: Hold | undefined;
  private left = -1;
  private leaving: Hold | undefined;
  private farewellLeft = 0;

  constructor() {
    this.row.show(false);
  }

  reset(): void {
    this.drawnFor = this.leaving = undefined;
  }

  sayFarewell(hold: Hold | undefined): void {
    this.leaving = hold;
    this.farewellLeft = FAREWELL;
  }

  cutFarewellShort(): void {
    this.leaving = undefined;
  }

  showHit(): void {
    this.row.replay('hit');
  }

  update(world: World, awake: Hold | undefined, dt: number): void {
    if (this.leaving) {
      this.farewellLeft -= dt;
      if (this.farewellLeft <= 0) this.leaving = undefined;
    }
    const isFighting = world.phase === 'play' || world.phase === 'down';
    const hold = this.leaving ?? (isFighting ? awake : undefined);
    this.row.show(hold !== undefined);
    if (!hold) return;
    if (hold !== this.drawnFor || hold.organ.maxHp !== this.studs.length) this.drawRow(hold);
    this.fill(Math.ceil(hold.organ.hp));
  }

  private drawRow(hold: Hold): void {
    this.drawnFor = hold;
    this.left = -1;
    this.studs = Array.from({ length: hold.organ.maxHp }, () => makeElement('', '', 'i'));
    this.node.replaceChildren(...this.studs);
    this.row.setStyle('--color', LAND_LOOK[hold.land].hold);
    this.row.setStyle('--count', String(hold.organ.maxHp));
    this.row.setAttribute('role', 'meter');
    this.row.setAttribute('aria-label', LABELS.holdStrength);
  }

  private fill(left: number): void {
    if (left === this.left) return;
    this.left = left;
    this.studs.forEach((stud, i) => (stud.dataset.out = i < left ? '0' : '1'));
    this.row.setAttribute('aria-valuenow', String(left));
  }
}
