import './style.css';
import { Game, TUNE } from './sim.ts';
import type { GameEvent, Intent } from './sim.ts';
import { HEART, MOVEMENTS } from './score.ts';
import { Input } from './input.ts';
import { Sound } from './audio.ts';
import { View } from './view.ts';

const $ = <T extends HTMLElement>(q: string): T => { const e = document.querySelector<T>(q); if (!e) throw new Error(`Missing ${q}`); return e; };
const params = new URLSearchParams(location.search);
const qa = params.get('qa') === '1';
const stage = $<HTMLCanvasElement>('#stage');
const ui = $('#ui'); const title = $('#title'); const card = $('#card'); const caption = $('#caption'); const lights = $('#lights'); const count = $('#count');
const game = new Game(); const input = new Input(stage); const sound = new Sound(); const view = new View(stage);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

const SAVE = 'tacet';
interface Save { reached: number; best?: number; }
let save: Save = { reached: 0 };
try { const s = JSON.parse(localStorage.getItem(SAVE) ?? '{}') as Partial<Save>; save = { reached: Math.min(4, Math.max(0, Number(s.reached) || 0)), ...(Number(s.best) ? { best: Number(s.best) } : {}) }; } catch { /* storage unavailable */ }
const store = (): void => { try { localStorage.setItem(SAVE, JSON.stringify(save)); } catch { /* storage unavailable */ } };

// ---- words ---------------------------------------------------------------
const show = (e: HTMLElement, on: boolean): void => { e.classList.toggle('on', on); };
let said = ''; let sayFor = 0;
function say(text: string, seconds = Infinity): void { if (text !== said && text) caption.textContent = text; said = text; sayFor = seconds; show(caption, Boolean(text)); }
function deal(num: string, head: string, line: string): void { card.querySelector('.num')!.textContent = num; card.querySelector('h2')!.textContent = head; card.querySelector('.sub')!.textContent = line; show(card, true); }
const plural = (n: number, w: string): string => `${n} ${w}${n === 1 ? '' : 's'}`;
const WING = { keys: 'Space', mouse: 'the mouse button', touch: 'the right side', pad: 'any button' };
const FLY = { keys: 'Fly with the arrow keys, or the mouse.', mouse: 'The moth follows your cursor.', touch: 'Drag on the left side to fly.', pad: 'Fly with the left stick.' };
const wings = '<svg viewBox="0 0 64 56" aria-hidden="true"><path d="M32 20C24 6 8 6 6 14c-1 10 8 16 20 16-8 4-10 12-4 14s9-6 10-14c1 8 4 16 10 14s4-10-4-14c12 0 21-6 20-16C56 6 40 6 32 20z"/></svg>';
function drawLights(): void {
  const total = Math.max(TUNE.lights, game.lights, lights.childElementCount);
  if (lights.childElementCount !== total) lights.innerHTML = wings.repeat(total);
  [...lights.children].forEach((e, i) => e.classList.toggle('out', i >= game.lights));
  lights.setAttribute('aria-label', plural(game.lights, 'light') + ' left');
}

// ---- lessons: said once, only when they are useful -------------------------
const again = $<HTMLButtonElement>('#again');
let lesson = 0; let flown = 0; let toldClean = false; let toldChord = false; let toldDeep = false;
function teach(events: readonly GameEvent[], dt: number): void {
  if (game.state !== 'play') return;
  if (lesson === 0) { say(FLY[input.device]); flown += Math.hypot(game.moth.vx, game.moth.vy) * dt; if (flown > 260) lesson = 1; }
  if (lesson === 1) say(`Hold ${WING[input.device]} as a note reaches you.`);
  for (const e of events) {
    if (e.type === 'catch' && lesson <= 1) { lesson = 2; say('Let go to give it back.'); }
    else if (e.type === 'break' && e.pitch >= 0 && lesson === 2) { lesson = 3; say('That window will not sing again. Put them all out.', 5); }
    else if (e.type === 'catch' && e.clean && !toldClean && lesson >= 3) { toldClean = true; say('Opened at the last moment: that one will go through two walls.', 5); }
    else if (e.type === 'catch' && e.count === 3 && !toldChord) { toldChord = true; say('A chord. Three is all you can carry.', 4); }
    else if (e.type === 'blink' && !toldDeep) { toldDeep = true; say('All the way to the eye. It flinched.', 4); }
    else if (e.type === 'coda') say('Every window is dark. Give it back its last notes.', 5);
  }
}

// ---- the evening -----------------------------------------------------------
function begin(index: number): void {
  sound.stopReplay();
  view.setNight(index); ui.classList.remove('dawn'); show(title, false);
  if (index === 0) { lesson = Math.min(lesson, 3); }
  if (game.state === 'wake') game.retry(); else game.start(index);
  lights.innerHTML = ''; drawLights(); show(lights, true); show(count, true);
  deal(`${game.m.numeral}.`, game.m.name, game.m.line); say('');
}
function toTitle(): void {
  sound.stopReplay();
  Object.assign(game, new Game()); game.drain(); view.setNight(0); ui.classList.remove('dawn');
  show(card, false); show(lights, false); show(count, false); say('');
  $('#press').textContent = input.device === 'touch' ? 'Tap to begin' : 'Press Space or click to begin';
  $('#more').textContent = save.best ? `Quietest night so far: ${plural(save.best, 'turn')}` : '';
  again.hidden = save.reached === 0; const m = MOVEMENTS[save.reached]!; again.textContent = `${input.device === 'touch' ? '' : 'C: '}Go on from ${m.numeral}. ${m.name}`;
  show(title, true);
}
function prepareSong(): void {
  // Keep the order and the rhythm of what was caught, with the waiting taken out.
  let song = game.song; if (song.length > 80) song = song.filter((_, i) => Math.floor(i * 80 / game.song.length) !== Math.floor((i - 1) * 80 / game.song.length));
  let at = 2.6; view.replay = song.map((s, i) => { if (i) at += Math.min(3, Math.max(0, s.step - song[i - 1]!.step)) * 0.17 + (s.step === song[i - 1]!.step ? 0.03 : 0); return { at, voice: s.voice, clean: s.clean, pitch: s.pitch }; });
  const t0 = sound.now; for (const s of view.replay) sound.replay(s.pitch, s.voice, s.clean, t0 + s.at);
}
function goOn(): void { sound.unlock(); if (game.state !== 'title' || save.reached === 0) return; lesson = 3; begin(save.reached); again.blur(); }
again.addEventListener('click', goOn);
let ending = false;
function press(): void {
  sound.unlock();
  if (paused) { setPaused(false); return; }
  if (game.state === 'title') begin(0);
  else if (game.state === 'hush' && game.since > 1.6) begin(game.index + 1);
  else if (game.state === 'wake' && game.since > 0.9) begin(game.index);
  else if (game.state === 'dawn' && ending) begin(MOVEMENTS.length);
}
input.onPress = press;
input.onKey = (code) => {
  sound.unlock();
  if (code === 'KeyM') { say(sound.toggle() ? 'Sound off' : 'Sound on', 1.2); }
  else if (code === 'KeyP' || code === 'Escape') setPaused(!paused);
  else if (code === 'KeyR' && game.state !== 'title') { if (paused) setPaused(false); toTitle(); }
  else if (code === 'KeyC') goOn();
};

let paused = false;
function setPaused(on: boolean): void {
  if (qa || on === paused || (on && game.state === 'title')) return;
  paused = on; input.clear();
  if (on) { sound.suspend(); say('Paused. Press to go on, R to return to the title.'); } else { sound.resume(); say(''); }
}
window.addEventListener('blur', () => setPaused(true));
document.addEventListener('visibilitychange', () => { if (document.hidden) setPaused(true); });

function consume(dt: number): void {
  const events = game.drain();
  for (const e of events) {
    view.event(e, game);
    if (e.type === 'hit') drawLights();
    if (e.type === 'step' && e.step === 3) show(card, false);
    if (e.type === 'wake') { deal(`${game.m.numeral}. ${game.m.name}`, 'It woke.', 'Every window lights again. Press to try once more.'); say(''); }
    if (e.type === 'hush' || e.type === 'dawn') {
      if (game.index < MOVEMENTS.length) save.reached = Math.max(save.reached, Math.min(4, game.index + 1)); store();
      say(''); show(lights, false); show(count, false);
      deal(`${game.m.numeral}. ${game.m.name}`, 'Tacet.', `Silent in ${plural(game.turnsTaken[game.index]!, 'turn')}.`);
    }
    if (e.type === 'dawn') {
      ending = false; view.setNight(-1); ui.classList.add('dawn'); prepareSong();
      deal('Good morning.', 'It slept.', 'This is the song you kept.');
    }
  }
  sound.events(events); teach(events, dt);
}
function atDawn(): void {
  const last = view.replay.at(-1)?.at ?? 0;
  if (ending || game.since < last + 1.8) return;
  ending = true;
  const full = game.turnsTaken.length === MOVEMENTS.length && MOVEMENTS.every((_, i) => game.turnsTaken[i]); const total = game.turnsTaken.reduce((a, b) => a + (b || 0), 0);
  if (full && (!save.best || total < save.best)) { save.best = total; store(); }
  deal('Good morning.', 'It slept.', `${full ? `Five movements in ${plural(total, 'turn')}. ` : ''}${plural(game.caught, 'note')} caught, ${game.clean} at the last moment.`);
  say('Press for an encore, or R for the title.');
}

// ---- time --------------------------------------------------------------------
let last = performance.now(); let bank = 0;
function frame(now: number): void {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
  if (qa) return;
  if (!paused) advance(dt, input.read(view.toScreen(game.moth), view.cssScale));
  else input.read(view.toScreen(game.moth), view.cssScale);
}
function advance(dt: number, intent: Intent): void {
  bank += dt;
  while (bank >= TUNE.tick) { game.update(TUNE.tick, intent); bank -= TUNE.tick; }
  consume(dt);
  if (sayFor !== Infinity && said && (sayFor -= dt) <= 0) say('');
  if (game.state === 'dawn') atDawn();
  const quiet = game.state === 'play' ? 1 - game.litLeft / game.litTotal : game.state === 'title' || game.state === 'wake' ? 0 : 1;
  sound.frame(game.time, quiet, game.open, game.hurt - TUNE.hurt + 0.9, game.state === 'dawn');
  const turn = `turn ${Math.floor(game.turns) + 1}`; if (count.textContent !== turn) count.textContent = turn;
  view.calm = reduced.matches; view.draw(game, dt);
}
window.addEventListener('resize', () => { view.resize(); view.draw(game, 0); });
view.resize(); toTitle(); requestAnimationFrame(frame);

// Deterministic control for scripts/capture.mjs; exists only with ?qa=1.
if (qa) Object.assign(window, { __tacet: { game, view, begin, press, HEART, step(seconds: number, intent: Intent | ((g: Game) => Intent) = { x: 0, y: 0, hold: false }): void { for (let t = 0; t < seconds; t += 1 / 60) advance(1 / 60, typeof intent === 'function' ? intent(game) : intent); } } });
