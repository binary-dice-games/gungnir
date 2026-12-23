// MIT License © 2026 Binary Dice Games
import { DriverError } from './driver';
import type { InputDriver } from './driver';
import { macosDriver } from './macos';
import { windowsDriver } from './windows';
import { x11Driver } from './x11';

export * from './driver';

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
