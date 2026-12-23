// Where we look from: a chair pulled up to a glorious table.
import type { Vec } from '../math/index.ts';
import { clamp } from '../math/index.ts';
import type { Camera, GameEvent, Hold, World } from '../model/index.ts';
import { landById, openingLands, outerRailOf, FREEING_TIME, RISE_TIME } from '../sim/world/index.ts';

/** Half the lens's height, as stage.ts builds it (30 degrees). */
export const LENS_TANGENT = Math.tan((15 * Math.PI) / 180);
const soft = (t: number): number => {
  t = clamp(t, 0, 1);
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Where a point falls on screen: -1..1 both ways, y up. `depth` is its distance along the lens. */
export function onScreen(
  c: Pick<Camera, 'x' | 'y' | 'distance' | 'tilt' | 'turn'>,
  aspect: number,
  p: Vec,
  h = 0,
): { x: number; y: number; depth: number } {
  const s = Math.sin(c.turn);
  const k = Math.cos(c.turn);
  const st = Math.sin(c.tilt);
  const ct = Math.cos(c.tilt);
  const x = p.x - c.x;
  const y = p.y - c.y;
  const depth = c.distance - x * s * st - h * ct - y * k * st;
  return {
    x: (x * k - y * s) / (depth * LENS_TANGENT * aspect),
    y: (-x * s * ct + h * st - y * k * ct) / (depth * LENS_TANGENT),
    depth,
  };
}
/** The share of the frame the top may stray from the middle. */
const LEASH = 0.78;
interface Shot {
  x: number;
  y: number;
  distance: number;
  tilt: number;
  turn: number;
  /** Spring rates: place, and everything else. */ k: number;
  kz: number;
}
/** How far back to sit so every point, given as [x, y, room round it], stays inside the frame. */
function fit(
  shot: Shot,
  aspect: number,
  points: readonly (readonly [number, number, number])[],
  mx = 0.9,
  my = 0.84,
): number {
  const sn = Math.sin(shot.turn);
  const k = Math.cos(shot.turn);
  const st = Math.sin(shot.tilt);
  const ct = Math.cos(shot.tilt);
  let d = 0;
  for (const [px, py, r] of points) {
    const x = px - shot.x;
    const y = py - shot.y;
    const near = (x * sn + y * k) * st;
    const wide = Math.abs(x * k - y * sn) + r;
    const tall = (Math.abs(x * sn + y * k) + r) * ct;
    d = Math.max(d, wide / (LENS_TANGENT * aspect * mx) + near, tall / (LENS_TANGENT * my) + near);
  }
  return d;
}
interface Rig {
  vd: number;
  vt: number;
  vr: number;
  /** Seconds of relish left after a flipper launch. */ launch: number;
  tilt: number;
  from?: Hold;
}
const rigs = new WeakMap<Camera, Rig>();
const rigOf = (camera: Camera): Rig => {
  let r = rigs.get(camera);
  if (!r) rigs.set(camera, (r = { vd: 0, vt: 0, vr: 0, launch: 0, tilt: 0 }));
  return r;
};

/** Low and close, the Hold on one side and room for the name on the other. */
function titleShot(world: World, aspect: number, calm: boolean): Shot {
  const t = calm ? 0 : world.phaseTime;
  let h: Vec = world.top;
  let near = 900;
  for (const hold of world.holds) {
    const d = Math.hypot(hold.x - world.top.x, hold.y - world.top.y);
    if (d < near) {
      near = d;
      h = hold;
    }
  }
  const tall = aspect < 0.8;
  const shot: Shot = {
    x: h.x,
    y: h.y,
    distance: tall ? 2350 : 1430,
    tilt: tall ? 0.95 : 1.06,
    turn: Math.sin(t * 0.07) * 0.22 + 0.12,
    k: 0.9,
    kz: 0.9,
  };
  if (tall) shot.y -= 330;
  else {
    shot.x -= shot.distance * LENS_TANGENT * aspect * 0.46;
    shot.y -= 40;
  }
  return shot;
}
function playShot(world: World, r: Rig, aspect: number, calm: boolean): Shot {
  const top = world.top;
  const speed = Math.hypot(top.vx, top.vy);
  const tall = aspect < 0.8;
  const wide = tall ? mix(1.45, 1, clamp((aspect - 0.45) / 0.35, 0, 1)) : 1;
  const fast = soft((speed - 180) / 620);
  const relish = calm ? 0 : soft(r.launch / 0.7);
  // Travelling: look where you are going, sit back as you quicken, lean down when all is quiet.
  const lead = (calm ? 0.22 : 0.36 + relish * 0.16) * Math.min(1, 620 / (speed || 1));
  const up = -top.vy / 700; // up the table there is more to see, so tip the lens toward it
  const out: Shot = {
    x: top.x + top.vx * lead,
    y: top.y + top.vy * lead - 40,
    distance: (1080 + (calm ? 160 : 430) * fast + 260 * relish) * wide,
    tilt: (tall ? 0.62 : 0.86) + (calm ? 0 : clamp(up, -1, 1) * 0.1 * fast + relish * 0.05) - 0.06 * fast,
    turn: calm ? 0 : clamp(top.vx / 700, -1, 1) * -0.05,
    k: 4.6,
    kz: 2.2,
  };
  if (top.mode === 'rail') {
    const rail = world.rails.find((otherRail) => otherRail.id === top.railId);
    if (rail && !rail.holdId) {
      out.x += (rail.x - top.x) * 0.5;
      out.y += (rail.y - top.y) * 0.5;
    }
  }
  // A Hold draws the frame to itself as you come near, whether or not it is awake.
  let most = 0;
  let hold: Hold | undefined;
  for (const otherHold of world.holds) {
    const reach = outerRailOf(otherHold) + (otherHold.awake ? 760 : 470);
    const k =
      soft((reach - Math.hypot(otherHold.x - top.x, otherHold.y - top.y)) / 380) *
      (otherHold.freedAt === undefined ? 1 : 0.55);
    if (k > most) {
      most = k;
      hold = otherHold;
    }
  }
  if (hold && most > 0) {
    const rail = outerRailOf(hold);
    const dx = top.x - hold.x;
    const dy = top.y - hold.y;
    const lean = calm ? 0 : 0.08;
    const shot: Shot = {
      x: hold.x + dx * (tall ? 0.42 : 0.3) + top.vx * lean,
      y: hold.y + dy * (tall ? 0.42 : 0.3) + top.vy * lean,
      distance: 0,
      tilt: tall ? 0.5 : hold.awake ? 0.72 : 0.86,
      turn: calm ? 0 : clamp(dx / rail, -1, 1) * 0.09,
      k: 0,
      kz: 0,
    };
    shot.distance = clamp(
      fit(
        shot,
        aspect,
        tall
          ? [
              [hold.x, hold.y, 175],
              [top.x, top.y, 120],
            ]
          : [
              [hold.x, hold.y, rail * 0.94],
              [top.x, top.y, 105],
            ],
        0.9,
        0.8,
      ),
      tall ? 1500 : 1180,
      tall ? 3400 : 2300,
    );
    shot.y += shot.distance * LENS_TANGENT * (tall ? -0.16 : 0.13); // what you hold and how you spin is read along one edge, so the table sits a little toward the other
    for (const key of ['x', 'y', 'distance', 'tilt', 'turn'] as const)
      out[key] = mix(out[key], shot[key], most);
    out.k = mix(out.k, 3.6, most);
  }
  return out;
}
function freeingShot(world: World, r: Rig, aspect: number, calm: boolean): Shot {
  const hold = r.from ?? world.holds[0]!;
  const t = world.phaseTime;
  const tall = aspect < 0.8 ? 1.5 : 1;
  const base: Shot = {
    x: mix(hold.x, world.top.x, 0.15),
    y: mix(hold.y, world.top.y, 0.15),
    distance: 1120 * tall,
    tilt: 0.86,
    turn: 0,
    k: 2.6,
    kz: 2,
  };
  if (calm) return { ...base, distance: 1900 * tall, tilt: 0.7, k: 1.4, kz: 1.2 };
  if (t < RISE_TIME - 0.35) return base; // first, simply watch it let go
  if (t > FREEING_TIME - 0.7) return { ...playShot(world, r, aspect, calm), k: 3, kz: 2.4 };
  const next = openingLands(world);
  if (!next.length)
    return {
      ...base,
      x: hold.x,
      y: hold.y - 160,
      distance: 2700 * tall,
      tilt: 1.02,
      turn: 0.16,
      k: 1.8,
      kz: 1.9,
    };
  let x = 0;
  let y = 0;
  for (const land of next) {
    x += land.x / next.length;
    y += land.y / next.length;
  }
  const shot: Shot = {
    ...base,
    x: mix(hold.x, x, next.length > 1 ? 0.12 : 0.42),
    y: mix(hold.y, y, next.length > 1 ? 0.12 : 0.42),
    tilt: next.length > 1 ? 0.8 : 0.98,
    turn: 0.1,
    k: 2.2,
    kz: 2.2,
  };
  shot.distance = clamp(
    fit(
      shot,
      aspect,
      next.map((land) => {
        const dx = hold.x - land.x;
        const dy = hold.y - land.y;
        const d = Math.hypot(dx, dy);
        return [land.x + (dx / d) * land.r, land.y + (dy / d) * land.r, 160] as const;
      }),
      0.92,
      0.92,
    ),
    3000,
    5600,
  );
  return shot;
}
/** Up and up, until all of it is in the frame and all of it is moving. */
function endingShot(world: World, aspect: number, calm: boolean): Shot {
  const t = soft(world.phaseTime / 15);
  const tall = aspect < 0.8;
  const drift = calm ? 0 : Math.sin(world.phaseTime * 0.09) * 0.16 * t;
  const still = landById(world, 'plaster');
  const far = tall ? 7600 : 5900;
  return {
    x: mix(still.x, 0, t),
    y: mix(still.y + 60, tall ? -500 : -780, t),
    distance: Math.exp(mix(Math.log(2500), Math.log(far), t)),
    tilt: mix(1.02, tall ? 0.6 : 0.86, t),
    turn: drift,
    k: 1.4,
    kz: 1.1,
  };
}
function shot(world: World, r: Rig, aspect: number, calm: boolean): Shot {
  if (world.phase === 'title') return titleShot(world, aspect, calm);
  if (world.phase === 'freeing') return freeingShot(world, r, aspect, calm);
  if (world.phase === 'ending') return endingShot(world, aspect, calm);
  const p = playShot(world, r, aspect, calm);
  if (world.phase === 'down' && !calm) {
    p.x = mix(p.x, world.top.x, 0.75);
    p.y = mix(p.y, world.top.y, 0.75);
    p.distance *= 0.82;
    p.tilt += 0.08;
    p.k = 2.4;
  }
  return p;
}
export function makeCamera(world: World): Camera {
  const g = globalThis as { innerWidth?: number; innerHeight?: number };
  const s = shot(
    world,
    { vd: 0, vt: 0, vr: 0, launch: 0, tilt: 0 },
    (g.innerWidth ?? 1440) / (g.innerHeight ?? 900),
    false,
  );
  return { x: s.x, y: s.y, distance: s.distance, tilt: s.tilt, turn: s.turn, vx: 0, vy: 0 };
}

// Critically damped springs, solved exactly so no frame rate can make them ring.
let sv = 0;
const spring = (at: number, v: number, to: number, k: number, dt: number): number => {
  const e = Math.exp(-k * dt);
  const d = at - to;
  const j = (v + k * d) * dt;
  sv = (v - k * j) * e;
  return to + (d + j) * e;
};
export function updateCamera(
  camera: Camera,
  world: World,
  events: readonly GameEvent[],
  dt: number,
  aspect: number,
  calm: boolean,
): void {
  const r = rigOf(camera);
  r.launch = Math.max(0, r.launch - dt);
  for (const event of events) {
    if (event.type === 'part' && event.kind === 'flipper' && event.speed > 520 && world.top.mode === 'free')
      r.launch = 1.1;
    else if (event.type === 'freed') {
      const hold = world.holds.find((otherHold) => otherHold.id === event.holdId);
      if (hold) r.from = hold;
    } else if (event.type === 'latch') r.launch = Math.min(r.launch, 0.2);
    else if (event.type === 'reset') {
      const shot = playShot(world, r, aspect, calm);
      if (Math.hypot(shot.x - camera.x, shot.y - camera.y) > 500) {
        Object.assign(camera, {
          x: shot.x,
          y: shot.y,
          distance: shot.distance * (calm ? 1 : 0.9),
          tilt: shot.tilt,
          turn: shot.turn,
          vx: 0,
          vy: 0,
        });
        r.vd = r.vt = r.vr = 0;
      }
    } // cut while the light is down
  }
  if (dt <= 0) return;
  const t = shot(world, r, aspect, calm);
  camera.x = spring(camera.x, camera.vx, t.x, t.k, dt);
  camera.vx = sv;
  camera.y = spring(camera.y, camera.vy, t.y, t.k, dt);
  camera.vy = sv;
  camera.distance = Math.exp(spring(Math.log(camera.distance), r.vd, Math.log(t.distance), t.kz, dt));
  r.vd = sv;
  camera.tilt = spring(camera.tilt, r.vt, t.tilt, t.kz, dt);
  r.vt = sv;
  camera.turn = spring(camera.turn, r.vr, t.turn, t.kz * 0.6, dt);
  r.vr = sv;
  // However hard you are thrown, the picture goes with you: past this much of the frame the lens is carried along.
  if (world.phase === 'play' || world.phase === 'down')
    for (let n = 0; n < 2; n++) {
      const p = onScreen(camera, aspect, world.top, 20);
      const ox = p.x - clamp(p.x, -LEASH, LEASH);
      const oy = p.y - clamp(p.y, -LEASH, LEASH);
      if (!ox && !oy) break;
      const dx = ox * p.depth * LENS_TANGENT * aspect;
      const dy = (-oy * p.depth * LENS_TANGENT) / Math.cos(camera.tilt);
      const s = Math.sin(camera.turn);
      const k = Math.cos(camera.turn);
      camera.x += dx * k + dy * s;
      camera.y += dy * k - dx * s;
    }
}
