// The Holds: waking, aiming, firing, breaking apart, and saying their few words.
import type { Vec } from '../../../math/index.ts';
import { clamp } from '../../../math/index.ts';
import { rammed } from '../../sim/top/index.ts';
import { between, vary } from '../mixer/index.ts';
import { playAct } from './acts.ts';
import { kindOfHold, placeOf, placeOfHold } from './place.ts';
import type { Reactions, Scene } from './scene.ts';

export const HOLDS: Reactions = {
  wake({ holdId }, { world, play }) {
    const { nearness, pan } = placeOfHold(world, holdId);
    play.rumble({
      from: 38,
      to: 58,
      seconds: 1.2,
      gain: 0.24 * nearness,
      attack: 0.3,
      rank: 'large',
      room: 0.4,
    });
    play.strike('stretch', { delay: 0.1, gain: 0.2 * nearness, size: 1.4, rank: 'large', room: 0.4, pan });
    play.strike('wet', { delay: 0.5, gain: 0.2 * nearness, size: 1.6, rank: 'large', pan });
  },

  charge({ holdId }, { world, play }) {
    if (!play.isDue('charge', 0.09)) return;
    const { nearness, pan } = placeOfHold(world, holdId);
    play.strike('swell', { gain: 0.13 * nearness, size: between(0.8, 1.25), pan });
  },

  fire(event, scene) {
    if (event.power) fireCrystal(event, scene);
    else fireBlackGlass(event, scene);
  },

  aim({ holdId }, { world, play }) {
    const { nearness, pan } = placeOfHold(world, holdId);
    play.strike('stretch', { gain: 0.2 * nearness, size: 0.7, rank: 'large', pan });
    play.strike('clunk', { gain: 0.16 * nearness, size: 1.1, rank: 'large', pan });
  },

  lock({ holdId }, { world, play }) {
    const { nearness, pan } = placeOfHold(world, holdId);
    play.strike('clack', { gain: 0.42 * nearness, size: 1.35, rank: 'vital', pan, room: 0.2 });
  },

  act(event, { world, play, mixer }) {
    playAct(event.act, {
      play,
      mixer,
      body: placeOfHold(world, event.holdId),
      limb: placeOf(world, event),
    });
  },

  crack(event, scene) {
    const { world, play } = scene;
    const { nearness, pan } = placeOf(world, event);
    playRam(event, scene);
    if (!play.isDue('crack', 0.035)) return;
    play.strike('thunk', { gain: 0.16 * nearness, size: 0.75, pan });
    play.strike('gem', { gain: 0.09 * nearness, size: 1.3, pan, rank: 'small' });
  },

  break(event, scene) {
    const { world, play } = scene;
    const { nearness, pan } = placeOf(world, event);
    playRam(event, scene);
    if (!play.isDue('break', 0.03)) return;
    play.strike('thunk', { gain: 0.32 * nearness, size: between(1, 1.3), rank: 'large', pan, room: 0.2 });
    play.strike(event.power ? 'smash' : 'crumble', {
      gain: 0.3 * nearness,
      size: between(0.85, 1.25),
      rank: 'large',
      pan,
      room: 0.3,
    });
    play.strike('crumble', {
      delay: between(0.1, 0.2),
      gain: 0.1 * nearness,
      size: 0.8,
      rank: 'small',
      pan,
    });
  },

  regrow(event, { world, play }) {
    if (!play.isDue('regrow', 0.08)) return;
    const { nearness, pan } = placeOf(world, event);
    play.strike('swell', { gain: 0.09 * nearness, size: 0.8, pan, rank: 'small' });
  },

  'organ-hit'(event, scene) {
    const { world, play, mixer } = scene;
    const force = clamp(0.8 + event.damage * 0.12, 0.9, 1.25) * placeOf(world, event).nearness;
    playRam(event, scene);
    mixer.duck(0.35, 0.3);
    play.strike('jelly', { gain: 0.62 * force, size: 1.15, rank: 'vital', isBig: true, room: 0.25 });
    play.rumble({ from: 118, to: 46, seconds: 0.36, gain: 0.55 * force, rank: 'vital', isBig: true });
    play.strike('wet', { delay: 0.05, gain: 0.2 * force, size: 1.5, rank: 'large', isBig: true });
    if (!event.counter) return;
    play.strike('smash', { delay: 0.02, gain: 0.34, size: 1.5, rank: 'vital', isBig: true, room: 0.5 });
    play.rumble({ delay: 0.09, from: 74, to: 30, seconds: 0.6, gain: 0.55, rank: 'vital', isBig: true });
    play.strike('stretch', { delay: 0.1, gain: 0.26, size: 1.7, rank: 'large', isBig: true, room: 0.4 });
  },

  // No: two flat knocks, going down.
  'organ-shut'(event, { world, play }) {
    if (!play.isDue('organ-shut', 0.08)) return;
    const { nearness, pan } = placeOf(world, event);
    play.strike('thunk', { gain: 0.26 * nearness, size: 1.1, cutoff: 420, rank: 'large', pan });
    play.strike('thunk', { delay: 0.09, gain: 0.2 * nearness, size: 1.4, cutoff: 340, rank: 'large', pan });
  },

  phase({ holdId, phase }, scene) {
    if (kindOfHold(scene.world, holdId) === 'still' && phase >= 3) giveUp(scene);
    else growAngry(scene);
  },

  freed({ holdId }, scene) {
    scene.freeing.begin(scene, kindOfHold(scene.world, holdId) === 'still');
  },

  word({ holdId, word }, { world, play }) {
    if (!play.isDue('word', 0.3)) return;
    const { nearness, pan } = placeOfHold(world, holdId);
    const kind = kindOfHold(world, holdId);
    play.say(kind, word, {
      delay: 0.05,
      gain: 0.27 * Math.max(0.45, nearness),
      size: vary(1, 0.03),
      rank: 'vital',
      isBig: true,
      pan: pan * 0.6,
      room: kind === 'still' ? 0.9 : 0.4,
    });
  },
};

function fireCrystal(at: Vec, { world, play }: Scene): void {
  if (!play.isDue('crystal', 0.04)) return;
  const { nearness, pan } = placeOf(world, at);
  play.strike('cork', { gain: 0.2 * nearness, size: between(0.8, 1.2), pan });
  play.strike('glass', { delay: 0.01, gain: 0.05 * nearness, size: 1.1, pan, rank: 'small' });
}

function fireBlackGlass(at: Vec, { world, play, mixer }: Scene): void {
  if (!play.isDue('black-glass', 0.05)) return;
  const { nearness, pan } = placeOf(world, at);
  play.strike('crack', { gain: 0.5 * nearness, rank: 'vital', isBig: true, pan, room: 0.35 });
  play.rumble({ from: 150, to: 44, seconds: 0.26, gain: 0.46 * nearness, rank: 'vital', isBig: true });
  mixer.duck(0.5, 0.22);
}

/** You, thrown bodily into it: steel first, then everything loose falling out. */
function playRam({ x, y }: Vec, { world, play, mixer }: Scene): void {
  if (!rammed(world, x, y) || !play.isDue('ram', 0.25)) return;
  mixer.duck(0.4, 0.3);
  play.strike('clank', { gain: 0.42, size: 1.35, rank: 'vital', isBig: true, room: 0.3 });
  play.strike('pop', { gain: 0.34, size: 1.5, rank: 'vital', isBig: true });
  play.strike('spill', { delay: 0.07, gain: 0.24, size: 1.1, rank: 'large', isBig: true, room: 0.4 });
  play.rumble({ from: 120, to: 44, seconds: 0.3, gain: 0.45, rank: 'vital', isBig: true });
}

/** The last Hold stops fighting: only a long breath out. */
function giveUp({ play, mixer, moment }: Scene): void {
  moment.hush(1.6);
  mixer.duck(0.2, 2);
  play.whoosh({
    from: 420,
    to: 150,
    resonance: 0.9,
    seconds: 2.6,
    gain: 0.2,
    attack: 0.5,
    rank: 'vital',
    isBig: true,
    room: 0.6,
  });
}

function growAngry({ play, mixer }: Scene): void {
  mixer.duck(0.25, 0.9);
  play.rumble({
    from: 82,
    to: 34,
    seconds: 1.1,
    gain: 0.4,
    attack: 0.03,
    rank: 'vital',
    isBig: true,
    room: 0.3,
  });
  play.strike('stretch', { gain: 0.28, size: 2.1, rank: 'vital', isBig: true, room: 0.5 });
  play.whoosh({
    filter: 'lowpass',
    from: 300,
    to: 1100,
    seconds: 0.9,
    gain: 0.2,
    attack: 0.3,
    rank: 'vital',
    isBig: true,
    room: 0.3,
  });
}
