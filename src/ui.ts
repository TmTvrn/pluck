// OWNER: Cartographer. Everything in the DOM: title, dialogue with portraits, lights, held powers, eye health, map, pause, hints, ending.
// Old Star Castle's best lesson: every fact has exactly one home, drawn big. Nothing here repeats what the paper already shows.
import '@fontsource/libre-caslon-text/latin-400.css';
import '@fontsource/libre-caslon-text/latin-400-italic.css';
import { GROUND, POWER_COLOR, tone } from './color.ts';
import type { Input } from './input.ts';
import { drawFace, regionOf } from './portrait.ts';
import type { Mood } from './portrait.ts';
import { SHEET_RATIO, drawSheet } from './sheet.ts';
import { LANDS } from './sim/places.ts';
import { ENDING, readTime } from './sim/story.ts';
import { nextCastle, opening } from './sim/world.ts';
import { angleOf } from './types.ts';
import type { Castle, GameEvent, Power, RegionId, World } from './types.ts';
import { powerPath } from './view/kit.ts';

const el = (cls: string, html = '', tag = 'div'): HTMLElement => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; return e; };
const NAMES: Record<string, string> = { blink: 'Blink', left: 'Left', right: 'Right', squint: 'Squint', sleepless: 'The Sleepless', great: 'The Great Eye', scrap: 'Printed on the scrap' };
/** What the mapmaker wrote under each country. */
const CAPTION: Record<RegionId, string> = { harbor: 'everything tied up', twins: 'one river, two opinions', belt: 'mind the rocks', loom: 'no sleep, no silence', center: 'where the map wears thin' };
const WORN: Record<Power, string> = { slug: 'one-hit armor', split: 'two blades', drill: 'piercing dash', bomb: 'clear the air', mend: 'one light back' };
type Verb = 'move' | 'net' | 'boost' | 'wear' | 'map';
const KEYS: Record<Input['device'], Record<Verb, string>> = { keys: { move: '←↑↓→', net: 'X', boost: 'Z', wear: 'C', map: 'Tab' }, pad: { move: 'Stick', net: 'A', boost: 'B', wear: 'Y', map: 'Select' }, touch: { move: 'Left thumb', net: 'Right thumb', boost: 'Tap right', wear: 'Second finger', map: 'Map' } };
const cap = (s: string): string => `<kbd>${s}</kbd>`;
const LIGHT = '<svg viewBox="0 0 24 32"><path class="a" d="M12 1 2 14l10 17z"/><path class="b" d="M12 1l10 13-10 17z"/><path class="c" d="M12 9l-4 6 4 7 4-7z"/></svg>';
const PIP = '<svg viewBox="0 0 28 18"><path class="w" d="M1 9Q14-6 27 9 14 24 1 9z"/><circle cx="14" cy="9" r="4.2"/><path class="lid" d="M1 9Q14 21 27 9"/></svg>';
const SHIP = '<svg viewBox="-20 -24 40 46"><path d="M0-22 15 17 0 8z" fill="#cfc7bd"/><path d="M0-22-15 17 0 8z" fill="#fdf6e6"/><path d="M0-4 5 9 0 6-5 9z" fill="#6ff0c4"/></svg>';

interface Hint { id: string; when: (w: World, u: Ui) => boolean; text: (k: Record<Verb, string>, w: World) => string; }
/** In the order they matter. Each is dropped for good once the hands have done it. */
const HINTS: Hint[] = [
  { id: 'throw', when: (w, u) => w.ship.held.length > 0 && u.knows('catch') && u.since('catch') > 0.35, text: (k) => `Let go of ${cap(k.net)} to throw it. Hold on to keep it` },
  { id: 'catch', when: (w, u) => u.knows('move') && w.ship.held.length === 0 && (w.castles.some((c) => c.awake && c.rings.some((r) => r.cells.some((q) => q.charge > 0))) || w.shots.some((s) => !s.mine && s.power)), text: (k) => `Hold ${cap(k.net)} to catch. Never the red ones` },
  { id: 'move', when: (w) => w.ship.mode === 'groove', text: (k) => `${cap(k.move)} ride the groove` },
  { id: 'lid', when: (w, u) => u.knows('eyelid') && w.castles.some((c) => c.awake && c.shutAt === undefined && (c.id === 'squint' || c.id === 'great')), text: () => 'The lid only lifts while the Eye is aiming' },
  { id: 'wear', when: (w, u) => u.count('throw') >= 2 && w.ship.held.length > 0 && !w.ship.worn && (w.ship.lights < w.ship.maxLights || u.count('throw') > 6), text: (k) => `Still holding ${cap(k.net)}, press ${cap(k.wear)} to wear it` },
  { id: 'lane', when: (w, u) => u.count('throw') >= 3 && w.castles.some((c) => c.awake && c.shutAt === undefined && w.ship.groove?.startsWith(c.id)), text: () => 'Push toward the Eye, or away, to change grooves' },
  { id: 'castoff', when: (w, u) => w.regions[0]!.done && w.ship.mode === 'groove' && !u.busy() && !w.castles.some((c) => c.awake && c.shutAt === undefined), text: (_, w) => `Press away from the ${w.castles.some((c) => w.ship.groove?.startsWith(`${c.id}:`)) ? 'castle' : 'spool'} to let go` },
  { id: 'cross', when: (w, u) => u.knows('move') && /^(left|right):1/.test(w.ship.groove ?? ''), text: () => 'Where the rings touch, press toward the other Eye to cross' },
  { id: 'boost', when: (w, u) => w.ship.mode === 'flight' && u.knows('castoff') && u.since('castoff') > 0.3, text: (k) => `${cap(k.boost)} surge` },
  { id: 'map', when: (w, u) => w.regions[0]!.done && u.knows('latch') && w.ship.mode === 'groove', text: (k) => `${cap(k.map)} unfold the map` },
];
const DID: Partial<Record<GameEvent['type'], string>> = { catch: 'catch', throw: 'throw', wear: 'wear', lane: 'lane', castoff: 'castoff', latch: 'latch', boost: 'boost' };

export class Ui {
  private hud = el('hud'); private pilot = el('pilot'); private lights = el('lights'); private held = el('held'); private wear = el('wear'); private surge = el('surge');
  private top = el('top'); private eyes = el('eyes'); private way = el('way', '<i></i><span></span>');
  private says = el('says'); private face = document.createElement('canvas'); private who = el('who', '', 'b'); private words = el('words', '', 'p');
  private hint = el('hint'); private card = el('card'); private mapBox = el('map'); private mapSheet = document.createElement('canvas'); private mapButton = el('map-button', 'Map', 'button');
  private stick = el('stick', '<i></i>'); private rest = el('rest'); private front = el('front'); private end = el('end');
  private memo = new Map<unknown, Record<string, string>>(); private did = new Map<string, { n: number; at: number }>(); private shown = new Map<string, number>(); private now = 0; private lit = 99; private rode = 0; private ring = ''; private hinting = ''; private hintFor = 0; private hintWait = 0;
  private speaker = ''; private sayFor = 0; private sayLength = 1; private cardFor = 0; private cardQueue: { name: string; caption: string }[] = []; private chips: HTMLCanvasElement[] = []; private pips = new Map<string, HTMLElement>(); private leaving = new Map<string, number>();
  private pick = 0; private saved = false; private mapOpen = false; private mapFor = 0; private device: Input['device'] | '' = ''; private calm = matchMedia('(prefers-reduced-motion: reduce)'); private world: World | undefined; private ended = 0;

  constructor(private root: HTMLElement, private input: Input) {
    if (matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches) input.device = 'touch'; // name thumbs, not keys, before the first touch
    for (let i = 0; i < 3; i++) { const c = document.createElement('canvas'); c.width = c.height = 96; this.chips.push(c); }
    this.held.append(...this.chips); this.pilot.append(this.lights, this.held, this.wear, this.surge); this.top.append(this.eyes, this.way);
    this.face.width = this.face.height = 184; const text = el('text'); text.append(this.who, this.words); this.says.append(this.face, text); this.says.setAttribute('role', 'status'); this.mapSheet.setAttribute('role', 'img'); this.mapSheet.setAttribute('aria-label', 'The map, with every Eye and scrap you have found.'); this.mapBox.append(this.mapSheet);
    this.hud.append(this.stick, this.pilot, this.top, this.says, this.hint, this.card, this.mapBox, this.mapButton); this.root.append(this.hud, this.rest, this.front, this.end);
    for (const e of [this.says, this.hint, this.card, this.mapBox, this.rest, this.front, this.end]) e.dataset.on = '0';
    addEventListener('keydown', (e) => { if (e.code === 'Tab' && this.root.dataset.phase === 'play') e.preventDefault(); });
    this.mapButton.addEventListener('click', () => this.toggleMap()); this.mapBox.addEventListener('click', () => this.toggleMap());
    // The face used on the canvas map must be ready before the map first opens.
    void document.fonts?.load('italic 17px "Libre Caslon Text"');
  }
  // ---- small helpers: write to the page only when something changed
  private put(e: HTMLElement, key: string, value: string): void { let m = this.memo.get(e); if (!m) this.memo.set(e, m = {}); if (m[key] === value) return; m[key] = value; if (key === 'html') e.innerHTML = value; else if (key.startsWith('--')) e.style.setProperty(key, value); else e.dataset[key] = value; }
  private tint(e: HTMLElement, region: RegionId): void { if (this.memo.get(e)?.region === region) return; this.put(e, 'region', region); const g = GROUND[region]; for (const k of ['far', 'mid', 'near', 'paper', 'paperShade', 'paperLit', 'ink', 'shadow'] as const) e.style.setProperty(`--${k}`, g[k]); }
  busy(): boolean { return this.leaving.size > 0; }
  knows(id: string): boolean { return this.did.has(id); }
  count(id: string): number { return this.did.get(id)?.n ?? 0; }
  since(id: string): number { return this.now - (this.did.get(id)?.at ?? this.now); }
  private learn(id: string): void { const d = this.did.get(id); if (d) d.n++; else this.did.set(id, { n: 1, at: this.now }); }

  // ---- title
  /** Which title choice X would confirm. */
  get choice(): 'new' | 'continue' { return this.saved && this.pick === 0 ? 'continue' : 'new'; }
  title(hasSave: boolean): void { this.saved = hasSave; this.pick = 0; this.end.dataset.on = '0'; this.ended = 0; this.root.dataset.phase = 'title'; this.toggleMap(false); this.front.dataset.on = '1'; this.tint(this.root, 'harbor'); this.drawTitle(); }
  private legend(): string { const k = KEYS[this.input.device]; return `<ul class="legend"><li>${cap(k.move)}<span>ride, steer, let go</span></li><li>${cap(k.boost)}<span>surge</span></li><li>${cap(k.net)}<span>hold to catch, let go to throw</span></li><li>${cap(k.wear)}<span>wear a held catch</span></li></ul>`; }
  private drawTitle(): void {
    const go = this.input.device === 'touch' ? '' : cap(KEYS[this.input.device].net); const row = (i: number, label: string): string => `<button data-i="${i}" ${i === this.pick ? 'aria-current="true"' : ''}>${SHIP}<span>${label}</span>${i === this.pick ? go : ''}</button>`;
    this.front.innerHTML = `<h1 aria-label="The Folded Sky"><span>The</span><span>Folded</span><span>Sky</span><i>${SHIP}</i></h1><div class="desk"><p class="pitch">The Eyes folded up the sky so nothing could leave. They missed a corner.</p><nav>${this.saved ? row(0, 'Continue') + row(1, 'Begin again') : row(0, 'Begin')}</nav>${this.legend()}</div>`;
    this.front.querySelectorAll<HTMLElement>('button').forEach((b) => { b.addEventListener('pointerenter', () => this.choose(Number(b.dataset.i))); b.addEventListener('click', () => { this.choose(Number(b.dataset.i)); this.input.onPress(); }); });
    this.device = this.input.device;
  }
  private choose(i: number): void { if (!this.saved || i === this.pick) return; this.pick = i; const go = this.input.device === 'touch' ? '' : cap(KEYS[this.input.device].net); this.front.querySelectorAll<HTMLElement>('nav button').forEach((b, n) => { b.toggleAttribute('aria-current', n === i); if (n === i) b.setAttribute('aria-current', 'true'); b.querySelector('kbd')?.remove(); if (n === i) b.insertAdjacentHTML('beforeend', go); }); }
  key(code: string, w: World): void {
    if (w.phase === 'unfolding' && this.mapOpen) this.toggleMap(false);
    if (w.phase === 'title') { if (code === 'ArrowUp' || code === 'ArrowDown') this.choose(this.pick ? 0 : 1); return; }
    if (code === 'Tab' && w.phase !== 'ending') this.toggleMap();
  }
  paused(on: boolean): void { this.rest.dataset.on = on ? '1' : '0'; if (!on) return; const k = KEYS[this.input.device]; this.rest.innerHTML = `<div class="slip"><h2>Paused</h2>${this.legend()}<p>${this.input.device === 'touch' ? 'Tap to go on' : `<span>${cap(k.net)} go on</span>`}${this.input.device === 'keys' ? `<span>${cap('Tab')} map</span><span>${cap('M')} sound</span>` : ''}</p></div>`; }
  private toggleMap(on = !this.mapOpen): void { this.mapOpen = on; this.mapFor = 0; this.mapBox.dataset.on = on ? '1' : '0'; if (on) this.learn('map'); }

  // ---- every frame
  update(w: World, events: readonly GameEvent[], dt: number): void {
    if (w !== this.world) this.fresh(w); this.now += dt; if (this.root.dataset.phase !== w.phase) this.root.dataset.phase = w.phase;
    if (w.phase === 'unfolding' && this.mapOpen) this.toggleMap(false);
    if (w.phase === 'title') { if (this.device !== this.input.device) this.drawTitle(); return; }
    this.front.dataset.on = '0'; this.put(this.root, 'device', this.input.device); this.tint(this.hud, w.here);
    for (const e of events) {
      const did = DID[e.type]; if (did) this.learn(did);
      if (e.type === 'say') this.say(e.who, e.line);
      else if (e.type === 'enter') this.name(e.region);
      else if (e.type === 'unfold') { const all = opening(w); if (all[0]?.id === e.region) this.cardQueue.push(all.length > 1 ? { name: 'The sky unfolds', caption: all.map((r) => r.name).join(', ') } : { name: all[0].name, caption: 'unfolds' }); }
      else if (e.type === 'shut') this.leaving.set(e.castle, 2.4);
      else if (e.type === 'scrap' && e.count % 4 === 0) this.cardQueue.push({ name: 'One more light', caption: e.count === 12 ? 'every scrap found' : `${e.count} of 12 scraps` });
      else if (e.type === 'eye-hit') { if (this.knows('eyelid')) this.learn('lid'); }
      else if (e.type === 'ricochet') { if (w.castles.some((c) => c.awake && c.shutAt === undefined && c.eye.lid > 0.5 && Math.hypot(e.x - c.x, e.y - c.y) < c.eye.r + 30)) this.learn('eyelid'); }
      else if (e.type === 'hit') this.jolt(this.lights, 'hurt'); else if (e.type === 'no-boost') this.jolt(this.surge, 'no');
    }
    this.pilotTab(w); this.topTab(w, dt); this.slip(w, dt); this.hints(w, dt); this.cards(dt); this.thumb();
    if (this.mapOpen) { if (w.phase === 'ending') this.toggleMap(false); else { this.mapFor -= dt; if (this.mapFor <= 0) { this.mapFor = 0.08; this.size(this.mapSheet); drawSheet(this.mapSheet, w, this.now); } } }
    if (w.phase === 'ending') this.ending(w, dt);
  }
  private fresh(w: World): void {
    this.world = w; this.did.clear(); this.shown.clear(); this.hintWait = 1; this.rode = 0; this.speaker = ''; this.sayFor = 0; this.cardQueue = []; this.cardFor = 0; this.leaving.clear(); this.eyes.replaceChildren(); this.pips.clear(); this.says.dataset.on = this.hint.dataset.on = this.card.dataset.on = '0'; this.end.dataset.on = '0'; this.ended = 0;
    if (w.castles.some((c) => c.shutAt !== undefined)) for (const id of ['move', 'catch', 'throw', 'lane', 'wear']) this.learn(id);
    if (w.phase !== 'title') this.name(w.here);
  }
  private jolt(e: HTMLElement, cls: string): void { if (this.calm.matches) return; e.classList.remove(cls); void e.offsetWidth; e.classList.add(cls); }
  private size(c: HTMLCanvasElement): void { const d = Math.min(2, devicePixelRatio || 1); const W = Math.max(1, Math.round(c.clientWidth * d)); const H = Math.round(W / SHEET_RATIO); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } }

  // ---- you: lights, what you carry, what C would do, and the surge
  private pilotTab(w: World): void {
    const s = w.ship; const k = KEYS[this.input.device]; if (s.lights > this.lit) this.jolt(this.lights, 'gain'); this.lit = s.lights;
    if (this.lights.childElementCount !== s.maxLights) this.lights.innerHTML = LIGHT.repeat(s.maxLights); for (let i = 0; i < s.maxLights; i++) (this.lights.children[i] as SVGElement).classList.toggle('out', i >= s.lights); this.put(this.lights, 'low', s.lights === 1 ? '1' : '0'); this.lights.setAttribute('aria-label', `${s.lights} of ${s.maxLights} lights`);
    this.chips.forEach((c, i) => { const h = s.held[i]; const key = h ? `${h.power}${h.hot ? '!' : ''}` : ''; if (this.memo.get(c)?.chip === key) return; this.put(c, 'chip', key); this.chip(c, h?.power, h?.hot ?? false); if (h) this.jolt(c, 'in'); });
    const last = s.held[s.held.length - 1]; this.put(this.held, 'n', String(s.held.length));
    this.put(this.wear, 'html', s.worn && s.worn.power !== 'drill' ? `<em>Worn: ${WORN[s.worn.power]}</em>` : last ? `${this.input.device === 'touch' ? '' : cap(k.wear)}<span>${WORN[last.power]}</span>` : '');
    this.put(this.surge, 'html', this.input.device === 'touch' ? '<i></i>' : `${cap(k.boost)}<i></i>`); const ready = Math.round((1 - Math.min(1, s.boostWait / 1.9)) * 40) / 40; this.put(this.surge, '--ready', String(ready)); this.put(this.surge, 'ready', ready >= 1 ? '1' : '0');
  }
  private chip(canvas: HTMLCanvasElement, power: Power | undefined, hot: boolean): void {
    const c = canvas.getContext('2d')!; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, 96, 96); c.translate(46, 45); c.lineJoin = 'round';
    if (!power) { c.strokeStyle = GROUND.harbor.paper; c.globalAlpha = 0.7; c.lineWidth = 3; c.setLineDash([7, 9]); c.beginPath(); c.arc(0, 0, 22, 0, Math.PI * 2); c.stroke(); c.setLineDash([]); c.globalAlpha = 1; return; }
    const color = POWER_COLOR[power]; const r = 28; c.save(); c.translate(6, 8); powerPath(c, power, r); c.fillStyle = 'rgba(0,0,0,.5)'; c.fill(); c.restore(); c.save(); c.translate(1.5, 3.5); powerPath(c, power, r); c.fillStyle = tone(color, -0.5); c.fill(); c.restore(); powerPath(c, power, r); c.fillStyle = color; c.fill(); c.strokeStyle = tone(color, 0.55); c.lineWidth = 2; c.stroke();
    if (hot) { c.fillStyle = '#ffffff'; c.beginPath(); c.arc(0, 0, 8.5, 0, Math.PI * 2); c.fill(); }
  }

  /** The floating thumb stick, where the thumb is. */
  private thumb(): void { const q = this.input.stick; this.put(this.stick, 'on', q ? '1' : '0'); if (q) { this.stick.style.transform = `translate(${q.x}px, ${q.y}px)`; (this.stick.firstElementChild as HTMLElement).style.transform = `translate(${q.dx * 42}px, ${q.dy * 42}px)`; } }

  // ---- them: whose castle this is and how much of the Eye is left; or which way the next one lies
  private topTab(w: World, dt: number): void {
    const s = w.ship; const near = (c: Castle): boolean => c.awake && c.shutAt === undefined && Math.hypot(c.x - s.x, c.y - s.y) < 1000; let any = false;
    for (const c of w.castles) {
      const wait = this.leaving.get(c.id); if (wait !== undefined) { if (wait - dt <= 0) this.leaving.delete(c.id); else this.leaving.set(c.id, wait - dt); }
      const on = w.phase !== 'unfolding' && w.phase !== 'ending' && (near(c) || wait !== undefined); let p = this.pips.get(c.id); if (!on) { if (p) { p.remove(); this.pips.delete(c.id); } continue; } any = true;
      if (!p) { p = el('eye', `<b>${NAMES[c.id]}</b><div>${PIP.repeat(c.eye.maxHp)}</div>`); p.dataset.id = c.id; this.pips.set(c.id, p); if (c.id === 'left') this.eyes.prepend(p); else this.eyes.append(p); if (c.eye.maxHp > 9) p.classList.add('many'); }
      const row = p.lastElementChild!; if (this.memo.get(p)?.hp !== String(c.eye.hp)) { this.put(p, 'hp', String(c.eye.hp)); for (let i = 0; i < c.eye.maxHp; i++) row.children[i]!.classList.toggle('shut', i >= c.eye.hp); row.setAttribute('aria-label', `${c.eye.hp} of ${c.eye.maxHp}`); }
    }
    const goal = any || w.phase !== 'play' ? undefined : nextCastle(w); const close = goal && Math.hypot(goal.x - s.x, goal.y - s.y) < 420; this.put(this.way, 'on', goal && !close ? '1' : '0'); this.put(this.top, 'on', any || goal && !close ? '1' : '0');
    if (goal && !close) { this.put(this.way, '--turn', `${Math.round(angleOf(goal.x - s.x, goal.y - s.y) * 57.3)}deg`); this.put(this.way.lastElementChild as HTMLElement, 'html', goal.region === 'twins' && w.castles.every((c) => c.region !== 'twins' || c.shutAt === undefined) ? 'Left and Right' : NAMES[goal.id]!); }
  }

  // ---- talk
  private say(who: string, line: string): void {
    this.speaker = who; this.sayLength = this.sayFor = readTime(line) + 0.35; this.tint(this.says, who === 'scrap' ? 'harbor' : regionOf(who)); this.who.textContent = NAMES[who] ?? who; this.words.replaceChildren(...line.split(' ').flatMap((t, i) => { const q = document.createElement('span'); q.textContent = t; q.style.setProperty('--i', String(i)); return [q, ' ']; }));
    this.says.dataset.who = who; if (this.says.dataset.on === '1') this.jolt(this.says, 'next'); this.says.dataset.on = '1';
  }
  private slip(w: World, dt: number): void {
    if (this.sayFor <= 0) return; this.sayFor -= dt; if (this.sayFor <= 0) { this.says.dataset.on = '0'; return; }
    const c = w.castles.find((q) => q.id === this.speaker); const e = c?.eye; const mood: Mood = !e ? 'calm' : c.shutAt !== undefined ? 'shut' : e.hp <= Math.max(1, e.maxHp * 0.2) ? 'tired' : e.hurt > 0 || e.mood === 'angry' || e.mood === 'aiming' ? 'angry' : 'calm';
    const left = (this.sayLength - this.sayFor) / (this.words.childElementCount * 0.07 + 0.25); drawFace(this.face, this.speaker, mood, this.now, left < 1 ? 1 : 0, this.calm.matches);
  }

  // ---- teaching: one hint at a time, only while it is useful, gone for good once done
  private hints(w: World, dt: number): void {
    if (w.phase === 'play' && w.ship.mode === 'groove' && Math.abs(w.ship.vx) + Math.abs(w.ship.vy) > 120 && (this.rode += dt) > 1 && !this.knows('move')) this.learn('move');
    if (this.input.device === 'touch' && !this.knows('map')) this.learn('map');
    const ring = w.ship.groove?.split(':')[0] ?? ''; if (/left|right/.test(ring) && /left|right/.test(this.ring) && ring !== this.ring) this.learn('cross'); this.ring = ring;
    const now = w.phase === 'play' ? HINTS.find((h) => !this.knows(h.id) && (this.shown.get(h.id) ?? 0) < 3 && h.when(w, this)) : undefined; const id = now?.id ?? '';
    if (this.hinting) { this.hintFor += dt; const over = this.hintFor > 9; if (id === this.hinting && !over) return; if (!over && !this.knows(this.hinting) && this.hintFor < 1.6 && w.phase === 'play' && !id) return; if (over) this.shown.set(this.hinting, (this.shown.get(this.hinting) ?? 0) + 1); this.hinting = ''; this.hint.dataset.on = '0'; this.hintWait = over ? 6 : 0.45; return; }
    if ((this.hintWait -= dt) > 0 || !now) return; this.hinting = id; this.hintFor = 0; this.hint.innerHTML = now.text(KEYS[this.input.device], w); this.hint.dataset.on = '1';
  }
  private name(region: RegionId): void { this.cardQueue.push({ name: LANDS.find((l) => l.id === region)!.name, caption: CAPTION[region] }); }
  private cards(dt: number): void {
    if (this.cardFor > 0) { this.cardFor -= dt; if (this.cardFor < 0.45) this.card.dataset.on = '0'; return; }
    const n = this.cardQueue.shift(); if (!n) return; this.card.innerHTML = `<b>${n.name}</b><em>${n.caption}</em>`; this.card.dataset.on = '1'; this.cardFor = 3.4;
  }

  // ---- the end: four lines, then the open map with its one missing corner
  private ending(w: World, dt: number): void {
    const from = 3.2; const step = 3.9; const t = w.since - from; this.says.dataset.on = this.sayFor > 0 && t < 0 ? '1' : '0'; if (t < 0) return;
    if (!this.end.dataset.on || this.end.dataset.on === '0') { const m = Math.floor(w.time / 60); const sec = String(Math.floor(w.time % 60)).padStart(2, '0'); const n = w.scraps.filter((s) => s.got).length; this.end.innerHTML = `<div class="flat"><canvas></canvas></div><p></p><div class="tally"><span>Crossed in ${m}:${sec}</span><span>${n} of ${w.scraps.length} scraps</span>${this.input.device === 'touch' ? '<span>Tap to fold up</span>' : `<span>${cap(KEYS[this.input.device].net)} fold up</span>`}</div>`; this.end.dataset.on = '1'; this.end.dataset.line = '-1'; }
    const i = Math.min(ENDING.length - 1, Math.floor(t / step)); const last = i === ENDING.length - 1; if (this.end.dataset.line !== String(i)) { this.end.dataset.line = String(i); this.end.dataset.last = last ? '1' : '0'; const p = this.end.querySelector('p')!; p.textContent = ENDING[i]!; this.jolt(p, 'next'); }
    if (last) { this.ended += dt; const c = this.end.querySelector('canvas')!; this.size(c); drawSheet(c, w, this.now, Math.min(1, Math.max(0, this.ended - 0.8) / 2.2)); }
  }
}
