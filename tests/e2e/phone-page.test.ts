// MIT License © 2026 Binary Dice Games
/** @file What the phone's touches and turns do on the computer, and the video that comes back. */
import type { Browser } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Area, Size } from '@gungnir/motion';
import { TestApp, canRunApp, eventually } from '../support/gungnir-app';
import { TestPhone, launchChrome } from '../support/phone';

describe.skipIf(!canRunApp)('the phone page', () => {
  let app: TestApp;
  let browser: Browser;
  let phone: TestPhone;
  let width: number;
  let picture: Size;

  beforeAll(async () => {
    [app, browser] = await Promise.all([TestApp.launch(), launchChrome()]);
    phone = await TestPhone.open(browser, await app.link());
    await phone.page.locator('#go').click();
    await (await app.page('control')).locator('#allow').click();
    // A picture on the whole screen whose colours tell the place.
    picture = await app.electron.evaluate(async ({ BrowserWindow, screen }) => {
      const picture = new BrowserWindow({
        ...screen.getPrimaryDisplay().bounds,
        frame: false,
        alwaysOnTop: true,
      });
      const html =
        '<body style="margin:0;height:100vh;background:linear-gradient(#0000,#0f0),' +
        'linear-gradient(90deg,#000,#f00);background-blend-mode:screen">';
      await picture.loadURL(`data:text/html,${encodeURIComponent(html)}`);
      // Not the display's: Windows keeps the window off the taskbar.
      return picture.getContentBounds();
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
          Math.round(r! - (255 * (a.x + places[i]![0] * a.width)) / picture.width),
          Math.round(g! - (255 * (a.y + places[i]![1] * a.height)) / picture.height),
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

  /** What the computer's buttons and cursor did since `from`, once `last` was the latest. */
  const logSince = async (from: number, last: string): Promise<string[]> => {
    const { log } = await eventually(
      () => app.driver(),
      (d) => d.log.length > from && d.log.at(-1) === last,
      last,
    );
    return log.slice(from);
  };
  const tap = async (finger: number): Promise<void> => {
    await phone.down(finger, await phone.point('view'));
    await phone.up(finger);
  };

  it('draws with a finger', async () => {
    const from = (await app.driver()).log.length;
    const start = await phone.point('view', 0.3, 0.3);
    await phone.down(1, start);
    await phone.move(1, { x: start.x, y: start.y + 60 });
    await phone.up(1);
    const line = await logSince(from, 'left up');
    expect(line[0]).toBe('left down');
    expect(line.length).toBeGreaterThan(2);
  });

  it('presses under a finger that rests', async () => {
    await phone.down(1, await phone.point('view'));
    await eventually(
      () => app.driver(),
      (d) => d.held[0],
      'the press',
    );
    await phone.up(1);
    await eventually(
      () => app.driver(),
      (d) => !d.held[0],
      'the release',
    );
  });

  it('clicks twice with two taps, at the same place', async () => {
    const from = (await app.driver()).log.length;
    await tap(1);
    await tap(1);
    await eventually(
      () => app.driver(),
      (d) => d.log.length >= from + 4,
      'both clicks',
    );
    const click = ['left down', 'left up'];
    expect((await app.driver()).log.slice(from)).toEqual([...click, ...click]);
  });

  it('clicks right with a second finger', async () => {
    const from = (await app.driver()).log.length;
    await phone.down(1, await phone.point('view', 0.4));
    await phone.down(2, await phone.point('view', 0.6));
    await phone.up(2);
    await phone.up(1);
    // On a slow computer the first finger counts as resting before the second one lands.
    expect((await logSince(from, 'right up')).slice(-2)).toEqual(['right down', 'right up']);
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

  it('aims by turning, inside the area', async () => {
    const area = await app.area();
    await phone.turn(5, 0, 200);
    const before = await rest();
    await phone.turn(20, 0, 400);
    const right = await rest();
    expect(right.x - before.x).toBeGreaterThan(40);
    expect(Math.abs(right.y - before.y)).toBeLessThan(10);
    await phone.turn(0, 20, 300);
    expect((await rest()).y - right.y).toBeLessThan(-20);
    expect(await app.area()).toEqual(area);
  });

  it('moves the area by turning while "Move the area" is held, also during a drag', async () => {
    const view = await phone.point('view', 0.4);
    await phone.down(1, view);
    await phone.move(1, { x: view.x + 20, y: view.y });
    const before = await rest();
    const area = await app.area();
    await phone.down(2, await phone.point('move'));
    await phone.turn(-20, 0, 400);
    const after = await rest();
    const moved = (await app.area()).x - area.x;
    expect(moved).toBeLessThan(-40);
    expect(Math.abs(after.x - before.x - moved)).toBeLessThan(2);
    expect((await app.driver()).held[0]).toBe(true);
    await phone.up(2);
    await phone.turn(-20, 0, 200);
    expect(await rest()).toEqual(after);
    await phone.up(1);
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
    expect((await phone.point('zoom')).x).toBeGreaterThan((await phone.point('move')).x);
    expect((await phone.point('move')).x).toBeGreaterThan((await phone.point('view')).x);
    await setting('mirror', false);
  });

  describe('in touch mode', () => {
    /** On the computer, where a place of the view is. */
    const onScreen = async (x: number, y: number): Promise<{ x: number; y: number }> => {
      const a = await app.area();
      return { x: a.x + x * a.width, y: a.y + y * a.height };
    };
    const near = (a: { x: number; y: number }, b: { x: number; y: number }): void => {
      expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(4);
    };
    const mode = async (name: 'mouse' | 'touch'): Promise<void> => {
      await phone.down(5, await phone.point('mode'));
      await phone.up(5);
      await phone.page.locator(`#mode-${name}.on`).waitFor();
    };

    it('is chosen with the button, which the settings follow', async () => {
      await mode('touch');
      expect(await phone.page.locator('#marker').isVisible()).toBe(false);
      const control = await app.page('control');
      expect(await control.locator('#set-inputMode').inputValue()).toBe('touch');
    });

    it('passes on several fingers, and not to the mouse', async () => {
      const mouse = (await app.driver()).log.length;
      const [a, b] = [await phone.point('view', 0.25, 0.5), await phone.point('view', 0.75, 0.5)];
      await phone.down(1, a);
      await phone.down(2, b);
      const two = await eventually(
        () => app.touch(),
        (log) => log.at(-1)?.fingers.length === 2,
        'two fingers',
      );
      near(two.at(-1)!.fingers[0]!, await onScreen(0.25, 0.5));
      near(two.at(-1)!.fingers[1]!, await onScreen(0.75, 0.5));
      const target = await phone.point('view', 0.6, 0.6);
      await phone.move(2, target);
      const place = await onScreen(0.6, 0.6);
      await eventually(
        () => app.touch(),
        (log) => {
          const f = log.at(-1)?.fingers[1];
          return f !== undefined && Math.hypot(f.x - place.x, f.y - place.y) < 4;
        },
        'the movement',
      );
      await phone.up(1);
      await phone.up(2);
      await eventually(
        () => app.touch(),
        (log) => log.at(-1)?.fingers.length === 0,
        'the lift',
      );
      expect((await app.driver()).log.length).toBe(mouse);
    });

    it('passes on the pen with pressure and tilt', async () => {
      const from = await phone.point('view', 0.3, 0.3);
      const to = await phone.point('view', 0.6, 0.6);
      await phone.pen('mouseMoved', from);
      await eventually(
        () => app.touch(),
        (log) => log.at(-1)?.pen?.contact === false,
        'the pen above the screen',
      );
      await phone.pen('mousePressed', from, 0.25);
      await phone.pen('mouseMoved', to, 0.75, 30);
      const log = await eventually(
        () => app.touch(),
        (l) => (l.at(-1)?.pen?.pressure ?? 0) > 0.7,
        'the pressure',
      );
      const pen = log.at(-1)!.pen!;
      expect(pen).toMatchObject({ contact: true, tiltX: 30, eraser: false });
      expect(pen.pressure).toBeCloseTo(0.75, 1);
      near(pen, await onScreen(0.6, 0.6));
      await phone.pen('mouseReleased', to);
      await eventually(
        () => app.touch(),
        (l) => l.at(-1)?.pen?.contact !== true,
        'the lift of the pen',
      );
    });

    it('moves the area with "Move the area" and a finger, and touches nothing', async () => {
      const before = await app.area();
      await phone.down(1, await phone.point('move'));
      const touches = (await app.touch()).length;
      const start = await phone.point('view', 0.5, 0.5);
      const step = await phone.point('view', 0.6, 0.5);
      await phone.down(2, start);
      await phone.move(2, step);
      const after = await eventually(
        () => app.area(),
        (a) => Math.abs(a.x - before.x) > 5,
        'the area to move',
      );
      expect(Math.abs(after.width - before.width)).toBeLessThan(0.01);
      await phone.up(2);
      await phone.up(1);
      const since = (await app.touch()).slice(touches);
      expect(since.every((t) => t.fingers.length === 0 && t.pen === null)).toBe(true);
    });

    it('lifts everything when the mouse comes back', async () => {
      await phone.down(1, await phone.point('view'));
      await eventually(
        () => app.touch(),
        (log) => log.at(-1)?.fingers.length === 1,
        'the finger',
      );
      await mode('mouse');
      expect((await app.touch()).at(-1)!.fingers).toEqual([]);
      await phone.up(1);
    });
  });

  it('has its controls in reach of the thumbs on a tablet', async () => {
    const [width, height] = [1280, 800];
    await phone.page.setViewportSize({ width, height });
    for (const id of ['zoom', 'mode', 'move']) {
      const b = (await phone.page.locator(`#${id}`).boundingBox())!;
      expect(b.x + b.width, id).toBeLessThan(230);
      expect(b.y, id).toBeGreaterThan(height / 4);
      expect(b.y + b.height, id).toBeLessThan(height);
      expect(Math.min(b.width, b.height), id).toBeGreaterThanOrEqual(44);
    }
    const view = (await phone.page.locator('#view').boundingBox())!;
    expect(view.width).toBeGreaterThan(1000);
    await phone.page.setViewportSize({ width: 844, height: 390 });
  });

  it('lets go and asks to be turned in portrait', async () => {
    await phone.down(2, await phone.point('view'));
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
