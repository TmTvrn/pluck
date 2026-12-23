// Where everything stands. Pure data, and the few pure questions people ask of it.
//
// CONVENTIONS (read these if you move, draw or test parts)
// - Segments (sling, rail, gate, flipper): x,y to x2,y2, r = half thickness, angle = angleOf(x2-x, y2-y). Chained rails share endpoints.
// - flipper: x,y is the pivot, x2,y2 the tip at rest. side 1 swings clockwise (angle grows), -1 counter-clockwise, by FLIP.swing. `aimOf(part)` is the way a good hit is meant to go.
// - saucer: it fires toward `angle`, to about x2,y2. The line is kept clear of solid things.
// - well: r is how far it reaches; the dish you see is DISH of that; state 1 is full pull.  - spinner, lane: angle = the way through, r = half width of the opening; not solid.
// - drop: angle = the way it faces, r = half width; state 1 is down.  - crystal: rolled over and taken, state 1. One behind a bank carries the bank's set and comes back with it.
// - gate: a soft membrane, solid while state < 1. Set `land:<id>` closes a land.
// - Open rails: a groove with no hold and spiral.inner === r, turns < 1 is an arc (a ramp), clockwise from `from`. Riding off either end lets you go along the tangent.
// - parts.ts owns scores, sets and putting things back up; world.ts owns gates, checkpoints, toppling and what freeing a Hold gives.
import type { Vec } from '../../math/index.ts';
import { TAU, angleOf, pointAt, clamp, mod } from '../../math/index.ts';
import type { Rail, HoldKind, LandId, Lamp, Part, PartKind, Power } from '../../model/index.ts';

export const LAND_SPECS: readonly ({ id: LandId; r: number; after: LandId[] } & Vec)[] = [
  { id: 'suede', x: 0, y: 0, r: 1150, after: [] },
  { id: 'gill', x: -2300, y: -700, r: 1150, after: ['suede'] },
  { id: 'pith', x: 2250, y: -1000, r: 1150, after: ['suede'] },
  { id: 'marrow', x: -1550, y: 1800, r: 1150, after: ['suede'] },
  { id: 'tendon', x: 1700, y: 1680, r: 1150, after: ['suede'] },
  { id: 'plaster', x: 0, y: -2750, r: 1400, after: ['gill', 'pith', 'marrow', 'tendon'] },
];
export interface HoldSpec extends Vec {
  id: string;
  kind: HoldKind;
  land: LandId;
  /** Circles, innermost first. */ rails: number[];
  /** A rail that winds inward; it is lane 0 and the circles follow. */ spiral?: {
    r: number;
    inner: number;
    turns: number;
    from: number;
  };
}
export const HOLD_SPECS: readonly HoldSpec[] = [
  { id: 'looker', kind: 'looker', land: 'suede', x: 0, y: 0, rails: [250, 322] },
  {
    id: 'listener',
    kind: 'listener',
    land: 'gill',
    x: -2300,
    y: -700,
    rails: [400],
    spiral: { r: 330, inner: 118, turns: 1.5, from: Math.PI },
  },
  { id: 'gulper', kind: 'gulper', land: 'pith', x: 2250, y: -1000, rails: [260, 335] },
  { id: 'throb', kind: 'throb', land: 'marrow', x: -1550, y: 1800, rails: [310, 385] },
  { id: 'clutch', kind: 'clutch', land: 'tendon', x: 1700, y: 1680, rails: [350] },
  { id: 'still', kind: 'still', land: 'plaster', x: 0, y: -2750, rails: [360, 440, 520] },
];
/** Nothing solid stands closer to a Hold than its outer rail plus this. */
export const RAIL_CLEARANCE = 60;
export const outerRailRadius = (spec: HoldSpec): number => Math.max(...spec.rails, spec.spiral?.r ?? 0);
export const landSpec = (landId: LandId): (typeof LAND_SPECS)[number] =>
  LAND_SPECS.find((l) => l.id === landId)!;
export const FLIPPER_SHAPE = { swing: 1, length: 150 } as const;
/** The sunk dish of a well, as a share of its reach. */
export const WELL_DISH = 0.34;
/** r already is the reach. */ export const WELL_REACH = 1;
/** Where a flipper sends you when it is hit well. */
export const flipperAim = (p: Pick<Part, 'angle' | 'side'>): number =>
  mod(p.angle + (p.side ?? 1) * (Math.PI / 2 + FLIPPER_SHAPE.swing / 2), TAU);

// ---- The tables ------------------------------------------------------------------------------
// Each land is laid out round its Hold in clock terms: degrees clockwise from up, and distance out.
export type PartSpec = Omit<Part, 'lit' | 'hitAt' | 'state'>;
export const PART_SPECS: PartSpec[] = [];
export const FREE_RAILS: Rail[] = [];
const D = Math.PI / 180;
class Table {
  private o: Vec;
  private land: LandId;
  constructor(land: LandId) {
    this.land = land;
    this.o = landSpec(land);
  }
  /** Clock position to ground. */
  p(deg: number, r: number): Vec {
    return pointAt(this.o, deg * D, r);
  }
  private add(kind: PartKind, a: Vec, b: Vec, r: number, angle: number, more: Partial<Part> = {}): PartSpec {
    const part: PartSpec = {
      id: `${this.land}:${kind}${PART_SPECS.filter((otherPart) => otherPart.land === this.land && otherPart.kind === kind).length + 1}`,
      kind,
      land: this.land,
      x: a.x,
      y: a.y,
      x2: b.x,
      y2: b.y,
      r,
      angle,
      ...more,
    };
    PART_SPECS.push(part);
    return part;
  }
  private round(
    kind: PartKind,
    deg: number,
    r: number,
    size: number,
    angle = deg * D,
    more?: Partial<Part>,
  ): PartSpec {
    const a = this.p(deg, r);
    return this.add(kind, a, a, size, mod(angle, TAU), more);
  }
  private line(kind: PartKind, a: Vec, b: Vec, r: number, more?: Partial<Part>): PartSpec {
    return this.add(kind, a, b, r, angleOf(b.x - a.x, b.y - a.y), more);
  }
  bumper(deg: number, r: number, size = 54): void {
    this.round('bumper', deg, r, size);
  }
  post(deg: number, r: number, size = 15): void {
    this.round('post', deg, r, size);
  }
  well(deg: number, r: number, dish = 78): void {
    this.round('well', deg, r, Math.round(dish / WELL_DISH));
  }
  crystal(deg: number, r: number, power: Power, set?: string): void {
    this.round('crystal', deg, r, 24, deg * D, { power, ...(set ? { bank: `${this.land}:${set}` } : {}) });
  }
  /** `way` is the way through, in degrees; outward if left out. */
  spinner(deg: number, r: number, way = deg, size = 62): void {
    this.round('spinner', deg, r, size, way * D);
  }
  lane(deg: number, r: number, set: string, way = deg): void {
    this.round('lane', deg, r, 24, way * D, { bank: `${this.land}:${set}` });
  }
  sling(a: [number, number], b: [number, number]): void {
    this.line('sling', this.p(...a), this.p(...b), 17);
  }
  rail(...points: [number, number][]): void {
    for (let i = 1; i < points.length; i++)
      this.line('wall', this.p(...points[i - 1]!), this.p(...points[i]!), 8);
  }
  /** A curved guide: `n` straight pieces along an arc about the Hold. */
  bend(
    r: number,
    from: number,
    to: number,
    n = Math.max(2, Math.round((Math.abs(to - from) * D * r) / 130)),
  ): void {
    this.rail(
      ...Array.from({ length: n + 1 }, (_, i): [number, number] => [from + ((to - from) * i) / n, r]),
    );
  }
  /** Pivot, and the way it should send you. The rest pose follows from that. */
  flipper(deg: number, r: number, aim: number, side: 1 | -1, length: number = FLIPPER_SHAPE.length): void {
    const a = this.p(deg, r);
    const rest = aim * D - side * (Math.PI / 2 + FLIPPER_SHAPE.swing / 2);
    this.line('flipper', a, pointAt(a, rest, length), 16, { side });
  }
  /** A straight row of drop targets from one place to another, facing the Hold. */
  bank(set: string, from: [number, number], to: [number, number], n: number): void {
    const a = this.p(...from);
    const b = this.p(...to);
    let face = angleOf(b.y - a.y, a.x - b.x);
    const m = { x: (a.x + b.x) / 2 - this.o.x, y: (a.y + b.y) / 2 - this.o.y };
    if (Math.sin(face) * m.x - Math.cos(face) * m.y > 0) face = mod(face + Math.PI, TAU);
    for (let i = 0; i < n; i++) {
      const q = { x: a.x + ((b.x - a.x) * i) / (n - 1), y: a.y + ((b.y - a.y) * i) / (n - 1) };
      this.add('drop', q, q, 27, face, { bank: `${this.land}:${set}` });
    }
  }
  saucer(deg: number, r: number, to: Vec): void {
    const a = this.p(deg, r);
    this.add('saucer', a, to, 40, angleOf(to.x - a.x, to.y - a.y));
  }
  loop(id: string, deg: number, r: number, size: number): Vec {
    const p = this.p(deg, r);
    FREE_RAILS.push({ id: `${this.land}:${id}`, land: this.land, lane: 0, r: size, ...p });
    return p;
  }
  /** A ramp: part of a circle about the Hold, or about `centre`. */
  ramp(id: string, from: number, to: number, r: number, centre: Vec = this.o): void {
    FREE_RAILS.push({
      id: `${this.land}:${id}`,
      land: this.land,
      lane: 0,
      x: centre.x,
      y: centre.y,
      r,
      spiral: { inner: r, turns: (to - from) / 360, from: mod(from * D, TAU) },
    });
  }
  /** A ramp from one place to another, bowed clockwise with radius `r`. */
  bow(id: string, from: [number, number], to: [number, number], r: number): void {
    const a = this.p(...from);
    const b = this.p(...to);
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    const half = Math.hypot(b.x - a.x, b.y - a.y) / 2;
    const h = Math.sqrt(r * r - half * half);
    const c = { x: mx - ((b.y - a.y) / (2 * half)) * h, y: my + ((b.x - a.x) / (2 * half)) * h };
    const f = angleOf(a.x - c.x, a.y - c.y);
    const g = angleOf(b.x - c.x, b.y - c.y);
    this.ramp(id, f / D, f / D + mod(g - f, TAU) / D, r, c);
  }
}

const suede = new Table('suede');
const gill = new Table('gill');
const pith = new Table('pith');
const marrow = new Table('marrow');
const tendon = new Table('tendon');
const plaster = new Table('plaster');

// SUEDE, the first bounce. The classic table: a nest top left, a bank guarding crystals top right, two slings and
// two flippers below that send you back up the middle, and a saucer under them that forgives a miss.
suede.bumper(309, 570);
suede.bumper(335, 590);
suede.bumper(322, 770, 60);
suede.sling([302, 840], [312, 980]);
suede.sling([334, 980], [343, 850]);
suede.rail([352, 720], [353, 870], [354, 1030]);
suede.rail([10, 720], [8, 870], [6, 1030]);
suede.spinner(1, 880);
suede.flipper(14, 560, 0, 1);
suede.bank('bank', [23, 670], [43, 670], 4);
suede.crystal(25, 810, 'burst', 'bank');
suede.crystal(33, 800, 'mend', 'bank');
suede.crystal(41, 810, 'bore', 'bank');
suede.bend(930, 21, 45, 3);
suede.flipper(77, 520, 66, -1);
suede.spinner(66, 860);
suede.bumper(56, 960, 46);
suede.bumper(77, 980, 46);
suede.loop('east', 104, 740, 125);
suede.crystal(104, 740, 'push');
suede.post(91, 780);
suede.post(104, 940);
suede.flipper(124, 530, 135, 1);
suede.spinner(135, 870);
suede.sling([126, 790], [128, 970]);
suede.sling([145, 790], [143, 970]);
suede.sling([208, 540], [199, 660]);
suede.sling([152, 540], [161, 660]);
suede.flipper(196, 770, 6, -1, 140);
suede.flipper(164, 770, 354, 1, 140);
suede.saucer(180, 1010, suede.p(180, 400));
suede.flipper(233, 530, 221, -1);
suede.spinner(221, 860);
suede.bumper(209, 895, 46);
suede.bumper(232, 940, 46);
suede.well(254, 760);
suede.bow('ramp', [240, 880], [283, 740], 410); // round the well and into the nest
suede.flipper(276, 520, 287, 1);
suede.spinner(287, 860);
suede.lane(281, 1010, 'west');
suede.lane(287, 1010, 'west');
suede.lane(293, 1010, 'west');
suede.loop('low', 180, 1430, 130);
suede.crystal(180, 1430, 'split');
suede.bumper(191, 1500, 50);
suede.bumper(169, 1500, 50);
suede.post(188, 1290);
suede.post(172, 1290);

// GILL, the quiet orbit. One long lane sweeps round the outside; all the noise is in one far corner, for throwing your voice.
gill.bend(850, 192, 262);
gill.bend(1060, 188, 266);
gill.spinner(227, 955, 317, 82);
gill.lane(203, 955, 'orbit', 293);
gill.lane(214, 955, 'orbit', 304);
gill.lane(240, 955, 'orbit', 330);
gill.lane(251, 955, 'orbit', 341);
gill.loop('west', 232, 650, 105);
gill.crystal(232, 650, 'split');
gill.flipper(262, 560, 300, 1);
gill.bumper(297, 850, 54);
gill.bumper(311, 740, 60);
gill.bumper(309, 950, 50);
gill.bumper(323, 890, 54);
gill.sling([281, 860], [283, 1000]);
gill.sling([332, 760], [340, 880]);
gill.well(359, 830, 84);
gill.ramp('ramp', -14, 22, 980);
gill.loop('north', 26, 760, 115);
gill.crystal(26, 760, 'mend');
gill.flipper(60, 610, 48, -1);
gill.spinner(48, 900);
gill.bank('bank', [71, 690], [88, 690], 4);
gill.crystal(73, 820, 'bore', 'bank');
gill.crystal(80, 820, 'burst', 'bank');
gill.crystal(87, 820, 'push', 'bank');
gill.bend(940, 69, 90, 3);
gill.flipper(97, 560, 107, 1);
gill.loop('east', 108, 1040, 110);
gill.spinner(107, 760);
gill.well(134, 790, 76);
gill.post(122, 920);
gill.post(147, 920);
gill.flipper(173, 600, 163, -1);
gill.spinner(163, 820);
gill.loop('south', 163, 1190, 115);
gill.bumper(156, 1370, 48);
gill.bumper(170, 1370, 48);
gill.saucer(182, 700, marrow.p(349, 1150));

// PITH, the funnel. Everything on the far side leans in toward the mouth: slings converge, foam bumpers rattle you down between them.
pith.sling([60, 1050], [66, 820]);
pith.sling([66, 820], [76, 620]);
pith.sling([120, 1050], [114, 820]);
pith.sling([114, 820], [104, 620]);
pith.bumper(90, 700, 46);
pith.bumper(80, 850, 50);
pith.bumper(100, 850, 50);
pith.bumper(90, 1000, 60);
pith.bumper(56, 570, 44);
pith.bumper(124, 570, 44);
pith.crystal(73, 1000, 'burst');
pith.crystal(107, 1000, 'push');
for (const [d, r] of [
  [8, 640],
  [24, 620],
  [40, 640],
  [0, 770],
  [16, 770],
  [32, 770],
  [46, 780],
  [8, 900],
  [24, 900],
  [39, 910],
] as const)
  pith.post(d, r, 18);
pith.bumper(16, 1030, 44);
pith.bumper(32, 1030, 44);
pith.crystal(24, 760, 'mend');
pith.flipper(320, 570, 308, -1);
pith.spinner(308, 860);
pith.bumper(298, 960, 46);
pith.bumper(318, 960, 46);
pith.loop('north', 342, 780, 115);
pith.crystal(342, 780, 'bore');
pith.loop('west', 277, 730, 115);
pith.crystal(277, 730, 'split');
pith.ramp('ramp', 263, 289, 960);
pith.flipper(257, 530, 246, -1);
pith.spinner(246, 790);
pith.loop('door', 246, 1040, 110);
pith.well(219, 760, 78);
pith.lane(212, 980, 'south');
pith.lane(219, 980, 'south');
pith.lane(226, 980, 'south');
pith.flipper(180, 540, 192, 1);
pith.spinner(192, 860);
pith.loop('south', 191.6, 1250, 120);
pith.bumper(191, 1490, 50);
pith.bank('bank', [139, 680], [160, 680], 4);
pith.crystal(143, 830, 'mend', 'bank');
pith.crystal(150, 820, 'burst', 'bank');
pith.crystal(157, 830, 'split', 'bank');
pith.bend(950, 137, 163, 3);
pith.saucer(173, 760, tendon.p(12, 620));

// MARROW, the pump. A chain of round valves passes you from one to the next, round and round the heart.
for (const [id, d, r, size] of [
  ['a', 105, 780, 130],
  ['b', 145, 800, 145],
  ['c', 188, 800, 145],
  ['d', 230, 800, 145],
  ['e', 270, 780, 130],
] as const)
  marrow.loop(id, d, r, size);
marrow.bumper(145, 800, 50);
marrow.bumper(188, 800, 50);
marrow.bumper(230, 800, 50);
marrow.crystal(105, 780, 'push');
marrow.crystal(270, 780, 'burst');
marrow.spinner(125, 700, 215);
marrow.spinner(166.5, 720, 256);
marrow.spinner(209, 720, 299);
marrow.spinner(250, 700, 340);
marrow.ramp('ramp', 92, 116, 1000);
marrow.sling([122, 960], [131, 1010]);
marrow.sling([162, 1040], [172, 1040]);
marrow.sling([204, 1040], [214, 1040]);
marrow.sling([245, 1010], [254, 960]);
marrow.bumper(290, 640, 48);
marrow.bumper(303, 780, 54);
marrow.bumper(290, 930, 48);
marrow.saucer(318, 760, gill.p(150, 1010));
marrow.flipper(333, 600, 343, 1);
marrow.spinner(343, 880);
marrow.post(333, 1000);
marrow.post(351, 990);
marrow.bank('bank', [3, 720], [20, 720], 4);
marrow.crystal(4.5, 870, 'bore', 'bank');
marrow.crystal(11.5, 870, 'mend', 'bank');
marrow.crystal(18.5, 870, 'split', 'bank');
marrow.bend(980, 2, 23, 3);
marrow.flipper(28, 590, 41, 1);
marrow.spinner(41, 800);
marrow.loop('door', 40.7, 1040, 110);
marrow.well(60, 760, 74);
marrow.flipper(66, 580, 78, 1);
marrow.lane(72, 1000, 'low');
marrow.lane(79, 1000, 'low');
marrow.lane(86, 1000, 'low');

// TENDON, the relay. Four flippers hand you round the hand, each to the next, along walls of taut slings.
tendon.flipper(48, 640, 163, 1);
tendon.flipper(94, 640, 209, 1);
tendon.flipper(140, 640, 255, 1);
tendon.flipper(186, 640, 301, 1);
tendon.sling([58, 930], [70, 960]);
tendon.sling([76, 960], [88, 930]);
tendon.sling([104, 930], [116, 960]);
tendon.sling([122, 960], [134, 930]);
tendon.sling([150, 930], [162, 960]);
tendon.sling([168, 960], [180, 930]);
tendon.post(73, 760, 18);
tendon.post(119, 760, 18);
tendon.post(165, 760, 18);
tendon.loop('south', 208, 860, 120);
tendon.crystal(208, 860, 'burst');
tendon.bank('bank', [226, 690], [244, 690], 4);
tendon.crystal(228, 830, 'mend', 'bank');
tendon.crystal(235, 820, 'bore', 'bank');
tendon.crystal(242, 830, 'push', 'bank');
tendon.bend(950, 224, 246, 3);
tendon.bumper(258, 640, 50);
tendon.bumper(264, 850, 54);
tendon.flipper(271, 540, 282, 1);
tendon.ramp('ramp', 249, 268, 1000);
tendon.lane(275, 1000, 'low');
tendon.lane(282, 1000, 'low');
tendon.lane(289, 1000, 'low');
tendon.flipper(303, 560, 315, 1);
tendon.spinner(315, 790);
tendon.loop('door', 314.7, 1040, 110);
tendon.well(296, 830, 72);
tendon.bumper(338, 700, 54);
tendon.bumper(346, 860, 50);
tendon.saucer(355, 690, pith.p(199, 1090));
tendon.flipper(3, 540, 12, 1);
tendon.spinner(12, 870);
tendon.post(4, 980);
tendon.post(20, 980);
tendon.loop('east', 32, 840, 115);
tendon.crystal(32, 840, 'split');

// PLASTER, the bare table. Wide and quiet: five memories of the other tables stand round it, one each.
plaster.bumper(262, 780);
plaster.bumper(277, 800);
plaster.bumper(270, 970, 60);
plaster.sling([256, 1010], [262, 1140]);
plaster.sling([278, 1140], [284, 1010]); // the nest
plaster.bend(880, 300, 340);
plaster.bend(1090, 302, 338);
plaster.spinner(320, 985, 50, 82);
plaster.lane(305, 985, 'orbit', 35);
plaster.lane(311, 985, 'orbit', 41);
plaster.lane(329, 985, 'orbit', 59);
plaster.lane(335, 985, 'orbit', 65); // the orbit
plaster.sling([349, 1160], [352, 760]);
plaster.sling([15, 1160], [12, 760]);
plaster.bumper(2, 860, 46);
plaster.bumper(357, 1010, 46);
plaster.bumper(7, 1040, 46);
plaster.crystal(2, 1180, 'mend'); // the funnel
plaster.loop('a', 35, 860, 125);
plaster.loop('b', 58, 940, 135);
plaster.bumper(58, 940, 48);
plaster.crystal(35, 860, 'bore');
plaster.spinner(45, 1080, 135); // the valves
plaster.flipper(78, 740, 174, 1);
plaster.flipper(105, 790, 205, 1);
plaster.sling([80, 1080], [90, 1100]);
plaster.sling([97, 1100], [107, 1080]);
plaster.post(92, 900, 18); // the relay
plaster.flipper(122, 800, 128, 1);
plaster.spinner(128, 1080);
plaster.loop('pith', 127.9, 1480, 125);
plaster.crystal(127.9, 1480, 'push');
plaster.bumper(122.5, 1270, 46);
plaster.bumper(133.5, 1270, 46);
plaster.bank('bank', [146, 860], [159, 860], 4);
plaster.crystal(147, 990, 'burst', 'bank');
plaster.crystal(153, 990, 'mend', 'bank');
plaster.crystal(159, 990, 'split', 'bank');
plaster.bend(1110, 145, 161, 3);
plaster.flipper(171, 720, 180, 1);
plaster.spinner(180, 1040);
plaster.bumper(171, 1160, 46);
plaster.bumper(189, 1160, 46);
plaster.loop('door', 180, 1400, 115);
plaster.well(204, 940, 90);
plaster.ramp('ramp', 194, 216, 1130);
plaster.flipper(239, 740, 228, -1);
plaster.spinner(228, 1080);
plaster.loop('gill', 228.3, 1500, 125);
plaster.crystal(228.3, 1500, 'bore');
plaster.bumper(223, 1290, 46);
plaster.bumper(233.5, 1290, 46);
plaster.sling([222.5, 1790], [223.5, 1930]);
plaster.sling([234, 1790], [233, 1930]);

// ---- Closed lands ---------------------------------------------------------------------------
/** Membranes across every way into a closed land: [from, to] in degrees, and how far out. */
const SKINS: readonly [LandId, number, number, number][] = [
  ['gill', 80, 134, 1200],
  ['pith', 219, 273, 1200],
  ['marrow', 14, 100, 1200],
  ['tendon', 261, 341, 1200],
  ['plaster', 167, 193, 1565],
  ['plaster', 216, 240.6, 1670],
  ['plaster', 115.6, 140.2, 1650],
];
for (const [land, from, to, r] of SKINS) {
  const o = landSpec(land);
  const n = Math.round(((to - from) * D * r) / 190);
  for (let i = 0; i < n; i++) {
    const a = pointAt(o, (from + ((to - from) * i) / n) * D, r);
    const b = pointAt(o, (from + ((to - from) * (i + 1)) / n) * D, r);
    PART_SPECS.push({
      id: `${land}:gate${PART_SPECS.filter((part) => part.kind === 'gate' && part.land === land).length + 1}`,
      kind: 'gate',
      land,
      x: a.x,
      y: a.y,
      x2: b.x,
      y2: b.y,
      r: 13,
      angle: angleOf(b.x - a.x, b.y - a.y),
      bank: `land:${land}`,
    });
  }
}
/** The road between two lands, or the low road; `width` is half of it. */
export interface Road {
  id: string;
  a: LandId;
  b: LandId;
  points: Vec[];
  width: number;
}
const road = (landId: LandId, b: LandId, ...via: Vec[]): Road => ({
  id: `${landId}-${b}`,
  a: landId,
  b,
  points: [landSpec(landId), ...via, landSpec(b)].map(({ x, y }) => ({ x, y })),
  width: 300,
});
export const ROADS: readonly Road[] = [
  road('suede', 'gill'),
  road('suede', 'pith'),
  road('suede', 'marrow'),
  road('suede', 'tendon'),
  road('suede', 'plaster'),
  road('gill', 'marrow'),
  road('pith', 'tendon'),
  road('gill', 'plaster'),
  road('pith', 'plaster'),
  road('marrow', 'tendon', suede.p(180, 1430)),
];

// ---- Questions ------------------------------------------------------------------------------
function toLine(p: Vec, a: Vec, b: Vec): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t);
}
/** How far outside the playable ground a point is: negative within, positive in the wilds. */
export function distanceOutside(x: number, y: number): number {
  const p = { x, y };
  let d = Infinity;
  for (const l of LAND_SPECS) d = Math.min(d, Math.hypot(x - l.x, y - l.y) - l.r);
  for (const r of ROADS)
    for (let i = 1; i < r.points.length; i++)
      d = Math.min(d, toLine(p, r.points[i - 1]!, r.points[i]!) - r.width);
  return d;
}
/** 1 where play happens, 0 deep in the wilds. The ground may rise as this falls. */
export function flatness(x: number, y: number): number {
  const t = clamp((distanceOutside(x, y) - 20) / 260, 0, 1);
  return 1 - t * t * (3 - 2 * t);
}
/** The land a place belongs to. */
export function landAt(x: number, y: number): LandId {
  let best: LandId = 'suede';
  let near = Infinity;
  for (const l of LAND_SPECS) {
    const d = Math.hypot(x - l.x, y - l.y) - l.r;
    if (d < near) {
      near = d;
      best = l.id;
    }
  }
  return best;
}
/** Lumps that walk the open ground start here. */
export const BURR_POSTS: readonly ({ land: LandId } & Vec)[] = (
  [
    ['gill', 285, 720],
    ['gill', 148, 1050],
    ['pith', 292, 880],
    ['pith', 128, 900],
    ['marrow', 320, 900],
    ['marrow', 60, 940],
    ['tendon', 198, 1040],
    ['tendon', 350, 1050],
    ['plaster', 245, 1000],
    ['plaster', 114, 1000],
    ['plaster', 345, 1000],
  ] as [LandId, number, number][]
).map(([land, d, r]) => ({ land, ...pointAt(landSpec(land), d * D, r) }));

/** Every rail, Holds' and free ones. */
export function makeRails(): Rail[] {
  return [
    ...HOLD_SPECS.flatMap((spec) => {
      const first = spec.spiral ? 1 : 0;
      const base = { x: spec.x, y: spec.y, holdId: spec.id, land: spec.land };
      return [
        ...(spec.spiral
          ? [
              {
                ...base,
                id: `${spec.id}:0`,
                r: spec.spiral.r,
                lane: 0,
                spiral: { inner: spec.spiral.inner, turns: spec.spiral.turns, from: spec.spiral.from },
              },
            ]
          : []),
        ...spec.rails.map((r, i) => ({ ...base, id: `${spec.id}:${i + first}`, r, lane: i + first })),
      ];
    }),
    ...FREE_RAILS.map((rail) => ({ ...rail })),
  ];
}
/** Things a body cannot pass through, as capsules, for anything that needs clear ground. */
export const SOLID_KINDS: ReadonlySet<PartKind> = new Set<PartKind>([
  'bumper',
  'sling',
  'flipper',
  'drop',
  'post',
  'wall',
  'gate',
]);
const cross = (a: Vec, b: Vec, c: Vec): number => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
/** Gap between two parts' edges; negative when they overlap. */
export function gapBetweenParts(
  a: Pick<Part, 'x' | 'y' | 'x2' | 'y2' | 'r'>,
  b: Pick<Part, 'x' | 'y' | 'x2' | 'y2' | 'r'>,
): number {
  const a2 = { x: a.x2, y: a.y2 };
  const b2 = { x: b.x2, y: b.y2 };
  if (cross(a, a2, b) * cross(a, a2, b2) < 0 && cross(b, b2, a) * cross(b, b2, a2) < 0) return -a.r - b.r;
  return Math.min(toLine(a, b, b2), toLine(a2, b, b2), toLine(b, a, a2), toLine(b2, a, a2)) - a.r - b.r;
}

// ---- Lamps ----------------------------------------------------------------------------------
/** What each lamp is for. Same order as LAMPS. */
export type LampJob =
  | { road: number; /** Units along the road from its `a` end. */ along: number }
  | { ring: string; turn: number }
  | { shot: string; step: number }
  | { set: string; index: number; of: number };
export const LAMP_SPECS: Omit<Lamp, 'on'>[] = [];
export const LAMP_JOBS: LampJob[] = [];
{
  const solid = PART_SPECS.filter((part) => part.kind !== 'gate').map((part) =>
    part.kind === 'well'
      ? { ...part, r: part.r * WELL_DISH }
      : part.kind === 'sling' || part.kind === 'wall' || part.kind === 'flipper'
        ? part
        : { ...part, x2: part.x, y2: part.y },
  );
  const rails = makeRails();
  const lamp = (p: Vec, job: LampJob, set?: string): void => {
    if (!('ring' in job)) {
      const q = { ...p, x2: p.x, y2: p.y, r: 10 };
      if (
        LAMP_SPECS.some((l) => Math.hypot(l.x - p.x, l.y - p.y) < 40) ||
        solid.some((part) => gapBetweenParts(q, part) < 8) ||
        rails.some((rail) => !rail.spiral && Math.abs(Math.hypot(p.x - rail.x, p.y - rail.y) - rail.r) < 26)
      )
        return;
    }
    LAMP_SPECS.push({ x: p.x, y: p.y, land: landAt(p.x, p.y), ...(set ? { bank: set } : {}) });
    LAMP_JOBS.push(job);
  };
  for (const spec of HOLD_SPECS) {
    const n = spec.kind === 'still' ? 32 : 24;
    for (let i = 0; i < n; i++)
      lamp(pointAt(spec, (i * TAU) / n, outerRailRadius(spec) + 34), { ring: spec.id, turn: i / n });
  }
  ROADS.forEach((r, road) => {
    const a = outerRailRadius(HOLD_SPECS.find((spec) => spec.land === r.a)!) + 100;
    const b = outerRailRadius(HOLD_SPECS.find((spec) => spec.land === r.b)!) + 100;
    let walked = 0;
    let total = 0;
    for (let i = 1; i < r.points.length; i++)
      total += Math.hypot(r.points[i]!.x - r.points[i - 1]!.x, r.points[i]!.y - r.points[i - 1]!.y);
    for (let i = 1; i < r.points.length; i++) {
      const p = r.points[i - 1]!;
      const q = r.points[i]!;
      const len = Math.hypot(q.x - p.x, q.y - p.y);
      for (let d = Math.ceil(walked / 78) * 78 - walked; d < len; d += 78) {
        const along = walked + d;
        if (along > a && along < total - b)
          lamp({ x: p.x + ((q.x - p.x) * d) / len, y: p.y + ((q.y - p.y) * d) / len }, { road, along });
      }
      walked += len;
    }
  });
  for (const part of PART_SPECS)
    if (part.kind === 'flipper')
      for (let i = 0; i < 3; i++)
        lamp(
          pointAt({ x: (part.x + part.x2) / 2, y: (part.y + part.y2) / 2 }, flipperAim(part), 110 + i * 56),
          {
            shot: part.id,
            step: i,
          },
        );
  for (const set of new Set(
    PART_SPECS.filter((part) => part.kind === 'drop' || part.kind === 'lane').map((part) => part.bank!),
  )) {
    const all = PART_SPECS.filter((part) => part.bank === set && part.kind !== 'crystal');
    all.forEach((part, index) => {
      const home = landSpec(part.land);
      const lane = part.kind === 'lane';
      const to = angleOf(home.x - part.x, home.y - part.y);
      lamp(pointAt(part, to, lane ? 62 : 66), { set, index, of: all.length }, set);
    });
  }
}
