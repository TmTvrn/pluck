// Every number of the Carousel. It has no end: it gets faster until it throws you off.

export const RINK = {
  /** So many falls and it is over. A whole turn, all seven floors, gives one back, but only so often. */
  falls: 3,
  spares: 1,
  /** What the thieves of a round are worth together: at first, for each round, and at most. */
  first: 5,
  each: 1.7,
  most: 44,
  /** Never more than this many from one wave. */
  wave: 8,
  /** Another wave from these rounds on. The first round has only one. */
  waves: [2, 5, 11, 18],
  /** Seconds after you come down before they rise, and the fall before they are blamed. */
  waits: 0.55,
  /** For each round: how much more they take, and how much faster they live, up to so much. */
  tougher: 0.03,
  faster: 0.033,
  fastest: 2,
  /** From these rounds on so many of them may be at you at once. */
  atOnce: [1, 3, 5, 8, 11, 14, 18],
  /** The next wave no longer waits until the last one is gone: one thief earlier every so many rounds, up to so many. */
  crowds: 3,
  crowd: 7,
  /** A blow costs one blade more every so many rounds. */
  blows: 5,
  /** Guests from other floors begin to come. */
  guests: 4,
  /** Points for a round, times its number; and once more for one without a scratch. */
  round: 250,
  clean: 2000,
  /** A blade knocked off breaks after so many seconds: so much sooner every round, but never sooner than the last. */
  lasts: [7, 0.5, 0.8],
  /** Blades you get back for a round. Elsewhere it is all of them. */
  mends: 1,
  /** You lie there for so long before it is over. */
  ends: 0.85,
};

/** What each thief is worth. */
export const WORTH: Readonly<Record<string, number>> = {
  rival: 1,
  pod: 1.2,
  clinger: 0.8,
  jelly: 1.4,
  bobbin: 1.4,
  spinner: 1.5,
  pompon: 1.5,
  bearer: 2,
  drummer: 2,
  clam: 2,
  sneezer: 1.8,
  gardener: 2,
  kite: 1.5,
  tailor: 2.2,
  spout: 3,
  doll: 5,
};
