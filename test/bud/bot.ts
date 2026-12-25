// Plays the Bud honestly: it only knows what can be seen, and only pushes the buttons you have.
import type { Intent } from '../../src/white/model/index.ts';
import { NO_INTENT } from '../../src/white/model/index.ts';
import type { BudGame } from '../../src/bud/sim/index.ts';

/** Whirls round the inner groove, shoots while the heart shows, and catches what comes near. */
export function play({ world, flower }: BudGame, canCatch = true): Intent {
  const { top, shots } = world;
  const away = Math.hypot(top.x, top.y) || 1;
  const [nx, ny] = [top.x / away, top.y / away];
  const isShowing = flower.mood === 'open' || flower.mood === 'reeling';
  // The inner groove: from there you aim at the heart by yourself, and no petal reaches it.
  const wanted = 500;
  const out = Math.max(-1, Math.min(1, (wanted - away) / 60));
  const near = shots.some(
    ({ kind, x, y }) => (kind === 'pellet' || kind === 'mote') && Math.hypot(x - top.x, y - top.y) < 190,
  );
  // Let go to throw when there is something worth hitting.
  const hold = canCatch && (near || (top.held > 0 && (!isShowing || top.held < 2) && top.held < 8));
  return {
    ...NO_INTENT,
    x: nx * out - ny * 0.75,
    y: ny * out + nx * 0.75,
    shoot: !hold && isShowing,
    hold,
  };
}
