import type { EventOf, GameEvent, World } from '../../model/index.ts';
import type { LandBreath, Moment } from '../layers/index.ts';
import type { Instruments, Mixer } from '../mixer/index.ts';
import { FreeingSequence } from './freeing-sequence.ts';

/** What a reaction may read and use. */
export class Scene {
  readonly play: Instruments;
  readonly mixer: Mixer;
  readonly moment: Moment;
  readonly land: LandBreath;
  readonly freeing = new FreeingSequence();
  /** Catches at the last moment, one after another. Each rings a little higher. */
  hotStreak = 0;

  constructor(play: Instruments, mixer: Mixer, moment: Moment, land: LandBreath) {
    this.play = play;
    this.mixer = mixer;
    this.moment = moment;
    this.land = land;
  }

  get world(): World {
    return this.moment.world;
  }
}

/** What to play when something happens. An event without an entry is silent. */
export type Reactions = { [Type in GameEvent['type']]?: (event: EventOf<Type>, scene: Scene) => void };
