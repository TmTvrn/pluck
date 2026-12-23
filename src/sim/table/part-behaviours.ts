import type { PartKind } from '../../model/index.ts';
import { drop, lane } from './banks.ts';
import { bumper, sling } from './bumpers.ts';
import { crystal } from './crystals.ts';
import { flipper } from './flippers.ts';
import type { PartBehaviour } from './part-behaviour.ts';
import { saucer } from './saucers.ts';
import { spinner } from './spinners.ts';
import { gate, post, wall } from './walls.ts';
import { well } from './wells.ts';

export const PART_BEHAVIOURS: Readonly<Record<PartKind, PartBehaviour>> = {
  bumper,
  sling,
  flipper,
  spinner,
  drop,
  saucer,
  post,
  wall,
  lane,
  well,
  crystal,
  gate,
};
