// MIT License © 2026 Binary Dice Games
/** @file Main process of the prototype: windows, screen source, cursor, HTTPS server, QR code. */
import { app, BrowserWindow, desktopCapturer, globalShortcut, ipcMain, screen, session } from 'electron';
import { randomBytes } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import qrcode from 'qrcode-generator';
import { createDriver } from './driver.mjs';
import { addresses, serve } from './net.mjs';

const here = dirname(fileURLToPath(import.meta.url));

// Offer real addresses to the phone instead of mDNS names, and keep capturing when covered.
app.commandLine.appendSwitch(
  'disable-features',
  'WebRtcHideLocalIpsWithMdns,CalculateNativeWinOcclusion',
);
if (process.env.GUNGNIR_DATA) {
  app.setPath('userData', process.env.GUNGNIR_DATA);
}

let displayId = null;

/** A display with its bounds in physical pixels of the desktop. */
function describe(d) {
  const px =
    process.platform === 'win32'
      ? screen.dipToScreenRect(null, d.bounds)
      : {
          x: d.bounds.x * d.scaleFactor,
          y: d.bounds.y * d.scaleFactor,
          width: d.bounds.width * d.scaleFactor,
          height: d.bounds.height * d.scaleFactor,
        };
  return { id: d.id, label: `${d.label || 'Display'} ${px.width}x${px.height}`, dip: d.bounds, px };
}

app.whenReady().then(async () => {
  const driver = createDriver();
  const token = randomBytes(16).toString('base64url');
  displayId = screen.getPrimaryDisplay().id;

  session.defaultSession.setDisplayMediaRequestHandler(async (_request, callback) => {
    const displays = screen.getAllDisplays();
    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: { width: 0, height: 0 },
    });
    const index = displays.findIndex((d) => d.id === displayId);
    callback({ video: sources.find((s) => s.display_id === String(displayId)) ?? sources[index] });
  });

  const win = new BrowserWindow({
    width: 1000,
    height: 820,
    title: 'gungnir prototype',
    webPreferences: { preload: join(here, 'app/preload.cjs'), backgroundThrottling: false },
  });
  win.removeMenu();

  // One offer at a time goes to the window, which answers it.
  let waiting = null;
  ipcMain.on('answer', (_e, answer) => waiting?.(answer));
  const onOffer = (offer) =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('the app did not answer')), 10_000);
      waiting = (answer) => {
        clearTimeout(timer);
        resolve(answer);
      };
      win.webContents.send('offer', offer);
    });
  const port = await serve({
    dataDir: app.getPath('userData'),
    phoneDir: join(here, 'phone'),
    token,
    onOffer,
  });

  // The cursor. `last` tells our own moves from those of the real mouse.
  let last = null;
  let wanted = null;
  const held = [false, false];
  const button = (index, down) => {
    if (held[index] !== down) {
      held[index] = down;
      driver.button(index, down);
    }
  };
  const release = () => held.forEach((_, i) => button(i, false));
  ipcMain.on('move', (_e, x, y) => {
    const now = driver.get();
    // The position read right after a move can be an old one, so either counts as ours.
    const away = (p) => !p || Math.hypot(now.x - p.x, now.y - p.y) > 3;
    const moved = last && away(last) && away(wanted);
    if (moved && !held.includes(true)) {
      last = now;
      wanted = null;
      win.webContents.send('mouse-moved', now);
      return;
    }
    driver.move(x, y);
    wanted = { x, y };
    last = driver.get();
  });
  ipcMain.on('button', (_e, index, down) => button(index, down));
  ipcMain.on('release', release);
  ipcMain.handle('cursor', () => ((wanted = null), (last = driver.get())));
  ipcMain.handle('info', async () => {
    const links = (await addresses()).map((a) => {
      const url = `https://${a.address}:${port}/#${token}`;
      const qr = qrcode(0, 'M');
      qr.addData(url);
      qr.make();
      return { ...a, url, svg: qr.createSvgTag({ cellSize: 8, margin: 32, scalable: true }) };
    });
    return {
      links,
      driver: driver.name,
      displays: screen.getAllDisplays().map(describe),
      displayId,
    };
  });
  ipcMain.handle('display', (_e, id) => {
    displayId = id;
  });
  ipcMain.on('sheet', () => {
    const d = screen.getAllDisplays().find((x) => x.id === displayId);
    const sheet = new BrowserWindow({ ...d.bounds, fullscreen: true, title: 'Practice sheet' });
    sheet.removeMenu();
    sheet.loadFile(join(here, 'app/sheet.html'));
  });

  globalShortcut.register('Control+Alt+G', () => {
    release();
    win.webContents.send('pause');
  });
  app.on('will-quit', release);
  win.webContents.on('render-process-gone', release);
  win.on('closed', () => app.quit());
  await win.loadFile(join(here, 'app/control.html'));
});
