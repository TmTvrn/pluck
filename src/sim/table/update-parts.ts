import type { Part, World } from '../../model/index.ts';
import { listIndex } from '../../model/index.ts';
import { PART_BEHAVIOURS } from './part-behaviours.ts';
import { updateCombo } from './scoring.ts';

/** Share of a full glow lost each second. */
const FADE = 2.5;

const changingParts = listIndex((parts: readonly Part[]) =>
  parts.filter((part) => PART_BEHAVIOURS[part.kind].update),
);

export function updateParts(world: World, dt: number): void {
  updateCombo(world);
  for (const part of world.parts) if (part.lit > 0) part.lit = Math.max(0, part.lit - dt * FADE);
  for (const part of changingParts(world.parts)) PART_BEHAVIOURS[part.kind].update!(world, part, dt);
}
