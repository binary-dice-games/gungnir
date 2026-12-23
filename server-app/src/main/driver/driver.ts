// MIT License © 2026 Binary Dice Games
import type { Point } from '@gungnir/motion';

/**
 * Moves the system's cursor and presses its buttons. Coordinates are the system's own units on the
 * whole desktop (`DisplayInfo` in `../displays.ts` converts).
 */
export interface InputDriver {
  readonly name: string;
  get(): Point;
  move(p: Point): void;
  /** 0 is the left button, 1 the right one. */
  button(index: 0 | 1, down: boolean): void;
}

/** There is no way to move the cursor here; `message` tells the person why. */
export class DriverError extends Error {
  constructor(
    readonly reason: 'wayland' | 'no-display' | 'unsupported',
    message: string,
  ) {
    super(message);
  }
}
