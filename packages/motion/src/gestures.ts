// MIT License © 2026 Binary Dice Games
/**
 * @file What the thumbs do (spec/01_core_features/DESIGN.md sections 4.2 and 4.4), without the
 * page: positions come in, travel, buttons and zoom go out. Times in seconds.
 */
import type { AimFilter } from './aim-filter';
import type { Point, Size } from './pointer-model';

export type ButtonIndex = 0 | 1;

export interface GestureSettings {
  aimWhileTouching: boolean;
  touchStyle: 'touchpad' | 'direct';
  maxZoom: number;
  /** With 'touch' the thumb and the rotation only move the area, while `move` is held. */
  inputMode?: 'mouse' | 'touch';
}

export interface GestureEvents {
  /** The thumb moved or touched the view. */
  motion(): void;
  button(index: ButtonIndex, down: boolean): void;
  zoom(level: number): void;
}

/** A finger may move this many pixels on the zoom slider and still be a tap. */
const SLACK = 8;
const TAP = 0.25;
const DOUBLE_TAP = 0.35;

export class Gestures {
  /** Thumb travel since the start, in widths and heights of the view. */
  readonly travel: Point = { x: 0, y: 0 };
  /** With direct touch, where the thumb is on the view, 0 to 1. */
  touchAt: Point | null = null;
  zoom = 1;
  readonly held: [boolean, boolean] = [false, false];
  /** The control that moves the area in touch mode is held. */
  moving = false;
  private thumb: Point | null = null;
  private slide: { y: number; from: number; t: number; moved: boolean } | null = null;
  /** The level a double tap goes to. */
  private otherZoom = 4;
  private lastTap = -Infinity;

  constructor(
    private readonly aim: AimFilter,
    private readonly events: GestureEvents,
    public settings: GestureSettings,
  ) {}

  /** Whether rotation moves the cursor now. */
  aiming(): boolean {
    if (this.settings.inputMode === 'touch') {
      return this.moving;
    }
    return this.settings.aimWhileTouching || (!this.thumb && !this.held.includes(true));
  }

  /** The thumb on the view, at `p` pixels from the view's corner. */
  thumbDown(p: Point, view: Size): void {
    if (this.settings.inputMode === 'touch' && !this.moving) {
      return;
    }
    this.thumb = p;
    this.follow(p, view);
  }

  thumbMove(p: Point, view: Size): void {
    if (!this.thumb) {
      return;
    }
    if (!this.direct()) {
      this.travel.x += (p.x - this.thumb.x) / view.width;
      this.travel.y += (p.y - this.thumb.y) / view.height;
    }
    this.thumb = p;
    this.follow(p, view);
  }

  thumbUp(): void {
    this.thumb = null;
    this.touchAt = null;
  }

  /** Holds or lets go of the control that moves the area in touch mode. */
  move(down: boolean): void {
    this.moving = down;
    if (!down) {
      this.thumbUp();
    }
  }

  private direct(): boolean {
    return this.settings.touchStyle === 'direct' && this.settings.inputMode !== 'touch';
  }

  private follow(p: Point, view: Size): void {
    const part = (v: number): number => Math.min(Math.max(v, 0), 1);
    this.touchAt = this.direct() ? { x: part(p.x / view.width), y: part(p.y / view.height) } : null;
    this.events.motion();
  }

  button(index: ButtonIndex, down: boolean, t: number): void {
    if (this.held[index] === down) {
      return;
    }
    if (down && this.aiming() && !this.held.includes(true)) {
      this.aim.rewind(t);
    }
    this.held[index] = down;
    this.events.button(index, down);
  }

  /** Lets go of everything: the page is hidden or turned, or the connection was lost. */
  release(t: number): void {
    this.move(false);
    this.slide = null;
    this.button(0, false, t);
    this.button(1, false, t);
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
