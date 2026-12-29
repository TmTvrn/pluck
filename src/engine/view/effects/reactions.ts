// What everything that happens looks like when it breaks or splashes: one line for each, by what it is called.
import * as THREE from 'three';
import { TAU, clamp } from '../../../math/index.ts';
import type { EventType, GameEvent } from '../../model/index.ts';
import { TINTS } from '../../model/index.ts';
import { charmOf } from '../../sim/index.ts';
import { MINT, TINT_COLORS } from '../materials.ts';
import { pureTint } from '../tints.ts';
import type { CrownWays, Crowns } from './crowns.ts';
import type { BurstWays, Shards } from './shards.ts';

const GOLD = '#ffd23e';
const AMBER = '#ffae22';
const PINK = '#ff7d9c';
const BUTTER = '#fff0b8';
/** What feeds the creature. */
const VIOLET = '#9d2be8';
/** What only bounces off is this colour, the shields' own. */
const SHIELD = '#7b3ff2';

/** Something that happened, and what can be done about it there. */
interface Happening {
  x: number;
  y: number;
  /** 0 to 1, or how wide: every kind of event has its own. */
  size: number;
  n: number | undefined;
  angle: number | undefined;
  /** Its own colour, or that of the ground. */
  tint: THREE.Color;
  charm: string | undefined;
  /** From you to there: what bursts flies on that way, not into your face. */
  away: number;
  /** Which way round the shield turns. */
  ringWay: 1 | -1;
  /** Fewer pieces if the player asked for less motion. */
  few: number;
  burst(count: number, size: number, color: THREE.ColorRepresentation, ways?: BurstWays): void;
  ring(size: number, lasts: number, color: THREE.ColorRepresentation, ways?: CrownWays): void;
  shards: Shards;
}
type Reaction = (it: Happening) => void;

const HEAVY = { isHeavy: true };
const BLOOM = { isBloom: true };
const GRAND = { isBloom: true, isGrand: true };

const chips: Reaction = ({ burst, tint, angle, ringWay }) =>
  burst(3, 6.2, tint, { away: angle, spin: ringWay * 70 });
const nick: Reaction = ({ burst, tint, away }) => burst(3, 5.5, tint, { away, isLow: true });
const wound: Reaction = ({ burst, tint }) => burst(16, 16, tint, HEAVY);
const knockedOut: Reaction = ({ burst, tint, angle }) => {
  burst(22, 16, tint, { away: angle });
  burst(8, 12, GOLD);
};
const small: Reaction = ({ burst, angle }) => burst(4, 4.4, MINT, { away: angle });

/** Things that a charm does, by the charm. */
const CHARMS: Record<string, (it: Happening, colour: THREE.ColorRepresentation) => void> = {
  drum: ({ ring, size }) => {
    ring(size, 0.5, '#ff5a3c', GRAND);
    ring(size * 0.72, 0.42, '#ffd98a', { waits: 0.06 });
    ring(size * 0.45, 0.36, '#ff5a3c', { waits: 0.12 });
  },
  domino: ({ ring, size }) => {
    ring(size, 0.42, '#3a2350');
    ring(size * 0.8, 0.4, '#fff3dc', { waits: 0.05 });
  },
  needle: ({ ring }, colour) => ring(100, 0.3, colour),
  cherries: ({ ring }, colour) => ring(74, 0.26, colour),
  carousel: ({ ring }, colour) => ring(74, 0.26, colour),
  ribbon: ({ ring }, colour) => ring(90, 0.34, colour),
  house: ({ ring }, colour) => ring(90, 0.34, colour),
  yoyo: ({ ring }, colour) => ring(86, 0.26, colour),
  ladle: ({ ring }, colour) => ring(96, 0.3, colour),
  brush: ({ ring }, colour) => ring(96, 0.3, colour),
  pebbles: ({ ring }, colour) => ring(48, 0.2, colour),
};
const colourOf = (charm = ''): string => charmOf(charm)?.colour ?? '#ffb51c';

const hollowColour = (which = 0): string => TINT_COLORS[TINTS[which]!];

const REACTIONS: Partial<Record<EventType, Reaction>> = {
  // You
  ram({ x, y, n = 4, angle, away, tint, few, ring, shards }) {
    const power = clamp((n - 2) / 10, 0, 1);
    shards.ram(x, y, power, angle === undefined ? away : angle + Math.PI, tint, few);
    ring(320 + power * 270, 0.36 + power * 0.14, GOLD, BLOOM);
    ring(220 + power * 180, 0.4 + power * 0.12, MINT, { waits: 0.045 });
    if (power >= 0.4) ring(165 + power * 150, 0.32 + power * 0.08, AMBER, { waits: 0.09 });
  },
  charged: ({ ring }) => ring(120, 0.32, '#00c98a'),
  shoot: ({ burst, angle }) => burst(2, 3.6, MINT, { away: angle }),
  throw: ({ ring }) => ring(125, 0.36, MINT),
  slingshot(it) {
    small(it);
    it.ring(125, 0.36, MINT);
  },
  'groove-in': small,
  hurt: ({ ring }) => ring(155, 0.42, '#ff3d3d'),
  'blade-gone': ({ burst }) => burst(8, 6, MINT),
  clash: ({ burst }) => burst(4, 4.8, '#ffd76a'),

  // The creature and its shield
  'arc-hit': chips,
  'arc-crack': chips,
  'arc-burst': ({ burst, tint, angle, ringWay }) =>
    burst(10, 17.5, tint, { away: angle, spin: ringWay * 120, isHeavy: true }),
  'arc-shed': ({ burst, tint, angle, ringWay }) =>
    burst(3, 17, tint, { away: angle, spin: ringWay * 150, isHeavy: true }),
  'comet-burst': ({ burst, tint }) => burst(10, 12, tint),
  'comet-hit': ({ burst }) => burst(3, 6, TINT_COLORS.violet),
  'boss-counter'({ burst, ring }) {
    burst(12, 13, GOLD, HEAVY);
    ring(420, 0.52, GOLD);
  },
  'boss-hit': ({ burst, tint }) => burst(4, 7, tint),
  'boss-wound': wound,
  'boss-freed': wound,
  'boss-open'({ ring }) {
    // Out of breath: one clear ring goes out from it. Now!
    ring(300, 0.5, '#00b884');
    ring(190, 0.42, '#ffe08a', { waits: 0.08 });
  },
  'ring-grow': ({ ring, size }) => ring(size + 90, 0.48, '#ffae00'),
  'rings-turn': ({ ring }) => ring(460, 0.45, '#6fd400'),

  // The thieves
  'foe-warn': ({ ring }) => ring(170, 0.5, '#ff8a2a'),
  'foe-hit': nick,
  'mote-burst': nick,
  'foe-burst': ({ burst, tint, away }) => burst(10, 13, tint, { away, isLow: true, isHeavy: true }),
  'foe-rise'({ burst, ring, tint }) {
    burst(5, 7.5, '#fff3e0');
    ring(115, 0.42, tint);
  },
  'foe-gulp': ({ ring }) => ring(95, 0.34, AMBER),
  'foe-block'({ x, y, shards, ring, angle }) {
    // A few dull chips off the shield, and no light: it did nothing.
    shards.burst(x, y, 2, 5, new THREE.Color(SHIELD), { away: angle, isLow: true });
    ring(54, 0.2, SHIELD);
  },
  'ring-out': knockedOut,
  'doll-land'({ burst, ring, size, n = 0, tint }) {
    burst(5 + 4 * n, 9, tint);
    ring(size * 1.15, 0.3, '#ffd9b0', { isBloom: n > 0 });
  },
  'doll-crack'({ burst, tint }) {
    burst(12, 13, tint);
    burst(7, 11, GOLD);
  },

  // The road: what feeds the creature is violet, what helps you is the colour of its hollow.
  guard({ burst, ring, size }) {
    burst(14, 13, VIOLET);
    ring(size + 150, 0.6, VIOLET, BLOOM);
    ring(size + 60, 0.5, '#ffae00', { waits: 0.12 });
  },
  'help-rise'({ burst, ring, n }) {
    burst(6, 7, hollowColour(n));
    ring(130, 0.45, hollowColour(n), BLOOM);
  },
  help({ burst, ring, n }) {
    burst(12, 9, hollowColour(n));
    ring(210, 0.45, hollowColour(n), BLOOM);
  },
  'morsel-free'({ burst, ring, n }) {
    burst(12, 9, hollowColour(n));
    ring(150, 0.36, MINT);
  },
  swallow: ({ ring }) => ring(170, 0.4, VIOLET),
  peak: ({ ring }) => ring(420, 0.7, '#ff8a2a', BLOOM),
  trip({ burst, ring }) {
    burst(14, 12, GOLD);
    ring(260, 0.45, GOLD, BLOOM);
  },

  // The land
  bloom({ ring, size, tint }) {
    if (size < 340) return ring(size * 1.15, 0.82, tint, BLOOM);
    // A hollow wakes: one great wave, and another after it.
    ring(size * 1.28, 1.25, tint, GRAND);
    ring(size * 1.02, 1.05, tint, { ...GRAND, waits: 0.22 });
  },
  drop({ ring, n = 1, tint }) {
    // Livelier the more of the trail you have.
    const step = clamp(n - 1, 0, 8);
    ring(42 + step * 9, 0.24 + step * 0.02, tint);
  },
  'drops-all'({ ring, n = 5 }) {
    const count = clamp(n, 1, 10);
    ring(155 + count * 9, 0.56, '#2ee8b0', BLOOM);
    ring(105 + count * 4, 0.42, '#ffe670', { waits: 0.09 });
  },

  // The garden
  cup: ({ ring }) => ring(95, 0.3, PINK),
  toss({ burst, ring, size }) {
    burst(7, 7, PINK);
    if (size >= 0.6) ring(150, 0.42, PINK);
  },
  land({ burst, ring, size }) {
    const isDive = size === 1;
    burst(isDive ? 16 : 9, 8.5, PINK);
    ring(isDive ? 215 : 165, 0.44, '#ffc63e');
  },
  sneeze({ x, y, burst, ring }) {
    burst(14, 6, BUTTER);
    // The great one in the middle of the land blows farther than a puffball.
    if (x || y) ring(370, 0.42, BUTTER);
    else ring(820, 0.8, BUTTER);
  },

  // The Wheelhouse
  whirl({ x, y, size, angle, few, shards, ring }) {
    for (let i = 0; i < 6 * few; i++) {
      const at = (i / 6 / few) * TAU;
      const [rx, ry] = [x + Math.cos(at) * size, y + Math.sin(at) * size];
      shards.burst(rx, ry, 3, 9, pureTint(rx, ry), { away: at + (angle ?? 1) * 0.9 });
    }
    ring(size * 1.5, 0.5, GOLD, BLOOM);
    ring(size * 1.25, 0.6, MINT, { waits: 0.05 });
  },
  slam: ({ burst, tint }) => burst(14, 14, tint),

  // The Moon Pool
  gush({ burst, ring, n, tint }) {
    burst(n ? 4 : 8, 7, tint);
    ring(n ? 130 : 210, 0.42, tint, { isBloom: !n });
  },
  tingle: ({ ring, size }) => ring(size, 0.26, '#bff6ff', BLOOM),
  'moon-off'({ burst, ring, tint, angle }) {
    burst(5, 7, tint, { away: angle });
    ring(120, 0.3, '#ffffff');
  },

  // The Music Box
  chime: ({ ring, n = 1, tint }) => ring(58 + 9 * Math.min(8, n), 0.26, tint, BLOOM),
  chord({ burst, ring, size, tint }) {
    burst(12, 11, tint);
    ring(size * 1.1, 0.5, '#fff3c4', GRAND);
  },
  'note-down'({ burst, ring, size, tint }) {
    burst(5, 8, tint);
    ring(size * 1.3, 0.26, tint, BLOOM);
  },
  'hum-falls': ({ burst, tint }) => burst(12, 12, tint),
  'hum-turns'({ burst, ring, n = 1, tint }) {
    burst(12, 12, tint);
    ring(300 + 90 * n, 0.7, tint, GRAND);
  },

  // The duel and the Carousel
  'duel-land': ({ burst, tint }) => burst(16, 14, tint),
  'duel-hit': ({ burst, size, angle }) => burst(4 + 7 * size, 9, GOLD, { away: angle }),
  'duel-out': knockedOut,
  round({ burst, ring, size, tint }) {
    burst(20, 14, tint);
    ring(size, 0.8, tint, GRAND);
  },

  // Charms
  charm({ burst, ring, charm }) {
    const colour = colourOf(charm);
    ring(190, 0.5, colour, BLOOM);
    ring(120, 0.42, BUTTER, { waits: 0.07 });
    burst(9, 7, colour);
  },
  'charm-rise': ({ ring }) => ring(240, 0.6, GOLD),
  'charm-act': (it) => CHARMS[it.charm ?? '']?.(it, colourOf(it.charm)),
  freeze({ burst, ring, size }) {
    ring(size * 2.6 + 40, 0.4, '#8fd4ff', BLOOM);
    burst(6, 6, '#d8f1ff');
  },
  seventh({ burst, ring, n }) {
    ring(n ? 130 : 230, 0.45, '#ffb51c', { isBloom: !n });
    if (!n) burst(9, 9, '#ffc936');
  },
};

export function react(
  { type, x, y, size = 0.5, angle, n, tint: own, charm }: GameEvent,
  shards: Shards,
  crowns: Crowns,
  { ringWay, top, calm }: { ringWay: 1 | -1; top: { x: number; y: number }; calm: boolean },
): void {
  const reaction = REACTIONS[type];
  if (!reaction) return;
  const few = calm ? 0.5 : 1;
  reaction({
    x,
    y,
    size,
    n,
    angle,
    charm,
    ringWay,
    few,
    shards,
    tint: own === undefined ? pureTint(x, y) : new THREE.Color(TINT_COLORS[TINTS[own]!]),
    away: Math.atan2(y - top.y, x - top.x),
    burst: (count, big, color, ways) =>
      shards.burst(x, y, Math.round(count * few), big, new THREE.Color(color), ways),
    ring: (wide, lasts, color, ways) => crowns.start(x, y, wide, lasts, new THREE.Color(color), ways),
  });
}
