// The world opening up: new lands, arriving in them, and the end.
import { windPitch } from '../layers/index.ts';
import { between } from '../mixer/index.ts';
import type { Reactions } from './scene.ts';

export const JOURNEY: Reactions = {
  'open-land'(_, { play }) {
    if (!play.isDue('open-land', 2)) return;
    play.strike('stretch', { gain: 0.2, size: 2.2, rank: 'vital', isBig: true, room: 0.5 });
    play.rumble({ from: 44, to: 58, seconds: 2, gain: 0.2, attack: 0.8, rank: 'vital', isBig: true });
    for (let i = 0; i < 4; i++)
      play.strike('thunk', {
        delay: 0.4 + i * 0.3 + Math.random() * 0.12,
        gain: 0.14,
        size: 1.5 + i * 0.12,
        rank: 'large',
        isBig: true,
        pan: i % 2 ? 0.4 : -0.4,
        room: 0.5,
      });
  },

  enter(event, { play, land }) {
    land.rouse();
    play.whoosh({
      from: 220,
      to: windPitch(event.land) * 1.4,
      seconds: 1.5,
      gain: 0.12,
      attack: 0.6,
      room: 0.4,
    });
  },

  ending(_, { play }) {
    play.whoosh({
      from: 160,
      to: 600,
      seconds: 5,
      gain: 0.22,
      attack: 2.2,
      rank: 'vital',
      isBig: true,
      room: 0.6,
    });
    for (let i = 0; i < 7; i++)
      play.strike('chime', {
        delay: 0.8 + i * between(0.5, 0.8),
        gain: 0.07,
        size: between(0.8, 2.2),
        pan: between(-0.6, 0.6),
        rank: 'large',
        isBig: true,
        room: 1,
        cutoff: 2600,
      });
  },
};
