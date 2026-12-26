// You, on and off the rails: surging, latching, letting go, opening the field.
import { clamp } from '../../../math/index.ts';
import { vary } from '../mixer/index.ts';
import type { Reactions, Scene } from './scene.ts';

/** Units a second at which latching, letting go and bumping sound at full strength. */
const FULL_SPEED = 420;

export const RIDING: Reactions = {
  bump({ speed }, { play }) {
    if (!play.isDue('bump', 0.07)) return;
    const force = clamp(speed / FULL_SPEED, 0.12, 1.2);
    play.strike('thunk', {
      gain: 0.05 + 0.13 * force,
      size: 0.85 + 0.35 * force,
      rank: 'small',
      cutoff: 600 + 1200 * force,
    });
  },

  surge(_, { play }) {
    play.whoosh({ from: 320, to: 1500, seconds: 0.28, gain: 0.26, attack: 0.012, rank: 'large' });
    play.strike('thunk', { gain: 0.24, size: 1.3, rank: 'large' });
  },

  'no-surge'(_, { play }) {
    if (play.isDue('no-surge', 0.2))
      play.strike('thunk', { gain: 0.07, size: 0.8, cutoff: 500, rank: 'small' });
  },

  'field-open'(_, { play }) {
    play.whoosh({ from: 420, to: 1500, resonance: 1, seconds: 0.16, gain: 0.13, attack: 0.03 });
    play.strike('steel', { gain: 0.05, size: 0.8, rank: 'small' });
  },

  'field-close'(_, { play }) {
    if (play.isDue('field-close', 0.05))
      play.whoosh({ from: 1200, to: 420, resonance: 1, seconds: 0.1, gain: 0.06, rank: 'small' });
  },

  'field-full'(_, { play }) {
    play.strike('glass', { gain: 0.06, size: 1.4 });
  },

  singing(_, { play }) {
    play.whoosh({ from: 500, to: 900, resonance: 5, seconds: 0.9, gain: 0.16, attack: 0.3, room: 0.5 });
    play.strike('rim', { gain: 0.07, size: vary(1, 0.08), room: 0.5 });
  },

  'lane-change'({ out }, { play }) {
    play.strike('steel', { gain: 0.1, size: out ? 1.15 : 0.95, cutoff: 2600 });
  },

  'let-go'({ speed }, { play }) {
    const force = clamp(speed / FULL_SPEED, 0.4, 1.3);
    play.strike('clank', { gain: 0.17 * force, size: 0.9, rank: 'large', room: 0.2 });
    play.whoosh({
      from: 260,
      to: 1200 * force,
      resonance: 0.7,
      seconds: 0.4,
      gain: 0.17 * force,
      attack: 0.03,
    });
  },

  latch({ speed }, { play }) {
    const force = clamp(speed / FULL_SPEED, 0.3, 1.3);
    play.strike('clank', { gain: 0.24 * force, size: 1.25 - 0.15 * force, rank: 'large', room: 0.2 });
    play.strike('thunk', { gain: 0.14 * force, size: 1.1 });
  },
};

/** A breath let out, for danger that just missed. */
export function playNearMiss({ play }: Scene): void {
  play.whoosh({ from: 700, to: 1900, resonance: 1.2, seconds: 0.16, gain: 0.1, attack: 0.04 });
  play.strike('glass', { delay: 0.05, gain: 0.07, size: 0.95, room: 0.3 });
}
