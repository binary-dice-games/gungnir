// MIT License © 2026 Binary Dice Games

/** One Euro filter: smooths slow movement a lot and fast movement little. Times in seconds. */
export class OneEuro {
  private value: number | null = null;
  private speed = 0;

  /** Continues from `value`, at rest. */
  reset(value: number): void {
    this.value = value;
    this.speed = 0;
  }

  /** The next sample, `dt` after the last. `minCutoff` in Hz, `beta` in Hz per unit of speed. */
  next(x: number, dt: number, minCutoff: number, beta: number): number {
    if (this.value === null) {
      this.reset(x);
      return x;
    }
    const alpha = (cutoff: number): number => 1 / (1 + 1 / (2 * Math.PI * cutoff * dt));
    this.speed += alpha(1) * ((x - this.value) / dt - this.speed);
    this.value += alpha(minCutoff + beta * Math.abs(this.speed)) * (x - this.value);
    return this.value;
  }
}
