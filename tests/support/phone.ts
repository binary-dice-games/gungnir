// MIT License © 2026 Binary Dice Games
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';
import type { Browser, BrowserContext, CDPSession, Page } from 'playwright-core';

const INSTALLED = '/opt/pw-browsers/chromium';

/** Chrome: `GUNGNIR_CHROME`, else the installed one. */
export function launchChrome(): Promise<Browser> {
  const path = process.env.GUNGNIR_CHROME ?? (existsSync(INSTALLED) ? INSTALLED : undefined);
  return chromium.launch({
    ...(path ? { executablePath: path } : { channel: 'chrome' }),
    args: ['--no-sandbox', '--no-proxy-server'],
  });
}

/** Chrome as an Android phone in landscape, with fingers and motion sensors the test moves. */
export class TestPhone {
  readonly errors: string[] = [];
  private readonly touches = new Map<number, { x: number; y: number }>();

  private constructor(
    readonly context: BrowserContext,
    readonly page: Page,
    private readonly cdp: CDPSession,
  ) {}

  /** Opens `url` as the camera would, held upright. */
  static async open(browser: Browser, url: string): Promise<TestPhone> {
    const context = await browser.newContext({
      ignoreHTTPSErrors: true,
      viewport: { width: 844, height: 390 },
      screen: { width: 844, height: 390 },
      deviceScaleFactor: 2,
      hasTouch: true,
      isMobile: true,
      userAgent:
        'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) ' +
        'Chrome/140.0.0.0 Mobile Safari/537.36',
      permissions: ['gyroscope', 'accelerometer'],
    });
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    const phone = new TestPhone(context, page, cdp);
    page.on('pageerror', (e) => phone.errors.push(e.message));
    await page.goto(url);
    for (const type of ['gyroscope', 'accelerometer', 'linear-acceleration']) {
      await cdp.send('Emulation.setSensorOverrideEnabled', {
        type: type as 'gyroscope',
        enabled: true,
        metadata: { available: true },
      });
    }
    await phone.sensor('accelerometer', 0, 9.8, 0);
    await phone.sensor('linear-acceleration', 0, 0, 0);
    await phone.sensor('gyroscope', 0, 0, 0);
    return phone;
  }

  /** Given in the screen's axes; the simulated phone's top points left (screen angle 90). */
  private sensor(type: string, x: number, y: number, z: number): Promise<unknown> {
    return this.cdp.send('Emulation.setSensorOverrideReadings', {
      type: type as 'gyroscope',
      reading: { xyz: { x: y, y: -x, z } },
    });
  }

  /** Turns to the right and up, in degrees per second, for about `ms`. */
  async turn(right: number, up: number, ms: number): Promise<void> {
    const rad = Math.PI / 180;
    for (const end = Date.now() + ms; Date.now() < end;) {
      await this.sensor('gyroscope', up * rad + Math.random() * 1e-4, -right * rad, 0);
      await new Promise((r) => setTimeout(r, 15));
    }
    await this.sensor('gyroscope', 0, 0, 0);
  }

  /** A point of an element, 0 to 1 of its size. */
  async point(id: string, x = 0.5, y = 0.5): Promise<{ x: number; y: number }> {
    const b = (await this.page.locator(`#${id}`).boundingBox())!;
    return { x: b.x + x * b.width, y: b.y + y * b.height };
  }

  async down(finger: number, at: { x: number; y: number }): Promise<void> {
    this.touches.set(finger, at);
    await this.dispatch('touchStart');
  }

  async move(finger: number, at: { x: number; y: number }): Promise<void> {
    this.touches.set(finger, at);
    await this.dispatch('touchMove');
  }

  async up(finger: number): Promise<void> {
    const at = this.touches.get(finger)!;
    this.touches.delete(finger);
    // The end of a touch names the lifted finger only.
    await this.cdp.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [{ id: finger, ...at }],
    });
  }

  /** A pen above (`force` 0) or on the screen; `tilt` in degrees to the right. */
  async pen(
    type: 'mouseMoved' | 'mousePressed' | 'mouseReleased',
    at: { x: number; y: number },
    force = 0,
    tilt = 0,
  ): Promise<void> {
    await this.cdp.send('Input.dispatchMouseEvent', {
      type,
      ...at,
      pointerType: 'pen',
      button: type === 'mouseMoved' && force === 0 ? 'none' : 'left',
      buttons: force > 0 ? 1 : 0,
      force,
      tiltX: tilt,
      clickCount: type === 'mouseMoved' ? 0 : 1,
    });
  }

  private dispatch(type: 'touchStart' | 'touchMove'): Promise<unknown> {
    return this.cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: [...this.touches].map(([id, p]) => ({ id, ...p })),
    });
  }

  /** The colours (red, green, blue) of the video at places from 0 to 1. */
  colors(places: [number, number][]): Promise<number[][]> {
    return this.page.evaluate((list) => {
      const video = document.getElementById('video') as HTMLVideoElement;
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const context = canvas.getContext('2d')!;
      if (!canvas.width) {
        return list.map(() => [0, 0, 0]);
      }
      context.drawImage(video, 0, 0);
      return list.map(([x, y]) => [
        ...context
          .getImageData(Math.floor(x * canvas.width), Math.floor(y * canvas.height), 1, 1)
          .data.slice(0, 3),
      ]);
    }, places);
  }

  videoWidth(): Promise<number> {
    return this.page.evaluate(
      () => (document.getElementById('video') as HTMLVideoElement).videoWidth,
    );
  }
}
