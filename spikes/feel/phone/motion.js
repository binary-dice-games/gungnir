// MIT License © 2026 Binary Dice Games
/** @file Motion filters (spec/01_core_features/DESIGN.md section 5), pure: the caller gives the times. */

/** One Euro filter: smooths slow movement a lot and fast movement little. Times in seconds. */
export class OneEuro {
  constructor() {
    this.value = null;
    this.speed = 0;
  }

  reset(value) {
    this.value = value;
    this.speed = 0;
  }

  /** `minCutoff` in Hz (0 turns the filter off), `beta` in Hz per unit of speed. */
  next(x, dt, minCutoff, beta) {
    if (this.value === null || minCutoff <= 0) {
      this.reset(x);
      return x;
    }
    const alpha = (cutoff) => 1 / (1 + 1 / (2 * Math.PI * cutoff * dt));
    this.speed += alpha(1) * ((x - this.value) / dt - this.speed);
    this.value += alpha(minCutoff + beta * Math.abs(this.speed)) * (x - this.value);
    return this.value;
  }
}

/** Device axes to screen axes (x right, y up, z to the person) for a screen angle in degrees. */
export function toScreen(v, angle) {
  const a = (angle * Math.PI) / 180;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  return { x: v.x * c - v.y * s, y: v.x * s + v.y * c, z: v.z };
}

/**
 * Rotation speed to aim travel in degrees, x to the right and y down. Turning counts around the
 * vertical (from gravity), whatever the tilt the phone is held at.
 */
export class AimFilter {
  constructor() {
    this.total = { x: 0, y: 0 };
    this.raw = { x: 0, y: 0 };
    this.filters = { x: new OneEuro(), y: new OneEuro() };
    this.bias = { x: 0, y: 0, z: 0 };
    this.still = 0;
    this.up = null;
    this.fade = 1;
    this.history = [];
  }

  /**
   * One sample. `rate` in degrees per second and `gravity` (pointing up) in screen axes, `t` and
   * `dt` in seconds. Nothing moves while `active` is false.
   */
  sample({ rate, gravity, t, dt, active }, cfg) {
    // The sensor's constant error, learnt while the phone lies still.
    const speed = Math.hypot(rate.x - this.bias.x, rate.y - this.bias.y, rate.z - this.bias.z);
    this.still = speed < 1 ? this.still + dt : 0;
    if (this.still > 0.5) {
      for (const k of ['x', 'y', 'z']) {
        this.bias[k] += Math.min(1, dt / 2) * (rate[k] - this.bias[k]);
      }
    }
    const w = {
      x: rate.x - this.bias.x,
      y: rate.y - this.bias.y,
      z: rate.z - this.bias.z,
    };
    const g = Math.hypot(gravity.x, gravity.y, gravity.z);
    if (g > 1) {
      const k = this.up ? Math.min(1, dt / 0.3) : 1;
      this.up ??= { x: 0, y: 0, z: 0 };
      for (const a of ['x', 'y', 'z']) {
        this.up[a] += k * (gravity[a] / g - this.up[a]);
      }
    }
    const up = this.up ?? { x: 0, y: 1, z: 0 };

    if (!active) {
      // The movement still on its way through the filter is dropped, so nothing follows later.
      this.raw = { ...this.total };
      this.filters.x.reset(this.total.x);
      this.filters.y.reset(this.total.y);
      this.fade = 0;
      this.history = [];
      return this.total;
    }
    this.fade = Math.min(1, this.fade + dt / Math.max(cfg.fadeMs / 1000, 1e-3));
    let vx = -(w.x * up.x + w.y * up.y + w.z * up.z);
    let vy = -w.x;
    // Below the dead zone's edge the speed is lowered gradually, so there is no step.
    const v = Math.hypot(vx, vy);
    const gain = this.fade * (v < cfg.deadZone ? v / cfg.deadZone : 1) * dt;
    this.raw.x += vx * gain * (cfg.invertX ? -1 : 1);
    this.raw.y += vy * gain * (cfg.invertY ? -1 : 1);
    this.total = {
      x: this.filters.x.next(this.raw.x, dt, cfg.aimCutoff, cfg.aimBeta),
      y: this.filters.y.next(this.raw.y, dt, cfg.aimCutoff, cfg.aimBeta),
    };
    this.history.push({ t, ...this.total });
    while (this.history.length > 2 && this.history[0].t < t - 0.5) {
      this.history.shift();
    }
    return this.total;
  }

  /** Undoes the travel of the last `ms` before time `t`: the jolt of pressing a button. */
  rewind(t, ms) {
    const before = this.history.findLast((h) => h.t <= t - ms / 1000) ?? this.history[0];
    if (before && ms > 0) {
      this.total = { x: before.x, y: before.y };
    }
    this.history = [];
    return this.total;
  }
}
