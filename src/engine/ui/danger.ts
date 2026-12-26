// Screen-edge danger rim: thin edge tint only for threats coming from off screen, in each attack's own colour.
import { clamp } from '../../math/index.ts';
import type { World } from '../model/index.ts';

export interface DangerState {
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

/** Approximate visible ground half-extents around the player: threats inside this are already on screen. */
const ON_SCREEN_X = 680;
const ON_SCREEN_Y = 560;

const isOffScreen = (fromX: number, fromY: number, topX: number, topY: number): boolean =>
  Math.abs(fromX - topX) > ON_SCREEN_X || Math.abs(fromY - topY) > ON_SCREEN_Y;

/** Pure threat evaluation so both the UI and tests can check imminent off-screen edge danger. */
export function computeDanger(world: World): DangerState {
  const result: DangerState = { left: 0, right: 0, top: 0, bottom: 0, color: COLORS.blast };
  if (world.phase !== 'play' || world.top.down >= 0) return result;
  const { top, boss } = world;
  let peak = 0;

  const mark = (fromX: number, fromY: number, strength: number, color: string): void => {
    if (strength <= 0.02 || !isOffScreen(fromX, fromY, top.x, top.y)) return;
    const dx = fromX - top.x;
    const dy = fromY - top.y;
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

  // Locked boss lanes pointing across you when the Still itself is off screen.
  if (boss.mood === 'warning' && boss.isLocked && boss.lanes.length) {
    const color = boss.act === 'blast' ? COLORS.blast : boss.act === 'comet' ? COLORS.comet : COLORS.shot;
    const half = boss.act === 'blast' ? 92 : boss.act === 'comet' ? 54 : 36;
    for (const lane of boss.lanes) {
      const [cos, sin] = [Math.cos(lane), Math.sin(lane)];
      const along = (top.x - boss.x) * cos + (top.y - boss.y) * sin;
      const across = Math.abs((top.y - boss.y) * cos - (top.x - boss.x) * sin);
      if (along > 0 && across < half) mark(boss.x, boss.y, 1 - (across / half) * 0.4, color);
    }
  } else if (boss.mood === 'blasting') {
    const [cos, sin] = [Math.cos(boss.gaze), Math.sin(boss.gaze)];
    const along = (top.x - boss.x) * cos + (top.y - boss.y) * sin;
    const across = Math.abs((top.y - boss.y) * cos - (top.x - boss.x) * sin);
    if (along > 0 && across < 110) mark(boss.x, boss.y, 1, COLORS.blast);
  }

  // Incoming off-screen enemy shots heading straight toward you.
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

  // Charging rivals coming in from off screen.
  for (const foe of world.foes) {
    if (foe.mood !== 'charging') continue;
    const dist = Math.hypot(foe.x - top.x, foe.y - top.y);
    if (dist < 1050) mark(foe.x, foe.y, clamp(1 - (dist - 500) / 550, 0, 1), COLORS.rival);
  }

  return result;
}
