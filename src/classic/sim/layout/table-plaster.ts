// PLASTER, the bare table. Wide and quiet: five memories of the other tables stand round it, one each.
import { TableBuilder } from './table-builder.ts';

export const plaster = new TableBuilder('plaster');

// Suede's nest.
plaster.bumper(262, 780);
plaster.bumper(277, 800);
plaster.bumper(270, 970, 60);
plaster.sling([256, 1010], [262, 1140]);
plaster.sling([278, 1140], [284, 1010]);

// Gill's orbit.
plaster.curvedWall(880, 300, 340);
plaster.curvedWall(1090, 302, 338);
plaster.spinner(320, 985, 50, 82);
plaster.lane(305, 985, 'orbit', 35);
plaster.lane(311, 985, 'orbit', 41);
plaster.lane(329, 985, 'orbit', 59);
plaster.lane(335, 985, 'orbit', 65);

// Pith's funnel.
plaster.sling([349, 1160], [352, 760]);
plaster.sling([15, 1160], [12, 760]);
plaster.bumper(2, 860, 46);
plaster.bumper(357, 1010, 46);
plaster.bumper(7, 1040, 46);
plaster.crystal(2, 1180, 'mend');

// Marrow's valves.
plaster.loop('a', 35, 860, 125);
plaster.loop('b', 58, 940, 135);
plaster.bumper(58, 940, 48);
plaster.crystal(35, 860, 'bore');
plaster.spinner(45, 1080, 135);

// Tendon's relay.
plaster.flipper(78, 740, 174, 1);
plaster.flipper(105, 790, 205, 1);
plaster.sling([80, 1080], [90, 1100]);
plaster.sling([97, 1100], [107, 1080]);
plaster.post(92, 900, 18);

// The way in from Pith.
plaster.flipper(122, 800, 128, 1);
plaster.spinner(128, 1080);
plaster.loop('pith', 127.9, 1480, 125);
plaster.crystal(127.9, 1480, 'push');
plaster.bumper(122.5, 1270, 46);
plaster.bumper(133.5, 1270, 46);

// The bank.
plaster.bank('bank', [146, 860], [159, 860], 4);
plaster.crystal(147, 990, 'burst', 'bank');
plaster.crystal(153, 990, 'mend', 'bank');
plaster.crystal(159, 990, 'split', 'bank');
plaster.curvedWall(1110, 145, 161, 3);

// The southern shot at the door.
plaster.flipper(171, 720, 180, 1);
plaster.spinner(180, 1040);
plaster.bumper(171, 1160, 46);
plaster.bumper(189, 1160, 46);
plaster.loop('door', 180, 1400, 115);

// The well, and the ramp round it.
plaster.well(204, 940, 90);
plaster.ramp('ramp', 194, 216, 1130);

// The way in from Gill.
plaster.flipper(239, 740, 228, -1);
plaster.spinner(228, 1080);
plaster.loop('gill', 228.3, 1500, 125);
plaster.crystal(228.3, 1500, 'bore');
plaster.bumper(223, 1290, 46);
plaster.bumper(233.5, 1290, 46);
plaster.sling([222.5, 1790], [223.5, 1930]);
plaster.sling([234, 1790], [233, 1930]);
