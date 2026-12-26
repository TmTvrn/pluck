// What the scenes of every land use. All files in this folder run inside the page; outside it there is no `w`.
const w = globalThis.__white;

/** Gives the ground its colour, round a place. */
export function paint(x, y, r) {
  const { paint } = w.world;
  const { x0, y0 } = w.game.country.land.bounds;
  for (let i = 0; i < paint.amount.length; i++) {
    const dx = x0 + ((i % paint.columns) + 0.5) * paint.cell - x;
    const dy = y0 + (Math.floor(i / paint.columns) + 0.5) * paint.cell - y;
    const full = Math.min(1, Math.max(0, (1 - Math.hypot(dx, dy) / r) * 2.2));
    paint.amount[i] = Math.max(paint.amount[i], full);
  }
  paint.version++;
}
