// How large the page is, in its own pixels. Asked for in the middle of a frame, a browser may first lay out everything that
// has just been written, so it is asked only when it changes.
export const SCREEN = { width: 1280, height: 720, dot: 1 };

function look(): void {
  SCREEN.width = innerWidth;
  SCREEN.height = innerHeight;
  SCREEN.dot = 1 / (devicePixelRatio || 1);
}
if (typeof document !== 'undefined') {
  look();
  addEventListener('resize', look);
}

/** For what is a layer of its own and only moved about: on whole dots its letters stay sharp. */
export const sharp = (at: number): string => (Math.round(at / SCREEN.dot) * SCREEN.dot).toFixed(2) + 'px';
