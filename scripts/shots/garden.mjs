// The Shy Garden: its places, its flowers and winds, and its thieves. The Bud by itself is in bud.mjs.
import { paint } from './tools.mjs';

const w = globalThis.__white;
const at = (x, y, vx = 0, vy = 0) => Object.assign(w.world.top, { x, y, vx, vy, safe: 0.2 });
const play = (seconds, push = {}) => w.step(seconds, () => push);
const only = (id) => {
  w.world.foes = w.world.foes.filter((foe) => foe.id === id);
};
const until = (kind, mood) => {
  if (typeof kind === 'function') {
    for (let i = 0; i < 400 && !kind(); i++) w.step(1 / 120, () => mood);
    return;
  }
  const { x, y } = w.world.top;
  for (let i = 0; i < 700 && !w.world.foes.some((foe) => foe.kind === kind && foe.mood === mood); i++)
    w.step(1 / 60, () => (at(x, y), {}));
};
const wake = (x, y, r) => {
  paint(x, y, r * 1.5);
  w.step(0.5);
};
const win = (which) => {
  const h = w.game.country.land.hollows[which];
  const { x, y } = w.world.top;
  for (let i = 0; i < 40 && w.world.clearedAt[which] < 0; i++) {
    for (const foe of w.world.foes)
      if (Math.hypot(foe.home.x - h.x, foe.home.y - h.y) < 800) {
        foe.life = 0.1;
        w.world.shots.push({
          id: 5e6 + i * 50 + w.world.shots.length,
          kind: 'thrown',
          x: foe.x,
          y: foe.y,
          vx: 0,
          vy: -10,
          r: 13,
          life: 1,
          age: 0,
        });
      }
    w.step(1 / 30, () => (at(x, y), {}));
  }
};
const bud = (wounds) => {
  const { flower } = w.game.creature;
  w.world.foes = [];
  at(0, 560);
  w.step(0.1);
  for (let i = 0; i < 40 && w.world.boss.wounds < wounds; i++) {
    if (flower.mood === 'open') {
      w.world.boss.life = 0.1;
      w.world.shots.push({
        id: 7e6 + i,
        kind: 'thrown',
        x: 0,
        y: 100,
        vx: 0,
        vy: -10,
        r: 13,
        life: 1,
        age: 0,
      });
    }
    w.step(0.4, () => (at(0, 660), {}));
  }
  w.step(2.6, () => (at(0, 660), {}));
  w.world.shots.length = 0;
  Object.assign(flower, { mood: 'shut', since: 0 });
  w.world.top.blades.fill(true);
};
let from = { x: 0, y: 1 };
const inward = () => ({ x: -from.x, y: -from.y });
const rim = (i) => {
  const angle = [0.62, 2.52, 3.77, 5.65][i];
  from = { x: Math.cos(angle), y: Math.sin(angle) };
  w.step(0.6, () => (at(0, 700), {}));
  at(from.x * 705, from.y * 705, from.x * 500, from.y * 500);
};

export const before = (name) => {
  if (name === 'title') return;
  w.world.phase = 'play';
  w.step(0.6);
};

/** `at` puts you somewhere, `play` pushes something for a while, `wake` gives the ground its colour. */
export const scenes = {
  title() {
    w.step(0.4);
  },
  cove() {
    at(-950, 8260);
    play(1.4);
  },
  held() {
    at(-938, 8060, 0, -420);
    play(0.31, { y: -1 });
  },
  toss() {
    at(-938, 8060, 0, -420);
    play(0.78, { y: -1 });
  },
  land() {
    at(-938, 8060, 0, -420);
    play(1.42, { y: -1 });
  },
  glade() {
    at(-300, 7430, 500, 60);
    play(0.9);
  },
  gladeAwake() {
    wake(300, 7500, 700);
    at(-300, 7430, 500, 60);
    play(0.9);
  },
  puff() {
    only(-201);
    at(1180, 7480);
    play(1.4);
  },
  sneeze() {
    only(-201);
    at(870, 7300);
    until('sneezer', 'warning');
    play(0.85);
  },
  sneezed() {
    only(-201);
    at(870, 7300);
    until('sneezer', 'dizzy');
    play(0.1);
  },
  bells() {
    at(880, 6650, 0, -100);
    play(1.2);
  },
  bellsAwake() {
    wake(880, 6250, 800);
    at(880, 6500, 0, -100);
    play(1.2);
  },
  won() {
    at(880, 6450);
    play(0.4);
    win(0);
    play(2.2, { x: 0.01 });
  },
  terrace() {
    at(60, 5830);
    play(1);
  },
  gardener() {
    only(-220);
    at(120, 5790);
    until('gardener', 'warning');
    play(0.6);
  },
  tossed() {
    only(-220);
    at(-60, 5770);
    w.world.foes[0].x = 130;
    w.world.foes[0].y = 5775;
    w.step(0.1);
    Object.assign(w.world.foes[0], { x: 60, y: 5780, vx: -500, vy: 0, mood: 'charging', since: 0 });
    play(0.36);
  },
  belly() {
    only(-220);
    at(-60, 5770);
    Object.assign(w.world.foes[0], { x: 60, y: 5780, vx: -500, vy: 0, mood: 'charging', since: 0 });
    play(1.1);
  },
  kite() {
    only(-221);
    at(120, 5300);
    play(0.35);
  },
  round() {
    at(-820, 4900, 300, 0);
    play(1.4);
  },
  roundAwake() {
    wake(-820, 4350, 780);
    at(-820, 4900, 300, 0);
    play(1.4);
  },
  roundWon() {
    at(-820, 4900);
    play(0.4);
    win(1);
    play(2.4, { x: 0.01 });
  },
  lawn() {
    at(760, 2950);
    play(1.4);
  },
  lawnAwake() {
    wake(760, 2650, 800);
    at(760, 2950);
    play(1.4);
  },
  lawnWon() {
    at(760, 2900);
    play(0.4);
    win(2);
    play(3, { x: 0.01 });
  },
  pool() {
    at(-280, 1750);
    play(1);
  },
  squeeze() {
    at(-560, 1130);
    play(1);
  },
  bowl() {
    at(-300, 720);
    play(0.5);
  },
  first() {
    at(-300, 7280, 500, 0);
    play(1.75, { x: 1 });
  },
  rim() {
    bud(0);
    rim(0);
    play(0.1, inward());
  },
  pounce() {
    bud(0);
    rim(0);
    play(0.75, inward());
  },
  pounced() {
    bud(0);
    rim(0);
    until(() => w.world.boss.life < 40, inward());
    play(0.06);
  },
  breezy() {
    bud(1);
    at(0, 660, 300, 0);
    play(1.2, { x: 1 });
  },
  sigh() {
    bud(2);
    w.game.creature.flower.since = 0;
    at(0, 480);
    play(1.05, { x: 0.01 });
  },
  open3() {
    bud(2);
    at(-480, 160);
    play(4.2, { x: 0.01 });
  },
};

export const runs = {
  run: {
    lasts: 3.3,
    many: 48,
    async begin({ seed = 2, skill = 'skilled' }) {
      const { Wanderer } = await import('/test/lands/garden/wanderer.ts');
      const bot = new Wanderer(skill, seed);
      w.start(seed, 'garden');
      return () => bot.play(w.world);
    },
  },
};

export const tools = { at, play, only, until, wake, win, bud, inward, rim };
