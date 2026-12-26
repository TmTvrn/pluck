// Left half of the screen: a stick that begins wherever the thumb lands. Right half: hold for the field, flick a tap to
// surge, second finger to wear.
import type { Vec } from '../../math/index.ts';
import type { InputListener } from './input-source.ts';

/** How far a thumb pushes the stick, and how far it must go to mean anything. Pixels. */
const STICK_REACH = 58;
const STICK_DEAD = 11;
/** A surge is a tap that stays within `reach` pixels and lifts within `time` milliseconds. */
const FLICK = { reach: 24, time: 170 } as const;

/** Where the stick began on the screen, and where it points, -1..1. */
export interface ThumbStick extends Vec {
  dx: number;
  dy: number;
}

interface FieldFinger extends Vec {
  id: number;
  landedAt: number;
  hasWandered: boolean;
}

export class Touch {
  /** The floating stick, for whoever draws it. */
  stick: ThumbStick | undefined;
  private listener: InputListener;
  private thumbId: number | undefined;
  private fieldFinger: FieldFinger | undefined;

  constructor(target: HTMLElement, listener: InputListener) {
    this.listener = listener;
    target.style.touchAction = 'none';
    target.addEventListener('pointerdown', (event) => this.land(event));
    window.addEventListener('pointermove', (event) => this.move(event));
    window.addEventListener('pointerup', (event) => this.lift(event));
    window.addEventListener('pointercancel', (event) => this.lift(event));
  }

  get isFieldHeld(): boolean {
    return this.fieldFinger !== undefined;
  }

  letGo(): void {
    this.thumbId = this.stick = this.fieldFinger = undefined;
  }

  private land(event: PointerEvent): void {
    if (event.pointerType === 'mouse') {
      if (event.button === 0) this.listener.pressed();
      return;
    }
    event.preventDefault();
    this.listener.used('touch');
    const { pointerId: id, clientX: x, clientY: y } = event;
    if (x < innerWidth / 2) {
      if (this.thumbId === undefined) {
        this.thumbId = id;
        this.stick = { x, y, dx: 0, dy: 0 };
      }
    } else if (!this.fieldFinger) {
      this.fieldFinger = { id, x, y, landedAt: performance.now(), hasWandered: false };
      this.listener.tapped('field');
    } else this.listener.tapped('wear');
    this.listener.pressed();
  }

  private move({ pointerId, clientX, clientY }: PointerEvent): void {
    const finger = this.fieldFinger;
    if (finger?.id === pointerId && Math.hypot(clientX - finger.x, clientY - finger.y) > FLICK.reach)
      finger.hasWandered = true;
    if (this.stick && this.thumbId === pointerId) this.stick = pushStick(this.stick, clientX, clientY);
  }

  private lift(event: PointerEvent): void {
    if (this.thumbId === event.pointerId) this.thumbId = this.stick = undefined;
    const finger = this.fieldFinger;
    if (finger?.id !== event.pointerId) return;
    this.fieldFinger = undefined;
    const isQuick = performance.now() - finger.landedAt < FLICK.time;
    if (event.type === 'pointerup' && !finger.hasWandered && isQuick) this.listener.tapped('surge');
  }
}

/** The stick trails the thumb, so turning back answers at once however far it has wandered. */
function pushStick(from: Vec, thumbX: number, thumbY: number): ThumbStick {
  const dx = thumbX - from.x;
  const dy = thumbY - from.y;
  const distance = Math.hypot(dx, dy);
  if (distance < STICK_DEAD) return { x: from.x, y: from.y, dx: 0, dy: 0 };
  const kept = Math.min(1, STICK_REACH / distance);
  return {
    x: from.x + dx * (1 - kept),
    y: from.y + dy * (1 - kept),
    dx: (dx * kept) / STICK_REACH,
    dy: (dy * kept) / STICK_REACH,
  };
}
