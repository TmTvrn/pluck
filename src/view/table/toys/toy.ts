import type * as THREE from 'three';
import type { Part } from '../../../model/index.ts';
import type { ToyColors } from './toy-colors.ts';

/** How a toy is moving, beyond what the simulation knows. */
export interface ToyMotion {
  /** Seconds since it was struck. */
  sinceHit: number;
  /** Which side of its line the blow came from. */
  hitSide: number;
  /** How far round it has turned. */
  spin: number;
  /** Follows the part's state, a moment behind. */
  easedState: number;
}

/** A part of the table as something to look at. */
export interface Toy {
  part: Part;
  /** Its place in the list, so that no two move in step. */
  number: number;
  /** Index in LAND_IDS. */
  land: number;
  /** The land whose colours it takes once awake. In the last land, that is the one poured there. */
  colorLand: number;
  /** How far it reaches from its x, y. */
  reach: number;
  motion: ToyMotion;
}

/** What a toy needs to know to be drawn. */
export interface ToyMoment {
  /** Seconds, and seconds since the last frame. */
  time: number;
  dt: number;
  calm: boolean;
  /** How awake its land is, 0..1. */
  alive: number;
  colors: ToyColors;
  /** Which of its land's two colours this toy came in. */
  dye: THREE.Color;
  /** The flipper that would swing if you pressed now. */
  readyFlipper: Part | undefined;
}

/** Puts one toy on the table for this frame. Each kind of part has one, made by the file named after it. */
export type DrawToy = (toy: Toy, moment: ToyMoment) => void;

/** A struck spring: 1 at the blow, then rings down. */
export const ringing = (sinceHit: number, frequency = 26, damping = 6): number =>
  sinceHit < 0 || sinceHit > 1.4 ? 0 : Math.exp(-sinceHit * damping) * Math.cos(sinceHit * frequency);

/** How far something stretched bows away from the side it was struck on, in units. */
export const bowing = (
  { sinceHit, hitSide }: ToyMotion,
  distance: number,
  frequency: number,
  damping: number,
): number => -hitSide * ringing(sinceHit, frequency, damping) * distance;
