// PITH, the funnel. Everything on the far side leans in toward the mouth: slings converge, foam bumpers rattle you down between them.
import { atClock } from './lands.ts';
import { TableBuilder } from './table-builder.ts';

export const pith = new TableBuilder('pith');

// The funnel: slings on both sides, bumpers down the middle.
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

// A thicket of posts.
pith.post(8, 640, 18);
pith.post(24, 620, 18);
pith.post(40, 640, 18);
pith.post(0, 770, 18);
pith.post(16, 770, 18);
pith.post(32, 770, 18);
pith.post(46, 780, 18);
pith.post(8, 900, 18);
pith.post(24, 900, 18);
pith.post(39, 910, 18);
pith.bumper(16, 1030, 44);
pith.bumper(32, 1030, 44);
pith.crystal(24, 760, 'mend');

// The northwest shot.
pith.flipper(320, 570, 308, -1);
pith.spinner(308, 860);
pith.bumper(298, 960, 46);
pith.bumper(318, 960, 46);

// Two loops, joined by a ramp.
pith.loop('north', 342, 780, 115);
pith.crystal(342, 780, 'bore');
pith.loop('west', 277, 730, 115);
pith.crystal(277, 730, 'split');
pith.ramp('ramp', 263, 289, 960);

// The shot at the door, and the well below it.
pith.flipper(257, 530, 246, -1);
pith.spinner(246, 790);
pith.loop('door', 246, 1040, 110);
pith.well(219, 760, 78);
pith.lane(212, 980, 'south');
pith.lane(219, 980, 'south');
pith.lane(226, 980, 'south');

// The southern shot.
pith.flipper(180, 540, 192, 1);
pith.spinner(192, 860);
pith.loop('south', 191.6, 1250, 120);
pith.bumper(191, 1490, 50);

// The bank, and the saucer that throws you on to Tendon.
pith.bank('bank', [139, 680], [160, 680], 4);
pith.crystal(143, 830, 'mend', 'bank');
pith.crystal(150, 820, 'burst', 'bank');
pith.crystal(157, 830, 'split', 'bank');
pith.curvedWall(950, 137, 163, 3);
pith.saucer(173, 760, atClock('tendon', [12, 620]));
