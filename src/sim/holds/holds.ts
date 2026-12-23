// The six Holds: what each is made of, and the register of them. Each kind lives in its own file here. What all of them
// share is in grammar, and what more than one of them does is in habits.
//
// ANATOMY. Cells and joints are made once and never added or removed; poses are rewritten every tick.
// Broken: cell.hp === 0. `cell.charge` 0..1 swells for 0.55 s before a crystal leaves it. `cell.power` says which crystal is set
// in it; cells without one are plain. `cell.maxHp` is 2 unless noted. `organ.facing`: where it attends. `organ.open`: 0 shut, 1 open,
// hittable above 0.35. `organ.windUp` 0..1 through a wind-up, `organ.act` its name. Angles 0 up the screen, clockwise.
// 'arc' cells are slabs of circles centred on the Hold. 'gem' cells are lumps with their own x, y, r; angle is which way they point.
// 'act' events: the plain name when a wind-up starts, the name with '!' at the moment it lets rip.
//
// LOOKER  organ r 62. 24 cells, no joints.
//   group 0: 10 arcs, r 118 thick 34, turning clockwise.  group 1: 14 arcs, r 168 thick 34, turning the other way.
//   open = eyelid. facing = gaze. hold.aim while it lines up black glass. acts: 'aim' (lid wide, pupil tight), 'glare' (3 cells swell at once).
// LISTENER  organ r 54 (the drum). 20 cells, 1 joint.
//   group 0: 20 arcs thick 26 on one spiral wall of 1.12 turns, index 0 outermost (r 255, at the mouth, angle PI) to 19 (r 105). It never turns.
//   The rail runs between the coils: the Guide's spiral (r 330 at the bottom, clockwise, 1.5 turns, in to r 118).
//   joints[0]: the place it is listening to (world x, y), r how wide it will strike, value 0..1 how sure it is. facing = toward it.
//   acts: 'prick' (attention swings), 'answer' (cells fire at the place), 'yank' (a hard pull toward the place), 'shriek' (a ring; last phase).
// GULPER  organ r 66 (the throat). 20 cells, 3 joints.
//   group 0 left jaw, group 1 right jaw, seen looking out of the mouth along `facing`. In each: index 0..6 fangs, gems r 27 (index 0, the front
//   one, r 30) on a circle of r 162; index 7..9 molars, gems r 21 on r 112. Shut, the jaws make a full ring. Open, they slide back up to
//   1.05 rad each side of `facing` and bunch up behind.
//   joints[0], [1]: the jaws: x, y the hinge at the back, angle where the front fang's edge is, value 0..1 gape. joints[2]: the gullet: value 0..1 how full.
//   beat: 0..1 breathing in, 0..-1 blowing. acts: 'inhale', 'blow', 'chew' (it has you: jaws snap shut), 'spit'.
// THROB  organ r 58. 23 cells, 5 joints.
//   groups 0..4: chambers orbiting at r 206, each index 0 the big one (gem r 36), index 1 and 2 its lobes (gems r 21) 0.27 rad before and after.
//   The chamber is popped when its index 0 is broken; the lobes go with it. group 5: 8 arcs, r 104 thick 24, valves with gaps between, turning slowly.
//   joints[0..4]: the tubes: x, y the chamber end, r length from the centre of the organ, angle, value 0..1 how swollen with the coming beat (they swell in turn).
//   beat: -1..1, +1 at the top of a pull, -1 at the top of a push. acts: 'draw' (pull), 'pulse' (push, sends a Shot.ring), 'skip' (the missed beat: open), 'race'.
// CLUTCH  organ r 64 (the palm). 20 cells, 25 joints.
//   groups 0..4: fingers, evenly round the palm. index 0..3 knuckles from palm to tip, gems r 31 28 25 22 (index 0 has hp 3). Breaking one drops all beyond it.
//   joints[f * 5]: finger f's socket on the palm's edge (80 from the centre), then joints[f * 5 + 1 + k] knuckle k: x, y, r, angle of the bone leading to it, value the curl.
//   Joints keep their places when knuckles are gone: draw a stump to the last living knuckle. Fingers stretch to about 1.35 of their resting length.
//   acts: 'sweep', 'tap', 'fence', 'pinch' (the fence closes), 'reach' (then grab), 'fist' (palm opens in the wind-up; ends in a ring), 'fling'.
// THE STILL  organ r 84. 48 cells, 17 joints.
//   group 0: 8 arcs r 136 thick 30 (lids, turning). groups 1, 2: left and right jaws, 7 gems r 25 each on r 188, sliding as the gulper's do.
//   group 3: 14 arcs thick 28, a shell of 0.86 of a turn from r 251 in to r 231, turning slowly, with a mouth. groups 4, 5, 6: three fingers of three knuckles, gems r 28 25 22,
//   from sockets 270 out, lying folded along the shell until wanted. groups 7, 8, 9: three chambers, one gem r 32 (hp 3) each, 292 out, half way between the fingers.
//   joints[0..2]: tubes to the chambers (as THROB). joints[3]: the place it listens to. joints[4]: angle = facing, value = gape. joints[5 + f * 4]: finger sockets, then its three knuckles.
//   phase 0 looks and listens; phase 1 has let the shell (3) go, and breathes and beats; phase 2 has let the jaws (1, 2) and chambers (7..9) go, and reaches and looks;
//   phase 3 is the last breath: everything has let go, it is open and harmless, and waits for you to touch it. Cells let go have cell.changedAt === Infinity and stay gone.
//   acts: any of the above, and 'offer' (phase 3: it holds out a green crystal).
import type { Hold, HoldKind, World } from '../../model/index.ts';
import { HOLD_SPECS } from '../layout/index.ts';
import { clutch } from './clutch.ts';
import type { HoldBehaviour } from './grammar/index.ts';
import { makeHold, updateHold } from './grammar/index.ts';
import { gulper } from './gulper.ts';
import { listener } from './listener.ts';
import { looker } from './looker.ts';
import { still } from './still.ts';
import { throb } from './throb.ts';

export const HOLD_BEHAVIOURS: Record<HoldKind, HoldBehaviour> = {
  looker,
  listener,
  gulper,
  throb,
  clutch,
  still,
};

export const makeHolds = (): Hold[] =>
  HOLD_SPECS.map((spec, i) => makeHold(spec, HOLD_BEHAVIOURS[spec.kind], i + 1));

export function updateHolds(world: World, dt: number): void {
  for (const hold of world.holds) updateHold(world, hold, dt);
}
