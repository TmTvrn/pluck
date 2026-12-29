// What goes on all the time: the hum of your spin, the Still asleep, the chord of the land as its colour comes back, and
// running water. They only ever get louder and softer.
import { TAU, clamp, seededRandom } from '../../math/index.ts';
import type { Paint, World } from '../model/index.ts';
import { BOUNDS, LAND, PLACE, outside, perLand } from '../model/index.ts';

interface Brook {
  x: number;
  y: number;
  fx: number;
  fy: number;
}

/** The ways round a lake on which a brook is tried, the best first. The same as in the picture of the water. */
const BROOK_TRY = [-1.12, -2.2, -0.42, -2.75, -1.62, 0.12, 3.05, -0.05, 2.8, -2.45];

/** Where a brook ends, and a place on the floor that shows whether its hollow is awake. */
const brooks = perLand<readonly Brook[]>(() =>
  // Only a land with a lake has brooks.
  LAND.filter(({ ax, ay, bx, by, r }) => PLACE.lake && ax === bx && ay === by && r > 380).flatMap(
    ({ ax, ay, r }, hollow) => {
      const random = seededRandom(300 + hollow);
      const found: Brook[] = [];
      for (const angle of BROOK_TRY) {
        if (found.length === 3) break;
        const [sway, turn] = [40 + random() * 34, random() * TAU];
        let ok = true;
        let footX = ax;
        let footY = ay;
        for (let i = 0; i < 27; i++) {
          const share = i / 26;
          const out = 415 - 274 * share;
          const aside = Math.sin(share * 5.5 + turn) * sway * Math.min(1, (1 - share) * 2 + 0.25);
          const x = ax + Math.cos(angle) * (r + out) - Math.sin(angle) * aside;
          const y = ay + Math.sin(angle) * (r + out) + Math.cos(angle) * aside;
          if (outside(x, y) <= (i === 26 ? 58 * 1.95 : 27 + 50)) {
            ok = false;
            break;
          }
          if (i === 26) {
            footX = x;
            footY = y;
          }
        }
        if (!ok) continue;
        found.push({
          x: footX,
          y: footY,
          fx: ax + Math.cos(angle) * (r - 70),
          fy: ay + Math.sin(angle) * (r - 70),
        });
      }
      return found;
    },
  ),
);

function awake(paint: Paint, x: number, y: number): number {
  const col = clamp(Math.floor((x - BOUNDS.x0) / paint.cell), 0, paint.columns - 1);
  const row = clamp(Math.floor((y - BOUNDS.y0) / paint.cell), 0, paint.rows - 1);
  return paint.amount[row * paint.columns + col] ?? 0;
}

/** 0 to 1: how near running water is, and how awake. */
function waterNear({ top, paint }: World): number {
  let most = 0;
  for (const spot of brooks()) {
    const far = Math.hypot(top.x - spot.x, top.y - spot.y);
    if (far >= 920) continue;
    const wake = clamp((awake(paint, spot.fx, spot.fy) - 0.08) / 0.65, 0, 1);
    most = Math.max(most, (1 - far / 920) ** 2 * (0.18 + 0.82 * wake));
  }
  return most;
}

/** One sine that slides and swells. */
interface Tone {
  frequency: AudioParam;
  gain: AudioParam;
}

export class Beds {
  private readonly hum: Tone;
  private readonly snore: Tone;
  private readonly chord: GainNode;
  private readonly water: GainNode;

  constructor(context: BaseAudioContext, out: AudioNode, water: AudioBuffer) {
    const quiet = (): GainNode => {
      const gain = context.createGain();
      gain.gain.value = 0;
      return gain;
    };
    const sine = (hz: number, gain: GainNode, to: AudioNode): Tone => {
      const sine = context.createOscillator();
      sine.type = 'sine';
      sine.frequency.value = hz;
      sine.connect(gain).connect(to);
      sine.start();
      return { frequency: sine.frequency, gain: gain.gain };
    };
    this.hum = sine(140, quiet(), out);
    this.snore = sine(78, quiet(), out);
    this.chord = quiet();
    this.chord.connect(out);
    for (const hz of [196, 293.66, 392, 493.88]) {
      const voice = context.createGain();
      voice.gain.value = 0.04;
      sine(hz, voice, this.chord);
    }
    this.water = quiet();
    this.water.connect(out);
    const loop = context.createBufferSource();
    loop.buffer = water;
    loop.loop = true;
    loop.connect(this.water);
    loop.start(context.currentTime);
  }

  update(world: World, now: number): void {
    const { boss, thrown, time, phase, paint } = world;
    const isOver = boss.mood === 'freed' || phase === 'won';
    // A breath of silence right before the big blast hits.
    const isHeld = boss.mood === 'warning' && boss.act === 'blast' && boss.isLocked && boss.since > 1.12;
    const isQuiet = isHeld || thrown >= 0;

    // In step with how the Still breathes in the picture.
    const snore = phase === 'title' ? Math.max(0, Math.sin(time * 1.85)) ** 3 : 0;
    this.snore.frequency.setTargetAtTime(76 + 14 * snore + 4 * Math.sin(time * 34) * snore, now, 0.04);
    this.snore.gain.setTargetAtTime(snore * 0.065, now, 0.06);

    this.updateHum(world, isQuiet || phase !== 'play' || world.top.down >= 0, now);

    // Nothing on blank porcelain, a soft chord as the colour comes back, and wide open at the end.
    const share = clamp((paint.share - 0.1) / 0.85, 0, 1);
    const chord =
      isQuiet || phase === 'title' ? 0 : share * share * 0.22 * (isOver ? 1.45 : 1 + 0.12 * boss.wounds);
    this.chord.gain.setTargetAtTime(chord, now, isHeld ? 0.04 : 0.25);

    const water = isQuiet || phase === 'title' ? 0 : waterNear(world);
    this.water.gain.setTargetAtTime(water * 0.2, now, 0.12);
  }

  /** Whirling up to a ram whines higher; once loaded it trembles. */
  private updateHum({ top, time }: World, isQuiet: boolean, now: number): void {
    const speed = Math.hypot(top.vx, top.vy);
    const isGrooved = top.groove >= 0;
    const share = isGrooved ? clamp(speed / 800, 0, 1) : 0;
    const wound = clamp(top.charge, 0, 1);
    const trembles = top.charge > 1 ? 34 * Math.sin(time * 38) : 0;
    const hz = 120 + top.spin * 110 + 190 * wound * wound + trembles;
    const level = isGrooved ? 0.075 + share * 0.08 + 0.03 * wound : clamp(speed / 1200, 0, 0.04);
    this.hum.frequency.setTargetAtTime(hz + (isGrooved ? 120 + share * 210 : speed * 0.08), now, 0.05);
    this.hum.gain.setTargetAtTime(isQuiet ? 0 : level, now, 0.05);
  }
}
