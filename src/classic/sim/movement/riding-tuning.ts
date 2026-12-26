/** Every number the hands can feel on a rail. Speeds are units a second, rates are per second, angles are radians. */
export const RIDING_TUNING = {
  /** Speed along any rail; tight rails are limited by `turn` (rad/s) so they do not blur. */
  cruise: 440,
  turn: 3.6,
  gather: 9,
  reverse: 15,
  /** Momentum above cruise bleeds slowly, so a surge or a fast latch is worth having. */
  bleed: 1.2,
  bleedInSurge: 0.4,
  max: 820,
  /** Seconds it takes a riding top to lose most of its way with no arrow held: at rest, in a glide, on a ramp. */
  coast: 0.2,
  glide: 0.6,
  ramp: 4,
  /** The bore's dash, along a rail. */
  dash: 900,
  /** Seconds a hop between lanes takes, and how long another asked for meanwhile is remembered. */
  hop: 0.17,
  buffer: 0.2,
  /** Half-widths of "that arrow means in or out". Letting go costs more, so it asks for a truer push. */
  lane: (35 * Math.PI) / 180,
  letGo: (30 * Math.PI) / 180,
  pair: (26 * Math.PI) / 180,
  /** Two rails this close together are one place: an arrow carries you across. `ask` is for a press made there. */
  touch: 18,
  touchAsk: 40,
  /** Letting go keeps the swing and a little more, and kicks you off the rail at this speed. */
  sling: 1.12,
  kick: 290,
  /** How much of a pull along the rail is felt. */
  pull: 0.22,
} as const;
