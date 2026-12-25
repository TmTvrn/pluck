// Screen-edge danger glow: tints the edge an imminent threat is coming from, in that attack's own colour.
import { clamp } from '../../math/index.ts';
import type { World } from '../model/index.ts';

export interface DangerState {
  /** 0..1 intensity on each screen edge. */
  left: number;
  right: number;
  top: number;
  bottom: number;
  /** CSS colour of the strongest imminent threat. */
  color: string;
}

const COLORS = {
  blast: '#ff3545',
  comet: '#9b5cff',
  shot: '#ff7b24',
  mote: '#ff52a8',
  rival: '#ff4b3a',
} as const;

/** Pure threat evaluation so both the UI and tests can check imminent edge danger. */
export function computeDanger(world: World): DangerState {
  const result: DangerState = { left: 0, right: 0, top: 0, bottom: 0, color: COLORS.blast };
  if (world.phase !== 'play' || world.top.down >= 0) return result;
  const { top, boss } = world;
  let peak = 0;

  const mark = (fromX: number, fromY: number, strength: number, color: string): void => {
    if (strength <= 0.02) return;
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

  // Locked boss lanes pointing directly across you.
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

  // Incoming enemy shots closing in on you.
  for (const shot of world.shots) {
    if (shot.kind !== 'pellet' && shot.kind !== 'mote' && shot.kind !== 'comet') continue;
    const dx = top.x - shot.x;
    const dy = top.y - shot.y;
    const dist = Math.hypot(dx, dy) || 1;
    const reach = shot.kind === 'comet' ? 300 : 230;
    if (dist > reach) continue;
    const speed = Math.hypot(shot.vx, shot.vy) || 1;
    const toward = (shot.vx * dx + shot.vy * dy) / (speed * dist);
    if (toward < 0.35) continue;
    const color = shot.kind === 'comet' ? COLORS.comet : shot.kind === 'mote' ? COLORS.mote : COLORS.shot;
    mark(shot.x, shot.y, clamp((1 - dist / reach) * toward * 1.15, 0, 1), color);
  }

  // Charging rivals about to collide.
  for (const foe of world.foes) {
    if (foe.mood !== 'charging') continue;
    const dist = Math.hypot(foe.x - top.x, foe.y - top.y);
    if (dist < 260) mark(foe.x, foe.y, clamp(1 - dist / 260, 0, 1), COLORS.rival);
  }

  return result;
}
