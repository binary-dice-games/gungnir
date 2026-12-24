// MIT License © 2026 Binary Dice Games
/** @file Fingers and pen of the phone as those of the computer. */
import type { Point } from '@gungnir/motion';
import type { InputDriver } from './driver';

/** A finger on the screen, in the system's units. */
export interface FingerAt extends Point {
  id: number;
  /** 0 to 1. */
  pressure: number;
}

/** The pen on or above the screen, in the system's units. */
export interface PenAt extends Point {
  pressure: number;
  /** Degrees to the right and towards the person. */
  tiltX: number;
  tiltY: number;
  contact: boolean;
  barrel: boolean;
  eraser: boolean;
}

export interface TouchDriver {
  readonly name: string;
  /** What does not work here, for the person; null when everything does. */
  readonly limits: string | null;
  /** All fingers on the screen now, and the pen or null. Differences press, move and lift. */
  update(fingers: readonly FingerAt[], pen: PenAt | null): void;
  /** Called every 50 ms or so: some systems drop contacts that they do not hear of. */
  refresh(): void;
  /** Lifts everything. The driver is not used afterwards. */
  close(): void;
}

/**
 * Where a system has no touch or pen input for programs: the pen or the first finger moves the
 * mouse and holds its left button, the pen's side button is the right one.
 */
export class MouseTouch implements TouchDriver {
  readonly name: string = 'mouse';
  private held: 0 | 1 | null = null;
  private finger: number | null = null;
  private count = 0;

  constructor(
    protected readonly mouse: InputDriver,
    readonly limits: string | null,
  ) {}

  update(fingers: readonly FingerAt[], pen: PenAt | null): void {
    // Another finger that stays when the first one lifts does not press again.
    const finger =
      fingers.find((f) => f.id === this.finger) ?? (this.count === 0 ? fingers[0] : undefined);
    this.count = fingers.length;
    this.finger = !pen && finger ? finger.id : null;
    const at = pen ?? finger ?? null;
    const button = pen ? (pen.contact ? (pen.barrel ? 1 : 0) : null) : finger ? 0 : null;
    if (this.held !== null && this.held !== button) {
      this.mouse.button(this.held, false);
      this.held = null;
    }
    if (at) {
      this.mouse.move(at);
    }
    if (button !== null && this.held === null) {
      this.mouse.button(button, true);
      this.held = button;
    }
  }

  refresh(): void {}

  close(): void {
    this.update([], null);
  }
}

/** Gives fingers the lowest free numbers from 0 to `size` - 1, which systems ask for. */
export class Slots {
  private readonly slots: (number | undefined)[];

  constructor(size: number) {
    this.slots = new Array<number | undefined>(size).fill(undefined);
  }

  /** The number of finger `id`, or -1 when all are taken. */
  take(id: number): number {
    const own = this.slots.indexOf(id);
    if (own >= 0) {
      return own;
    }
    const free = this.slots.indexOf(undefined);
    if (free >= 0) {
      this.slots[free] = id;
    }
    return free;
  }

  release(id: number): void {
    const own = this.slots.indexOf(id);
    if (own >= 0) {
      this.slots[own] = undefined;
    }
  }
}
