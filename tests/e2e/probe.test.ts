// MIT License © 2026 Binary Dice Games
/** @file Temporary: what Windows does with touch after the pen. */
import { it } from 'vitest';
import type { PenAt } from '../../server-app/src/main/driver/touch';
import { windowsTouch } from '../../server-app/src/main/driver/windows-touch';
import { TestApp } from '../support/gungnir-app';

const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
it('probe', async () => {
  const app = await TestApp.launch();
  await app.electron.evaluate(async ({ BrowserWindow, screen }) => {
    const pad = new BrowserWindow({ ...screen.getPrimaryDisplay().bounds, frame: false, alwaysOnTop: true });
    const g = globalThis as unknown as { pad: unknown; msgs: string[] };
    g.pad = pad;
    g.msgs = [];
    for (const m of [0x245, 0x246, 0x247, 0x249, 0x24a, 0x24b, 0x24c, 0x201, 0x202])
      pad.hookWindowMessage(m, (w: Buffer) => g.msgs.push(`${m.toString(16)}#${w.readUInt16LE(0)}`));
    await pad.loadURL(`data:text/html,${encodeURIComponent('<body style="height:100vh;margin:0;touch-action:none">')}`);
    await pad.webContents.executeJavaScript(`window.seen = [];
      for (const type of ['pointerover','pointerdown', 'pointerup', 'pointercancel','pointerout'])
        addEventListener(type, (e) => seen.push(type.slice(7) + ':' + e.pointerType + e.pointerId)); 0`);
  });
  const take = (): Promise<unknown> =>
    app.electron.evaluate(async () => {
      const g = globalThis as unknown as { pad: Electron.BrowserWindow; msgs: string[] };
      const dom = (await g.pad.webContents.executeJavaScript('seen.splice(0)')) as string[];
      return { msgs: g.msgs.splice(0).join(' '), dom: dom.join(' ') };
    });
  let touch = windowsTouch();
  const timer = setInterval(() => touch.refresh(), 50);
  const pen = (contact: boolean): PenAt => ({ x: 400, y: 350, pressure: contact ? 0.5 : 0, tiltX: 0, tiltY: 0, contact, barrel: false, eraser: false });
  const tap = async (name: string, x = 300): Promise<void> => {
    touch.update([{ id: ++id, x, y: 300, pressure: 0.5 }], null);
    await wait(200);
    touch.update([], null);
    await wait(150);
    console.log('PROBE', name, JSON.stringify(await take()));
  };
  const stroke = async (hover: boolean, name: string): Promise<void> => {
    if (hover) { touch.update([], pen(false)); await wait(60); }
    touch.update([], pen(true)); await wait(120);
    if (hover) { touch.update([], pen(false)); await wait(60); }
    touch.update([], null); await wait(100);
    console.log('PROBE', name, JSON.stringify(await take()));
  };
  let id = 0;
  await wait(500);
  await tap('baseline 1');
  await tap('baseline 2');
  await stroke(false, 'stroke A (no hover)');
  await tap('A tap at once');
  await wait(2000);
  await tap('A tap after 2 s');
  await tap('A tap elsewhere', 700);
  await stroke(true, 'stroke B (hover)');
  await tap('B tap at once');
  await wait(1000);
  await tap('B tap after 1 s');
  await tap('B second');
  touch.close(); touch = windowsTouch();
  await tap('new devices, at once');
  await wait(500);
  await tap('new devices, 0.5 s');
  await stroke(true, 'stroke C (hover)');
  touch.close(); touch = windowsTouch();
  await tap('C new devices, at once');
  await tap('C second');
  clearInterval(timer);
  touch.close();
  await app.close();
}, 60000);
