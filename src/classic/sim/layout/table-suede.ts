// SUEDE, the first bounce. The classic table: a nest top left, a bank guarding crystals top right, two slings and
// two flippers below that send you back up the middle, and a saucer under them that forgives a miss.
import { atClock } from './lands.ts';
import { TableBuilder } from './table-builder.ts';

export const suede = new TableBuilder('suede');

// The nest.
suede.bumper(309, 570);
suede.bumper(335, 590);
suede.bumper(322, 770, 60);
suede.sling([302, 840], [312, 980]);
suede.sling([334, 980], [343, 850]);

// The lane up the middle, walled on both sides.
suede.wall([352, 720], [353, 870], [354, 1030]);
suede.wall([10, 720], [8, 870], [6, 1030]);
suede.spinner(1, 880);
suede.flipper(14, 560, 0, 1);

// The bank, and the crystals it guards.
suede.bank('bank', [23, 670], [43, 670], 4);
suede.crystal(25, 810, 'burst', 'bank');
suede.crystal(33, 800, 'mend', 'bank');
suede.crystal(41, 810, 'bore', 'bank');
suede.curvedWall(930, 21, 45, 3);

// The eastern shot, out between two bumpers.
suede.flipper(77, 520, 66, -1);
suede.spinner(66, 860);
suede.bumper(56, 960, 46);
suede.bumper(77, 980, 46);

// The eastern loop.
suede.loop('east', 104, 740, 125);
suede.crystal(104, 740, 'push');
suede.post(91, 780);
suede.post(104, 940);

// The southeast shot, through a funnel of slings.
suede.flipper(124, 530, 135, 1);
suede.spinner(135, 870);
suede.sling([126, 790], [128, 970]);
suede.sling([145, 790], [143, 970]);

// Two slings and two flippers, and the saucer that forgives a miss.
suede.sling([208, 540], [199, 660]);
suede.sling([152, 540], [161, 660]);
suede.flipper(196, 770, 6, -1, 140);
suede.flipper(164, 770, 354, 1, 140);
suede.saucer(180, 1010, atClock('suede', [180, 400]));

// The southwest shot, and the well beside it.
suede.flipper(233, 530, 221, -1);
suede.spinner(221, 860);
suede.bumper(209, 895, 46);
suede.bumper(232, 940, 46);
suede.well(254, 760);

// Round the well and into the nest.
suede.rampBetween('ramp', [240, 880], [283, 740], 410);

// The western shot, over three lanes.
suede.flipper(276, 520, 287, 1);
suede.spinner(287, 860);
suede.lane(281, 1010, 'west');
suede.lane(287, 1010, 'west');
suede.lane(293, 1010, 'west');

// The low loop, out on the road between Marrow and Tendon.
suede.loop('low', 180, 1430, 130);
suede.crystal(180, 1430, 'split');
suede.bumper(191, 1500, 50);
suede.bumper(169, 1500, 50);
suede.post(188, 1290);
suede.post(172, 1290);
