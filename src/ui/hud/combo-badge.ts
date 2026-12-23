import './combo-badge.css';
import { inTheAir, makeLive } from '../basics/index.ts';

/** Hits since you last touched a rail, once there is more than one. */
export class ComboBadge {
  private readonly badge = makeLive('combo moulded');
  readonly node = this.badge.node;
  private count = 0;

  constructor() {
    this.badge.show(false);
  }

  reset(): void {
    this.count = 0;
    this.badge.show(false);
  }

  update(count: number): void {
    if (count === this.count) return;
    if (count > this.count && count > 1) {
      this.badge.setHtml(inTheAir(`<b>${count}</b>`));
      this.badge.replay('up');
    }
    this.count = count;
    this.badge.show(count > 1);
  }
}
