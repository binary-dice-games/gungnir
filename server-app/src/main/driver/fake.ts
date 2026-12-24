// MIT License © 2026 Binary Dice Games
import type { Point } from '@gungnir/motion';
import type { InputDriver } from './driver';
import type { FingerAt, PenAt, TouchDriver } from './touch';

/** For tests: remembers every state it was given. */
export class FakeTouch implements TouchDriver {
  readonly name = 'fake';
  readonly limits = null;
  readonly log: { fingers: FingerAt[]; pen: PenAt | null }[] = [];

  update(fingers: readonly FingerAt[], pen: PenAt | null): void {
    this.log.push({ fingers: fingers.map((f) => ({ ...f })), pen: pen && { ...pen } });
  }

  refresh(): void {}

  close(): void {
    this.update([], null);
  }
}

/** For tests: remembers what it was told, and touches nothing. */
export class FakeDriver implements InputDriver {
  readonly name = 'fake';
  at: Point = { x: 0, y: 0 };
  readonly held: [boolean, boolean] = [false, false];
  readonly log: string[] = [];

  get(): Point {
    return { ...this.at };
  }

  move(p: Point): void {
    this.at = { x: Math.round(p.x), y: Math.round(p.y) };
    this.log.push(`move ${this.at.x} ${this.at.y}`);
  }

  button(index: 0 | 1, down: boolean): void {
    this.held[index] = down;
    this.log.push(`${index === 0 ? 'left' : 'right'} ${down ? 'down' : 'up'}`);
  }
}
