// The few words and numbers that sit over the picture. Moulded rubber, and every fact in exactly one place:
// spin and what it multiplies in the dial, what you carry in the tray, what a Hold has left along the top, points in the corner.
// Whatever the world can show by itself (an open organ, the way to go, a flipper in reach) the lamps show, not this.
import '@fontsource/chango/latin-400.css';
import type { Input } from '../input/index.ts';
import type { GameEvent, Hold, LandId, Power, World } from '../model/index.ts';
import { flipperInReach, spinMultiplier } from '../sim/table/index.ts';
import { SPIN } from '../sim/top/index.ts';
import { TOPPLE_TIME, FREEING_TIME, nextHold } from '../sim/world/index.ts';
import { LAND_LOOK, POWER_COLOR } from '../theme/index.ts';

type Project = (x: number, y: number, h: number) => { x: number; y: number };
const el = (cls: string, html = '', tag = 'div'): HTMLElement => {
  const element = document.createElement(tag);
  element.className = cls;
  element.innerHTML = html;
  return element;
};
const ARROWS = `<svg viewBox="0 0 84 20" class="arrows">${[0, 90, 180, 270].map((a, i) => `<path transform="translate(${10 + i * 21.3} 10) rotate(${a})" d="M-7.5 0L1-8V-3H7.5V3H1V8z"/>`).join('')}</svg>`;
const cap = (s: string): string => `<kbd>${s}</kbd>`;

/** What each one does when worn. */
const WORN: Record<Power, string> = {
  push: 'shell',
  split: 'blades',
  bore: 'dash',
  burst: 'shockwave',
  mend: 'wind up',
};
const NAME: Record<LandId, string> = {
  suede: 'Suede',
  gill: 'Gill',
  pith: 'Pith',
  marrow: 'Marrow',
  tendon: 'Tendon',
  plaster: 'Plaster',
};
const PITCH = 'Something is holding everything still. It missed you.';
/** What is understood as each one lets go. The last is left for the end. */
const LETS_GO: Record<string, string> = {
  looker: 'It only wanted to keep you in sight.',
  listener: 'It was afraid of missing the last sound.',
  gulper: 'It was never hungry. Only empty.',
  throb: 'It thought that to rest was to stop.',
  clutch: 'An open hand can still be held.',
};
const END = 'Nothing was lost. It only moved.';

type Verb = 'move' | 'field' | 'surge' | 'wear';
const KEYS: Record<Input['device'], Record<Verb, string>> = {
  keys: { move: ARROWS, surge: 'Z', field: 'X', wear: 'C' },
  pad: { move: 'Stick', surge: 'B', field: 'A', wear: 'Y' },
  touch: { move: 'Left thumb', surge: 'Tap right', field: 'Hold right', wear: 'Second finger' },
};

// ---- Cut gems: a silhouette, a table facet, and light from the upper left -----------------------------------------
const tone = (hex: string, k: number): string => {
  const n = parseInt(hex.slice(1), 16);
  const to = k < 0 ? [26, 8, 40] : [255, 255, 255];
  const f = Math.abs(k);
  return `rgb(${[16, 8, 0].map((s, i) => Math.round(((n >> s) & 255) * (1 - f) + to[i]! * f)).join()})`;
};
const ring = (n: number, r: number, from = 0, sy = 1): [number, number][] =>
  Array.from({ length: n }, (_, i) => {
    const a = from + (i / n) * Math.PI * 2;
    return [Math.sin(a) * r, -Math.cos(a) * r * sy];
  });
const CUT: Record<Power, { out: [number, number][]; in: [number, number][] }> = {
  push: { out: ring(4, 25, Math.PI / 4), in: ring(4, 14, Math.PI / 4) },
  split: {
    out: ring(3, 27).flatMap(([x, y]) => {
      const a = Math.atan2(y, x);
      return [
        [Math.cos(a - 0.22) * 25, Math.sin(a - 0.22) * 25 + 3],
        [Math.cos(a + 0.22) * 25, Math.sin(a + 0.22) * 25 + 3],
      ] as [number, number][];
    }),
    in: ring(3, 13).flatMap(
      ([x, y]) =>
        [
          [x, y + 3],
          [x, y + 3],
        ] as [number, number][],
    ),
  },
  bore: {
    out: [
      [0, -29],
      [12, -13],
      [12, 14],
      [0, 29],
      [-12, 14],
      [-12, -13],
    ],
    in: [
      [1, -17],
      [5, -9],
      [5, 9],
      [1, 18],
      [-4, 9],
      [-4, -9],
    ],
  },
  burst: { out: ring(10, 24), in: ring(10, 13, Math.PI / 10) },
  mend: { out: [], in: [] },
};
export function gem(power: Power): string {
  const c = POWER_COLOR[power];
  const facets = (out: [number, number][], inn: [number, number][], ox = 0, oy = 0): string => {
    const p = (q: [number, number]): string => `${(q[0] + ox).toFixed(1)},${(q[1] + oy).toFixed(1)}`;
    return (
      out
        .map((a, i) => {
          const j = (i + 1) % out.length;
          const b = out[j]!;
          const mx = (a[0] + b[0]) / 2;
          const my = (a[1] + b[1]) / 2;
          const lit = -(mx * 0.6 + my * 0.8) / (Math.hypot(mx, my) || 1);
          return `<polygon points="${p(a)} ${p(b)} ${p(inn[j]!)} ${p(inn[i]!)}" fill="${tone(c, lit * 0.42 - 0.08)}"/>`;
        })
        .join('') +
      `<polygon points="${inn.map(p).join(' ')}" fill="${tone(c, 0.3)}"/><polygon points="${p(inn[0]!)} ${p(inn[1]!)} ${p(inn[Math.floor(inn.length / 2)]!)}" fill="#fff" opacity=".28"/>`
    );
  };
  const body =
    power === 'mend'
      ? [
          [-10, -9],
          [10, -9],
          [0, 10],
        ]
          .map(([x, y]) => facets(ring(7, 13.5, 0.3), ring(7, 7, 0.75), x, y))
          .join('')
      : facets(CUT[power].out, CUT[power].in);
  return `<svg viewBox="-32 -32 64 64" aria-hidden="true">${body}</svg>`;
}

// ---- Teaching: one line at a time, only while it is useful, gone for good once the hands have done it --------------
interface Hint {
  id: string;
  when: (w: World, u: GameUi) => boolean;
  text: (k: Record<Verb, string>) => string;
}
const awake = (world: World): Hold | undefined =>
  world.holds.find((hold) => hold.awake && hold.freedAt === undefined);
const HINTS: Hint[] = [
  {
    id: 'move',
    when: (world) => world.top.mode === 'rail',
    text: (k) => `${cap(k.move)} swing round the rail`,
  },
  {
    id: 'throw',
    when: (world, u) => world.top.held.length > 0 && u.knows('catch') && u.since('catch') > 0.25,
    text: (k) => `Let go of ${cap(k.field)} to throw it back`,
  },
  {
    id: 'catch',
    when: (world) =>
      world.top.held.length === 0 &&
      (world.shots.some((shot) => !shot.fromPlayer && shot.power) ||
        world.holds.some((hold) => hold.awake && hold.cells.some((cell) => cell.charge > 0 && cell.power))),
    text: (k) => `Hold ${cap(k.field)} to catch crystal. Never black glass`,
  },
  {
    id: 'flip',
    when: (world, u) => u.knows('let-go') && world.top.mode === 'free' && flipperInReach(world) !== undefined,
    text: (k) => `${cap(k.surge)} flip`,
  },
  {
    id: 'open',
    when: (world, u) => u.knows('shut') && awake(world) !== undefined,
    text: () => 'Shut tight. Strike when the lamps round it light up',
  },
  {
    id: 'wear',
    when: (world, u) => u.count('throw') >= 3 && world.top.held.length > 0 && !world.top.worn,
    text: (k) => `Still holding ${cap(k.field)}, press ${cap(k.wear)} to wear it`,
  },
  {
    id: 'lane-change',
    when: (world, u) => u.count('throw') >= 4 && awake(world) !== undefined && world.top.mode === 'rail',
    text: () => 'Push in or out to change rails',
  },
  {
    id: 'let-go',
    when: (world, u) => world.lands[0]!.done && world.top.mode === 'rail' && !awake(world) && u.calmFor() > 1,
    text: () => 'Push outward to let go of the rail',
  },
  {
    id: 'surge',
    when: (world, u) =>
      world.top.mode === 'free' && !awake(world) && u.knows('let-go') && u.since('let-go') > 0.4,
    text: (k) => `${cap(k.surge)} surge. Bounce off everything`,
  },
];
const DID: Partial<Record<GameEvent['type'], string>> = {
  catch: 'catch',
  throw: 'throw',
  wear: 'wear',
  'lane-change': 'lane-change',
  'let-go': 'let-go',
  surge: 'surge',
  'organ-shut': 'shut',
  'organ-hit': 'open',
};

const FILTERS = `<svg class="defs" aria-hidden="true"><defs>${(
  [
    ['mould', 6, 9, 8, 13],
    ['mould-s', 2, 3.4, 3, 5],
  ] as const
)
  .map(
    ([
      id,
      blur,
      height,
      drop,
      soft,
    ]) => `<filter id="${id}" x="-12%" y="-14%" width="124%" height="140%" color-interpolation-filters="sRGB">
<feGaussianBlur in="SourceAlpha" stdDeviation="${blur}" result="b"/><feTurbulence type="fractalNoise" baseFrequency=".75" numOctaves="2" seed="4" result="n"/><feColorMatrix in="n" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 .1 .1 0 0 0" result="g"/><feComposite in="b" in2="g" operator="arithmetic" k2="1" k3=".55" result="h"/>
<feDiffuseLighting in="h" surfaceScale="${height}" diffuseConstant="1.18" lighting-color="#fff" result="d"><feDistantLight azimuth="236" elevation="54"/></feDiffuseLighting><feComposite in="SourceGraphic" in2="d" operator="arithmetic" k1="1.06" k2=".06" result="c"/><feComposite in="c" in2="SourceAlpha" operator="in" result="face"/>
<feOffset in="SourceAlpha" dy="${drop}" result="o"/><feMorphology in="o" operator="dilate" radius=".6" result="om"/><feFlood flood-color="#1a0828" flood-opacity=".92"/><feComposite in2="om" operator="in" result="side"/><feGaussianBlur in="om" stdDeviation="${soft}" result="sb"/><feOffset in="sb" dy="${drop}" result="so"/><feColorMatrix in="so" values="0 0 0 0 .06 0 0 0 0 .02 0 0 0 0 .1 0 0 0 .5 0" result="shade"/>
<feMerge><feMergeNode in="shade"/><feMergeNode in="side"/><feMergeNode in="face"/></feMerge></filter>`,
  )
  .join('')}</defs></svg>`;

const ARC = 2 * Math.PI * 46 * 0.75;
const DIGITS = 7;
export class GameUi {
  private hud = el('hud');
  private dash = el('dash');
  private tray = el('tray');
  private slots: HTMLElement[] = [];
  private dial = el('dial');
  private fill: SVGElement;
  private knob: SVGElement;
  private times: HTMLElement;
  private acts = el('acts');
  private wear = el('act wear');
  private surge = el('act surge');
  private score = el('score');
  private reels: HTMLElement[] = [];
  private combo = el('combo');
  private gauge = el('gauge');
  private way = el(
    'way',
    '<svg viewBox="-30 -30 60 60"><path d="M0-22Q5-22 8-16L20 9Q23 17 14 17Q6 17 0 12Q-6 17-14 17Q-23 17-20 9L-8-16Q-5-22 0-22z"/></svg>',
  );
  private hint = el('hint');
  private land = el('land');
  private line = el('line', '', 'p');
  private words = el('words');
  private pops: { e: HTMLElement; left: number }[] = [];
  private stick = el('stick', '<i></i>');
  private veil = el('veil');
  private rest = el('rest');
  private front = el('front');
  private end = el('end');
  private root: HTMLElement;
  private input: Input;
  private quiet = matchMedia('(prefers-reduced-motion: reduce)');
  private memo = new Map<HTMLElement, Record<string, string>>();
  private did = new Map<string, { n: number; at: number }>();
  private shown = new Map<string, number>();
  private now = 0;
  private rode = 0;
  private hinting = '';
  private hintFor = 0;
  private hintWait = 1;
  private idle = 0;
  private points = 0;
  private combing = 0;
  private landFor = 0;
  private spoken: { e: HTMLElement; hold: string; left: number }[] = [];
  private gone: { id: string; left: number } | undefined;
  private studs = '';
  private world: World | undefined;
  private device: Input['device'] | '' = '';
  private pick = 0;
  private saved = false;

  constructor(root: HTMLElement, input: Input) {
    this.root = root;
    this.input = input;
    if (matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches)
      input.device = 'touch'; // name thumbs, not keys, before the first touch
    for (let i = 0; i < 3; i++) {
      const element = el('slot');
      this.slots.push(element);
      this.tray.append(element);
    }
    this.dial.innerHTML = `<svg viewBox="-64 -64 128 128"><circle class="base" r="61"/><circle class="track" r="46" pathLength="4"/><circle class="fill" r="46"/><g class="mark">${[SPIN.rest, SPIN.sing].map((v) => `<rect x="-2" y="-57.5" width="4" height="7" rx="2" transform="rotate(${-135 + v * 270})"/>`).join('')}</g><g class="knob"><circle r="33"/><path d="M0-33V-22M28.6 16.5L19 11M-28.6 16.5L-19 11"/></g></svg><b></b>`;
    this.fill = this.dial.querySelector('.fill')!;
    this.knob = this.dial.querySelector('.knob')!;
    this.times = this.dial.querySelector('b')!;
    this.dial.setAttribute('role', 'meter');
    this.dial.setAttribute('aria-label', 'Spin');
    const reels = el('reels');
    for (let i = 0; i < DIGITS; i++) {
      const element = el('reel', '<i>0<br>1<br>2<br>3<br>4<br>5<br>6<br>7<br>8<br>9</i>', 'span');
      this.reels.push(element);
      reels.append(element);
    }
    this.score.append(reels, this.combo);
    this.surge.innerHTML = `<kbd>Z</kbd>`;
    this.acts.append(this.surge, this.wear);
    this.dash.append(this.tray, this.dial, this.acts);
    for (let i = 0; i < 5; i++) {
      const element = el('pop', '', 'span');
      this.pops.push({ e: element, left: 0 });
      this.words.append(element);
    }
    this.hud.append(
      this.words,
      this.way,
      this.stick,
      this.dash,
      this.score,
      this.gauge,
      this.hint,
      this.land,
    );
    root.innerHTML = FILTERS;
    root.append(this.veil, this.hud, this.line, this.rest, this.front, this.end);
    this.hint.setAttribute('role', 'status');
    this.line.setAttribute('role', 'status');
    for (const element of [
      this.hint,
      this.land,
      this.line,
      this.rest,
      this.front,
      this.end,
      this.way,
      this.veil,
      this.combo,
    ])
      this.put(element, 'on', '0');
  }
  // Write to the page only when something changed.
  private put(element: HTMLElement, key: string, value: string): void {
    let m = this.memo.get(element);
    if (!m) this.memo.set(element, (m = {}));
    if (m[key] === value) return;
    m[key] = value;
    if (key === 'html') element.innerHTML = value;
    else if (key.startsWith('--')) element.style.setProperty(key, value);
    else element.dataset[key] = value;
  }
  private jolt(element: HTMLElement, cls: string): void {
    if (this.quiet.matches) return;
    element.classList.remove(cls);
    void element.offsetWidth;
    element.classList.add(cls);
  }
  knows(id: string): boolean {
    return this.did.has(id);
  }
  count(id: string): number {
    return this.did.get(id)?.n ?? 0;
  }
  since(id: string): number {
    return this.now - (this.did.get(id)?.at ?? this.now);
  }
  /** Seconds since any Hold was awake. */
  calmFor(): number {
    return this.idle;
  }
  private learn(id: string): void {
    const d = this.did.get(id);
    if (d) d.n++;
    else this.did.set(id, { n: 1, at: this.now });
  }

  // ---- title, pause, end
  get choice(): 'new' | 'continue' {
    return this.saved && this.pick === 0 ? 'continue' : 'new';
  }
  private logo(): string {
    return `<h1 aria-label="Unstill">${[...'UNSTILL'].map((c, i) => `<span class="${i < 2 ? 'un' : 'still'}" style="--i:${i}" aria-hidden="true"><b>${c}</b></span>`).join('')}</h1>`;
  }
  private legend(): string {
    const k = KEYS[this.input.device];
    return `<ul class="legend"><li>${cap(k.move)}<span>ride, steer</span></li><li>${cap(k.surge)}<span>surge, flip</span></li><li>${cap(k.field)}<span>catch, let go to throw</span></li><li>${cap(k.wear)}<span>wear it instead</span></li></ul>`;
  }
  title(hasSave: boolean): void {
    this.saved = hasSave;
    this.pick = 0;
    this.put(this.end, 'on', '0');
    this.put(this.line, 'on', '0');
    this.put(this.rest, 'on', '0');
    this.root.dataset.phase = 'title';
    this.put(this.front, 'on', '1');
    this.drawTitle();
  }
  private drawTitle(): void {
    this.device = this.input.device;
    const row = (i: number, label: string): string =>
      `<button data-i="${i}"${i === this.pick ? ' aria-current="true"' : ''}><span>${label}</span>${this.device === 'touch' ? '' : cap(KEYS[this.device as Input['device']].field)}</button>`;
    this.front.innerHTML = `${this.logo()}<p>${PITCH}</p><nav>${this.saved ? row(0, 'Continue') + row(1, 'Begin again') : row(0, 'Begin')}</nav>${this.legend()}`;
    this.front.querySelectorAll<HTMLElement>('button').forEach((element) => {
      element.addEventListener('pointerenter', () => this.choose(Number(element.dataset.i)));
      element.addEventListener('click', () => {
        this.choose(Number(element.dataset.i));
        this.input.onPress();
      });
    });
  }
  private choose(i: number): void {
    if (!this.saved || i === this.pick) return;
    this.pick = i;
    this.front.querySelectorAll('nav button').forEach((b, n) => {
      if (n === i) b.setAttribute('aria-current', 'true');
      else b.removeAttribute('aria-current');
    });
  }
  key(code: string, world: World): void {
    if (world.phase === 'title' && (code === 'ArrowUp' || code === 'ArrowDown'))
      this.choose(this.pick ? 0 : 1);
  }
  paused(on: boolean): void {
    this.put(this.rest, 'on', on ? '1' : '0');
    if (!on) return;
    const k = KEYS[this.input.device];
    this.rest.innerHTML = `<div class="slab"><h2>Paused</h2>${this.legend()}<p>${this.input.device === 'touch' ? 'Tap to go on' : `<span>${cap(k.field)} go on</span>${this.input.device === 'keys' ? `<span>${cap('M')} sound</span>` : ''}`}</p></div>`;
  }

  // ---- every frame
  update(world: World, events: readonly GameEvent[], dt: number, project: Project): void {
    if (world !== this.world) this.fresh(world);
    this.now += dt;
    if (this.root.dataset.phase !== world.phase) this.root.dataset.phase = world.phase;
    this.put(this.root, 'device', this.input.device);
    if (world.phase === 'title') {
      if (this.device !== this.input.device) this.drawTitle();
      return;
    }
    this.put(this.front, 'on', '0');
    this.idle = awake(world) ? 0 : this.idle + dt;
    for (const event of events) {
      const did = DID[event.type];
      if (did) this.learn(did);
      if (event.type === 'word') this.say(world, event.holdId, event.word);
      else if (event.type === 'enter') this.name(event.land);
      else if (event.type === 'part' && event.kind === 'flipper' && event.speed > 200) this.learn('flip');
      else if (event.type === 'score') {
        if (event.points >= 1500) this.pop(event.points, event.x, event.y, project);
      } else if (event.type === 'freed') {
        this.gone = { id: event.holdId, left: 1.8 };
        const s = LETS_GO[event.holdId];
        this.put(this.line, 'html', s ?? '');
      } else if (event.type === 'hit') this.jolt(this.dial, 'hurt');
      else if (event.type === 'singing') this.jolt(this.dial, 'sing');
      else if (event.type === 'no-surge') this.jolt(this.surge, 'no');
      else if (event.type === 'organ-hit') this.jolt(this.gauge, 'hit');
      else if (event.type === 'reset' && this.gone) this.gone = undefined;
    }
    this.pilot(world);
    this.points_(world, dt);
    this.strength(world, dt);
    this.pointer(world, project);
    this.speech(world, dt, project);
    this.hints(world, dt);
    this.thumb();
    if (this.landFor > 0 && (this.landFor -= dt) <= 0) this.put(this.land, 'on', '0');
    this.put(this.veil, 'on', world.phase === 'down' && world.phaseTime > TOPPLE_TIME - 0.45 ? '1' : '0');
    this.put(
      this.line,
      'on',
      world.phase === 'freeing' &&
        world.phaseTime > 1.3 &&
        world.phaseTime < FREEING_TIME - 0.35 &&
        this.line.innerHTML
        ? '1'
        : world.phase === 'ending' && world.phaseTime > 5.5
          ? '2'
          : '0',
    );
    if (world.phase === 'ending') this.ending(world);
  }
  private fresh(world: World): void {
    this.world = world;
    this.did.clear();
    this.shown.clear();
    this.hintWait = 0.8;
    this.hinting = '';
    this.rode = 0;
    this.idle = 0;
    this.points = world.score;
    this.combing = 0;
    this.gone = undefined;
    this.studs = '';
    this.landFor = 0;
    for (const s of this.spoken) s.e.remove();
    this.spoken = [];
    for (const p of this.pops) {
      p.left = 0;
      p.e.dataset.on = '0';
    }
    for (const element of [this.hint, this.land, this.line, this.end, this.veil, this.combo])
      this.put(element, 'on', '0');
    this.put(this.line, 'html', '');
    this.reel(world.score);
    if (world.holds.some((hold) => hold.freedAt !== undefined))
      for (const id of ['move', 'catch', 'throw', 'lane-change', 'wear', 'open', 'let-go']) this.learn(id);
    if (world.phase !== 'title') this.name(world.currentLand);
  }
  private name(landId: LandId): void {
    this.land.textContent = NAME[landId];
    this.land.style.setProperty('--c', LAND_LOOK[landId].ridge);
    this.put(this.land, 'on', '1');
    this.landFor = 2.8;
  }

  // ---- you
  private pilot(world: World): void {
    const top = world.top;
    const k = KEYS[this.input.device];
    const v = Math.round(top.spin * 200) / 200;
    this.fill.style.strokeDasharray = `${(v * ARC).toFixed(1)} 999`;
    this.knob.style.transform = `rotate(${(((this.quiet.matches ? 0 : top.totalTurn * 0.16) * 57.3) % 360).toFixed(0)}deg)`;
    this.put(this.times, 'html', `<small>×</small>${spinMultiplier(world)}`);
    this.put(this.dial, 'state', top.spin >= SPIN.sing ? 'sing' : top.spin < 0.2 ? 'low' : '');
    this.dial.setAttribute('aria-valuenow', String(Math.round(v * 100)));
    this.slots.forEach((element, i) => {
      const h = top.held[i];
      const key = h ? h.power + (h.hot ? '!' : '') : '';
      if ((this.memo.get(element)?.gem ?? '-') === key) return;
      this.put(element, 'gem', key);
      element.innerHTML = h ? gem(h.power) : '';
      element.dataset.hot = h?.hot ? '1' : '0';
      if (h) this.jolt(element, 'in');
    });
    const last = top.held[top.held.length - 1];
    const touch = this.input.device === 'touch';
    const worn =
      top.worn && top.worn.power !== 'bore' && top.worn.power !== 'burst' ? top.worn.power : undefined;
    this.put(this.wear, 'state', last ? 'ready' : worn ? 'worn' : '');
    this.put(this.wear, '--c', last || worn ? POWER_COLOR[last?.power ?? worn!] : 'transparent');
    this.put(
      this.wear,
      'html',
      last
        ? `${touch ? '' : cap(k.wear)}<span>${WORN[last.power]}</span>`
        : worn
          ? `<span>${WORN[worn]} on</span>`
          : touch
            ? ''
            : cap(k.wear),
    );
    if (!touch) this.put(this.surge, 'html', cap(k.surge));
    const ready = Math.round((1 - Math.min(1, top.surgeCooldown / 2.2)) * 24) / 24;
    this.put(this.surge, '--ready', String(ready));
    this.put(this.surge, 'state', ready >= 1 ? 'ready' : '');
  }
  private thumb(): void {
    const q = this.input.stick;
    this.put(this.stick, 'on', q ? '1' : '0');
    if (q) {
      this.stick.style.transform = `translate(${q.x}px, ${q.y}px)`;
      (this.stick.firstElementChild as HTMLElement).style.transform =
        `translate(${q.dx * 40}px, ${q.dy * 40}px)`;
    }
  }

  // ---- points: reels that spin up after what you have earned
  private reel(n: number): void {
    const text = String(Math.min(9999999, Math.floor(n))).padStart(DIGITS, '0');
    const lead = text.search(/[1-9]/);
    this.reels.forEach((element, i) => {
      this.put(element, '--n', text[i]!);
      this.put(element, 'dim', lead < 0 || i < lead ? '1' : '0');
    });
  }
  private points_(world: World, dt: number): void {
    if (this.points < world.score) {
      const gap = world.score - this.points;
      this.points = Math.min(world.score, this.points + Math.max(60 * dt * 10, gap * Math.min(1, dt * 5)));
      this.reel(Math.floor(this.points / 10) * 10);
      if (gap < 12) {
        this.points = world.score;
        this.reel(this.points);
      }
    }
    if (world.combo !== this.combing) {
      if (world.combo > this.combing && world.combo > 1) {
        this.put(this.combo, 'html', `<b>${world.combo}</b> in the air`);
        this.jolt(this.combo, 'up');
      }
      this.combing = world.combo;
      this.put(this.combo, 'on', world.combo > 1 ? '1' : '0');
    }
    for (const p of this.pops) if (p.left > 0 && (p.left -= dt) <= 0) p.e.dataset.on = '0';
  }
  private pop(n: number, x: number, y: number, project: Project): void {
    const p = this.pops.reduce((a, b) => (a.left <= b.left ? a : b));
    const q = project(x, y, 70);
    p.e.textContent = n.toLocaleString('en');
    p.e.style.setProperty('--x', `${Math.round(q.x)}px`);
    p.e.style.setProperty('--y', `${Math.round(q.y)}px`);
    p.left = 1;
    p.e.dataset.on = '0';
    void p.e.offsetWidth;
    p.e.dataset.on = '1';
  }

  // ---- them
  private strength(world: World, dt: number): void {
    if (this.gone && (this.gone.left -= dt) <= 0) this.gone = undefined;
    const hold =
      world.holds.find((otherHold) => otherHold.id === this.gone?.id) ??
      (world.phase === 'play' || world.phase === 'down' ? awake(world) : undefined);
    this.put(this.gauge, 'on', hold ? '1' : '0');
    if (!hold) return;
    const key = `${hold.id}${hold.organ.maxHp}`;
    if (this.studs !== key) {
      this.studs = key;
      this.gauge.innerHTML = '<i></i>'.repeat(hold.organ.maxHp);
      this.gauge.style.setProperty('--c', LAND_LOOK[hold.land].hold);
      this.gauge.style.setProperty('--n', String(hold.organ.maxHp));
      this.put(this.gauge, 'hp', '');
      this.gauge.setAttribute('role', 'meter');
      this.gauge.setAttribute('aria-label', 'Hold');
    }
    const hp = Math.ceil(hold.organ.hp);
    if (this.memo.get(this.gauge)?.hp !== String(hp)) {
      this.put(this.gauge, 'hp', String(hp));
      for (let i = 0; i < this.gauge.children.length; i++)
        (this.gauge.children[i] as HTMLElement).dataset.out = i >= hp ? '1' : '0';
      this.gauge.setAttribute('aria-valuenow', String(hp));
    }
  }
  /** The next Hold, when it is off the edge of the picture: a tab on the rim, in its colour. */
  private pointer(world: World, project: Project): void {
    const hold = world.phase === 'play' && !awake(world) ? nextHold(world) : undefined;
    if (!hold) {
      this.put(this.way, 'on', '0');
      return;
    }
    const q = project(hold.x, hold.y, 40);
    const t = project(world.top.x, world.top.y, 20);
    const W = innerWidth;
    const H = innerHeight;
    const on = q.x > 60 && q.x < W - 60 && q.y > 60 && q.y < H - 60;
    if (on) {
      this.put(this.way, 'on', '0');
      return;
    }
    // Behind the lens a projection turns inside out, so the bearing comes from the ground.
    const e = project(
      world.top.x + (hold.x - world.top.x) * 0.08,
      world.top.y + (hold.y - world.top.y) * 0.08,
      20,
    );
    const dx = e.x - t.x;
    const dy = e.y - t.y;
    const d = Math.hypot(dx, dy) || 1;
    const cx = W / 2;
    const cy = H / 2;
    const k = Math.min((cx - 52) / Math.abs(dx || 1e-3), (cy - 58) / Math.abs(dy || 1e-3));
    const low = dy > 0 && Math.abs(dx * k) < 260 && W > 760 ? 118 : 0;
    this.put(this.way, 'on', '1');
    this.put(this.way, '--c', LAND_LOOK[hold.land].hold);
    this.way.style.transform = `translate(${(cx + dx * k).toFixed(0)}px, ${(cy + dy * k - low).toFixed(0)}px) rotate(${(Math.atan2(dx / d, -dy / d) * 57.3).toFixed(0)}deg)`;
  }
  /** One word at a time, standing over whoever said it. */
  private say(world: World, id: string, word: string): void {
    for (const s of this.spoken)
      if (s.hold === id && s.left > 0.25) {
        s.left = 0.25;
        s.e.dataset.on = '0';
      }
    const hold = world.holds.find((otherHold) => otherHold.id === id);
    if (!hold) return;
    const element = el('word', `<b>${word}</b>`);
    element.style.setProperty('--c', LAND_LOOK[hold.land].holdGlow);
    element.dataset.on = '1';
    this.words.append(element);
    this.spoken.push({ e: element, hold: id, left: 1.9 });
  }
  private speech(world: World, dt: number, project: Project): void {
    this.spoken = this.spoken.filter((s) => {
      s.left -= dt;
      if (s.left < 0.3) s.e.dataset.on = '0';
      if (s.left <= 0) {
        s.e.remove();
        return false;
      }
      const hold = world.holds.find((otherHold) => otherHold.id === s.hold)!;
      const p = project(hold.x, hold.y, 150);
      s.e.style.visibility = p.x > 0 && p.x < innerWidth && p.y > -40 && p.y < innerHeight ? '' : 'hidden';
      s.e.style.transform = `translate(${Math.min(innerWidth - 130, Math.max(130, p.x)).toFixed(1)}px, ${Math.max(120, p.y).toFixed(1)}px)`;
      return true;
    });
  }

  private hints(world: World, dt: number): void {
    if (
      world.phase === 'play' &&
      world.top.mode === 'rail' &&
      Math.hypot(world.top.vx, world.top.vy) > 120 &&
      (this.rode += dt) > 0.9 &&
      !this.knows('move')
    )
      this.learn('move');
    const now =
      world.phase === 'play'
        ? HINTS.find((h) => !this.knows(h.id) && (this.shown.get(h.id) ?? 0) < 3 && h.when(world, this))
        : undefined;
    const id = now?.id ?? '';
    if (this.hinting) {
      this.hintFor += dt;
      const over = this.hintFor > 8;
      if (id === this.hinting && !over) return;
      if (!over && !this.knows(this.hinting) && this.hintFor < 1.5 && world.phase === 'play' && !id) return;
      if (over) this.shown.set(this.hinting, (this.shown.get(this.hinting) ?? 0) + 1);
      this.hinting = '';
      this.put(this.hint, 'on', '0');
      this.hintWait = over ? 6 : 0.4;
      return;
    }
    if ((this.hintWait -= dt) > 0 || !now) return;
    this.hinting = id;
    this.hintFor = 0;
    this.hint.innerHTML = now.text(KEYS[this.input.device]);
    this.put(this.hint, 'on', '1');
  }
  // ---- the end: the name again, and this time all of it moves
  private ending(world: World): void {
    if (world.phaseTime > 5.4) this.put(this.line, 'html', END);
    if (world.phaseTime < 12 || this.end.dataset.on === '1') return;
    const m = Math.floor(world.time / 60);
    const s = String(Math.floor(world.time % 60)).padStart(2, '0');
    this.end.innerHTML = `${this.logo()}<p><span>${world.score.toLocaleString('en')}</span><span>${m}:${s}</span>${this.input.device === 'touch' ? '<span>Tap to spin on</span>' : `<span>${cap(KEYS[this.input.device].field)} spin on</span>`}</p>`;
    this.put(this.end, 'on', '1');
  }
}
