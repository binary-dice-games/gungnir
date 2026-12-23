// MIT License © 2026 Binary Dice Games
/** @file Rotation of the phone to aim travel (spec/01_core_features/DESIGN.md sections 4.2 and 5). */
import { OneEuro } from './one-euro';

export interface Vector {
  x: number;
  y: number;
  z: number;
}

export interface AimSettings {
  aimCutoff: number;
  deadZone: number;
}

export interface MotionSample {
  /** Rotation speed in degrees per second, in screen axes (x right, y up, z to the person). */
  rate: Vector;
  /** Points up, any length, in screen axes. */
  gravity: Vector;
  /** When, and how long since the last sample, in seconds. */
  t: number;
  dt: number;
  /** Whether rotation moves the cursor now. */
  active: boolean;
}

/** Aiming starts again gradually after a pause, over this many seconds. */
const FADE = 0.15;
/** How much of the last movement pressing a button undoes, in seconds. */
export const REWIND = 0.08;
/** How much faster movement is smoothed less, in Hz per degree per second. */
const BETA = 0.4;
/** Below this speed for `STILL_FOR` seconds the phone lies still: what is left is the sensor's error. */
const STILL = 1;
const STILL_FOR = 0.5;

const AXES = ['x', 'y', 'z'] as const;

/** Device axes to screen axes for a screen angle (`screen.orientation.angle`) in degrees. */
export function toScreenAxes(v: Vector, angle: number): Vector {
  const a = (angle * Math.PI) / 180;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  return { x: v.x * c - v.y * s, y: v.x * s + v.y * c, z: v.z };
}

/**
 * Turns rotation speed into travel in degrees, x to the right and y down. Turning counts around
 * the vertical, at whatever tilt the phone is held. While not active, `total` does not change.
 */
export class AimFilter {
  /** Travel since the start. */
  total = { x: 0, y: 0 };
  private raw = { x: 0, y: 0 };
  private readonly filters = { x: new OneEuro(), y: new OneEuro() };
  private readonly bias: Vector = { x: 0, y: 0, z: 0 };
  private stillFor = 0;
  private up: Vector | null = null;
  private fade = 1;
  private history: { t: number; x: number; y: number }[] = [];

  sample({ rate, gravity, t, dt, active }: MotionSample, settings: AimSettings): void {
    const w = this.corrected(rate, dt);
    const up = this.vertical(gravity, dt);
    if (!active) {
      // Movement still on its way through the filters is dropped, so nothing follows later.
      this.restart();
      this.fade = 0;
      return;
    }
    this.fade = Math.min(1, this.fade + dt / FADE);
    const vx = -(w.x * up.x + w.y * up.y + w.z * up.z);
    const vy = -w.x;
    // Inside the dead zone the speed goes down gradually, so there is no step at its edge.
    const v = Math.hypot(vx, vy);
    const gain = this.fade * (v < settings.deadZone ? v / settings.deadZone : 1) * dt;
    this.raw.x += vx * gain;
    this.raw.y += vy * gain;
    this.total = {
      x: this.filters.x.next(this.raw.x, dt, settings.aimCutoff, BETA),
      y: this.filters.y.next(this.raw.y, dt, settings.aimCutoff, BETA),
    };
    this.history.push({ t, ...this.total });
    while (this.history.length > 2 && this.history[1]!.t < t - 2 * REWIND) {
      this.history.shift();
    }
  }

  /** Undoes the travel of the last `REWIND` seconds before `t`: the jolt of pressing a button. */
  rewind(t: number): void {
    const before = this.history.findLast((h) => h.t <= t - REWIND) ?? this.history[0];
    if (before) {
      this.total = { x: before.x, y: before.y };
      this.restart();
    }
  }

  private restart(): void {
    this.raw = { ...this.total };
    this.filters.x.reset(this.total.x);
    this.filters.y.reset(this.total.y);
    this.history = [];
  }

  /** The rate without the sensor's constant error, learnt while the phone lies still. */
  private corrected(rate: Vector, dt: number): Vector {
    const { bias } = this;
    const speed = Math.hypot(...AXES.map((a) => rate[a] - bias[a]));
    this.stillFor = speed < STILL ? this.stillFor + dt : 0;
    if (this.stillFor > STILL_FOR) {
      for (const a of AXES) {
        bias[a] += Math.min(1, dt / 2) * (rate[a] - bias[a]);
      }
    }
    return { x: rate.x - bias.x, y: rate.y - bias.y, z: rate.z - bias.z };
  }

  /** The smoothed direction up; upright until gravity is known. */
  private vertical(gravity: Vector, dt: number): Vector {
    const g = Math.hypot(gravity.x, gravity.y, gravity.z);
    if (g > 1) {
      const k = this.up ? Math.min(1, dt / 0.3) : 1;
      const up = this.up ?? { x: 0, y: 0, z: 0 };
      for (const a of AXES) {
        up[a] += k * (gravity[a] / g - up[a]);
      }
      this.up = up;
    }
    return this.up ?? { x: 0, y: 1, z: 0 };
  }
}
