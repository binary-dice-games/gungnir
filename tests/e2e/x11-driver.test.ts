// MIT License © 2026 Binary Dice Games
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { x11Driver } from '../../server-app/src/main/driver/x11';
import { startXvfb } from '../support/xvfb';

/** On a private X server: the person's own cursor is not touched. */
describe.skipIf(process.platform !== 'linux')('the X11 driver', () => {
  let xvfb: Awaited<ReturnType<typeof startXvfb>>;
  let driver: ReturnType<typeof x11Driver>;

  beforeAll(async () => {
    xvfb = await startXvfb();
    process.env.DISPLAY = xvfb.name;
    driver = x11Driver();
  });
  afterAll(() => xvfb?.stop());

  it('puts the cursor on the exact pixel', () => {
    for (let i = 0; i < 200; i++) {
      const p = { x: (i * 397) % 1280, y: (i * 211) % 800 };
      driver.move(p);
      expect(driver.get()).toEqual(p);
    }
  });

  it('presses and releases both buttons', () => {
    driver.button(0, true);
    expect(driver.buttons()).toBe(1);
    driver.button(1, true);
    expect(driver.buttons()).toBe(3);
    driver.button(0, false);
    driver.button(1, false);
    expect(driver.buttons()).toBe(0);
  });
});
