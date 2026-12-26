// What only stands in the way.
import type { PartBehaviour } from './part-behaviour.ts';
import { always, sendOff } from './part-behaviour.ts';

/** Seconds before leaning or sliding on one is heard again. */
const LEANING_REST = 0.35;

/** Steel: a glancing touch becomes a slide at the same speed; a square one rings and springs back. */
export const wall: PartBehaviour = {
  isSolid: always,
  rest: LEANING_REST,
  bounce(_, bounce) {
    const { body, closing } = bounce;
    const { nx, ny } = bounce.contact;
    const speed = Math.hypot(body.vx, body.vy) || 1;
    if (closing / speed >= 0.6) {
      sendOff(bounce, closing * 0.55);
      return;
    }
    const alongX = -ny;
    const alongY = nx;
    const along = body.vx * alongX + body.vy * alongY;
    const outward = Math.min(30, closing * 0.1);
    const slide = Math.sign(along || 1) * Math.sqrt(Math.max(0, speed * speed - outward * outward));
    body.vx = alongX * slide + nx * outward;
    body.vy = alongY * slide + ny * outward;
  },
};

export const post: PartBehaviour = {
  isSolid: always,
  bounce: (_, bounce) => sendOff(bounce, Math.max(60, bounce.closing * 0.88)),
};

/**
 * A soft skin that gives most of a blow back. With a bank it is a wall until that bank is cleared, then open for good
 * (state 1). Without one it is one-way, letting through whatever crosses to the left of x,y -> x2,y2 (side 1) or to its right (-1).
 */
export const gate: PartBehaviour = {
  isSolid: (part, dx, dy) =>
    part.bank ? part.state < 1 : (dx * (part.y2 - part.y) - dy * (part.x2 - part.x)) * (part.side ?? 1) <= 0,
  rest: LEANING_REST,
  bounce: (_, bounce) => sendOff(bounce, Math.max(40, bounce.closing * 0.75)),
};
