import './hold-pointer.css';
import type { Hold, World } from '../../model/index.ts';
import { nextHold } from '../../sim/world/index.ts';
import { LAND_LOOK } from '../../theme/index.ts';
import { makeLive } from '../basics/index.ts';
import type { Project } from './project.ts';

/** Closer to an edge than this, in pixels, a Hold counts as out of the picture. */
const VISIBLE_MARGIN = 60;
/** Pixels between the pointer and the sides, and the top and bottom. */
const SIDE_INSET = 52;
const END_INSET = 58;
/** On a wide screen the pointer rises over whatever is at the bottom, this far to either side of the middle. */
const DASHBOARD_HALF_WIDTH = 260;
const DASHBOARD_HEIGHT = 118;
const NARROW_SCREEN = 760;

const ARROW =
  '<svg viewBox="-30 -30 60 60"><path d="M0-22Q5-22 8-16L20 9Q23 17 14 17Q6 17 0 12Q-6 17-14 17Q-23 17-20 9L-8-16Q-5-22 0-22z"/></svg>';

/** The next Hold, when it is off the edge of the picture: a tab on the rim, in its colour. */
export class HoldPointer {
  private readonly pointer = makeLive('pointer', ARROW);
  readonly node = this.pointer.node;

  constructor() {
    this.pointer.show(false);
  }

  update(world: World, awake: Hold | undefined, project: Project): void {
    const hold = world.phase === 'play' && !awake ? nextHold(world) : undefined;
    if (!hold || isInPicture(hold, project)) {
      this.pointer.show(false);
      return;
    }
    this.pointer.show(true);
    this.pointer.setStyle('--color', LAND_LOOK[hold.land].hold);
    this.pointer.setStyle('transform', rimPlacement(world, hold, project));
  }
}

function isInPicture(hold: Hold, project: Project): boolean {
  const { x, y } = project(hold.x, hold.y, 40);
  return (
    x > VISIBLE_MARGIN &&
    x < innerWidth - VISIBLE_MARGIN &&
    y > VISIBLE_MARGIN &&
    y < innerHeight - VISIBLE_MARGIN
  );
}

/** Where the line from the top toward a Hold leaves the screen, as a CSS transform. */
function rimPlacement({ top }: World, hold: Hold, project: Project): string {
  // Behind the lens a projection turns inside out, so the bearing comes from a point close by on the ground.
  const here = project(top.x, top.y, 20);
  const ahead = project(top.x + (hold.x - top.x) * 0.08, top.y + (hold.y - top.y) * 0.08, 20);
  const dx = ahead.x - here.x;
  const dy = ahead.y - here.y;
  const centreX = innerWidth / 2;
  const centreY = innerHeight / 2;
  const reach = Math.min(
    (centreX - SIDE_INSET) / Math.abs(dx || 1e-3),
    (centreY - END_INSET) / Math.abs(dy || 1e-3),
  );
  const isOverDashboard = dy > 0 && Math.abs(dx * reach) < DASHBOARD_HALF_WIDTH && innerWidth > NARROW_SCREEN;
  const x = centreX + dx * reach;
  const y = centreY + dy * reach - (isOverDashboard ? DASHBOARD_HEIGHT : 0);
  const degrees = Math.atan2(dx, -dy) * 57.3;
  return `translate(${x.toFixed(0)}px, ${y.toFixed(0)}px) rotate(${degrees.toFixed(0)}deg)`;
}
