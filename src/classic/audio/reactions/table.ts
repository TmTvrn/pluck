// The pinball table: what each part sounds like when struck, and what a run of them pays.
import { clamp } from '../../../math/index.ts';
import type { PartKind } from '../../model/index.ts';
import type { Instruments } from '../mixer/index.ts';
import { vary } from '../mixer/index.ts';
import { placeOf } from './place.ts';
import type { Reactions } from './scene.ts';

/** Units a second at which a part sounds at full strength. */
const FULL_SPEED = 620;
/** A flipper reports a lower speed than this when it swings at nothing. */
const FLIPPER_CONTACT = 40;
/** A saucer reports a higher speed than this when it throws you out. */
const SAUCER_KICK = 800;
/** Hits in the air after which bumpers stop getting higher. */
const FULL_COMBO = 12;

export const TABLE: Reactions = {
  part({ kind, id, speed, x, y }, { world, play }) {
    const { pan, nearness } = placeOf(world, { x, y });
    const force = clamp(speed / FULL_SPEED, 0.35, 1.2);
    PARTS[kind](play, {
      id,
      speed,
      pan,
      nearness,
      force,
      gain: (0.55 + 0.45 * force) * nearness,
      heat: Math.min(1, world.combo / FULL_COMBO),
    });
  },

  // A tally, not a tune: rubber, then steel, then glass, each a little smaller than the last.
  combo({ count }, { play }) {
    if (count < 3 || !play.isDue('combo', 0.05)) return;
    const step = Math.min(16, count);
    const gain = 0.035 + 0.006 * step;
    const size = vary(1.25 * 0.955 ** step, 0.07);
    play.strike(step < 6 ? 'steel' : 'glass', { delay: 0.02, gain, size, room: 0.25, rank: 'small' });
    if (step >= 10)
      play.strike('glass', {
        delay: 0.06,
        gain: gain * 0.6,
        size: size * vary(0.8),
        room: 0.4,
        rank: 'small',
      });
    if (count % 5 === 0) play.strike('spill', { delay: 0.03, gain: 0.1, size: 1.1, room: 0.3 });
  },

  'bank-cleared'(_, { play }) {
    play.strike('clunk', { gain: 0.3, size: 1.3, rank: 'large' });
    play.strike('spill', { delay: 0.08, gain: 0.24, size: 1.3, rank: 'large', room: 0.4 });
    play.strike('spill', { delay: 0.24, gain: 0.16, size: 0.9, rank: 'large', room: 0.5, pan: 0.2 });
    play.whoosh({ from: 300, to: 1500, seconds: 0.6, gain: 0.12, attack: 0.15, room: 0.4 });
  },
};

/** One blow against a part of the table. */
interface Knock {
  id: string;
  speed: number;
  pan: number;
  nearness: number;
  /** 0.35 to 1.2, from the speed. */
  force: number;
  /** Loudness from force and nearness together. */
  gain: number;
  /** 0..1 as a combo grows. */
  heat: number;
}

const PARTS: Record<PartKind, (play: Instruments, knock: Knock) => void> = {
  bumper(play, { id, gain, heat, pan }) {
    if (!play.isDue(id, 0.05)) return;
    play.strike('pop', { gain: 0.24 * gain, size: vary(1.15 - 0.2 * heat, 0.08), pan, rank: 'large' });
    play.strike('thunk', { gain: 0.17 * gain, size: 1.05, pan });
  },

  sling(play, { gain, pan }) {
    play.strike('snap', { gain: 0.22 * gain, pan });
    play.strike('pop', { gain: 0.11 * gain, size: 0.8, pan, rank: 'small' });
  },

  flipper(play, { speed, nearness, pan }) {
    if (speed >= FLIPPER_CONTACT) {
      play.strike('clack', { gain: 0.3 * nearness, pan, rank: 'large' });
      play.strike('thunk', { gain: 0.2 * nearness, size: 0.9, pan });
    } else if (play.isDue('flap', 0.05)) {
      play.strike('clack', { gain: 0.13 * nearness, size: 0.85, pan });
      play.whoosh({ from: 300, to: 800, seconds: 0.12, gain: 0.05, rank: 'small' });
    }
  },

  spinner(play, { gain, force, pan }) {
    if (play.isDue('spinner', 0.18))
      play.strike('whirr', { gain: 0.13 * gain, size: 1.2 / (0.6 + 0.6 * force), pan });
  },

  drop(play, { gain, pan }) {
    play.strike('clunk', { gain: 0.24 * gain, size: vary(1, 0.08), pan });
  },

  saucer(play, { speed, nearness, pan }) {
    if (speed < SAUCER_KICK) {
      play.strike('settle', { gain: 0.14 * nearness, size: 0.6, pan });
      return;
    }
    play.strike('pop', { gain: 0.36 * nearness, size: 1.4, pan, rank: 'large' });
    play.strike('thunk', { gain: 0.26 * nearness, size: 1.2, pan });
  },

  post(play, { gain, pan }) {
    if (play.isDue('post', 0.05)) play.strike('thunk', { gain: 0.13 * gain, size: 0.6, pan, rank: 'small' });
  },

  wall: clang,
  gate: clang,

  lane(play, { nearness, pan }) {
    play.strike('steel', { gain: 0.09 * nearness, size: 0.7, pan, room: 0.2 });
  },

  well(play) {
    play.whoosh({ from: 500, to: 190, resonance: 1.4, seconds: 0.5, gain: 0.12, attack: 0.1 });
  },

  crystal(play, { nearness, pan }) {
    play.strike('smash', { gain: 0.13 * nearness, size: 0.8, pan, room: 0.3 });
  },
};

function clang(play: Instruments, { gain, pan }: Knock): void {
  if (play.isDue('wall', 0.07))
    play.strike('clank', { gain: 0.09 * gain, size: 0.85, pan, cutoff: 2400, rank: 'small' });
}
