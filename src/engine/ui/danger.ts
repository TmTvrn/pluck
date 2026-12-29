// A thin glow at the edge of the screen where something dangerous comes from outside it, in the colour of that attack.
import { clamp } from '../../math/index.ts';
import type { BossAct, World } from '../model/index.ts';

interface DangerState {
  /** 0..1 intensity on each screen edge. */
  left: number;
  right: number;
  top: number;
  bottom: number;
  /** CSS colour of the strongest imminent off-screen threat. */
  color: string;
}

const COLORS = {
  blast: '#ff3545',
  comet: '#9b5cff',
  shot: '#ff7b24',
  mote: '#ff52a8',
  rival: '#ff4b3a',
} as const;

/** Its lanes: their colour, and half of how wide they are. */
const LANES: Partial<Record<BossAct, readonly [string, number]>> = {
  blast: [COLORS.blast, 92],
  comet: [COLORS.comet, 54],
};

/** About how far you see from where you are: whatever is inside this is in the picture already. */
const ON_SCREEN_X = 680;
const ON_SCREEN_Y = 560;

export function computeDanger(world: World): DangerState {
  const result: DangerState = { left: 0, right: 0, top: 0, bottom: 0, color: COLORS.blast };
  if (world.phase !== 'play' || world.top.down >= 0) return result;
  const { top, boss } = world;
  let peak = 0;

  const mark = (fromX: number, fromY: number, strength: number, color: string): void => {
    const [dx, dy] = [fromX - top.x, fromY - top.y];
    if (strength <= 0.02 || (Math.abs(dx) <= ON_SCREEN_X && Math.abs(dy) <= ON_SCREEN_Y)) return;
    const dist = Math.hypot(dx, dy) || 1;
    const nx = dx / dist;
    const ny = dy / dist;
    if (nx < 0) result.left = Math.max(result.left, -nx * strength);
    if (nx > 0) result.right = Math.max(result.right, nx * strength);
    if (ny < 0) result.top = Math.max(result.top, -ny * strength);
    if (ny > 0) result.bottom = Math.max(result.bottom, ny * strength);
    if (strength > peak) {
      peak = strength;
      result.color = color;
    }
  };

  /** A lane across you, out of its mouth. */
  const lane = (angle: number, half: number, color: string, eases: number): void => {
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const [dx, dy] = [top.x - boss.x, top.y - boss.y];
    const across = Math.abs(dy * cos - dx * sin);
    if (dx * cos + dy * sin > 0 && across < half) mark(boss.x, boss.y, 1 - (across / half) * eases, color);
  };
  if (boss.mood === 'warning' && boss.isLocked) {
    const [color, half] = LANES[boss.act] ?? [COLORS.shot, 36];
    for (const angle of boss.lanes) lane(angle, half, color, 0.4);
  } else if (boss.mood === 'blasting') lane(boss.gaze, 110, COLORS.blast, 0);

  // Shots that come straight at you.
  for (const shot of world.shots) {
    if (shot.kind !== 'pellet' && shot.kind !== 'mote' && shot.kind !== 'comet') continue;
    const dx = top.x - shot.x;
    const dy = top.y - shot.y;
    const dist = Math.hypot(dx, dy) || 1;
    const reach = shot.kind === 'comet' ? 1200 : 1050;
    if (dist > reach) continue;
    const speed = Math.hypot(shot.vx, shot.vy) || 1;
    const toward = (shot.vx * dx + shot.vy * dy) / (speed * dist);
    if (toward < 0.5) continue;
    const color = shot.kind === 'comet' ? COLORS.comet : shot.kind === 'mote' ? COLORS.mote : COLORS.shot;
    mark(shot.x, shot.y, clamp((1 - (dist - 500) / (reach - 500)) * toward, 0, 1), color);
  }

  // Thieves on their way to you.
  for (const foe of world.foes) {
    if (foe.mood !== 'charging') continue;
    const dist = Math.hypot(foe.x - top.x, foe.y - top.y);
    if (dist < 1050) mark(foe.x, foe.y, clamp(1 - (dist - 500) / 550, 0, 1), COLORS.rival);
  }

  return result;
}

/** In the order of the four strips in the page. */
const EDGES = ['left', 'right', 'top', 'bottom'] as const;

export class DangerRim {
  private readonly box: HTMLElement;
  private readonly sides: HTMLElement[];
  private last = '';

  constructor(root: HTMLElement) {
    root.insertAdjacentHTML(
      'beforeend',
      '<div class="danger" aria-hidden="true"><i></i><i></i><i></i><i></i></div>',
    );
    this.box = root.querySelector<HTMLElement>('.danger')!;
    this.sides = [...this.box.querySelectorAll('i')];
  }

  update(world: World): void {
    const danger = computeDanger(world);
    const strengths = EDGES.map((edge) => danger[edge].toFixed(3));
    const now = `${danger.color} ${strengths.join(' ')}`;
    if (now === this.last) return;
    this.last = now;
    this.box.classList.toggle(
      'on',
      EDGES.some((edge) => danger[edge] > 0.05),
    );
    this.box.style.setProperty('--danger-color', danger.color);
    EDGES.forEach((_, i) => (this.sides[i]!.style.opacity = strengths[i]!));
  }
}
