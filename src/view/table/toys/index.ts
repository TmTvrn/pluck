// Every kind of toy on the table. A new kind of part is one new file here and one line below.
import type { PartKind } from '../../../model/index.ts';
import { makeBumper } from './bumper.ts';
import { makeCrystal } from './crystal.ts';
import { makeDropTarget } from './drop-target.ts';
import { makeFlipper } from './flipper.ts';
import { makeGate } from './gate.ts';
import type { DrawLamp } from './lamp.ts';
import { makeLamp } from './lamp.ts';
import { makeLane } from './lane.ts';
import { makeLenses } from './lenses.ts';
import { Pegs } from './pegs.ts';
import { makePost } from './post.ts';
import { makeSaucer } from './saucer.ts';
import { makeSling } from './sling.ts';
import { makeSpinner } from './spinner.ts';
import type { DrawToy } from './toy.ts';
import { makeWell } from './well.ts';
import type { Workshop } from './workshop.ts';

export { LandDyes, colorLandOf } from './toy-colors.ts';
export type { DrawToy, Toy, ToyMoment } from './toy.ts';
export { Workshop } from './workshop.ts';

/** Parts that are drawn afresh each frame. Walls never move, and are built once in guide-rails.ts. */
export type ToyKind = Exclude<PartKind, 'wall'>;

export function makeToys(workshop: Workshop): { drawToy: Record<ToyKind, DrawToy>; drawLamp: DrawLamp } {
  const pegs = new Pegs(workshop);
  const lenses = makeLenses(workshop);
  return {
    drawToy: {
      bumper: makeBumper(workshop),
      sling: makeSling(workshop, pegs),
      flipper: makeFlipper(workshop),
      spinner: makeSpinner(workshop, pegs),
      drop: makeDropTarget(workshop),
      saucer: makeSaucer(workshop, lenses),
      post: makePost(pegs),
      lane: makeLane(workshop, lenses),
      well: makeWell(workshop),
      crystal: makeCrystal(workshop),
      gate: makeGate(workshop, pegs),
    },
    drawLamp: makeLamp(lenses),
  };
}
