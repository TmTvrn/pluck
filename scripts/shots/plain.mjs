// A land that has no scenes of its own yet.
import { paint } from './tools.mjs';

const w = globalThis.__white;

export const scenes = {
  title() {
    w.world.phase = 'title';
    w.step(0.4);
  },
};
export const runs = {};
export const tools = { paint };
