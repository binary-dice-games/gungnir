// MIT License © 2026 Binary Dice Games
/**
 * @file The shared display and its coordinates, without Electron so it is unit tested. The model
 * works in pixels of the display; systems place cursors in units of their own.
 */
import type { Area, Point, Size } from '@gungnir/motion';

/** What is needed of an Electron `Display`. */
export interface ElectronDisplay {
  id: number;
  label: string;
  bounds: Area;
  scaleFactor: number;
}

export interface DisplayInfo {
  id: number;
  label: string;
  /** In physical pixels. */
  size: Size;
  /** The top left corner, in the system's units for the cursor. */
  origin: Point;
  /** The system's units per pixel. */
  unit: number;
  /** In Electron's units, for windows. */
  bounds: Area;
  scaleFactor: number;
}

/**
 * Describes a display. `physical` gives its bounds in physical pixels of the desktop on Windows,
 * where displays can have different scales (`screen.dipToScreenRect`).
 */
export function describeDisplay(
  d: ElectronDisplay,
  platform: NodeJS.Platform,
  physical: (dip: Area) => Area,
): DisplayInfo {
  const s = d.scaleFactor;
  const px =
    platform === 'win32'
      ? physical(d.bounds)
      : {
          x: d.bounds.x * s,
          y: d.bounds.y * s,
          width: d.bounds.width * s,
          height: d.bounds.height * s,
        };
  const size = { width: Math.round(px.width), height: Math.round(px.height) };
  const mac = platform === 'darwin';
  return {
    id: d.id,
    label: `${d.label || 'Display'} (${size.width} x ${size.height})`,
    size,
    origin: mac ? { x: d.bounds.x, y: d.bounds.y } : { x: px.x, y: px.y },
    unit: mac ? 1 / s : 1,
    bounds: d.bounds,
    scaleFactor: s,
  };
}

/** A pixel of the display in the system's units. */
export function toSystem(d: DisplayInfo, p: Point): Point {
  return { x: d.origin.x + p.x * d.unit, y: d.origin.y + p.y * d.unit };
}

/** The other way; the point may be outside the display. */
export function fromSystem(d: DisplayInfo, p: Point): Point {
  return { x: (p.x - d.origin.x) / d.unit, y: (p.y - d.origin.y) / d.unit };
}

/** The width of the area's border, in CSS pixels. */
export const BORDER = 3;

/**
 * The outer edge of the border around `area`, in CSS pixels of the display. Outside the area, so
 * that the phone does not see it; with `hidden` (the system leaves the border out of captures) it
 * is moved inside the display where it would not be seen.
 */
export function outlineOf(area: Area, d: DisplayInfo, hidden: boolean): Area {
  const s = d.scaleFactor;
  const box = {
    left: area.x / s - BORDER,
    top: area.y / s - BORDER,
    right: (area.x + area.width) / s + BORDER,
    bottom: (area.y + area.height) / s + BORDER,
  };
  if (hidden) {
    box.left = Math.max(box.left, 0);
    box.top = Math.max(box.top, 0);
    box.right = Math.min(box.right, d.size.width / s);
    box.bottom = Math.min(box.bottom, d.size.height / s);
  }
  return { x: box.left, y: box.top, width: box.right - box.left, height: box.bottom - box.top };
}

/** The four sides of an outline as rectangles of whole pixels, for `BrowserWindow.setShape`. */
export function sidesOf(o: Area): Area[] {
  const x = Math.round(o.x);
  const y = Math.round(o.y);
  const width = Math.round(o.width);
  const height = Math.round(o.height);
  return [
    { x, y, width, height: BORDER },
    { x, y: y + height - BORDER, width, height: BORDER },
    { x, y, width: BORDER, height },
    { x: x + width - BORDER, y, width: BORDER, height },
  ];
}
