// The songs of the lands, as plain numbers. All keep to the five notes of the hit chimes, or a passing neighbour.

export type Tone =
  'marimba' | 'glass' | 'bass' | 'kick' | 'shaker' | 'clack' | 'flute' | 'harp' | 'string' | 'bowed';
export interface Note {
  tone: Tone;
  /** Sixteenths from the start of the bar. */
  step: number;
  /** Semitones above the G below middle C. */
  pitch: number;
  level: number;
}
export type Mode = 'wander' | 'fight';

export interface Song {
  /** Sixteenths in a bar: 16 marches, 12 dances. */
  steps: number;
  /** Beats a minute at rest. */
  pace: Record<Mode, number>;
  /** Four roots, each with the notes that go with it. */
  chords: Record<Mode, readonly (readonly number[])[]>;
  /** Which step of the bar plays which note of the chord: a phrase of four bars that answers itself. -1 rests. */
  phrase: readonly (readonly number[])[];
  /** The restless figure under a fight, and who plays it. */
  drive: readonly number[];
  driver: Tone;
  lead: Tone;
  pad: Tone;
  /** A quiet rolling harp under everything. */
  roll?: readonly number[];
  beat: {
    /** After the first beat: with the band, without it, and once more with it. */
    bass: readonly [number, number, number];
    kick: readonly number[];
    /** One more kick in even bars, and in odd ones. */
    push: readonly [number, number];
    shaker: readonly number[];
    clack: readonly number[];
    /** Louder in the drive. */
    strong: readonly number[];
    /** Kicks only for the wildest moments. */
    more: readonly number[];
  };
}

/** The white world: marimba and glass, a little shy, then marching. */
export const WHITE_SONG: Song = {
  steps: 16,
  pace: { wander: 100, fight: 126 },
  chords: {
    // G, Em, C with its ninth, D without its third.
    wander: [
      [0, 4, 7, 12, 16],
      [-3, 4, 7, 9, 16],
      [-7, 4, 9, 14, 16],
      [-5, 2, 7, 14, 19],
    ],
    // Em, C, Em, D: darker, and it keeps leaning forward.
    fight: [
      [-3, 4, 9, 16, 21],
      [-7, 4, 9, 14, 21],
      [-3, 7, 9, 16, 19],
      [-5, 2, 7, 14, 19],
    ],
  },
  phrase: [
    [1, -1, -1, 2, -1, -1, 3, -1, -1, -1, 2, -1, 4, -1, -1, -1],
    [1, -1, -1, 2, -1, -1, 3, -1, 2, -1, -1, -1, -1, -1, 1, -1],
    [2, -1, -1, 3, -1, -1, 4, -1, -1, -1, 3, -1, 2, -1, 3, -1],
    [4, -1, -1, 3, -1, -1, 2, -1, 1, -1, -1, -1, -1, -1, -1, -1],
  ],
  drive: [0, 1, 2, 1, 3, 1, 2, 1, 0, 1, 2, 1, 4, 2, 3, 1],
  driver: 'marimba',
  lead: 'marimba',
  pad: 'glass',
  beat: {
    bass: [6, 10, 12],
    kick: [0, 8],
    push: [6, 11],
    shaker: [2, 6, 10, 14],
    clack: [4, 12],
    strong: [0, 4, 8, 12],
    more: [4, 12, 14],
  },
};

/** The garden: a waltz for a flute with a harp under it. In the fight it turns into a gallop. */
const GARDEN_SONG: Song = {
  steps: 12,
  pace: { wander: 92, fight: 118 },
  chords: {
    wander: [
      [0, 7, 9, 16, 19],
      [-7, 4, 9, 14, 21],
      [-3, 4, 9, 16, 19],
      [-5, 2, 9, 14, 19],
    ],
    fight: [
      [-3, 4, 9, 16, 19],
      [-5, 2, 7, 14, 21],
      [-7, 4, 9, 16, 21],
      [-3, 4, 7, 14, 16],
    ],
  },
  phrase: [
    [3, -1, -1, -1, 2, -1, 1, -1, -1, -1, 2, -1],
    [3, -1, -1, -1, -1, -1, 4, -1, 3, -1, -1, -1],
    [4, -1, -1, -1, 3, -1, 2, -1, -1, -1, 3, -1],
    [2, -1, -1, -1, -1, -1, 1, -1, -1, -1, -1, -1],
  ],
  drive: [0, 2, 3, 1, 2, 3, 0, 2, 4, 1, 3, 2],
  driver: 'harp',
  lead: 'flute',
  pad: 'glass',
  roll: [0, -1, 1, -1, 2, -1, 3, -1, 2, -1, 1, -1],
  beat: {
    bass: [6, 8, 9],
    kick: [0, 6],
    push: [9, 10],
    shaker: [4, 8],
    clack: [3, 9],
    strong: [0, 3, 6, 9],
    more: [3, 9, 11],
  },
};

/** The loom: plucked strings that trip over each other, a bow held long underneath, and the shuttle going to and fro. */
const LOOM_SONG: Song = {
  steps: 16,
  pace: { wander: 88, fight: 128 },
  chords: {
    wander: [
      [-3, 4, 9, 12, 16],
      [-3, 2, 7, 14, 16],
      [-7, 4, 9, 12, 19],
      [-5, 2, 7, 12, 14],
    ],
    fight: [
      [-3, 4, 9, 16, 21],
      [-3, 2, 9, 14, 21],
      [-7, 4, 9, 16, 19],
      [-5, 2, 7, 14, 21],
    ],
  },
  phrase: [
    [1, -1, 2, 3, -1, 2, -1, -1, 4, -1, -1, 3, -1, -1, 2, -1],
    [1, -1, 2, 3, -1, 2, -1, -1, -1, -1, 1, -1, -1, -1, -1, -1],
    [2, -1, 3, 4, -1, 3, -1, -1, 2, -1, -1, 3, -1, -1, 4, -1],
    [3, -1, -1, 2, -1, -1, 1, -1, -1, -1, -1, -1, 2, 1, -1, -1],
  ],
  drive: [0, 2, 1, 0, 3, 1, 0, 2, 1, 0, 4, 1, 0, 3, 2, 1],
  driver: 'string',
  lead: 'string',
  pad: 'bowed',
  beat: {
    bass: [6, 11, 12],
    kick: [0, 6],
    push: [10, 11],
    shaker: [2, 5, 8, 11, 14],
    clack: [4, 12],
    strong: [0, 3, 6, 10, 13],
    more: [3, 10, 14],
  },
};

/** The wheelhouse: a lazy swing for clay pots, with a round bass that comes in late. In the fight the wheel picks up. */
const WHEEL_SONG: Song = {
  steps: 12,
  pace: { wander: 84, fight: 132 },
  chords: {
    wander: [
      [-5, 2, 7, 9, 14],
      [-7, 4, 9, 12, 16],
      [-5, 2, 7, 14, 19],
      [-3, 4, 7, 12, 16],
    ],
    fight: [
      [-3, 4, 7, 12, 16],
      [-7, 4, 9, 12, 16],
      [-5, 2, 7, 9, 14],
      [-3, 4, 9, 14, 19],
    ],
  },
  phrase: [
    [2, -1, 3, -1, -1, 4, 3, -1, -1, 2, -1, 3],
    [1, -1, -1, -1, -1, 2, 1, -1, -1, -1, -1, -1],
    [2, -1, 3, -1, -1, 4, 4, -1, 3, 2, -1, 1],
    [3, -1, -1, 2, -1, -1, 1, -1, -1, -1, -1, -1],
  ],
  drive: [0, 1, 2, 0, 2, 3, 0, 1, 2, 4, 3, 1],
  driver: 'marimba',
  lead: 'flute',
  pad: 'glass',
  roll: [0, -1, 2, 1, -1, 2, 0, -1, 2, 1, -1, 3],
  beat: {
    bass: [5, 6, 11],
    kick: [0, 6],
    push: [5, 11],
    shaker: [2, 3, 5, 8, 9, 11],
    clack: [3, 9],
    strong: [0, 3, 6, 9],
    more: [3, 8, 11],
  },
};

/** The moon pool: a lullaby that rocks, glass drops over a long bow. In the fight it is a barcarole in a storm. */
const POOL_SONG: Song = {
  steps: 12,
  pace: { wander: 74, fight: 124 },
  chords: {
    wander: [
      [-3, 4, 7, 14, 19],
      [-7, 4, 9, 16, 19],
      [0, 7, 9, 14, 21],
      [-5, 2, 9, 14, 16],
    ],
    fight: [
      [-3, 4, 9, 16, 19],
      [-7, 4, 9, 14, 19],
      [-3, 7, 9, 14, 21],
      [-5, 2, 7, 14, 21],
    ],
  },
  phrase: [
    [4, -1, -1, 3, -1, -1, 2, -1, -1, -1, -1, 3],
    [4, -1, -1, -1, -1, -1, 2, -1, -1, -1, -1, -1],
    [3, -1, -1, 4, -1, -1, 3, -1, 2, -1, -1, 1],
    [2, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
  ],
  drive: [0, 2, 1, 3, 2, 1, 0, 2, 4, 3, 2, 1],
  driver: 'harp',
  lead: 'glass',
  pad: 'bowed',
  roll: [0, 1, 2, 3, 2, 1, 0, 1, 2, 4, 2, 1],
  beat: {
    bass: [6, 9, 11],
    kick: [0, 6],
    push: [4, 10],
    shaker: [3, 9],
    clack: [6],
    strong: [0, 6],
    more: [3, 6, 10],
  },
};

/** The music box: what a music box plays, a little too slowly at first, and then the whole band comes in. */
const BOX_SONG: Song = {
  steps: 16,
  pace: { wander: 104, fight: 138 },
  chords: {
    wander: [
      [0, 7, 12, 16, 19],
      [-5, 7, 9, 14, 19],
      [-3, 7, 12, 16, 21],
      [-7, 9, 12, 16, 21],
    ],
    fight: [
      [-3, 7, 12, 16, 21],
      [-7, 9, 12, 16, 19],
      [0, 7, 12, 16, 19],
      [-5, 7, 9, 14, 21],
    ],
  },
  phrase: [
    [4, -1, 3, -1, 2, -1, 3, -1, 4, -1, -1, -1, 3, -1, 2, -1],
    [3, -1, -1, -1, 2, -1, 1, -1, 2, -1, -1, -1, -1, -1, -1, -1],
    [4, -1, 3, -1, 2, -1, 3, -1, 4, -1, 4, -1, 3, -1, 2, -1],
    [2, -1, -1, 3, 1, -1, -1, -1, 1, -1, -1, -1, -1, -1, -1, -1],
  ],
  drive: [0, 2, 3, 2, 4, 2, 3, 2, 1, 2, 3, 2, 4, 3, 2, 1],
  driver: 'harp',
  lead: 'glass',
  pad: 'bowed',
  roll: [0, -1, 1, -1, 2, -1, 1, -1, 0, -1, 1, -1, 2, -1, 3, -1],
  beat: {
    bass: [6, 8, 14],
    kick: [0, 8],
    push: [10, 14],
    shaker: [2, 6, 10, 14],
    clack: [4, 12],
    strong: [0, 4, 8, 12],
    more: [4, 7, 12],
  },
};

/** The Carousel: a fairground waltz, and in the fight a gallop on the same horses. */
const RINK_SONG: Song = {
  steps: 12,
  pace: { wander: 118, fight: 152 },
  chords: {
    wander: [
      [0, 4, 7, 12, 16],
      [-5, 2, 7, 14, 19],
      [-3, 4, 9, 12, 16],
      [-5, 2, 7, 9, 14],
    ],
    fight: [
      [-3, 4, 9, 12, 16],
      [-5, 2, 7, 14, 19],
      [0, 4, 7, 12, 16],
      [-5, 2, 7, 9, 14],
    ],
  },
  phrase: [
    [3, -1, -1, -1, 2, -1, 3, -1, 4, -1, 3, -1],
    [2, -1, -1, -1, 1, -1, 2, -1, -1, -1, -1, -1],
    [3, -1, 4, -1, 3, -1, 2, -1, 3, -1, 2, -1],
    [1, -1, -1, -1, 2, -1, 1, -1, -1, -1, -1, -1],
  ],
  drive: [0, 2, 3, 1, 3, 2, 0, 2, 4, 3, 2, 1],
  driver: 'marimba',
  lead: 'flute',
  pad: 'bowed',
  roll: [-1, -1, 1, -1, 2, -1, -1, -1, 1, -1, 2, -1],
  beat: {
    bass: [6, 0, 9],
    kick: [0, 6],
    push: [9, 11],
    shaker: [2, 4, 8, 10],
    clack: [4, 10],
    strong: [0, 3, 6, 9],
    more: [3, 8, 11],
  },
};

/** By the land they belong to. */
export const SONGS: Readonly<Record<string, Song>> = {
  white: WHITE_SONG,
  garden: GARDEN_SONG,
  loom: LOOM_SONG,
  wheel: WHEEL_SONG,
  pool: POOL_SONG,
  box: BOX_SONG,
  rink: RINK_SONG,
};
