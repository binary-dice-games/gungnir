// MIT License © 2026 Binary Dice Games
/**
 * @file Fingers and pen on the view, for the touch and pen mode (spec/01_core_features/DESIGN.md
 * section 4.5), without the page: pointer samples come in, the state of all contacts goes out.
 */

/** One sample of a pointer; places from 0 to 1 of the view, tilt in degrees. */
export interface PointerSample {
  id: number;
  pen: boolean;
  x: number;
  y: number;
  /** 0 to 1. */
  pressure: number;
  tiltX: number;
  tiltY: number;
  /** As in `PointerEvent.buttons`: 2 is the pen's side button, 32 its eraser. */
  buttons: number;
}

export interface FingerState {
  /** Never the same for two fingers that follow each other. */
  i: number;
  x: number;
  y: number;
  p: number;
}

export interface PenState {
  x: number;
  y: number;
  p: number;
  tx: number;
  ty: number;
  /** Touches the screen; otherwise it is above it. */
  d: boolean;
  /** Side button. */
  b: boolean;
  /** Eraser end. */
  e: boolean;
}

export interface ContactState {
  f: FingerState[];
  /** The pen's path since the state before, the newest last; empty: the pen is not near. */
  n: PenState[];
}

/** Computers accept this many fingers. */
const MAX_FINGERS = 10;
/** Longer paths, after the page was busy, lose their oldest part. */
const MAX_PATH = 40;
const IDS = 60_000;

const part = (v: number): number => Math.min(Math.max(v, 0), 1);

export class Contacts {
  private readonly fingers = new Map<number, FingerState>();
  private pen: PenState | null = null;
  private penId = -1;
  private path: PenState[] = [];
  private nextId = 0;

  /** Whether something touches the view or a pen is near. */
  get active(): boolean {
    return this.fingers.size > 0 || this.pen !== null;
  }

  /**
   * A finger or the pen touches the view. While a pen is near, fingers do not count: they are the
   * hand that holds it.
   */
  down(s: PointerSample): void {
    if (s.pen) {
      this.fingers.clear();
      this.penId = s.id;
      this.add(s, true);
    } else if (!this.pen && this.fingers.size < MAX_FINGERS) {
      this.fingers.set(s.id, { i: (this.nextId = (this.nextId + 1) % IDS), ...this.finger(s) });
    }
  }

  /** Movement, or a pen above the view. */
  move(s: PointerSample): void {
    if (s.pen) {
      this.fingers.clear();
      this.add(s, this.pen?.d === true && s.id === this.penId);
      this.penId = s.id;
      return;
    }
    const finger = this.fingers.get(s.id);
    if (finger) {
      Object.assign(finger, this.finger(s));
    }
  }

  up(s: PointerSample): void {
    if (!s.pen) {
      this.fingers.delete(s.id);
    } else if (this.pen) {
      this.add(s, false);
    }
  }

  /** The pen went out of reach, or the browser took the pointer away. */
  leave(s: PointerSample): void {
    if (s.pen) {
      this.pen = null;
      this.path = [];
    } else {
      this.fingers.delete(s.id);
    }
  }

  clear(): void {
    this.fingers.clear();
    this.pen = null;
    this.path = [];
  }

  /** The state to send. The pen's path starts anew, from its last place. */
  take(): ContactState {
    const path = this.path.length > 0 ? this.path : this.pen ? [this.pen] : [];
    this.path = [];
    return { f: [...this.fingers.values()].map((f) => ({ ...f })), n: path };
  }

  private finger(s: PointerSample): Omit<FingerState, 'i'> {
    // Screens that do not measure the pressure of fingers can say 0.
    return { x: part(s.x), y: part(s.y), p: part(s.pressure) || 0.5 };
  }

  private add(s: PointerSample, d: boolean): void {
    this.pen = {
      x: part(s.x),
      y: part(s.y),
      p: d ? part(s.pressure) : 0,
      tx: Math.round(s.tiltX),
      ty: Math.round(s.tiltY),
      d,
      b: (s.buttons & 2) !== 0,
      e: (s.buttons & 32) !== 0,
    };
    this.path.push(this.pen);
    if (this.path.length > MAX_PATH) {
      this.path.shift();
    }
  }
}
