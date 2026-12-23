// MIT License © 2026 Binary Dice Games
import type { Size } from '@gungnir/motion';

/**
 * The size of the video: the shape of the area, as wide as the phone's view but not wider than
 * `maxWidth`, in even numbers (what encoders take). The same for every zoom.
 */
export function videoSize(area: Size, view: Size, maxWidth: number): Size {
  const width = Math.max(16, Math.round(Math.min(maxWidth, view.width) / 16) * 16);
  return { width, height: Math.max(2, Math.round((width * area.height) / area.width / 2) * 2) };
}
