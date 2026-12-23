// Shots and minions: blasts, ricochets, small bodies coming and going.
import { between } from '../mixer/index.ts';
import type { MinionKind } from '../../model/index.ts';
import { placeOf } from './place.ts';
import type { Reactions } from './scene.ts';

const LAUNCH_SIZE: Record<MinionKind, number> = { mote: 0.8, burr: 1, lump: 1.9 };

export const HOSTILES: Reactions = {
  blast(event, { world, play, mixer }) {
    const { nearness, pan } = placeOf(world, event);
    mixer.duck(0.4, 0.35);
    play.rumble({ from: 130, to: 34, seconds: 0.6, gain: 0.7 * nearness, rank: 'vital', isBig: true });
    play.whoosh({
      filter: 'lowpass',
      from: 1900,
      to: 140,
      resonance: 0.5,
      seconds: 0.45,
      gain: 0.42 * nearness,
      attack: 0.004,
      rank: 'large',
      isBig: true,
      pan,
    });
    play.strike('smash', {
      delay: 0.02,
      gain: 0.26 * nearness,
      size: 1.4,
      rank: 'large',
      isBig: true,
      pan,
      room: 0.4,
    });
  },

  ricochet(event, { world, play }) {
    if (!play.isDue('ricochet', 0.035)) return;
    const { nearness, pan } = placeOf(world, event);
    play.strike('glass', { gain: 0.08 * nearness, size: between(0.8, 1.3), pan, rank: 'small' });
  },

  'clear-glass'(_, { play }) {
    play.whoosh({ from: 240, to: 1400, seconds: 0.36, gain: 0.3, attack: 0.03, rank: 'large' });
    play.strike('smash', { delay: 0.05, gain: 0.26, size: 0.8, rank: 'large', room: 0.3 });
    play.rumble({ from: 110, to: 50, seconds: 0.3, gain: 0.4, rank: 'large' });
  },

  'minion-out'(event, { world, play }) {
    const { nearness, pan } = placeOf(world, event);
    play.strike(event.kind === 'burr' ? 'tock' : 'cork', {
      gain: 0.16 * nearness,
      size: LAUNCH_SIZE[event.kind],
      pan,
    });
  },

  'minion-hit'(event, { world, play }) {
    const { nearness, pan } = placeOf(world, event);
    play.strike('jelly', { gain: 0.2 * nearness, size: 0.7, pan });
  },

  'minion-die'(event, { world, play }) {
    const { nearness, pan } = placeOf(world, event);
    play.strike('jelly', {
      gain: 0.28 * nearness,
      size: event.kind === 'lump' ? 1.1 : 0.62,
      rank: 'large',
      pan,
    });
    play.strike(event.kind === 'burr' ? 'smash' : 'crumble', {
      delay: 0.01,
      gain: 0.18 * nearness,
      size: 0.8,
      pan,
      room: 0.2,
    });
  },
};
