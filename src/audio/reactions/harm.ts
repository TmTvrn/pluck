// What is done to you: struck, seized, flung, toppled, and set upright again.
import type { Reactions } from './scene.ts';

export const HARM: Reactions = {
  hit(_, scene) {
    const { play, mixer } = scene;
    scene.hotStreak = 0;
    mixer.duck(0.25, 0.4);
    play.strike('thunk', { gain: 0.62, size: 1.7, rank: 'vital', isBig: true, room: 0.25 });
    play.strike('clank', { gain: 0.26, size: 1.2, rank: 'vital', isBig: true, cutoff: 2600 });
    play.rumble({ from: 90, to: 40, seconds: 0.34, gain: 0.5, rank: 'vital', isBig: true });
  },

  topple(_, scene) {
    const { play, mixer, moment } = scene;
    scene.hotStreak = 0;
    moment.hush(1.3);
    mixer.duck(0.08, 1.7);
    play.rumble({ from: 120, to: 32, seconds: 1.1, gain: 0.6, attack: 0.02, rank: 'vital', isBig: true });
    play.strike('clank', { gain: 0.32, size: 1.5, rank: 'vital', isBig: true, room: 0.4, cutoff: 2200 });
    // A coin on a table, coming to rest.
    play.strike('settle', { delay: 0.18, gain: 0.3, rank: 'vital', isBig: true, room: 0.3 });
  },

  reset(_, { play }) {
    play.whoosh({ from: 260, to: 900, seconds: 0.5, gain: 0.16, attack: 0.25 });
    play.strike('clank', { delay: 0.3, gain: 0.13, room: 0.2 });
  },

  grab(_, { play, mixer }) {
    mixer.duck(0.4, 0.4);
    play.strike('wet', { gain: 0.4, size: 1.8, rank: 'vital', isBig: true });
    play.strike('thunk', { gain: 0.42, size: 1.5, rank: 'vital', isBig: true });
    play.strike('stretch', { delay: 0.06, gain: 0.22, size: 1.2, rank: 'large' });
  },

  fling(_, { play }) {
    play.strike('snap', { gain: 0.4, size: 1.6, rank: 'vital' });
    play.whoosh({ from: 260, to: 1700, seconds: 0.5, gain: 0.32, attack: 0.03, rank: 'large' });
    play.rumble({ from: 130, to: 52, seconds: 0.24, gain: 0.4, rank: 'large' });
  },
};
