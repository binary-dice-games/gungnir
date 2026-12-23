// MIT License © 2026 Binary Dice Games
/** @file Starts the app. */
import { app } from 'electron';
import { GungnirApp } from './app';
import { FakeDriver } from './driver/fake';

// Real local addresses for the phone instead of mDNS names, which some networks do not resolve;
// and the hidden session window must go on working behind others.
app.commandLine.appendSwitch(
  'disable-features',
  'WebRtcHideLocalIpsWithMdns,CalculateNativeWinOcclusion',
);

// For tests, and never in the installed app: another data folder, any port, and a driver that
// moves nothing.
const testing = !app.isPackaged && process.env.GUNGNIR_TEST_DATA !== undefined;
if (testing) {
  app.setPath('userData', process.env.GUNGNIR_TEST_DATA!);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  void app.whenReady().then(async () => {
    const driver = testing ? new FakeDriver() : undefined;
    const gungnir = new GungnirApp({
      dir: __dirname,
      ...(driver ? { driver, port: 0 } : {}),
    });
    if (driver) {
      Object.assign(globalThis, { __gungnir: { app: gungnir, driver } });
    }
    app.on('second-instance', () => gungnir.showWindow());
    app.on('will-quit', () => gungnir.quit());
    await gungnir.start();
  });
}
