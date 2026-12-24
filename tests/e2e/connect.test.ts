// MIT License © 2026 Binary Dice Games
/** @file From the QR code to control, and everything that must stop it. */
import jsQR from 'jsqr';
import type { Browser } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TestApp, canRunApp, eventually } from '../support/gungnir-app';
import { TestPhone, launchChrome } from '../support/phone';

describe.skipIf(!canRunApp)('connecting a phone', () => {
  let app: TestApp;
  let browser: Browser;
  let phone: TestPhone;
  let link: string;

  beforeAll(async () => {
    [app, browser] = await Promise.all([TestApp.launch(), launchChrome()]);
    link = await app.link();
  });
  afterAll(async () => {
    await browser?.close();
    await app?.close();
  });

  const text = (selector: string): Promise<string | null> =>
    phone.page.locator(selector).textContent();
  const visible = (selector: string): Promise<boolean> => phone.page.locator(selector).isVisible();
  /** The left button of the phone pressed until the computer has it. */
  const press = async (): Promise<void> => {
    await phone.down(9, await phone.point('left'));
    await eventually(
      () => app.driver(),
      (d) => d.held[0],
      'the press',
    );
  };
  const released = (): Promise<unknown> =>
    eventually(
      () => app.driver(),
      (d) => !d.held[0],
      'the release',
    );
  const allowed = (): Promise<unknown> =>
    eventually(async () => (await visible('#wait')) === false, Boolean, 'the board');

  it('shows a QR code of the link, also in the smallest window', async () => {
    const control = await app.page('control');
    for (const size of [
      { width: 340, height: 480 },
      { width: 480, height: 760 },
    ]) {
      await control.setViewportSize(size);
      const png = await control.locator('#code').screenshot({ scale: 'css' });
      const { data, width, height } = await control.evaluate(async (base64) => {
        const image = await createImageBitmap(
          new Blob([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))]),
        );
        const canvas = new OffscreenCanvas(image.width, image.height);
        const context = canvas.getContext('2d')!;
        context.drawImage(image, 0, 0);
        const pixels = context.getImageData(0, 0, image.width, image.height);
        return { data: [...pixels.data], width: image.width, height: image.height };
      }, png.toString('base64'));
      const decoded = jsQR(new Uint8ClampedArray(data), width, height)?.data;
      expect(decoded?.split('#')[1]).toBe(link.split('#')[1]);
    }
  });

  it('gives an unallowed phone nothing, and asks with the same code on both sides', async () => {
    const control = await app.page('control');
    // Only now: the page connects by itself, and the question takes the place of the code.
    phone = await TestPhone.open(browser, link);
    await phone.page.locator('#go').click();
    await control.locator('#asking').waitFor();
    const code = await control.locator('#safety').textContent();
    expect(code).toMatch(/\d{3}.?\d{3}/);
    await eventually(
      () => text('#safety'),
      (t) => t === code,
      'the code on the phone',
    );
    expect(await control.locator('#question').textContent()).toContain('Android');
    expect(await phone.videoWidth()).toBeLessThan(100);
    expect((await app.driver()).log).toEqual([]);
  });

  it('starts video, control and the outline after Allow', async () => {
    await (await app.page('control')).locator('#allow').click();
    await allowed();
    await eventually(
      () => phone.videoWidth(),
      (w) => w >= 640,
      'the video',
    );
    expect((await app.driver()).log).toEqual([]);
    await app.page('outline');
    await press();
    await phone.up(9);
    await released();
  });

  it('refuses a second phone and keeps the first', async () => {
    const other = await TestPhone.open(browser, link);
    await other.page.locator('#go').click();
    await eventually(
      () => other.page.locator('#message').textContent(),
      (t) => t?.includes('did not allow'),
      'the refusal',
    );
    expect(await other.videoWidth()).toBeLessThan(100);
    await other.context.close();
    expect(await visible('#wait')).toBe(false);
    await press();
    await phone.up(9);
    await released();
  });

  it('takes the phone back without a question after a reload', async () => {
    await phone.page.reload();
    await phone.page.locator('#go').click();
    await allowed();
    await eventually(
      () => phone.videoWidth(),
      (w) => w >= 640,
      'the video',
    );
    expect(await (await app.page('control')).locator('#asking').isVisible()).toBe(false);
    await press();
  });

  it('pauses: lets go, says so and moves nothing', async () => {
    const control = await app.page('control');
    await control.locator('#pause').click();
    await released();
    await eventually(
      () => text('#note'),
      (t) => t?.includes('Paused'),
      'the note',
    );
    await eventually(
      () => app.hasOutline(),
      (x) => !x,
      'no outline',
    );
    const before = (await app.driver()).log.length;
    await phone.up(9);
    await phone.down(9, await phone.point('left'));
    await phone.up(9);
    await phone.turn(60, 0, 300);
    expect((await app.driver()).log.length).toBe(before);
    await control.locator('#pause').click();
    await press();
  });

  it('lets go when the phone page disappears', async () => {
    await phone.page.goto('about:blank');
    await released();
  });

  it('forgets the phone and the code on Stop', async () => {
    phone = await TestPhone.open(browser, link);
    const control = await app.page('control');
    await phone.page.locator('#go').click();
    await control.locator('#asking').waitFor();
    await control.locator('#allow').click();
    await allowed();
    await press();
    await control.locator('#stop').click();
    await released();
    await eventually(
      () => text('#message'),
      (t) => t?.includes('no longer valid'),
      'the end',
    );
    const next = await app.link();
    expect(next).not.toBe(link);
    await phone.page.reload();
    await phone.page.locator('#go').click();
    await eventually(
      () => text('#message'),
      (t) => t?.includes('no longer valid'),
      'the refusal',
    );
    expect(phone.errors).toEqual([]);
  });
});
