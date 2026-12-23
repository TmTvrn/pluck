// MARROW, the pump. A chain of round valves passes you from one to the next, round and round the heart.
import { atClock } from './lands.ts';
import { TableBuilder } from './table-builder.ts';

export const marrow = new TableBuilder('marrow');

// The chain of valves.
marrow.loop('a', 105, 780, 130);
marrow.loop('b', 145, 800, 145);
marrow.loop('c', 188, 800, 145);
marrow.loop('d', 230, 800, 145);
marrow.loop('e', 270, 780, 130);
marrow.bumper(145, 800, 50);
marrow.bumper(188, 800, 50);
marrow.bumper(230, 800, 50);
marrow.crystal(105, 780, 'push');
marrow.crystal(270, 780, 'burst');

// Spinners at every gate from one valve to the next.
marrow.spinner(125, 700, 215);
marrow.spinner(166.5, 720, 256);
marrow.spinner(209, 720, 299);
marrow.spinner(250, 700, 340);

// Ramp and slings round the outside.
marrow.ramp('ramp', 92, 116, 1000);
marrow.sling([122, 960], [131, 1010]);
marrow.sling([162, 1040], [172, 1040]);
marrow.sling([204, 1040], [214, 1040]);
marrow.sling([245, 1010], [254, 960]);

// A knot of bumpers, and the saucer that throws you on to Gill.
marrow.bumper(290, 640, 48);
marrow.bumper(303, 780, 54);
marrow.bumper(290, 930, 48);
marrow.saucer(318, 760, atClock('gill', [150, 1010]));

// The northern shot.
marrow.flipper(333, 600, 343, 1);
marrow.spinner(343, 880);
marrow.post(333, 1000);
marrow.post(351, 990);

// The bank.
marrow.bank('bank', [3, 720], [20, 720], 4);
marrow.crystal(4.5, 870, 'bore', 'bank');
marrow.crystal(11.5, 870, 'mend', 'bank');
marrow.crystal(18.5, 870, 'split', 'bank');
marrow.curvedWall(980, 2, 23, 3);

// The shot at the door.
marrow.flipper(28, 590, 41, 1);
marrow.spinner(41, 800);
marrow.loop('door', 40.7, 1040, 110);

// The well, and the eastern lanes.
marrow.well(60, 760, 74);
marrow.flipper(66, 580, 78, 1);
marrow.lane(72, 1000, 'low');
marrow.lane(79, 1000, 'low');
marrow.lane(86, 1000, 'low');
