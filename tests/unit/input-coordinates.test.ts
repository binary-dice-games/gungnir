// MIT License © 2026 Binary Dice Games
import { describe, expect, it } from 'vitest';
import {
  describeDisplay,
  fromSystem,
  outlineOf,
  sidesOf,
  toSystem,
} from '../../server-app/src/main/displays';
import type { ElectronDisplay } from '../../server-app/src/main/displays';
import { createDriver } from '../../server-app/src/main/driver';
import { toAbsolute } from '../../server-app/src/main/driver/windows';
import { videoSize } from '../../server-app/src/session/video-size';

const display = (
  x: number,
  y: number,
  width: number,
  height: number,
  scaleFactor: number,
): ElectronDisplay => ({
  id: 1,
  label: '',
  bounds: { x, y, width, height },
  scaleFactor,
});
const unused = (): never => {
  throw new Error('only for Windows');
};

describe('display coordinates', () => {
  it('uses the physical bounds of Windows, also beside a display of another scale', () => {
    const physical = { x: 2560, y: -100, width: 1920, height: 1080 };
    const d = describeDisplay(display(1707, -67, 1280, 720, 1.5), 'win32', () => physical);
    expect(d.size).toEqual({ width: 1920, height: 1080 });
    expect(toSystem(d, { x: 10, y: 20 })).toEqual({ x: 2570, y: -80 });
  });

  it('uses points on macOS and pixels on Linux', () => {
    const mac = describeDisplay(display(-1440, 0, 1440, 900, 2), 'darwin', unused);
    expect(mac.size).toEqual({ width: 2880, height: 1800 });
    expect(toSystem(mac, { x: 2879, y: 1 })).toEqual({ x: -0.5, y: 0.5 });
    const linux = describeDisplay(display(100, 0, 800, 600, 2), 'linux', unused);
    expect(toSystem(linux, { x: 1, y: 2 })).toEqual({ x: 201, y: 2 });
    for (const d of [mac, linux]) {
      expect(fromSystem(d, toSystem(d, { x: 33, y: 44 }))).toEqual({ x: 33, y: 44 });
    }
  });

  it('gives Windows a position that it rounds to the same pixel', () => {
    for (const [start, size] of [
      [0, 1920],
      [-2560, 6400],
      [-1080, 1367],
    ] as const) {
      for (let p = start; p < start + size; p++) {
        expect(Math.floor((toAbsolute(p, start, size) * size) / 65536) + start).toBe(p);
      }
    }
  });
});

describe('the area outline', () => {
  const d = describeDisplay(display(0, 0, 1000, 500, 2), 'linux', unused);

  it('goes around the area, outside what the phone sees', () => {
    const area = { x: 200, y: 100, width: 400, height: 200 };
    expect(outlineOf(area, d, false)).toEqual({ x: 97, y: 47, width: 206, height: 106 });
  });

  it('stays visible at the edges where captures leave it out', () => {
    const all = { x: 0, y: 0, width: 2000, height: 1000 };
    expect(outlineOf(all, d, true)).toEqual({ x: 0, y: 0, width: 1000, height: 500 });
    expect(outlineOf(all, d, false).x).toBe(-3);
  });

  it('has sides that leave the middle open', () => {
    const inside = sidesOf({ x: 10, y: 20, width: 100, height: 50 }).some(
      (r) => r.x < 13 && r.x + r.width > 107 && r.y < 23 && r.y + r.height > 67,
    );
    expect(inside).toBe(false);
  });
});

describe('the video size', () => {
  it('does not depend on the zoom, and fits the phone', () => {
    const view = { width: 2076, height: 1170 };
    const at = (zoom: number): unknown =>
      videoSize({ width: 1916.3 / zoom, height: 1080 / zoom }, view, 1280);
    expect(at(1)).toEqual({ width: 1280, height: 722 });
    expect(at(7.3)).toEqual(at(1));
    expect(videoSize({ width: 16, height: 9 }, { width: 800, height: 450 }, 1280).width).toBe(800);
  });
});

describe('the driver', () => {
  it('refuses Wayland and says what to do', () => {
    expect(() => createDriver('linux', { XDG_SESSION_TYPE: 'wayland' })).toThrow(/X11/);
    expect(() => createDriver('aix', {})).toThrow(/aix/);
  });
});
