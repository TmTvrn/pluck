// OWNER: Mechanic. The player's body: rails, freedom, bouncing, spin. Stub.
import { angleOf, at, clamp } from '../types.ts';
import type { Groove, Intent, Top, World } from '../types.ts';
export function makeTop(g: Groove, angle: number): Top { return { ...at(g, angle, g.r), vx: 0, vy: 0, face: angle, mode: 'groove', groove: g.id, angle, orbit: 0, spin: 0.6, turned: 0, wobble: 0, hurt: 0, surge: 0, surgeWait: 0, net: false, netFor: 0, breath: 1, held: [], recoil: 0 }; }
export function updateTop(w: World, dt: number, i: Intent): void {
  const s = w.top; const g = w.grooves.find((q) => q.id === s.groove); s.turned += dt * (2 + s.spin * 6); s.hurt = Math.max(0, s.hurt - dt); s.net = i.net;
  if (s.mode === 'groove' && g) { const tx = Math.cos(s.angle); const ty = Math.sin(s.angle); s.orbit += ((i.x * tx + i.y * ty) * 400 / g.r - s.orbit) * Math.min(1, dt * 8); s.angle += s.orbit * dt; Object.assign(s, at(g, s.angle, g.r)); s.vx = tx * s.orbit * g.r; s.vy = ty * s.orbit * g.r; s.face = s.angle + Math.PI; if (i.surge) { s.mode = 'free'; s.vx += Math.sin(s.angle) * 300; s.vy -= Math.cos(s.angle) * 300; } }
  else { s.vx += i.x * 600 * dt; s.vy += i.y * 600 * dt; const v = Math.hypot(s.vx, s.vy); const k = clamp(v, 0, 470) / (v || 1); s.vx *= k; s.vy *= k; s.x += s.vx * dt; s.y += s.vy * dt; if (v > 20) s.face = angleOf(s.vx, s.vy); }
}
/** The one way to be harmed. Returns false if it was shrugged off. */
export function strikeTop(w: World, amount: number, from: string, kx = 0, ky = 0): boolean { const s = w.top; if (s.hurt > 0) return false; s.spin = Math.max(0, s.spin - amount); s.hurt = 1.2; s.vx += kx; s.vy += ky; w.events.push({ type: 'hit', x: s.x, y: s.y, spin: s.spin, from }); return true; }
export function windUp(w: World, amount: number): void { w.top.spin = clamp(w.top.spin + amount, 0, 1); }
/** Anything loud calls this; the Listener is always listening. */
export function makeNoise(w: World, x: number, y: number, loud: number): void { w.noise = { x, y, loud, at: w.time }; }
