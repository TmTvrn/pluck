import { Color } from 'three';

/** Brighter than the steel of the rails: these are sparks. */
export const BRIGHT_STEEL = '#f2f4f8';
/** What the Holds and their minions are armed with. */
export const DARK_GLASS = '#2a1f33';

const known = new Map<string, Color>();

/** The colour behind a hex string, made once. Never change the one you are given. */
export function tint(hex: string): Color {
  let color = known.get(hex);
  if (!color) known.set(hex, (color = new Color(hex)));
  return color;
}
