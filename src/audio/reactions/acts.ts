// Bodies at work. The plain name of an act is its wind-up, quiet and stretched; the shout is the thing itself.
import type { Instruments, Mixer } from '../mixer/index.ts';
import { between } from '../mixer/index.ts';
import type { Place } from './place.ts';

interface Performance {
  play: Instruments;
  mixer: Mixer;
  /** Where the Hold is. */
  body: Place;
  /** Where the part of it that acts is. */
  limb: Place;
}
type Act = (performance: Performance) => void;

const ACTS: Record<string, Act> = {
  inhale({ play, body: { nearness, pan } }) {
    play.whoosh({
      from: 200,
      to: 420,
      resonance: 2,
      seconds: 0.9,
      gain: 0.36 * nearness,
      attack: 0.6,
      pan,
    });
  },
  'inhale!'({ play, body: { nearness, pan } }) {
    play.whoosh({
      from: 300,
      to: 900,
      resonance: 1.6,
      seconds: 2.6,
      gain: 0.7 * nearness,
      attack: 0.6,
      rank: 'large',
      pan,
      room: 0.3,
    });
  },

  blow({ play, body: { nearness, pan } }) {
    play.strike('stretch', { gain: 0.2 * nearness, size: 1.6, pan });
  },
  'blow!'({ play, body: { nearness, pan } }) {
    play.whoosh({
      from: 900,
      to: 240,
      resonance: 0.7,
      seconds: 1.8,
      gain: 0.4 * nearness,
      attack: 0.05,
      rank: 'large',
      isBig: true,
      pan,
      room: 0.3,
    });
    play.rumble({ from: 90, to: 40, seconds: 0.8, gain: 0.3 * nearness, rank: 'large' });
  },

  'chew!': clampJaws,
  'spit!': clampJaws,

  'draw!'({ play, body }) {
    play.strike('heart', { gain: 0.5 * body.nearness, rank: 'large' });
  },
  'pulse!': beatHard,
  'race!': beatHard,
  skip({ play, body: { nearness, pan } }) {
    play.whoosh({ from: 500, to: 200, seconds: 0.5, gain: 0.12 * nearness, attack: 0.1, pan });
  },

  prick({ play, mixer, body: { nearness, pan } }) {
    play.strike('wet', { gain: 0.14 * nearness, size: 0.8, pan });
    mixer.duck(0.6, 0.5);
  },
  yank({ play, body: { nearness, pan } }) {
    play.strike('stretch', { gain: 0.26 * nearness, size: 1.1, rank: 'large', pan });
  },
  'yank!'({ play, body, limb }) {
    play.strike('snap', { gain: 0.34 * body.nearness, size: 1.8, rank: 'large', pan: limb.pan });
    play.whoosh({ from: 900, to: 220, seconds: 0.5, gain: 0.26 * body.nearness, rank: 'large' });
  },
  'shriek!'({ play, body: { nearness } }) {
    play.whoosh({
      from: 1300,
      to: 420,
      resonance: 4,
      seconds: 0.7,
      gain: 0.44 * nearness,
      attack: 0.02,
      rank: 'vital',
      isBig: true,
      room: 0.5,
    });
    play.rumble({ from: 110, to: 40, seconds: 0.5, gain: 0.4 * nearness, rank: 'large' });
  },

  'tap!': (performance) => land(performance, 1.6),
  'fist!': (performance) => land(performance, 2),
  'sweep!': swing,
  'reach!': swing,
  'fling!': swing,

  offer({ play }) {
    play.strike('chime', { delay: 0.1, gain: 0.045, size: between(1.2, 1.7), room: 0.9, cutoff: 2200 });
    play.whoosh({
      from: 240,
      to: 420,
      resonance: 1.5,
      seconds: 1.4,
      gain: 0.05,
      attack: 0.6,
      room: 0.4,
    });
  },

  // Aiming has an event of its own, and a glare is silent.
  aim() {},
  glare() {},
};

export function playAct(name: string, performance: Performance): void {
  const act = ACTS[name];
  if (act) act(performance);
  else if (!name.endsWith('!')) windUp(performance);
}

/** Any wind-up without a sound of its own. */
function windUp({ play, body: { nearness, pan } }: Performance): void {
  if (play.isDue('wind-up', 0.12))
    play.strike('stretch', { gain: 0.17 * nearness, size: between(1.1, 1.6), pan });
}

function clampJaws({ play, body: { nearness, pan } }: Performance): void {
  play.strike('wet', { gain: 0.34 * nearness, size: 1.5, rank: 'large', pan });
  play.strike('clack', { gain: 0.26 * nearness, size: 1.8, rank: 'large', pan });
}

function beatHard({ play, body: { nearness } }: Performance): void {
  play.strike('heart', { gain: 0.6 * nearness, size: 0.85, rank: 'large', isBig: true });
  play.rumble({ from: 70, to: 34, seconds: 0.5, gain: 0.45 * nearness, rank: 'large', isBig: true });
}

/** A fingertip or a fist coming down. */
function land({ play, limb: { nearness, pan } }: Performance, size: number): void {
  play.strike('thunk', { gain: 0.5 * nearness, size, rank: 'vital', isBig: true, pan, room: 0.3 });
  play.rumble({ from: 100, to: 38, seconds: 0.34, gain: 0.45 * nearness, rank: 'large', isBig: true });
}

function swing({ play, body: { nearness, pan } }: Performance): void {
  play.whoosh({
    from: 220,
    to: 760,
    seconds: 0.6,
    gain: 0.28 * nearness,
    attack: 0.12,
    rank: 'large',
    pan,
  });
}
