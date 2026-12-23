// OWNER: Cartographer. The map as data: where castles stand, and the country between them.
import { at } from '../types.ts';
import type { RegionId, Vec } from '../types.ts';
/** Twins' outer grooves must touch (270 + 270 apart), so the pair can be ridden as a figure of eight. */
export const PLACES = { blink: { x: 0, y: 0 }, left: { x: -2070, y: -1500 }, right: { x: -1530, y: -1500 }, squint: { x: 2000, y: -1300 }, sleepless: { x: 250, y: 2060 }, great: { x: 150, y: -2560 } } as const;

export interface Land extends Vec { id: RegionId; name: string; r: number; /** Regions that must be done before this one unfolds. */ after: RegionId[]; }
export const LANDS: readonly Land[] = [
  { id: 'harbor', name: 'Small Harbor', x: 0, y: 0, r: 1060, after: [] },
  { id: 'twins', name: 'Both Sides', x: -1800, y: -1500, r: 1120, after: ['harbor'] },
  { id: 'belt', name: 'The Scree', x: 2000, y: -1300, r: 1160, after: ['harbor'] },
  { id: 'loom', name: 'The Loom', x: 250, y: 2060, r: 990, after: ['harbor'] },
  { id: 'center', name: 'The Crease', x: 150, y: -2560, r: 1080, after: ['harbor', 'twins', 'belt', 'loom'] },
];

const D = Math.PI / 180;
export interface Spool extends Vec { id: string; region: RegionId; r: number; }
/** Spools set round a castle, at bearings in degrees (0 up, clockwise). */
const round = (region: RegionId, tag: string, c: Vec, from: number, r: number, bearings: number[]): Spool[] => bearings.map((b, i) => ({ id: `${region}:${tag}${i}`, region, r, ...at(c, b * D, from) }));
/** Two spools whose grooves touch: in the Twins' country everything comes in pairs. */
const pair = (n: number, x: number, y: number, bearing: number, r = 78): Spool[] => [-1, 1].map((k) => ({ id: `twins:p${n}${k < 0 ? 'a' : 'b'}`, region: 'twins' as const, r, x: x + Math.sin(bearing * D) * r * k, y: y - Math.cos(bearing * D) * r * k }));
const weave = (x: number, y: number, i: number): Spool => ({ id: `loom:w${i}`, region: 'loom', r: 70, x: PLACES.sleepless.x + x, y: PLACES.sleepless.y + y });

/** Every region strings its spools differently, so you can tell where you are with the colour off. */
export const SPOOLS: readonly Spool[] = [
  // Harbor: a calm ring road, with a quay at each way out.
  ...round('harbor', 'ring', PLACES.blink, 640, 104, [3, 57, 115, 173, 240, 310]),
  ...round('harbor', 'quay', PLACES.blink, 1040, 92, [350, 50, 92, 152, 196, 268, 322]),
  // Twins: touching pairs.
  ...pair(0, -1330, -1010, 40), ...pair(1, -900, -1330, 300), ...pair(2, -1190, -2060, 60), ...pair(3, -2020, -2160, 95), ...pair(4, -2640, -1620, 10), ...pair(5, -2080, -900, 80),
  // Belt: one wide road between two bands of drifting rock.
  ...round('belt', 'road', PLACES.squint, 705, 84, [186, 237, 288, 339, 30, 81, 132]),
  ...round('belt', 'edge', PLACES.squint, 1120, 74, [216, 262, 312]),
  // Loom: over and under, like thread.
  ...[[-250, -790], [130, -560], [490, -690], [-545, -390], [560, -290], [-800, -20], [800, 60], [-540, 330], [570, 400], [-420, 740], [-30, 590], [340, 780]].map(([x, y], i) => weave(x!, y!, i)),
  // The Crease: an iris. Eight spools stare inward, and one stalk leads up to it from the harbor.
  ...round('center', 'iris', PLACES.great, 830, 88, [22, 67, 112, 157, 202, 247, 292, 337]), { id: 'center:stalk', region: 'center', r: 88, x: 110, y: -1390 },
];

export interface ScrapPlace extends Vec { id: string; region: RegionId; }
/** Torn pieces of the map. Always a little off the road, never behind a wall. */
export const SCRAPS: readonly ScrapPlace[] = [
  { id: 's1', region: 'harbor', x: 760, y: 720 }, { id: 's2', region: 'harbor', x: -900, y: 560 }, { id: 's3', region: 'harbor', x: -330, y: -960 },
  { id: 's4', region: 'twins', x: -2640, y: -2330 }, { id: 's5', region: 'twins', x: -1800, y: -1830 }, { id: 's6', region: 'twins', x: -2690, y: -860 },
  { id: 's7', region: 'belt', x: 2890, y: -1900 }, { id: 's8', region: 'belt', x: 2260, y: -260 },
  { id: 's9', region: 'loom', x: 1080, y: 2420 }, { id: 's10', region: 'loom', x: -640, y: 2600 },
  { id: 's11', region: 'center', x: 150, y: -3560 }, { id: 's12', region: 'center', x: 1040, y: -2860 },
];
export const SCRAPS_PER_LIGHT = 4;

/** Drifting rock: `n` pieces circling a castle in a band, `speed` in units a second. Bands keep clear of spools. */
export const BANDS: readonly { region: RegionId; about: Vec; r: number; wide: number; n: number; speed: number; size: [number, number] }[] = [
  { region: 'belt', about: PLACES.squint, r: 505, wide: 70, n: 13, speed: 26, size: [16, 40] },
  { region: 'belt', about: PLACES.squint, r: 905, wide: 74, n: 22, speed: -20, size: [18, 54] },
  { region: 'harbor', about: PLACES.blink, r: 835, wide: 40, n: 6, speed: 14, size: [16, 30] },
  { region: 'center', about: PLACES.great, r: 645, wide: 60, n: 9, speed: -24, size: [18, 38] },
];
/** Posts for kite patrols, on the open road between spools. The Warden flies them; only regions with open === 1 should have any. */
export const KITES: readonly (Vec & { region: RegionId })[] = [
  { region: 'twins', x: -1110, y: -1700 }, { region: 'twins', x: -2470, y: -1960 }, { region: 'twins', x: -1700, y: -830 },
  { region: 'belt', x: 1180, y: -800 }, { region: 'belt', x: 1640, y: -1990 }, { region: 'belt', x: 2700, y: -1100 },
  { region: 'loom', x: -300, y: 1560 }, { region: 'loom', x: 860, y: 1660 }, { region: 'loom', x: 200, y: 2920 },
  { region: 'center', x: -420, y: -1900 }, { region: 'center', x: 760, y: -1930 }, { region: 'center', x: -760, y: -2900 },
];
