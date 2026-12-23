// MIT License © 2026 Binary Dice Games
import { describe, expect, it } from 'vitest';
import { AimFilter, toScreenAxes } from '@gungnir/motion';
import type { Vector } from '@gungnir/motion';

const settings = { aimCutoff: 1.5, deadZone: 1.5 };
const UPRIGHT = { x: 0, y: 9.8, z: 0 };
const FLAT = { x: 0, y: 0, z: 9.8 };

/** Feeds `seconds` of a constant rotation, continuing from the filter's last time. */
class Hand {
  t = 0;
  constructor(
    readonly aim = new AimFilter(),
    readonly gravity: Vector = UPRIGHT,
  ) {}

  turn(rate: Vector, seconds: number, active = true, step = 1 / 60): this {
    for (const end = this.t + seconds; this.t < end - 1e-9;) {
      this.t += step;
      this.aim.sample({ rate, gravity: this.gravity, t: this.t, dt: step, active }, settings);
    }
    return this;
  }

  /** Lets the smoothing catch up. */
  rest(): this {
    return this.turn({ x: 0, y: 0, z: 0 }, 2);
  }
}

describe('AimFilter', () => {
  it('turns rotation to the right and up into travel to the right and up', () => {
    const { total } = new Hand()
      .turn({ x: 0, y: -20, z: 0 }, 1)
      .turn({ x: 10, y: 0, z: 0 }, 1)
      .rest().aim;
    expect(total.x).toBeGreaterThan(18);
    expect(total.x).toBeLessThan(20);
    expect(total.y).toBeCloseTo(-10, 0);
  });

  it('counts turning around the vertical at any tilt', () => {
    const upright = new Hand().turn({ x: 0, y: -20, z: 0 }, 1).rest().aim.total.x;
    const flat = new Hand(new AimFilter(), FLAT).turn({ x: 0, y: 0, z: -20 }, 1).rest().aim.total.x;
    expect(flat).toBeCloseTo(upright, 6);
    // Turning like a steering wheel is not aiming.
    expect(new Hand().turn({ x: 0, y: 0, z: 30 }, 1).rest().aim.total.x).toBeCloseTo(0, 6);
  });

  it('does not travel with a still, noisy sensor with a constant error', () => {
    const hand = new Hand();
    let n = 1;
    const noise = (): number => ((n = (n * 48271) % 2147483647) / 2147483647 - 0.5) * 0.3;
    const still = (seconds: number): void => {
      for (let i = 0; i < seconds * 60; i++) {
        hand.turn({ x: 0.4 + noise(), y: -0.3 + noise(), z: noise() }, 1 / 60);
      }
    };
    still(10); // learns the error
    const before = { ...hand.aim.total };
    still(20);
    expect(Math.hypot(hand.aim.total.x - before.x, hand.aim.total.y - before.y)).toBeLessThan(0.2);
  });

  it('gives the same travel for irregular sample times', () => {
    const regular = new Hand().turn({ x: 0, y: -30, z: 0 }, 1).rest().aim.total.x;
    const hand = new Hand();
    for (let i = 0; i < 20; i++) {
      hand
        .turn({ x: 0, y: -30, z: 0 }, 0.02, true, 0.02)
        .turn({ x: 0, y: -30, z: 0 }, 0.03, true, 0.01);
    }
    expect(hand.rest().aim.total.x).toBeCloseTo(regular, 0);
  });

  it('stands still while not active, and starts again without a jump', () => {
    const hand = new Hand().turn({ x: 0, y: -60, z: 0 }, 0.5);
    const stopped = { ...hand.aim.total };
    hand.turn({ x: 0, y: -60, z: 0 }, 1, false);
    expect(hand.aim.total).toEqual(stopped);
    hand.turn({ x: 0, y: -60, z: 0 }, 1 / 60);
    expect(hand.aim.total.x - stopped.x).toBeLessThan(0.2);
  });

  it('undoes the jolt of a press only', () => {
    const hand = new Hand().rest();
    const before = { ...hand.aim.total };
    hand.turn({ x: 80, y: 0, z: 0 }, 0.05);
    expect(hand.aim.total.y).not.toBe(before.y);
    hand.aim.rewind(hand.t);
    expect(hand.aim.total.x).toBeCloseTo(before.x, 3);
    expect(hand.aim.total.y).toBeCloseTo(before.y, 3);
    // A second press right after has nothing to undo.
    hand.aim.rewind(hand.t);
    expect(hand.aim.total.y).toBeCloseTo(before.y, 3);
  });
});

describe('toScreenAxes', () => {
  it('follows both landscape rotations', () => {
    // Held upright with the phone's top to the left (90) or right (270).
    for (const [angle, up] of [
      [90, { x: 9.8, y: 0, z: 0 }],
      [270, { x: -9.8, y: 0, z: 0 }],
    ] as const) {
      const v = toScreenAxes(up, angle);
      expect(v.x).toBeCloseTo(0, 6);
      expect(v.y).toBeCloseTo(9.8, 6);
    }
    expect(toScreenAxes({ x: 1, y: 2, z: 3 }, 0)).toEqual({ x: 1, y: 2, z: 3 });
  });
});
