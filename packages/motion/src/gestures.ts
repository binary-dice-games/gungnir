// MIT License © 2026 Binary Dice Games
/**
 * @file What the fingers do (spec/01_core_features/DESIGN.md sections 4.2 and 4.4), without the
 * page: positions come in, travel, buttons and zoom go out. Times in seconds.
 */
import type { AimFilter } from './aim-filter';
import type { Point, Size } from './pointer-model';

export type ButtonIndex = 0 | 1;

export interface GestureSettings {
  aimWhileTouching: boolean;
  touchStyle: 'touchpad' | 'direct';
  maxZoom: number;
  /**
   * With 'mouse' a finger on the view is the left button and moves the cursor. With 'touch' the
   * finger and the rotation only move the area, while `move` is held.
   */
  inputMode?: 'mouse' | 'touch';
}

export interface GestureEvents {
  /** The finger moved or touched the view, or `moving` changed. */
  motion(): void;
  button(index: ButtonIndex, down: boolean): void;
  zoom(level: number): void;
}

/** A finger may move this many pixels on the zoom slider and still be a tap. */
const SLACK = 8;
const TAP = 0.25;
const DOUBLE_TAP = 0.35;
/** A finger that moves less than this many pixels on the view is still a tap. */
const TREMBLE = 5;
/** A finger that rests on the view presses the left button after this long, in seconds. */
export const HOLD = 0.2;
/** After a tap the cursor stands still for this long, so that a second one is a double click. */
const STEADY = 0.3;

/** The finger that moves the cursor, or the area in touch mode. */
interface Finger {
  id: number;
  start: Point;
  /** Up to where its movement is counted. */
  at: Point;
  t: number;
  /** The left button is not pressed yet: this may become a tap with two fingers. */
  waiting: boolean;
  moved: boolean;
  /** It was part of a right click and does nothing until it lifts. */
  done: boolean;
}

export class Gestures {
  /** Finger travel since the start, in widths and heights of the view. */
  readonly travel: Point = { x: 0, y: 0 };
  /** With direct touch, where the finger is on the view, 0 to 1. */
  touchAt: Point | null = null;
  zoom = 1;
  readonly held: [boolean, boolean] = [false, false];
  /** The control that moves the area is held. */
  moving = false;
  private finger: Finger | null = null;
  /** The finger that holds the right button. */
  private second: number | null = null;
  private steadyUntil = -Infinity;
  private slide: { y: number; from: number; t: number; moved: boolean } | null = null;
  /** The level a double tap goes to. */
  private otherZoom = 4;
  private lastTap = -Infinity;

  constructor(
    private readonly aim: AimFilter,
    private readonly events: GestureEvents,
    public settings: GestureSettings,
  ) {}

  /** Whether rotation counts now: it moves the area while `moving`, else the cursor. */
  aiming(t: number): boolean {
    if (this.moving || this.settings.inputMode === 'touch') {
      return this.moving;
    }
    if (t < this.steadyUntil || this.finger?.waiting) {
      return false;
    }
    return this.settings.aimWhileTouching || (!this.finger && !this.held.includes(true));
  }

  /**
   * A finger on the view, at `p` pixels from the view's corner. The first one is the left button,
   * which is pressed once the finger moves, rests for `HOLD` (see `rest`) or lifts. A second one
   * before the first has moved is the right button.
   */
  fingerDown(id: number, p: Point, view: Size, t: number): void {
    const mouse = this.settings.inputMode !== 'touch';
    if (!mouse && !this.moving) {
      return;
    }
    const { finger } = this;
    if (finger) {
      if (mouse && this.second === null && !finger.moved) {
        this.button(0, false);
        finger.waiting = false;
        finger.done = true;
        this.second = id;
        this.button(1, true);
      }
      return;
    }
    this.liftSecond();
    if (mouse && !this.moving && this.aiming(t)) {
      this.aim.rewind(t);
    }
    this.finger = { id, start: p, at: p, t, waiting: mouse, moved: false, done: false };
    this.follow(p, view);
  }

  fingerMove(id: number, p: Point, view: Size, t: number): void {
    const { finger } = this;
    if (finger?.id !== id || finger.done) {
      return;
    }
    finger.moved ||= Math.hypot(p.x - finger.start.x, p.y - finger.start.y) >= TREMBLE;
    if (finger.moved) {
      this.press();
    } else {
      this.rest(t);
    }
    if (finger.waiting) {
      return;
    }
    if (!this.direct()) {
      this.travel.x += (p.x - finger.at.x) / view.width;
      this.travel.y += (p.y - finger.at.y) / view.height;
    }
    finger.at = p;
    this.follow(p, view);
  }

  /** `cancelled`: the system took the finger away, so it is no tap. */
  fingerUp(id: number, t: number, cancelled = false): void {
    if (id === this.second) {
      this.liftSecond();
    }
    const { finger } = this;
    if (finger?.id !== id) {
      return;
    }
    if (finger.waiting && !cancelled) {
      this.press();
      this.steadyUntil = t + STEADY;
    }
    this.button(0, false);
    this.finger = null;
    this.touchAt = null;
  }

  /** To be called `HOLD` after a finger went down: presses the left button if it still rests. */
  rest(t: number): void {
    if (this.finger && t - this.finger.t >= HOLD) {
      this.press();
    }
  }

  /** Holds or lets go of the control that moves the area. */
  move(down: boolean): void {
    if (this.moving === down) {
      return;
    }
    this.moving = down;
    if (!down && this.settings.inputMode === 'touch') {
      this.finger = null;
      this.touchAt = null;
    }
    this.events.motion();
  }

  private press(): void {
    if (this.finger?.waiting) {
      this.finger.waiting = false;
      this.button(0, true);
    }
  }

  private liftSecond(): void {
    this.second = null;
    this.button(1, false);
  }

  private direct(): boolean {
    return this.settings.touchStyle === 'direct' && this.settings.inputMode !== 'touch';
  }

  private follow(p: Point, view: Size): void {
    const part = (v: number): number => Math.min(Math.max(v, 0), 1);
    this.touchAt = this.direct() ? { x: part(p.x / view.width), y: part(p.y / view.height) } : null;
    this.events.motion();
  }

  private button(index: ButtonIndex, down: boolean): void {
    if (this.held[index] !== down) {
      this.held[index] = down;
      this.events.button(index, down);
    }
  }

  /** Lets go of everything: the page is hidden or turned, or the connection was lost. */
  release(): void {
    this.finger = null;
    this.touchAt = null;
    this.slide = null;
    this.steadyUntil = -Infinity;
    this.move(false);
    this.button(0, false);
    this.liftSecond();
  }

  zoomDown(y: number, t: number): void {
    this.slide = { y, from: this.zoom, t, moved: false };
  }

  /** `height` is that of the slider: its whole length covers the whole range. */
  zoomMove(y: number, height: number): void {
    const { slide } = this;
    if (!slide) {
      return;
    }
    if (!slide.moved) {
      if (Math.abs(slide.y - y) >= SLACK) {
        // From here on, so the zoom does not jump by the slack.
        slide.moved = true;
        slide.y = y;
      }
      return;
    }
    if (!this.held.includes(true)) {
      this.setZoom(slide.from * this.settings.maxZoom ** ((slide.y - y) / height));
    }
  }

  zoomUp(t: number): void {
    const { slide } = this;
    this.slide = null;
    if (!slide) {
      return;
    }
    if (slide.moved) {
      // A small correction is not a level of its own.
      if (Math.abs(Math.log(this.zoom / slide.from)) > 0.2) {
        this.otherZoom = slide.from;
      }
    } else if (t - slide.t < TAP) {
      if (t - this.lastTap < DOUBLE_TAP && !this.held.includes(true)) {
        const target = this.otherZoom;
        this.otherZoom = this.zoom;
        this.setZoom(target);
        this.lastTap = -Infinity;
      } else {
        this.lastTap = t;
      }
    }
  }

  private setZoom(zoom: number): void {
    this.zoom = Math.min(Math.max(zoom, 1), this.settings.maxZoom);
    this.events.zoom(this.zoom);
  }
}
