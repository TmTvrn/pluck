// OWNER: Coordinator.
import './style.css';
import { Game, STILL, TICK } from './game.ts';
import type { Intent } from './types.ts';
import type { Progress } from './sim/world.ts';
import { progressOf } from './sim/world.ts';
import { makeCamera, updateCamera } from './camera.ts';
import { Input } from './input.ts'; import { Sound } from './audio.ts'; import { Ui } from './ui.ts'; import { View } from './view/view.ts';
const $ = <T extends HTMLElement>(q: string): T => { const e = document.querySelector<T>(q); if (!e) throw new Error(`Missing ${q}`); return e; };
const qa = new URLSearchParams(location.search).get('qa') === '1'; const stage = $<HTMLCanvasElement>('#stage'); const calm = matchMedia('(prefers-reduced-motion: reduce)');
const KEY = 'folded-sky';
const load = (): Progress | undefined => { try { const p = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Progress | null; return p && Array.isArray(p.shut) && Array.isArray(p.scraps) ? p : undefined; } catch { return undefined; } };
const store = (): void => { try { localStorage.setItem(KEY, JSON.stringify(progressOf(game.w))); } catch { /* private mode */ } };
let game = new Game(load()); let cam = makeCamera(game.w); let paused = false; let bank = 0; let last = performance.now();
const input = new Input(stage); const sound = new Sound(); const view = new View(stage); const ui = new Ui($('#ui'), input);
function begin(): void { game = new Game(ui.choice === 'continue' ? load() : undefined); cam = makeCamera(game.w); game.start(); input.spent(); }
function pause(on: boolean): void { if (qa || on === paused || (on && game.w.phase === 'title')) return; paused = on; input.clear(); ui.paused(on); if (on) sound.suspend(); else sound.resume(); }
input.onPress = () => { sound.unlock(); if (paused) pause(false); else if (game.w.phase === 'title' || (game.w.phase === 'ending' && game.w.since > 15)) { if (game.w.phase === 'ending') { game = new Game(load()); cam = makeCamera(game.w); ui.title(Boolean(load())); } else begin(); } };
input.onKey = (code) => { sound.unlock(); if (code === 'KeyM') sound.toggle(); else if (code === 'KeyP' || code === 'Escape') pause(!paused); else ui.key(code, game.w); };
addEventListener('blur', () => pause(true)); document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });
function advance(dt: number, intent: Intent): void {
  view.calm = calm.matches; const moved = dt * view.fx.pace(dt, view.calm); bank += moved;
  let ran = false; // a hit stop runs no ticks, and must not swallow a press
  while (bank >= TICK) { game.tick(intent); bank -= TICK; ran = true; if (intent.boost || intent.wear) intent = { ...intent, boost: false, wear: false }; }
  if (ran && !qa) input.spent();
  const events = game.drain(); if (events.some((e) => e.type === 'shut' || e.type === 'scrap' || e.type === 'latch')) store();
  updateCamera(cam, game.w, events, dt); sound.update(game.w, events, dt); ui.update(game.w, events, dt); view.draw(game.w, cam, events, dt);
}
function frame(now: number): void { requestAnimationFrame(frame); const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now; if (qa) return; if (!paused) view.pacing(dt); const i = input.read(); if (paused) input.spent(); else advance(dt, i); }
addEventListener('resize', () => { view.resize(); view.draw(game.w, cam, [], 0); });
view.resize(); ui.title(Boolean(load())); requestAnimationFrame(frame);
if (qa) Object.assign(window, { __sky: { get w() { return game.w; }, get cam() { return cam; }, view, begin, load(p: Progress): void { game = new Game(p); cam = makeCamera(game.w); game.start(); }, step(seconds: number, i: Partial<Intent> | ((w: typeof game.w) => Partial<Intent>) = {}): void { for (let t = 0; t < seconds; t += 1 / 60) advance(1 / 60, { ...STILL, ...(typeof i === 'function' ? i(game.w) : i) }); } } });
