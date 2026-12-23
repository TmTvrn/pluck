// GILL, the quiet orbit. One long lane sweeps round the outside; all the noise is in one far corner, for throwing your voice.
import { atClock } from './lands.ts';
import { TableBuilder } from './table-builder.ts';

export const gill = new TableBuilder('gill');

// The long lane round the outside.
gill.curvedWall(850, 192, 262);
gill.curvedWall(1060, 188, 266);
gill.spinner(227, 955, 317, 82);
gill.lane(203, 955, 'orbit', 293);
gill.lane(214, 955, 'orbit', 304);
gill.lane(240, 955, 'orbit', 330);
gill.lane(251, 955, 'orbit', 341);

// Inside it, the western loop.
gill.loop('west', 232, 650, 105);
gill.crystal(232, 650, 'split');

// The noisy corner.
gill.flipper(262, 560, 300, 1);
gill.bumper(297, 850, 54);
gill.bumper(311, 740, 60);
gill.bumper(309, 950, 50);
gill.bumper(323, 890, 54);
gill.sling([281, 860], [283, 1000]);
gill.sling([332, 760], [340, 880]);

// The well, and the ramp over the north.
gill.well(359, 830, 84);
gill.ramp('ramp', -14, 22, 980);
gill.loop('north', 26, 760, 115);
gill.crystal(26, 760, 'mend');

// The northeast shot, and the bank.
gill.flipper(60, 610, 48, -1);
gill.spinner(48, 900);
gill.bank('bank', [71, 690], [88, 690], 4);
gill.crystal(73, 820, 'bore', 'bank');
gill.crystal(80, 820, 'burst', 'bank');
gill.crystal(87, 820, 'push', 'bank');
gill.curvedWall(940, 69, 90, 3);

// The eastern shot to its loop.
gill.flipper(97, 560, 107, 1);
gill.loop('east', 108, 1040, 110);
gill.spinner(107, 760);

// The far well.
gill.well(134, 790, 76);
gill.post(122, 920);
gill.post(147, 920);

// The southern shot, and the saucer that throws you on to Marrow.
gill.flipper(173, 600, 163, -1);
gill.spinner(163, 820);
gill.loop('south', 163, 1190, 115);
gill.bumper(156, 1370, 48);
gill.bumper(170, 1370, 48);
gill.saucer(182, 700, atClock('marrow', [349, 1150]));
