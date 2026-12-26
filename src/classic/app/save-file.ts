import type { Progress } from '../sim/world/index.ts';

/** The name the game had first. Never change this: it is where every existing save is. */
const KEY = 'unstill';

/** The journey so far, or undefined if there is none that can be read. */
export function readSave(): Progress | undefined {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Progress | null;
    return saved && Array.isArray(saved.freed) ? saved : undefined;
  } catch {
    return undefined;
  }
}

export function writeSave(progress: Progress): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(progress));
  } catch {
    // Storage is closed in private windows. The game goes on without it.
  }
}
