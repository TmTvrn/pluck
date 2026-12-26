/** Where a point on the ground, `height` above it, falls on the screen, in pixels. */
export type Project = (x: number, y: number, height: number) => { x: number; y: number };
