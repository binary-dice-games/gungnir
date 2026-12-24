// MIT License © 2026 Binary Dice Games
/** @file Starts the app. */
import { app } from 'electron';
import { GungnirApp } from './app';
import { ONLINE } from '@gungnir/protocol';
import type { Online } from '@gungnir/protocol';
import { FakeDriver, FakeTouch } from './driver/fake';
import { forbiddenSwitches } from './switches';

// Real local addresses for the phone instead of mDNS names, which some networks do not resolve;
// and the hidden session window must go on working behind others.
app.commandLine.appendSwitch(
  'disable-features',
  'WebRtcHideLocalIpsWithMdns,CalculateNativeWinOcclusion',
);

// For tests, and never in the installed app: another data folder, any port, a driver that moves
// nothing, and the internet only as far as the test provides it.
const testing = !app.isPackaged && process.env.GUNGNIR_TEST_DATA !== undefined;
if (testing) {
  app.setPath('userData', process.env.GUNGNIR_TEST_DATA!);
}

if (app.isPackaged && forbiddenSwitches(process.argv).length > 0) {
  app.exit(1);
} else if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  void app.whenReady().then(async () => {
    const driver = testing ? new FakeDriver() : undefined;
    const touch = new FakeTouch();
    const gungnir = new GungnirApp({
      dir: __dirname,
      online: testing
        ? (JSON.parse(process.env.GUNGNIR_TEST_ONLINE ?? 'null') as Online | null)
        : ONLINE,
      ...(driver ? { driver, touch, port: 0 } : {}),
    });
    if (driver) {
      Object.assign(globalThis, { __gungnir: { app: gungnir, driver, touch } });
    }
    app.on('second-instance', () => gungnir.showWindow());
    app.on('will-quit', () => gungnir.quit());
    await gungnir.start();
  });
}
