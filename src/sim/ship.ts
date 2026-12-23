// OWNER: Pilot. Stub: swings and flies, no feel yet.
import { angleOf, at, clamp } from '../types.ts';
import type { Groove, Intent, Ship, World } from '../types.ts';
export function makeShip(g: Groove, angle: number): Ship { const p = at(g, angle, g.r); return { ...p, vx: 0, vy: 0, face: angle, mode: 'groove', groove: g.id, angle, spin: 0, lights: 4, maxLights: 4, hurt: 0, boost: 0, boostWait: 0, net: false, netFor: 0, breath: 1, held: [], recoil: 0 }; }
export function updateShip(w: World, dt: number, i: Intent): void {
  const s = w.ship; const g = w.grooves.find((q) => q.id === s.groove);
  if (s.mode === 'groove' && g) { const tx = Math.cos(s.angle); const ty = Math.sin(s.angle); s.spin += ((i.x * tx + i.y * ty) * 380 / g.r - s.spin) * Math.min(1, dt * 8); s.angle += s.spin * dt; Object.assign(s, at(g, s.angle, g.r)); s.vx = tx * s.spin * g.r; s.vy = ty * s.spin * g.r; s.face = s.angle + Math.PI; }
  else { s.vx += i.x * 500 * dt; s.vy += i.y * 500 * dt; const v = Math.hypot(s.vx, s.vy); const k = clamp(v, 0, 460) / (v || 1); s.vx *= k; s.vy *= k; s.x += s.vx * dt; s.y += s.vy * dt; if (v > 20) s.face = angleOf(s.vx, s.vy); }
  s.net = i.net; s.hurt = Math.max(0, s.hurt - dt);
}
/** Anything that hurts the ship calls this. Returns false if it was blocked or shrugged off. */
export function hurtShip(w: World, _source: string): boolean { const s = w.ship; if (s.hurt > 0) return false; s.lights--; s.hurt = 1.4; w.events.push({ type: 'hit', x: s.x, y: s.y, lights: s.lights }); return true; }
