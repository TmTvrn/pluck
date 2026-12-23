// OWNER: Guide. Where we look from: a chair pulled up to a glorious table.
import { clamp } from './types.ts';
import type { Camera, GameEvent, Hold, Vec, World } from './types.ts';
import { landById, opening, outerOf, FREEING, RISE } from './sim/world.ts';

/** Half the lens's height, as stage.ts builds it (30 degrees). */
export const LENS = Math.tan((15 * Math.PI) / 180);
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
    x: (x * k - y * s) / (depth * LENS * aspect),
    y: (-x * s * ct + h * st - y * k * ct) / (depth * LENS),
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
  s: Shot,
  aspect: number,
  points: readonly (readonly [number, number, number])[],
  mx = 0.9,
  my = 0.84,
): number {
  const sn = Math.sin(s.turn);
  const k = Math.cos(s.turn);
  const st = Math.sin(s.tilt);
  const ct = Math.cos(s.tilt);
  let d = 0;
  for (const [px, py, r] of points) {
    const x = px - s.x;
    const y = py - s.y;
    const near = (x * sn + y * k) * st;
    const wide = Math.abs(x * k - y * sn) + r;
    const tall = (Math.abs(x * sn + y * k) + r) * ct;
    d = Math.max(d, wide / (LENS * aspect * mx) + near, tall / (LENS * my) + near);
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
const rigOf = (c: Camera): Rig => {
  let r = rigs.get(c);
  if (!r) rigs.set(c, (r = { vd: 0, vt: 0, vr: 0, launch: 0, tilt: 0 }));
  return r;
};

/** Low and close, the Hold on one side and room for the name on the other. */
function titleShot(w: World, aspect: number, calm: boolean): Shot {
  const t = calm ? 0 : w.phaseTime;
  let h: Vec = w.top;
  let near = 900;
  for (const q of w.holds) {
    const d = Math.hypot(q.x - w.top.x, q.y - w.top.y);
    if (d < near) {
      near = d;
      h = q;
    }
  }
  const tall = aspect < 0.8;
  const s: Shot = {
    x: h.x,
    y: h.y,
    distance: tall ? 2350 : 1430,
    tilt: tall ? 0.95 : 1.06,
    turn: Math.sin(t * 0.07) * 0.22 + 0.12,
    k: 0.9,
    kz: 0.9,
  };
  if (tall) s.y -= 330;
  else {
    s.x -= s.distance * LENS * aspect * 0.46;
    s.y -= 40;
  }
  return s;
}
function playShot(w: World, r: Rig, aspect: number, calm: boolean): Shot {
  const s = w.top;
  const speed = Math.hypot(s.vx, s.vy);
  const tall = aspect < 0.8;
  const wide = tall ? mix(1.45, 1, clamp((aspect - 0.45) / 0.35, 0, 1)) : 1;
  const fast = soft((speed - 180) / 620);
  const relish = calm ? 0 : soft(r.launch / 0.7);
  // Travelling: look where you are going, sit back as you quicken, lean down when all is quiet.
  const lead = (calm ? 0.22 : 0.36 + relish * 0.16) * Math.min(1, 620 / (speed || 1));
  const up = -s.vy / 700; // up the table there is more to see, so tip the lens toward it
  const out: Shot = {
    x: s.x + s.vx * lead,
    y: s.y + s.vy * lead - 40,
    distance: (1080 + (calm ? 160 : 430) * fast + 260 * relish) * wide,
    tilt: (tall ? 0.62 : 0.86) + (calm ? 0 : clamp(up, -1, 1) * 0.1 * fast + relish * 0.05) - 0.06 * fast,
    turn: calm ? 0 : clamp(s.vx / 700, -1, 1) * -0.05,
    k: 4.6,
    kz: 2.2,
  };
  if (s.mode === 'rail') {
    const g = w.rails.find((q) => q.id === s.railId);
    if (g && !g.holdId) {
      out.x += (g.x - s.x) * 0.5;
      out.y += (g.y - s.y) * 0.5;
    }
  }
  // A Hold draws the frame to itself as you come near, whether or not it is awake.
  let most = 0;
  let h: Hold | undefined;
  for (const q of w.holds) {
    const reach = outerOf(q) + (q.awake ? 760 : 470);
    const k = soft((reach - Math.hypot(q.x - s.x, q.y - s.y)) / 380) * (q.freedAt === undefined ? 1 : 0.55);
    if (k > most) {
      most = k;
      h = q;
    }
  }
  if (h && most > 0) {
    const rail = outerOf(h);
    const dx = s.x - h.x;
    const dy = s.y - h.y;
    const lean = calm ? 0 : 0.08;
    const f: Shot = {
      x: h.x + dx * (tall ? 0.42 : 0.3) + s.vx * lean,
      y: h.y + dy * (tall ? 0.42 : 0.3) + s.vy * lean,
      distance: 0,
      tilt: tall ? 0.5 : h.awake ? 0.72 : 0.86,
      turn: calm ? 0 : clamp(dx / rail, -1, 1) * 0.09,
      k: 0,
      kz: 0,
    };
    f.distance = clamp(
      fit(
        f,
        aspect,
        tall
          ? [
              [h.x, h.y, 175],
              [s.x, s.y, 120],
            ]
          : [
              [h.x, h.y, rail * 0.94],
              [s.x, s.y, 105],
            ],
        0.9,
        0.8,
      ),
      tall ? 1500 : 1180,
      tall ? 3400 : 2300,
    );
    f.y += f.distance * LENS * (tall ? -0.16 : 0.13); // what you hold and how you spin is read along one edge, so the table sits a little toward the other
    for (const key of ['x', 'y', 'distance', 'tilt', 'turn'] as const) out[key] = mix(out[key], f[key], most);
    out.k = mix(out.k, 3.6, most);
  }
  return out;
}
function freeingShot(w: World, r: Rig, aspect: number, calm: boolean): Shot {
  const h = r.from ?? w.holds[0]!;
  const t = w.phaseTime;
  const tall = aspect < 0.8 ? 1.5 : 1;
  const base: Shot = {
    x: mix(h.x, w.top.x, 0.15),
    y: mix(h.y, w.top.y, 0.15),
    distance: 1120 * tall,
    tilt: 0.86,
    turn: 0,
    k: 2.6,
    kz: 2,
  };
  if (calm) return { ...base, distance: 1900 * tall, tilt: 0.7, k: 1.4, kz: 1.2 };
  if (t < RISE - 0.35) return base; // first, simply watch it let go
  if (t > FREEING - 0.7) return { ...playShot(w, r, aspect, calm), k: 3, kz: 2.4 };
  const next = opening(w);
  if (!next.length)
    return { ...base, x: h.x, y: h.y - 160, distance: 2700 * tall, tilt: 1.02, turn: 0.16, k: 1.8, kz: 1.9 };
  let x = 0;
  let y = 0;
  for (const l of next) {
    x += l.x / next.length;
    y += l.y / next.length;
  }
  const s: Shot = {
    ...base,
    x: mix(h.x, x, next.length > 1 ? 0.12 : 0.42),
    y: mix(h.y, y, next.length > 1 ? 0.12 : 0.42),
    tilt: next.length > 1 ? 0.8 : 0.98,
    turn: 0.1,
    k: 2.2,
    kz: 2.2,
  };
  s.distance = clamp(
    fit(
      s,
      aspect,
      next.map((l) => {
        const dx = h.x - l.x;
        const dy = h.y - l.y;
        const d = Math.hypot(dx, dy);
        return [l.x + (dx / d) * l.r, l.y + (dy / d) * l.r, 160] as const;
      }),
      0.92,
      0.92,
    ),
    3000,
    5600,
  );
  return s;
}
/** Up and up, until all of it is in the frame and all of it is moving. */
function endingShot(w: World, aspect: number, calm: boolean): Shot {
  const t = soft(w.phaseTime / 15);
  const tall = aspect < 0.8;
  const drift = calm ? 0 : Math.sin(w.phaseTime * 0.09) * 0.16 * t;
  const still = landById(w, 'plaster');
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
function shot(w: World, r: Rig, aspect: number, calm: boolean): Shot {
  if (w.phase === 'title') return titleShot(w, aspect, calm);
  if (w.phase === 'freeing') return freeingShot(w, r, aspect, calm);
  if (w.phase === 'ending') return endingShot(w, aspect, calm);
  const p = playShot(w, r, aspect, calm);
  if (w.phase === 'down' && !calm) {
    p.x = mix(p.x, w.top.x, 0.75);
    p.y = mix(p.y, w.top.y, 0.75);
    p.distance *= 0.82;
    p.tilt += 0.08;
    p.k = 2.4;
  }
  return p;
}
export function makeCamera(w: World): Camera {
  const g = globalThis as { innerWidth?: number; innerHeight?: number };
  const s = shot(
    w,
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
  c: Camera,
  w: World,
  events: readonly GameEvent[],
  dt: number,
  aspect: number,
  calm: boolean,
): void {
  const r = rigOf(c);
  r.launch = Math.max(0, r.launch - dt);
  for (const e of events) {
    if (e.type === 'part' && e.kind === 'flipper' && e.speed > 520 && w.top.mode === 'free') r.launch = 1.1;
    else if (e.type === 'freed') {
      const h = w.holds.find((q) => q.id === e.holdId);
      if (h) r.from = h;
    } else if (e.type === 'latch') r.launch = Math.min(r.launch, 0.2);
    else if (e.type === 'reset') {
      const t = playShot(w, r, aspect, calm);
      if (Math.hypot(t.x - c.x, t.y - c.y) > 500) {
        Object.assign(c, {
          x: t.x,
          y: t.y,
          distance: t.distance * (calm ? 1 : 0.9),
          tilt: t.tilt,
          turn: t.turn,
          vx: 0,
          vy: 0,
        });
        r.vd = r.vt = r.vr = 0;
      }
    } // cut while the light is down
  }
  if (dt <= 0) return;
  const t = shot(w, r, aspect, calm);
  c.x = spring(c.x, c.vx, t.x, t.k, dt);
  c.vx = sv;
  c.y = spring(c.y, c.vy, t.y, t.k, dt);
  c.vy = sv;
  c.distance = Math.exp(spring(Math.log(c.distance), r.vd, Math.log(t.distance), t.kz, dt));
  r.vd = sv;
  c.tilt = spring(c.tilt, r.vt, t.tilt, t.kz, dt);
  r.vt = sv;
  c.turn = spring(c.turn, r.vr, t.turn, t.kz * 0.6, dt);
  r.vr = sv;
  // However hard you are thrown, the picture goes with you: past this much of the frame the lens is carried along.
  if (w.phase === 'play' || w.phase === 'down')
    for (let n = 0; n < 2; n++) {
      const p = onScreen(c, aspect, w.top, 20);
      const ox = p.x - clamp(p.x, -LEASH, LEASH);
      const oy = p.y - clamp(p.y, -LEASH, LEASH);
      if (!ox && !oy) break;
      const dx = ox * p.depth * LENS * aspect;
      const dy = (-oy * p.depth * LENS) / Math.cos(c.tilt);
      const s = Math.sin(c.turn);
      const k = Math.cos(c.turn);
      c.x += dx * k + dy * s;
      c.y += dy * k - dx * s;
    }
}
