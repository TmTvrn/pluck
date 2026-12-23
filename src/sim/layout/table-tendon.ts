// TENDON, the relay. Four flippers hand you round the hand, each to the next, along walls of taut slings.
import { atClock } from './lands.ts';
import { TableBuilder } from './table-builder.ts';

export const tendon = new TableBuilder('tendon');

// The relay: four flippers, and the slings they send you along.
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

// The southern loop.
tendon.loop('south', 208, 860, 120);
tendon.crystal(208, 860, 'burst');

// The bank.
tendon.bank('bank', [226, 690], [244, 690], 4);
tendon.crystal(228, 830, 'mend', 'bank');
tendon.crystal(235, 820, 'bore', 'bank');
tendon.crystal(242, 830, 'push', 'bank');
tendon.curvedWall(950, 224, 246, 3);

// The western shot, over three lanes.
tendon.bumper(258, 640, 50);
tendon.bumper(264, 850, 54);
tendon.flipper(271, 540, 282, 1);
tendon.ramp('ramp', 249, 268, 1000);
tendon.lane(275, 1000, 'low');
tendon.lane(282, 1000, 'low');
tendon.lane(289, 1000, 'low');

// The shot at the door, and the well beside it.
tendon.flipper(303, 560, 315, 1);
tendon.spinner(315, 790);
tendon.loop('door', 314.7, 1040, 110);
tendon.well(296, 830, 72);

// The saucer that throws you on to Pith.
tendon.bumper(338, 700, 54);
tendon.bumper(346, 860, 50);
tendon.saucer(355, 690, atClock('pith', [199, 1090]));

// The northern shot, and the eastern loop.
tendon.flipper(3, 540, 12, 1);
tendon.spinner(12, 870);
tendon.post(4, 980);
tendon.post(20, 980);
tendon.loop('east', 32, 840, 115);
tendon.crystal(32, 840, 'split');
