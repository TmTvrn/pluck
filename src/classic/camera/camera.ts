// Where we look from: a chair pulled up to a glorious table. It chooses a framing each frame, and springs carry it there.
import { clamp } from '../../math/index.ts';
import type { Camera, GameEvent, Hold, World } from '../model/index.ts';
import { privateNotes } from '../model/index.ts';
import type { Framing, Viewer } from './framing.ts';
import { LENS_TANGENT, onScreen } from './lens.ts';
import { framePlay } from './play-framing.ts';
import { frameEnding, frameFreeing, frameTitle, frameTopple } from './story-framings.ts';

/** A flipper that throws the top faster than this is relished for so many seconds, or until shortly after it lands. */
const RELISHED_SPEED = 520;
const RELISH = 1.1;
const RELISH_ONCE_LANDED = 0.2;
/** Coming back further off than this, it cuts there instead of flying. */
const CUT_BEYOND = 500;
/** The share of the frame the top may stray from the middle. */
const LEASH = 0.78;

interface Rig {
  distanceSpeed: number;
  tiltSpeed: number;
  turnSpeed: number;
  /** Seconds left of enjoying a flipper launch. */
  relishLeft: number;
  /** The Hold that let go last. */
  freed?: Hold;
}
const newRig = (): Rig => ({ distanceSpeed: 0, tiltSpeed: 0, turnSpeed: 0, relishLeft: 0 });
const rigOf = privateNotes((_: Camera) => newRig());

export function makeCamera(world: World): Camera {
  const { innerWidth = 1440, innerHeight = 900 } = globalThis as {
    innerWidth?: number;
    innerHeight?: number;
  };
  const viewer = { aspect: innerWidth / innerHeight, isCalm: false };
  const { x, y, distance, tilt, turn } = chooseFraming(world, newRig(), viewer);
  return { x, y, distance, tilt, turn, vx: 0, vy: 0 };
}

export function updateCamera(
  camera: Camera,
  world: World,
  events: readonly GameEvent[],
  dt: number,
  aspect: number,
  isCalm: boolean,
): void {
  const rig = rigOf(camera);
  const viewer = { aspect, isCalm };
  rig.relishLeft = Math.max(0, rig.relishLeft - dt);
  for (const event of events) heed(event, camera, rig, world, viewer);
  if (dt <= 0) return;
  glide(camera, rig, chooseFraming(world, rig, viewer), dt);
  if (world.phase === 'play' || world.phase === 'down') keepTopInFrame(camera, world, aspect);
}

function chooseFraming(world: World, rig: Rig, viewer: Viewer): Framing {
  const play = (): Framing => framePlay(world, rig.relishLeft, viewer);
  switch (world.phase) {
    case 'title':
      return frameTitle(world, viewer);
    case 'freeing':
      return frameFreeing(world, rig.freed ?? world.holds[0]!, viewer, play);
    case 'ending':
      return frameEnding(world, viewer);
    case 'down':
      return viewer.isCalm ? play() : frameTopple(world, play());
    case 'play':
      return play();
  }
}

function heed(event: GameEvent, camera: Camera, rig: Rig, world: World, viewer: Viewer): void {
  if (event.type === 'part') {
    const isLaunch = event.kind === 'flipper' && event.speed > RELISHED_SPEED && world.top.mode === 'free';
    if (isLaunch) rig.relishLeft = RELISH;
  } else if (event.type === 'latch') rig.relishLeft = Math.min(rig.relishLeft, RELISH_ONCE_LANDED);
  else if (event.type === 'freed')
    rig.freed = world.holds.find((hold) => hold.id === event.holdId) ?? rig.freed;
  else if (event.type === 'reset') cutTo(camera, rig, framePlay(world, rig.relishLeft, viewer), viewer);
}

/** Cuts while the light is down, and settles the last of the way. */
function cutTo(camera: Camera, rig: Rig, { x, y, distance, tilt, turn }: Framing, viewer: Viewer): void {
  if (Math.hypot(x - camera.x, y - camera.y) <= CUT_BEYOND) return;
  Object.assign(camera, { x, y, distance: distance * (viewer.isCalm ? 1 : 0.9), tilt, turn, vx: 0, vy: 0 });
  rig.distanceSpeed = rig.tiltSpeed = rig.turnSpeed = 0;
}

function glide(camera: Camera, rig: Rig, to: Framing, dt: number): void {
  const { moveRate, turnRate } = to;
  [camera.x, camera.vx] = spring(camera.x, camera.vx, to.x, moveRate, dt);
  [camera.y, camera.vy] = spring(camera.y, camera.vy, to.y, moveRate, dt);
  // By its logarithm, so that sitting back feels as quick as leaning in.
  const [closeness, distanceSpeed] = spring(
    Math.log(camera.distance),
    rig.distanceSpeed,
    Math.log(to.distance),
    turnRate,
    dt,
  );
  camera.distance = Math.exp(closeness);
  rig.distanceSpeed = distanceSpeed;
  [camera.tilt, rig.tiltSpeed] = spring(camera.tilt, rig.tiltSpeed, to.tilt, turnRate, dt);
  [camera.turn, rig.turnSpeed] = spring(camera.turn, rig.turnSpeed, to.turn, turnRate * 0.6, dt);
}

/** A critically damped spring, solved exactly so no frame rate can make it ring. Gives where it is and its speed after `dt`. */
function spring(
  at: number,
  speed: number,
  to: number,
  rate: number,
  dt: number,
): [at: number, speed: number] {
  const fade = Math.exp(-rate * dt);
  const off = at - to;
  const change = (speed + rate * off) * dt;
  return [to + (off + change) * fade, (speed - rate * change) * fade];
}

/** However hard you are thrown, the picture goes with you: past the leash the lens is carried along. */
function keepTopInFrame(camera: Camera, world: World, aspect: number): void {
  // Moving the lens changes the depth, so a second pass lands it.
  for (let pass = 0; pass < 2; pass++) {
    const seen = onScreen(camera, aspect, world.top, 20);
    const strayX = seen.x - clamp(seen.x, -LEASH, LEASH);
    const strayY = seen.y - clamp(seen.y, -LEASH, LEASH);
    if (!strayX && !strayY) return;
    const across = strayX * seen.depth * LENS_TANGENT * aspect;
    const down = (-strayY * seen.depth * LENS_TANGENT) / Math.cos(camera.tilt);
    const sin = Math.sin(camera.turn);
    const cos = Math.cos(camera.turn);
    camera.x += across * cos + down * sin;
    camera.y += down * cos - across * sin;
  }
}
