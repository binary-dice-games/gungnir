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

/** The real mouse stays this far from the area's edges, in parts of the area, where the display allows. */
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

  /** Moves the cursor inside the area, which stands still: the cursor stops at its edges. */
  aim(dx: number, dy: number): void {
    const { area, cursor } = this;
    cursor.x = clamp(cursor.x + dx, area.x, area.x + area.width - 1);
    cursor.y = clamp(cursor.y + dy, area.y, area.y + area.height - 1);
  }

  /** As `aim`, by parts of the area. */
  fine(fx: number, fy: number): void {
    this.aim(fx * this.area.width, fy * this.area.height);
  }

  /** Puts the cursor at a place of the area, 0 to 1. */
  touch(at: Point): void {
    const { area, cursor } = this;
    this.aim(area.x + at.x * area.width - cursor.x, area.y + at.y * area.height - cursor.y);
  }

  /** Takes the cursor's position from the real mouse; the area follows if it has to. */
  setCursor(p: Point): void {
    this.cursor.x = clamp(p.x, 0, this.display.width - 1);
    this.cursor.y = clamp(p.y, 0, this.display.height - 1);
    const at = this.place();
    this.put({ x: clamp(at.x, MARGIN, 1 - MARGIN), y: clamp(at.y, MARGIN, 1 - MARGIN) });
  }

  /** Moves the area up to the display's edges; the cursor keeps its place in it. */
  pan(dx: number, dy: number): void {
    const { area, cursor, display } = this;
    const { x, y } = area;
    area.x = clamp(x + dx, 0, display.width - area.width);
    area.y = clamp(y + dy, 0, display.height - area.height);
    cursor.x += area.x - x;
    cursor.y += area.y - y;
  }

  /** Puts the cursor at the centre of the area. */
  centre(): void {
    const { area, cursor } = this;
    cursor.x = area.x + area.width / 2;
    cursor.y = area.y + area.height / 2;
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
}
