// What the hills and stones of a land leave open.

/** Between the title's view from the south and whoever sleeps in the middle. */
export const isInTitle = (x: number, y: number): boolean =>
  y > 250 && y < 2100 && Math.abs(x + y * 0.086) < 210;
