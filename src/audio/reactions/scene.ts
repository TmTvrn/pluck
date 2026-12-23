import type { GameEvent, World } from '../../model/index.ts';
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

type EventType = GameEvent['type'];

/** The events in a union that can carry a given type, including those that share their shape with others. */
type EventOf<T extends EventType, E = GameEvent> = E extends { type: EventType }
  ? T extends E['type']
    ? E
    : never
  : never;

/** What to play when something happens. An event without an entry is silent. */
export type Reactions = { [T in EventType]?: (event: EventOf<T>, scene: Scene) => void };
