// MIT License © 2026 Binary Dice Games
import koffi from 'koffi';
import { DriverError } from './driver';
import type { InputDriver } from './driver';

/**
 * Linux X11, through XTest. Units are pixels of the X screen.
 * @throws {DriverError} when there is no X display (`no-display`)
 */
export function x11Driver(): InputDriver & { buttons(): number } {
  const x11 = koffi.load('libX11.so.6');
  const xtst = koffi.load('libXtst.so.6');
  const openDisplay = x11.func('void *XOpenDisplay(const char *name)');
  const defaultRootWindow = x11.func('ulong XDefaultRootWindow(void *display)');
  const flush = x11.func('int XFlush(void *display)');
  const queryPointer = x11.func(
    'int XQueryPointer(void *display, ulong window, _Out_ ulong *root, _Out_ ulong *child, ' +
      '_Out_ int *rootX, _Out_ int *rootY, _Out_ int *x, _Out_ int *y, _Out_ uint *mask)',
  );
  const fakeMotion = xtst.func(
    'int XTestFakeMotionEvent(void *display, int screen, int x, int y, ulong delay)',
  );
  const fakeButton = xtst.func(
    'int XTestFakeButtonEvent(void *display, uint button, int down, ulong delay)',
  );
  const display = openDisplay(null);
  if (!display) {
    throw new DriverError('no-display', 'There is no X11 display.');
  }
  const root = defaultRootWindow(display);
  const query = (): { x: number; y: number; mask: number } => {
    const [r, c, x, y, wx, wy, mask] = [[0], [0], [0], [0], [0], [0], [0]] as [number][];
    queryPointer(display, root, r, c, x, y, wx, wy, mask);
    return { x: x![0], y: y![0], mask: mask![0] };
  };
  return {
    name: 'x11',
    get() {
      const { x, y } = query();
      return { x, y };
    },
    /** The buttons held now: bit 0 the left one, bit 1 the right one. */
    buttons() {
      const { mask } = query();
      return ((mask >> 8) & 1) | (((mask >> 10) & 1) << 1);
    },
    move(p) {
      fakeMotion(display, -1, Math.round(p.x), Math.round(p.y), 0);
      flush(display);
    },
    button(index, down) {
      fakeButton(display, index === 0 ? 1 : 3, down ? 1 : 0, 0);
      flush(display);
    },
  };
}
