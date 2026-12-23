import type * as THREE from 'three';
import { angleOf } from '../../../math/index.ts';
import type { GameEvent, Hold, World } from '../../../model/index.ts';
import type { LandLook } from '../../../theme/index.ts';
import { LAND_LOOK } from '../../../theme/index.ts';
import { Debris, DustStream, GroundLamps, ImpactFeel, RubberRings } from '../pieces/index.ts';

/** Everything a reaction may use: the pieces it can throw about, the world it happens in, and what it must remember. */
export class ReactionContext {
  readonly debris: Debris;
  readonly rings: RubberRings;
  readonly lamps: GroundLamps;
  readonly dustStream: DustStream;
  readonly feel = new ImpactFeel();
  world!: World;
  /** The look of the land the player is in. */
  land: LandLook = LAND_LOOK.suede;
  /** Hot catches in a row. */
  hotStreak = 0;
  /** Counts down, in seconds, while the crystals of a volley are in the air. */
  volleyLeft = 0;
  /** How many of them have landed. */
  volleyHits = 0;
  /** World time at which the way to a new land was last shown. */
  landOpenedAt = -9;
  /** The Hold that is letting go right now, and how far along it is. */
  freeing: Freeing | undefined;

  constructor(scene: THREE.Scene) {
    // The order of these is the order they are drawn in.
    this.debris = new Debris(scene);
    this.rings = new RubberRings(scene);
    this.lamps = new GroundLamps(scene);
    this.dustStream = new DustStream(scene);
  }

  reset(world: World): void {
    this.look(world);
    this.debris.clear();
    this.rings.clear();
    this.lamps.clear();
    this.dustStream.reset(world);
    this.feel.reset();
    this.hotStreak = this.volleyLeft = this.volleyHits = 0;
    this.landOpenedAt = -9;
    this.freeing = undefined;
  }

  look(world: World): void {
    this.world = world;
    this.land = LAND_LOOK[world.currentLand];
  }

  findHold(id: string): Hold | undefined {
    return this.world.holds.find((hold) => hold.id === id);
  }

  /** The way the top is going, 0 up the screen. */
  get topHeading(): number {
    return angleOf(this.world.top.vx, this.world.top.vy);
  }
}

export interface Freeing {
  hold: Hold;
  ringsThrown: number;
  hasSentWave: boolean;
  untilNextMote: number;
}

/** The event of one type. Unlike Extract, it also finds a type that shares its fields with others. */
export type EventOf<T extends GameEvent['type'], E = GameEvent> = E extends { type: GameEvent['type'] }
  ? T extends E['type']
    ? E & { type: T }
    : never
  : never;

/** What happens on the ground when something happens in the game: one entry per kind of event. */
export type Reactions = {
  [T in GameEvent['type']]?: (event: EventOf<T>, context: ReactionContext) => void;
};
