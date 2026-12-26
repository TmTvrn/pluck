// The Bud at fixed moments of its rhythm.
const w = globalThis.__white;
let at = { x: 0, y: 700 };
const hold = (world) => {
  Object.assign(world.top, at, { vx: 0, vy: 0, safe: 0.1 });
  return {};
};
const park = (x, y) => {
  at = { x, y };
};
const go = ({ x, y }) => {
  const r = 490;
  at = { x: x * r, y: y * r };
  w.step(0.02, hold);
};
const until = (mood, first = 1.6) => {
  w.world.phase = 'play';
  w.step(first, hold);
  for (let i = 0; i < 800 && w.game.creature.flower.mood !== mood; i++) w.step(1 / 60, hold);
};
const wound = (n) => {
  w.world.phase = 'play';
  w.step(0.1, hold);
  while (w.world.boss.wounds < n) w.game.creature.wound();
};

/** `until(mood)` plays on, with the top parked, until the flower is in that mood. */
export const scenes = {
  shut() {
    wound(1);
    park(-300, 480);
    until('shut');
    w.step(1.2, hold);
  },
  swelling() {
    park(-300, 480);
    until('swelling', 0.6);
    w.step(0.72, hold);
  },
  open() {
    park(-240, 440);
    until('open');
    w.step(0.9, hold);
  },
  three() {
    wound(2);
    park(-330, 500);
    until('swelling');
    w.step(1.05, hold);
  },
  bloom() {
    wound(2);
    park(-330, 500);
    until('open');
    w.step(0.8, hold);
  },
  torn() {
    wound(2);
    park(-330, 500);
    until('open');
    w.step(0.4, hold);
    go({ x: -0.55, y: 0.83 });
    w.step(0.2, { x: 0.55, y: -0.83, dash: true });
  },
  flung() {
    wound(2);
    park(-330, 500);
    until('open');
    w.step(0.4, hold);
    go({ x: -0.55, y: 0.83 });
    w.step(0.2, { x: 0.55, y: -0.83, dash: true });
    w.step(0.32, hold);
  },
  folding() {
    wound(1);
    park(-300, 480);
    until('folding');
    w.step(0.72, hold);
  },
  freed() {
    wound(2);
    park(-240, 400);
    w.world.boss.life = 1;
    until('open');
    w.step(0.2, hold);
    w.world.shots.push({ id: 9999, kind: 'thrown', x: 0, y: 140, vx: 0, vy: -900, r: 13, life: 1, age: 0 });
    w.step(4.2);
  },
};

export const runs = {
  /** Only the fight. */
  'run-bud': {
    lasts: 4.1,
    many: 30,
    async begin({ seed = 1 }) {
      const { play } = await import('/test/lands/garden/bot.ts');
      w.start(seed);
      Object.assign(w.world.top, { x: 0, y: 700 });
      return () => play({ world: w.world, flower: w.game.creature.flower });
    },
  },
};

export const tools = { park, hold, go, until, wound };
