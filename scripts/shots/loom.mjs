// The Loom, its threads and the Weaver.
import { paint } from './tools.mjs';

const w = globalThis.__white;
const weaver = () => w.game.creature;
const calm = (world) => {
  world.boss.bored = 0;
  world.top.safe = Math.max(world.top.safe, 0.05);
  return {};
};
const settle = (x, y) => {
  const hold = (world) => {
    Object.assign(world.top, { x, y, vx: 0, vy: 0, safe: 0.1 });
    if (world.boss.mood !== 'asleep') world.boss.rest = 9;
    return {};
  };
  w.step(1.3, hold);
  Object.assign(w.world.top, { x, y, vx: 0, vy: 0, safe: 0 });
};
const fight = (wounds) => {
  w.world.foes.length = 0;
  Object.assign(w.world.top, { x: 0, y: 640 });
  w.world.boss.wounds = wounds;
  w.world.boss.full = 1 - wounds / 3;
  w.step(1.75, calm);
  weaver().toKnit = wounds + 1 - weaver().coats.length;
  w.step(2.6, (world) => {
    Object.assign(world.top, { x: 0, y: 640, vx: 0, vy: 0, safe: 0.1 });
    world.boss.rest = 9;
    return {};
  });
};
const undo = (left) => {
  while (weaver().coats.length > left) weaver().loosen(weaver().coats.at(-1), 2, true);
};
const haul = (seconds) => {
  const t = weaver().tail,
    at = Math.atan2(t.b.y, t.b.x);
  settle(Math.cos(at + 0.35) * 480, Math.sin(at + 0.35) * 480);
  w.step(0.5 + seconds, (world) => {
    world.top.safe = 0.05;
    world.boss.rest = 9;
    return { x: Math.sin(at), y: -Math.cos(at) };
  });
};

export const before = (name) => {
  if (name !== 'title') w.world.phase = 'play';
};

/** `settle(x, y)` parks you there until the camera has come; `fight(wounds)` wakes the Weaver with that many wounds. */
export const scenes = {
  title() {
    w.world.phase = 'title';
    w.step(0.5);
  },
  shore() {
    settle(-690, 8560);
    w.step(0.3, { y: -1 });
  },
  draw() {
    settle(-685, 8300);
    w.step(0.95, { y: -1 });
  },
  arrow() {
    settle(-685, 8180);
    w.step(0.9, { y: 1 });
    w.step(0.2, {});
  },
  parted() {
    settle(-685, 8300);
    w.step(3.75, { y: -1 });
  },
  yard() {
    paint(420, 7300, 520);
    settle(420, 7690);
    w.step(0.6, { x: -0.3 });
  },
  flick() {
    paint(420, 7300, 520);
    settle(420, 7640);
    w.step(0.75, { y: -1 });
    w.step(0.12, {});
  },
  crossing() {
    settle(-160, 6420);
    w.step(0.4, { x: 0.5, y: -0.5 });
  },
  loft() {
    paint(-620, 5350, 420);
    settle(-620, 5480);
    w.step(0.8, calm);
  },
  drop() {
    paint(-620, 5350, 420);
    settle(-620, 5010);
    w.step(1.6, calm);
  },
  hall() {
    paint(330, 3350, 420);
    settle(200, 3440);
    w.step(1.7, calm);
  },
  walk() {
    paint(900, 2050, 420);
    settle(880, 2210);
    w.step(0.4, { y: -1 });
  },
  squeeze() {
    settle(420, 1120);
    w.step(1.2, calm);
  },
  asleep() {
    settle(60, 740);
    w.step(0.2, calm);
  },
  waking() {
    settle(40, 560);
    w.step(1.4, calm);
  },
  first() {
    fight(0);
    settle(-330, 470);
    w.step(0.9, calm);
  },
  pull() {
    fight(0);
    haul(1.2);
  },
  hoop() {
    fight(1);
    settle(0, 520);
    weaver().next = ['hoop'];
    w.world.boss.rest = 0;
    w.step(1.05, calm);
  },
  hooped() {
    fight(1);
    settle(0, 640);
    weaver().next = ['hoop'];
    w.world.boss.rest = 0;
    w.step(1.6, calm);
  },
  stamp() {
    fight(1);
    settle(200, 460);
    weaver().next = ['stamp', 'stamp'];
    w.world.boss.rest = 0;
    w.step(0.85, calm);
  },
  three() {
    fight(2);
    settle(-60, 600);
    w.step(0.5, calm);
  },
  undone() {
    fight(2);
    settle(-60, 480);
    undo(2);
    w.step(0.5, calm);
  },
  bare() {
    fight(1);
    settle(0, 420);
    undo(0);
    w.step(1.6, calm);
  },
  freed() {
    fight(2);
    settle(0, 520);
    undo(0);
    weaver().wound();
    w.step(3.4, {});
  },
  rug() {
    fight(2);
    settle(0, 620);
    undo(0);
    weaver().wound();
    w.step(6.6, {});
  },
};

export const runs = {
  run: {
    lasts: 4.1,
    many: 60,
    async begin({ seed = 2 }) {
      const { Bot } = await import('/test/lands/loom/bot.ts');
      const bot = new Bot(1, seed);
      w.start(seed);
      return () => bot.play(w.game);
    },
  },
};

export const tools = { calm, settle, paint, fight, undo, haul };
