import type { HoldImpact, Minion, Shot, World } from '../../model/index.ts';
import type { Contact } from '../table/index.ts';

/** Adds a shot to the world once every shot now flying has moved. */
export type Launch = (shot: Shot) => void;

/** What one crystal does, thrown and worn. A new power is one of these and an entry in POWER_BEHAVIOURS. */
export interface PowerBehaviour {
  /** Size of the crystal in flight. */
  radius: number;
  /** How many cells it goes through; a hot one was caught at the last moment. */
  strength: { plain: number; hot: number };
  /** Seconds it lasts when worn. 0: it does all it does at once. */
  wornFor: number;
  /** It slips between the cells of a Hold as if they were not there. */
  passesCells?: boolean;

  // Each of these answers whether the shot flies on.
  strikeHold(world: World, shot: Shot, impact: HoldImpact, launch: Launch): boolean;
  strikeMinion(world: World, shot: Shot, minion: Minion, at: Contact, launch: Launch): boolean;
  /** Left out, it bounces off the dull parts of the table as off the springy ones. */
  strikeDullPart?(world: World, shot: Shot, at: Contact): boolean;

  /** What happens the moment it is put on. */
  putOn?(world: World, isHot: boolean): void;
  /** Each tick while it is worn. */
  whileWorn?(world: World): void;
}
