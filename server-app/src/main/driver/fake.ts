// MIT License © 2026 Binary Dice Games
import type { Point } from '@gungnir/motion';
import type { InputDriver } from './driver';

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
