// MIT License © 2026 Binary Dice Games
/** @file Cursor and area (spec/01_core_features/DESIGN.md section 4), pure. */

const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);

/** Holds the cursor and the area in pixels of the display, from its top left corner. */
export class PointerModel {
  constructor(display, aspect = 16 / 9) {
    this.display = display;
    this.zoom = 1;
    this.cursor = { x: display.width / 2, y: display.height / 2 };
    this.area = { x: 0, y: 0, width: 1, height: 1 };
    this.setAspect(aspect);
  }

  /** The cursor's place in the area, 0 to 1 on each axis. */
  place() {
    const { area, cursor } = this;
    return { x: (cursor.x - area.x) / area.width, y: (cursor.y - area.y) / area.height };
  }

  setAspect(aspect) {
    this.aspect = aspect;
    this.setZoom(this.zoom);
  }

  /** Changes the size of the area and keeps the cursor's place in it where the display allows. */
  setZoom(zoom) {
    const { display, aspect } = this;
    const at = this.place();
    this.zoom = zoom;
    const width = Math.min(display.width, display.height * aspect) / zoom;
    this.area.width = width;
    this.area.height = width / aspect;
    this.put(at);
  }

  /** @private Places the area so the cursor is at `at` of it, inside the display. */
  put(at) {
    const { area, cursor, display } = this;
    area.x = clamp(cursor.x - at.x * area.width, 0, display.width - area.width);
    area.y = clamp(cursor.y - at.y * area.height, 0, display.height - area.height);
  }

  /** @private */
  moveCursor(dx, dy) {
    this.cursor.x = clamp(this.cursor.x + dx, 0, this.display.width - 1);
    this.cursor.y = clamp(this.cursor.y + dy, 0, this.display.height - 1);
  }

  /** Moves the cursor and the area with it; the cursor drifts to the area's centre on the way. */
  aim(dx, dy) {
    const at = this.place();
    const keep = Math.exp(-Math.hypot(dx, dy) / (this.area.width / 2));
    this.moveCursor(dx, dy);
    this.put({ x: 0.5 + (at.x - 0.5) * keep, y: 0.5 + (at.y - 0.5) * keep });
  }

  /** Moves the cursor by a part of the area; the area moves only to keep the cursor inside. */
  fine(fx, fy, margin = 0.04) {
    this.moveCursor(fx * this.area.width, fy * this.area.height);
    this.contain(margin);
  }

  /** Puts the cursor at a place of the area (direct touch). */
  touch(fx, fy) {
    const { area, cursor } = this;
    this.moveCursor(area.x + fx * area.width - cursor.x, area.y + fy * area.height - cursor.y);
  }

  /** Takes the cursor from the real mouse; the area follows if it has to. */
  setCursor(x, y) {
    this.cursor = { x, y };
    this.moveCursor(0, 0);
    this.contain(0.04);
  }

  /** @private */
  contain(margin) {
    const at = this.place();
    this.put({ x: clamp(at.x, margin, 1 - margin), y: clamp(at.y, margin, 1 - margin) });
  }
}
