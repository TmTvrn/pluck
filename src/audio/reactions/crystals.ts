// Crystal in your hands: caught, thrown, worn, used up.
import type { Power } from '../../model/index.ts';
import type { Instruments } from '../mixer/index.ts';
import type { Reactions } from './scene.ts';

const LONGEST_STREAK = 6;

export const CRYSTALS: Reactions = {
  catch({ hot, count }, scene) {
    const { play, mixer } = scene;
    scene.hotStreak = hot ? Math.min(LONGEST_STREAK, scene.hotStreak + 1) : 0;
    const gain = hot ? 0.3 : 0.17;
    const size = 1.1 * 0.9 ** (count - 1) * 0.96 ** scene.hotStreak;
    play.strike('gem', { gain, size, rank: 'large', room: 0.2 });
    play.strike('cup', { gain });
    if (!hot) return;
    mixer.duck(0.55, 0.16);
    play.rumble({ from: 105, to: 62, seconds: 0.2, gain: 0.34, rank: 'large' });
    play.strike('spill', { delay: 0.03, gain: 0.12, size: 0.8, room: 0.35 });
  },

  throw({ power, hot }, { play }) {
    const force = hot ? 1.3 : 1;
    const size = hot ? 1.15 : 1;
    if (hot) play.rumble({ from: 110, to: 56, seconds: 0.18, gain: 0.26, rank: 'large' });
    play.strike('cork', { gain: 0.2 * force, size: size * (power === 'burst' ? 1.5 : 1), rank: 'large' });
    LEAVE[power](play, force, size);
  },

  wear({ power }, { play }) {
    play.strike('cup', { gain: 0.24, size: 1.3, rank: 'large' });
    play.strike('gem', { delay: 0.06, gain: 0.2, size: 1.3, room: 0.3 });
    play.whoosh({ from: 900, to: 380, seconds: 0.24, gain: 0.12, attack: 0.05 });
    if (power === 'mend') play.strike('rim', { delay: 0.1, gain: 0.09, size: 1.3, room: 0.5 });
  },

  'worn-out'(_, { play }) {
    play.strike('spill', { gain: 0.1, size: 1.4, cutoff: 2400 });
  },

  blocked(_, { play }) {
    play.strike('thunk', { gain: 0.34, rank: 'large' });
    play.strike('smash', { gain: 0.28, rank: 'large', room: 0.3 });
  },
};

/** Each crystal leaves in its own way. */
const LEAVE: Record<Power, (play: Instruments, force: number, size: number) => void> = {
  push(play, force) {
    play.whoosh({ from: 500, to: 1300, seconds: 0.16, gain: 0.16 * force, attack: 0.01 });
  },

  split(play, force, size) {
    for (let i = 0; i < 3; i++)
      play.strike('glass', {
        delay: i * 0.028,
        gain: 0.1 * force,
        size: size * (1.15 - i * 0.14),
        pan: (i - 1) * 0.3,
      });
  },

  bore(play, force) {
    play.whoosh({
      from: 400,
      to: 2300,
      resonance: 3.5,
      seconds: 0.32,
      gain: 0.3 * force,
      attack: 0.02,
      rank: 'large',
    });
  },

  burst(play, force) {
    play.whoosh({ from: 200, to: 560, seconds: 0.34, gain: 0.24 * force, attack: 0.03 });
  },

  mend(play, force) {
    play.whoosh({
      from: 900,
      to: 420,
      resonance: 0.7,
      seconds: 0.32,
      gain: 0.1 * force,
      attack: 0.05,
      room: 0.4,
    });
    play.strike('rim', { gain: 0.06 * force, size: 1.2, room: 0.4 });
  },
};
