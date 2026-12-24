// MIT License © 2026 Binary Dice Games
/** @file The cursor and the area (spec/01_core_features/DESIGN.md sections 4.2 and 4.4). */

export interface Point {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

export type Area = Point & Size;

/** The cursor stays this far from the area's edges, in parts of the area, where the display allows. */
const MARGIN = 0.04;

const clamp = (v: number, lo: number, hi: number): number => Math.min(Math.max(v, lo), hi);

/**
 * Holds the cursor and the area, in pixels from the display's top left corner. The cursor is
 * always inside the area, and the area inside the display.
 */
export class PointerModel {
  zoom = 1;
  readonly cursor: Point;
  readonly area: Area = { x: 0, y: 0, width: 1, height: 1 };

  /** `aspect` is the width of the view divided by its height. */
  constructor(
    readonly display: Size,
    public aspect = 16 / 9,
  ) {
    this.cursor = { x: display.width / 2, y: display.height / 2 };
    this.resize({ x: 0.5, y: 0.5 });
  }

  /** The cursor's place in the area, 0 to 1 on each axis. */
  place(): Point {
    const { area, cursor } = this;
    return { x: (cursor.x - area.x) / area.width, y: (cursor.y - area.y) / area.height };
  }

  /** Gives the area the shape of the view. */
  setAspect(aspect: number): void {
    const at = this.place();
    this.aspect = aspect;
    this.resize(at);
  }

  /** Changes the size of the area; the cursor keeps its place in it where the display allows. */
  setZoom(zoom: number): void {
    const at = this.place();
    this.zoom = zoom;
    this.resize(at);
  }

  /** Moves the cursor and the area with it; on the way the cursor drifts to the area's centre. */
  aim(dx: number, dy: number): void {
    const at = this.place();
    const keep = Math.exp(-Math.hypot(dx, dy) / (this.area.width / 2));
    this.moveCursor(dx, dy);
    this.put({ x: 0.5 + (at.x - 0.5) * keep, y: 0.5 + (at.y - 0.5) * keep });
  }

  /** Moves the cursor by parts of the area, which scrolls only to keep the cursor inside. */
  fine(fx: number, fy: number): void {
    this.moveCursor(fx * this.area.width, fy * this.area.height);
    this.contain();
  }

  /** Puts the cursor at a place of the area, 0 to 1. */
  touch(at: Point): void {
    const { area, cursor } = this;
    this.moveCursor(area.x + at.x * area.width - cursor.x, area.y + at.y * area.height - cursor.y);
  }

  /** Takes the cursor's position from the real mouse; the area follows if it has to. */
  setCursor(p: Point): void {
    this.moveCursor(p.x - this.cursor.x, p.y - this.cursor.y);
    this.contain();
  }

  /** Moves the area alone; the cursor stays at its centre. For the touch and pen mode. */
  pan(dx: number, dy: number): void {
    const { area, cursor, display } = this;
    area.x = clamp(area.x + dx, 0, display.width - area.width);
    area.y = clamp(area.y + dy, 0, display.height - area.height);
    cursor.x = area.x + area.width / 2;
    cursor.y = area.y + area.height / 2;
  }

  private moveCursor(dx: number, dy: number): void {
    this.cursor.x = clamp(this.cursor.x + dx, 0, this.display.width - 1);
    this.cursor.y = clamp(this.cursor.y + dy, 0, this.display.height - 1);
  }

  private resize(at: Point): void {
    const { display, aspect, area } = this;
    area.width = Math.min(display.width, display.height * aspect) / this.zoom;
    area.height = area.width / aspect;
    this.put(at);
  }

  /** Places the area so that the cursor is at `at` of it, inside the display. */
  private put(at: Point): void {
    const { area, cursor, display } = this;
    area.x = clamp(cursor.x - at.x * area.width, 0, display.width - area.width);
    area.y = clamp(cursor.y - at.y * area.height, 0, display.height - area.height);
  }

  private contain(): void {
    const at = this.place();
    this.put({ x: clamp(at.x, MARGIN, 1 - MARGIN), y: clamp(at.y, MARGIN, 1 - MARGIN) });
  }
}
