// MIT License © 2026 Binary Dice Games
/** @file What the phone's touches and turns do on the computer, and the video that comes back. */
import type { Browser } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Area } from '@gungnir/motion';
import { TestApp, canRunApp, eventually } from '../support/gungnir-app';
import { TestPhone, launchChrome } from '../support/phone';

const SCREEN = { width: 1280, height: 800 };

describe.skipIf(!canRunApp)('the phone page', () => {
  let app: TestApp;
  let browser: Browser;
  let phone: TestPhone;
  let width: number;

  beforeAll(async () => {
    [app, browser] = await Promise.all([TestApp.launch(), launchChrome()]);
    phone = await TestPhone.open(browser, await app.link());
    await phone.page.locator('#go').click();
    await (await app.page('control')).locator('#allow').click();
    // A picture on the whole screen whose colours tell the place.
    await app.electron.evaluate(async ({ BrowserWindow, screen }) => {
      const picture = new BrowserWindow({
        ...screen.getPrimaryDisplay().bounds,
        frame: false,
        alwaysOnTop: true,
      });
      const html =
        '<body style="margin:0;height:100vh;background:linear-gradient(#0000,#0f0),' +
        'linear-gradient(90deg,#000,#f00);background-blend-mode:screen">';
      await picture.loadURL(`data:text/html,${encodeURIComponent(html)}`);
    });
    await eventually(
      () => phone.videoWidth(),
      (w) => w >= 640,
      'the video',
    );
    width = await phone.videoWidth();
    await app.moveMouse({ x: 640, y: 400 });
  });
  afterAll(async () => {
    await browser?.close();
    await app?.close();
  });

  const cursor = async (): Promise<{ x: number; y: number }> => (await app.driver()).at;
  /** The cursor once it has not moved for a while. */
  const rest = async (): Promise<{ x: number; y: number }> => {
    let last = { x: -1, y: -1 };
    let since = Date.now();
    return eventually(
      cursor,
      (at) => {
        if (at.x !== last.x || at.y !== last.y) {
          last = at;
          since = Date.now();
        }
        return Date.now() - since > 200;
      },
      'the cursor to rest',
    );
  };
  /** Checks that the video shows the area the computer says. */
  const showsArea = async (): Promise<void> => {
    const places: [number, number][] = [
      [0.1, 0.1],
      [0.9, 0.2],
      [0.5, 0.5],
      [0.2, 0.9],
    ];
    await eventually(
      async () => {
        const [a, colors] = await Promise.all([app.area(), phone.colors(places)]);
        return colors.map(([r, g], i) => [
          Math.round(r! - (255 * (a.x + places[i]![0] * a.width)) / SCREEN.width),
          Math.round(g! - (255 * (a.y + places[i]![1] * a.height)) / SCREEN.height),
        ]);
      },
      (errors) => errors.flat().every((e) => Math.abs(e) < 12),
      'the right part of the screen',
    );
  };
  const setting = async (key: string, value: boolean | string): Promise<void> => {
    await phone.page.locator('#open').click();
    const input = phone.page.locator(`#set-${key}`);
    await (typeof value === 'boolean' ? input.setChecked(value) : input.selectOption(value));
    await phone.page.locator('#close').click();
    const control = (await app.page('control')).locator(`#set-${key}`);
    await eventually(
      async () => (typeof value === 'boolean' ? control.isChecked() : control.inputValue()),
      (v) => v === value,
      'the setting on the computer',
    );
  };

  it('shows the area in the video', showsArea);

  it('moves the cursor with the thumb, in parts of the area', async () => {
    const start = await phone.point('view', 0.3);
    await phone.down(1, start);
    const view = (await phone.page.locator('#view').boundingBox())!;
    const { width: area } = await app.area();
    const before = await rest();
    await phone.move(1, { x: start.x + view.width / 10, y: start.y });
    await phone.up(1);
    const after = await rest();
    expect(Math.abs(after.x - before.x - area / 10)).toBeLessThan(3);
    expect(after.y).toBe(before.y);
  });

  it('draws while a button is held', async () => {
    const start = await phone.point('view', 0.3, 0.3);
    await phone.down(1, start);
    await phone.down(2, await phone.point('left'));
    await phone.move(1, { x: start.x, y: start.y + 60 });
    await phone.up(2);
    await phone.up(1);
    const { log } = await eventually(
      () => app.driver(),
      (d) => d.log.includes('left up'),
      'the release',
    );
    const line = log.slice(log.lastIndexOf('left down'), log.lastIndexOf('left up'));
    expect(line.length).toBeGreaterThan(1);
    await phone.down(2, await phone.point('right'));
    await phone.up(2);
    await eventually(
      () => app.driver(),
      (d) => d.log.at(-1) === 'right up',
      'the right click',
    );
  });

  it('zooms with the slider: a smaller area, the same video size', async () => {
    const at = await phone.point('zoom');
    const { height } = (await phone.page.locator('#zoom').boundingBox())!;
    const before: Area = await app.area();
    await phone.down(3, at);
    await phone.move(3, { x: at.x, y: at.y - 10 });
    await phone.move(3, { x: at.x, y: at.y - 10 - height / 3 });
    await phone.up(3);
    const area = await eventually(
      () => app.area(),
      (a) => Math.abs(before.width / a.width - 2) < 0.15,
      'the smaller area',
    );
    await showsArea();
    expect(await phone.videoWidth()).toBe(width);
    // The outline is around the area. Without a compositor it is drawn just outside.
    const outline = await app.page('outline');
    const box = await eventually(
      () => outline.locator('#border').boundingBox(),
      (b) => b && Math.abs(b.width - area.width - 6) < 1,
      'the outline',
    );
    expect(Math.abs(box!.x - area.x + 3)).toBeLessThan(1);
    expect(Math.abs(box!.height - area.height - 6)).toBeLessThan(1);
  });

  it('aims by turning, and the area comes along', async () => {
    await phone.turn(5, 0, 200);
    const before = await rest();
    await phone.turn(20, 0, 400);
    const right = await rest();
    expect(right.x - before.x).toBeGreaterThan(40);
    expect(Math.abs(right.y - before.y)).toBeLessThan(10);
    await phone.turn(0, 20, 300);
    expect((await rest()).y - right.y).toBeLessThan(-20);
    await showsArea();
  });

  it('stops aiming under a thumb, unless the setting says otherwise', async () => {
    await phone.down(1, await phone.point('view'));
    const before = await rest();
    await phone.turn(-30, 0, 300);
    expect(await rest()).toEqual(before);
    await phone.up(1);
    await setting('aimWhileTouching', true);
    await phone.down(1, await phone.point('view'));
    const touching = await rest();
    await phone.turn(-30, 0, 300);
    expect((await rest()).x - touching.x).toBeLessThan(-40);
    await phone.up(1);
    await setting('aimWhileTouching', false);
  });

  it('puts the cursor under the thumb with direct touch', async () => {
    await setting('touchStyle', 'direct');
    await phone.down(1, await phone.point('view', 0.25, 0.75));
    const at = await rest();
    const a = await app.area();
    expect(Math.abs(at.x - a.x - 0.25 * a.width)).toBeLessThan(4);
    expect(Math.abs(at.y - a.y - 0.75 * a.height)).toBeLessThan(4);
    await phone.up(1);
    await setting('touchStyle', 'touchpad');
  });

  it('goes on from where the real mouse was put', async () => {
    await app.moveMouse({ x: 300, y: 200 });
    await phone.turn(10, 0, 300);
    const at = await rest();
    expect(at.x).toBeGreaterThan(300);
    expect(at.x).toBeLessThan(420);
    expect(Math.abs(at.y - 200)).toBeLessThan(10);
  });

  it('mirrors the layout', async () => {
    await setting('mirror', true);
    expect((await phone.point('zoom')).x).toBeGreaterThan((await phone.point('left')).x);
    expect((await phone.point('left')).x).toBeGreaterThan((await phone.point('view')).x);
    await setting('mirror', false);
  });

  it('lets go and asks to be turned in portrait', async () => {
    await phone.down(2, await phone.point('left'));
    await eventually(
      () => app.driver(),
      (d) => d.held[0],
      'the press',
    );
    await phone.page.setViewportSize({ width: 390, height: 844 });
    await phone.page.locator('#turn').waitFor();
    await eventually(
      () => app.driver(),
      (d) => !d.held[0],
      'the release',
    );
    await phone.up(2);
    await phone.page.setViewportSize({ width: 844, height: 390 });
    await phone.page.locator('#turn').waitFor({ state: 'hidden' });
    expect(phone.errors).toEqual([]);
  });
});
