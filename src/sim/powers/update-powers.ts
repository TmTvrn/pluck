// X opens the field while it is held and throws what you carry when it lifts. C wears the crystal caught last.
import type { Intent, Top, World } from '../../model/index.ts';
import { privateNotes } from '../../model/index.ts';
import { canOpenField, closeField, holdFieldOpen, openField, recoverBreath } from './field.ts';
import { throwCrystal } from './throwing.ts';
import { updateWorn, wearCrystal } from './wearing.ts';

/** Seconds between the crystals of one throw. */
const THROW_GAP = 0.07;
/** Seconds before breath comes back after a field that caught nothing. */
const EMPTY_REST = 0.22;
/** Seconds a press of C waits for a crystal to wear. */
const WEAR_BUFFER = 0.15;

const handsOf = privateNotes((_: Top) => ({
  isFieldKeyDown: false,
  /** X has been pressed and the field has yet to answer. */
  wantsField: false,
  hasCaught: false,
  restLeft: 0,
  throwsLeft: 0,
  nextThrowIn: 0,
  wearAskedLeft: 0,
}));

export function updatePowers(world: World, dt: number, intent: Intent): void {
  const top = world.top;
  const hands = handsOf(top);
  if (top.mode === 'down') {
    hands.throwsLeft = 0;
    hands.wantsField = false;
    hands.isFieldKeyDown = intent.field;
    return;
  }
  hands.restLeft = Math.max(0, hands.restLeft - dt);
  hands.nextThrowIn = Math.max(0, hands.nextThrowIn - dt);
  hands.wearAskedLeft = intent.wear ? WEAR_BUFFER : Math.max(0, hands.wearAskedLeft - dt);
  if (intent.field && !hands.isFieldKeyDown) hands.wantsField = true;
  if (!intent.field && hands.isFieldKeyDown) {
    hands.throwsLeft = top.held.length;
    hands.nextThrowIn = 0;
  }
  if (!intent.field) hands.wantsField = false;
  hands.isFieldKeyDown = intent.field;

  if (top.fieldUp && (!intent.field || top.breath <= 0)) {
    closeField(world);
    hands.restLeft = hands.hasCaught ? 0 : EMPTY_REST;
  }
  // Out of breath with X still down: what you carry stays in hand, but nothing new is caught until you press again.
  if (hands.wantsField && canOpenField(world)) {
    hands.wantsField = false;
    hands.hasCaught = false;
    openField(world);
  }
  if (top.fieldUp) hands.hasCaught = holdFieldOpen(world, dt) || hands.hasCaught;
  else if (hands.restLeft <= 0) recoverBreath(world, dt);

  if (hands.throwsLeft > 0 && hands.nextThrowIn <= 0) {
    const crystal = top.held.shift();
    hands.throwsLeft = crystal ? hands.throwsLeft - 1 : 0;
    hands.nextThrowIn = THROW_GAP;
    if (crystal) throwCrystal(world, crystal);
  }
  if (hands.wearAskedLeft > 0 && top.held.length) {
    hands.wearAskedLeft = 0;
    wearCrystal(world, top.held.pop()!);
    hands.throwsLeft = Math.min(hands.throwsLeft, top.held.length);
  }
  updateWorn(world, dt);
}
