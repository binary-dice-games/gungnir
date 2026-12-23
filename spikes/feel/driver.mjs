// MIT License © 2026 Binary Dice Games
/**
 * @file Moves the system's cursor and presses its buttons through koffi: mouse_event on
 * Windows, XTest on Linux X11. Coordinates are physical pixels of the whole desktop.
 */
import koffi from 'koffi';

function windowsDriver() {
  const user32 = koffi.load('user32.dll');
  koffi.struct('POINT', { x: 'int32', y: 'int32' });
  const mouseEvent = user32.func(
    'void __stdcall mouse_event(uint32 flags, uint32 dx, uint32 dy, uint32 data, uintptr_t extra)',
  );
  const GetCursorPos = user32.func('bool __stdcall GetCursorPos(_Out_ POINT *p)');
  const GetSystemMetrics = user32.func('int __stdcall GetSystemMetrics(int index)');
  const MOVE = 0x0001;
  const VIRTUALDESK = 0x4000;
  const ABSOLUTE = 0x8000;
  const BUTTONS = [
    [0x0002, 0x0004], // left down, up
    [0x0008, 0x0010], // right down, up
  ];
  const send = (flags, dx = 0, dy = 0) => mouseEvent(flags, dx, dy, 0, 0);
  return {
    name: 'Windows mouse_event',
    get() {
      const p = {};
      GetCursorPos(p);
      return { x: p.x, y: p.y };
    },
    move(x, y) {
      // 0..65535 over the whole virtual desktop; rounded up so Windows lands on the same pixel.
      const [vx, vy, vw, vh] = [76, 77, 78, 79].map((i) => GetSystemMetrics(i));
      const nx = Math.ceil(((Math.round(x) - vx) * 65536) / vw);
      const ny = Math.ceil(((Math.round(y) - vy) * 65536) / vh);
      send(MOVE | ABSOLUTE | VIRTUALDESK, nx, ny);
    },
    button(index, down) {
      send(BUTTONS[index][down ? 0 : 1]);
    },
  };
}

function x11Driver() {
  const x11 = koffi.load('libX11.so.6');
  const xtst = koffi.load('libXtst.so.6');
  const XOpenDisplay = x11.func('void *XOpenDisplay(const char *name)');
  const XDefaultRootWindow = x11.func('ulong XDefaultRootWindow(void *d)');
  const XFlush = x11.func('int XFlush(void *d)');
  const XQueryPointer = x11.func(
    'int XQueryPointer(void *d, ulong w, _Out_ ulong *root, _Out_ ulong *child, _Out_ int *rx, ' +
      '_Out_ int *ry, _Out_ int *wx, _Out_ int *wy, _Out_ uint *mask)',
  );
  const Motion = xtst.func('int XTestFakeMotionEvent(void *d, int screen, int x, int y, ulong t)');
  const Button = xtst.func('int XTestFakeButtonEvent(void *d, uint button, int down, ulong t)');
  const d = XOpenDisplay(null);
  if (!d) {
    throw new Error('no X11 display');
  }
  const root = XDefaultRootWindow(d);
  return {
    name: 'X11 XTest',
    get() {
      const [r, c, x, y, wx, wy, mask] = [[0], [0], [0], [0], [0], [0], [0]];
      XQueryPointer(d, root, r, c, x, y, wx, wy, mask);
      return { x: x[0], y: y[0], buttons: ((mask[0] >> 8) & 1) | (((mask[0] >> 10) & 1) << 1) };
    },
    move(x, y) {
      Motion(d, -1, Math.round(x), Math.round(y), 0);
      XFlush(d);
    },
    button(index, down) {
      Button(d, index === 0 ? 1 : 3, down ? 1 : 0, 0);
      XFlush(d);
    },
  };
}

/** The driver of this system. Throws where there is none. */
export function createDriver() {
  if (process.platform === 'win32') {
    return windowsDriver();
  }
  if (process.platform === 'linux') {
    return x11Driver();
  }
  throw new Error(`the prototype has no mouse control for ${process.platform}`);
}
