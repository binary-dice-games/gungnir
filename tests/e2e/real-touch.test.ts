// MIT License © 2026 Binary Dice Games
/**
 * @file The system's real touch and pen input. It takes over the screen, so it runs only where
 * GUNGNIR_REAL_INPUT is set: on CI's machines, which nobody sits at.
 */
import { execFileSync } from 'node:child_process';
import { closeSync, constants, openSync, readFileSync, readSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { TouchDriver } from '../../server-app/src/main/driver/touch';
import { PEN_NAME, TOUCH_NAME, uinputTouch } from '../../server-app/src/main/driver/uinput';
import { windowsTouch } from '../../server-app/src/main/driver/windows-touch';
import { TestApp, eventually } from '../support/gungnir-app';

const allowed = Boolean(process.env.GUNGNIR_REAL_INPUT);
const PEN = { tiltX: 30, tiltY: -20, barrel: false, eraser: false };

interface Seen {
  type: string;
  pointer: string;
  id: number;
  x: number;
  y: number;
  pressure: number;
  tiltX: number;
  tiltY: number;
}

describe.skipIf(!allowed || process.platform !== 'win32')('touch and pen of Windows', () => {
  let app: TestApp;
  let touch: TouchDriver;

  beforeAll(async () => {
    app = await TestApp.launch();
    await app.electron.evaluate(async ({ BrowserWindow, screen }) => {
      const pad = new BrowserWindow({
        ...screen.getPrimaryDisplay().bounds,
        frame: false,
        alwaysOnTop: true,
      });
      await pad.loadURL(
        `data:text/html,${encodeURIComponent('<title>pad</title><body style="height:100vh;margin:0;touch-action:none">')}`,
      );
      await pad.webContents.executeJavaScript(`window.seen = [];
        for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'])
          addEventListener(type, (e) => seen.push({ type, pointer: e.pointerType, id: e.pointerId,
            x: e.screenX * devicePixelRatio, y: e.screenY * devicePixelRatio,
            pressure: e.pressure, tiltX: e.tiltX, tiltY: e.tiltY })); 0`);
      (globalThis as unknown as { pad: Electron.BrowserWindow }).pad = pad;
    });
    touch = windowsTouch();
  });
  afterAll(async () => {
    touch?.close();
    await app?.close();
  });
  const seen = (pointer: string): Promise<Seen[]> =>
    app.electron.evaluate(async (_e, name) => {
      const { pad } = globalThis as unknown as { pad: Electron.BrowserWindow };
      const all = (await pad.webContents.executeJavaScript('seen')) as Seen[];
      return all.filter((e) => e.pointer === name);
    }, pointer);

  it('draws with pressure and tilt', async () => {
    touch.update([], { ...PEN, x: 300, y: 300, pressure: 0, contact: false });
    touch.update([], { ...PEN, x: 300, y: 300, pressure: 0.25, contact: true });
    touch.update([], { ...PEN, x: 400, y: 350, pressure: 0.75, contact: true });
    const drawn = await eventually(
      () => seen('pen'),
      (all) => all.some((e) => e.pressure > 0.7),
      'the pen',
    );
    const last = drawn.at(-1)!;
    expect(Math.hypot(last.x - 400, last.y - 350)).toBeLessThan(3);
    expect(last).toMatchObject({ tiltX: 30, tiltY: -20 });
    touch.update([], null);
    await eventually(
      () => seen('pen'),
      (all) => all.some((e) => e.type === 'pointerup'),
      'the lift',
    );
  });

  it('touches with two fingers', async () => {
    touch.update([{ id: 1, x: 300, y: 300, pressure: 0.5 }], null);
    touch.update(
      [
        { id: 1, x: 300, y: 300, pressure: 0.5 },
        { id: 2, x: 500, y: 300, pressure: 0.5 },
      ],
      null,
    );
    const down = await eventually(
      () => seen('touch'),
      (all) => all.filter((e) => e.type === 'pointerdown').length === 2,
      'two fingers',
    );
    expect(new Set(down.map((e) => e.id)).size).toBe(2);
    touch.update([], null);
    await eventually(
      () => seen('touch'),
      (all) => all.filter((e) => e.type === 'pointerup').length === 2,
      'the lifts',
    );
  });
});

describe.skipIf(!allowed || process.platform !== 'linux')('touch and pen of Linux', () => {
  let touch: TouchDriver;
  beforeAll(() => {
    touch = uinputTouch(() => ({ x: 0, y: 0, width: 1000, height: 1000 }));
  });
  afterAll(() => touch?.close());

  /** The system's device file for the device called `name`. */
  const fileOf = (name: string): string | undefined => {
    const block = readFileSync('/proc/bus/input/devices', 'utf8')
      .split('\n\n')
      .find((b) => b.includes(`Name="${name}"`));
    const event = block && /event\d+/.exec(block)?.[0];
    return event && `/dev/input/${event}`;
  };
  const open = (name: string): Promise<number> =>
    eventually(
      async () => {
        try {
          return openSync(fileOf(name)!, constants.O_RDONLY | constants.O_NONBLOCK);
        } catch {
          return -1;
        }
      },
      (fd) => fd >= 0,
      `the device ${name}`,
    );
  const read = (fd: number): string[] => {
    const b = Buffer.alloc(24 * 64);
    const n = readSync(fd, b);
    return Array.from({ length: n / 24 }, (_v, i) =>
      [b.readUInt16LE(24 * i + 16), b.readUInt16LE(24 * i + 18), b.readInt32LE(24 * i + 20)].join(),
    );
  };

  it('makes devices that pass on fingers and pen', async () => {
    const [fingers, pen] = [await open(TOUCH_NAME), await open(PEN_NAME)];
    touch.update(
      [
        { id: 1, x: 999, y: 0, pressure: 0.5 },
        { id: 2, x: 0, y: 999, pressure: 0.5 },
      ],
      { ...PEN, x: 999, y: 0, pressure: 0.5, contact: true },
    );
    const touched = read(fingers);
    expect(touched).toEqual(expect.arrayContaining(['3,57,1', '3,57,2', '3,53,65535', '1,330,1']));
    expect(read(pen)).toEqual(
      expect.arrayContaining(['1,320,1', '1,330,1', '3,24,2048', '3,26,30', '3,27,-20']),
    );
    touch.update([], null);
    expect(read(fingers)).toContain('1,330,0');
    expect(read(pen)).toContain('1,320,0');
    closeSync(fingers);
    closeSync(pen);
  });

  it('makes devices that desktops take for a touch screen and a pen tablet', async () => {
    await open(PEN_NAME).then(closeSync);
    const all = execFileSync('libinput', ['list-devices'], { encoding: 'utf8' }).split('\n\n');
    const has = (name: string): string | undefined => all.find((d) => d.includes(name));
    expect(has(TOUCH_NAME)).toMatch(/Capabilities:.*touch/);
    expect(has(PEN_NAME)).toMatch(/Capabilities:.*tablet/);
  });
});
