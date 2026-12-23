// MIT License © 2026 Binary Dice Games
import koffi from 'koffi';
import type { Point } from '@gungnir/motion';
import type { InputDriver } from './driver';

const MOVE = 0x0001;
const VIRTUAL_DESKTOP = 0x4000;
const ABSOLUTE = 0x8000;
/** Down and up of the left and the right button. */
const BUTTONS = [
  [0x0002, 0x0004],
  [0x0008, 0x0010],
] as const;
/** GetSystemMetrics: left, top, width and height of the desktop over all displays. */
const DESKTOP = [76, 77, 78, 79] as const;

/**
 * A pixel as `mouse_event` wants it: 0 to 65535 over the desktop. Rounded up, so that Windows,
 * which rounds down, lands on the same pixel.
 */
export function toAbsolute(pixel: number, start: number, size: number): number {
  return Math.ceil(((Math.round(pixel) - start) * 65536) / size);
}

/** Windows, through `mouse_event`. Units are physical pixels. */
export function windowsDriver(): InputDriver {
  const user32 = koffi.load('user32.dll');
  koffi.struct('POINT', { x: 'int32', y: 'int32' });
  const getCursorPos = user32.func('bool __stdcall GetCursorPos(_Out_ POINT *p)');
  const getSystemMetrics = user32.func('int __stdcall GetSystemMetrics(int index)');
  const mouseEvent = user32.func(
    'void __stdcall mouse_event(uint32 flags, uint32 dx, uint32 dy, uint32 data, uintptr_t extra)',
  );
  return {
    name: 'windows',
    get() {
      const p = {} as Point;
      getCursorPos(p);
      return { x: p.x, y: p.y };
    },
    move(p) {
      const [left, top, width, height] = DESKTOP.map((i) => getSystemMetrics(i) as number) as [
        number,
        number,
        number,
        number,
      ];
      const x = toAbsolute(p.x, left, width);
      const y = toAbsolute(p.y, top, height);
      mouseEvent(MOVE | ABSOLUTE | VIRTUAL_DESKTOP, x, y, 0, 0);
    },
    button(index, down) {
      mouseEvent(BUTTONS[index][down ? 0 : 1], 0, 0, 0, 0);
    },
  };
}
