// MIT License © 2026 Binary Dice Games
import { DriverError } from './driver';
import type { InputDriver } from './driver';
import { MacosTouch, macosDriver } from './macos';
import type { MacosDriver } from './macos';
import { MouseTouch } from './touch';
import type { TouchDriver } from './touch';
import { uinputTouch } from './uinput';
import { windowsDriver } from './windows';
import { windowsTouch } from './windows-touch';
import { x11Driver } from './x11';
import type { X11Driver } from './x11';

export * from './driver';
export * from './touch';

/**
 * The driver of this system.
 * @throws {DriverError} where the cursor cannot be moved
 */
export function createDriver(
  platform: NodeJS.Platform = process.platform,
  env: NodeJS.ProcessEnv = process.env,
): InputDriver {
  switch (platform) {
    case 'win32':
      return windowsDriver();
    case 'darwin':
      return macosDriver();
    case 'linux':
      if (env.XDG_SESSION_TYPE === 'wayland' || env.WAYLAND_DISPLAY) {
        throw new DriverError(
          'wayland',
          'gungnir cannot move the mouse under Wayland yet. Log out, choose a session with ' +
            '"X11" or "Xorg" on the login screen, and start gungnir again.',
        );
      }
      return x11Driver();
    default:
      throw new DriverError('unsupported', `gungnir cannot move the mouse on ${platform}.`);
  }
}

/**
 * Touch and pen of this system, `mouse` being its driver from `createDriver`. Where the system has
 * none, they work as the mouse and `limits` says so.
 */
export function createTouchDriver(
  mouse: InputDriver,
  platform: NodeJS.Platform = process.platform,
): TouchDriver {
  if (platform === 'darwin') {
    return new MacosTouch(mouse as MacosDriver);
  }
  try {
    return platform === 'win32'
      ? windowsTouch()
      : uinputTouch(() => (mouse as X11Driver).desktop());
  } catch {
    return new MouseTouch(
      mouse,
      platform === 'win32'
        ? 'This Windows is too old for touch and pen: they work as the mouse, without pressure.'
        : 'gungnir may not use /dev/uinput: touch and pen work as the mouse, without pressure. ' +
            'See docs/using-gungnir.md.',
    );
  }
}
