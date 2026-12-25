// MIT License © 2026 Binary Dice Games
import { describe, expect, it } from 'vitest';
import { PointerModel } from '@gungnir/motion';

const DISPLAY = { width: 1920, height: 1080 };

function expectInside(m: PointerModel): void {
  const { area, cursor, display } = m;
  const e = 1e-6;
  expect(area.x).toBeGreaterThanOrEqual(-e);
  expect(area.y).toBeGreaterThanOrEqual(-e);
  expect(area.x + area.width).toBeLessThanOrEqual(display.width + e);
  expect(area.y + area.height).toBeLessThanOrEqual(display.height + e);
  expect(cursor.x).toBeGreaterThanOrEqual(area.x - e);
  expect(cursor.y).toBeGreaterThanOrEqual(area.y - e);
  expect(cursor.x).toBeLessThanOrEqual(area.x + area.width + e);
  expect(cursor.y).toBeLessThanOrEqual(area.y + area.height + e);
}

describe('PointerModel', () => {
  it('shows a whole 16:9 display at zoom 1', () => {
    expect(new PointerModel(DISPLAY).area).toEqual({ x: 0, y: 0, ...DISPLAY });
  });

  it('gives the area the shape of the view, portrait too', () => {
    for (const aspect of [2.2, 1, 0.5]) {
      const { area } = new PointerModel(DISPLAY, aspect);
      expect(area.width / area.height).toBeCloseTo(aspect, 6);
      expect(area.width === 1920 || Math.abs(area.height - 1080) < 1e-6).toBe(true);
    }
  });

  it('keeps cursor in area in display, whatever comes', () => {
    let n = 3;
    const random = (): number => (n = (n * 48271) % 2147483647) / 2147483647;
    for (const display of [DISPLAY, { width: 1080, height: 1920 }, { width: 800, height: 600 }]) {
      const m = new PointerModel(display);
      for (let i = 0; i < 4000; i++) {
        const [a, b] = [random() * 2 - 1, random() * 2 - 1];
        switch (Math.floor(random() * 7)) {
          case 0:
            m.aim(a * 900, b * 900);
            break;
          case 1:
            m.fine(a * 2, b * 2);
            break;
          case 2:
            m.setZoom(1 + random() * 15);
            break;
          case 3:
            m.touch({ x: random(), y: random() });
            break;
          case 4:
            m.setCursor({ x: a * 5000, y: b * 5000 });
            break;
          case 5:
            m.pan(a * 900, b * 900);
            break;
          default:
            m.setAspect(0.4 + random() * 2);
        }
        expectInside(m);
      }
    }
  });

  it('moves the cursor by parts of the area, so zoom is precision', () => {
    const m = new PointerModel(DISPLAY);
    m.setZoom(4);
    const area = { ...m.area };
    const x = m.cursor.x;
    m.fine(0.1, 0);
    expect(m.cursor.x - x).toBeCloseTo(48, 6);
    expect(m.area).toEqual(area);
  });

  it('stops the cursor at the edge of the area, which stands still', () => {
    const m = new PointerModel(DISPLAY);
    m.setZoom(4);
    const area = { ...m.area };
    m.fine(3, 0);
    expect(m.cursor.x).toBe(area.x + area.width - 1);
    m.aim(0, -900);
    expect(m.cursor.y).toBe(area.y);
    expect(m.area).toEqual(area);
  });

  it('takes the cursor along with the area, up to the edge of the display', () => {
    const m = new PointerModel(DISPLAY);
    m.setZoom(4);
    m.fine(0.3, -0.2);
    const at = m.place();
    m.pan(100, 5000);
    expect(m.area).toMatchObject({ x: 820, y: 810 });
    expect(m.place().x).toBeCloseTo(at.x, 9);
    expect(m.place().y).toBeCloseTo(at.y, 9);
  });

  it('keeps the cursor at its place in the view while zooming', () => {
    const m = new PointerModel(DISPLAY);
    m.setZoom(4);
    m.fine(0.2, -0.1);
    const at = m.place();
    const cursor = { ...m.cursor };
    m.setZoom(6);
    expect(m.place().x).toBeCloseTo(at.x, 6);
    expect(m.place().y).toBeCloseTo(at.y, 6);
    expect(m.cursor).toEqual(cursor);
  });

  it('reaches every corner with the area and the cursor in it', () => {
    const m = new PointerModel(DISPLAY);
    m.setZoom(8);
    for (const [dx, dy] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const) {
      m.pan(dx * 3000, dy * 3000);
      m.aim(dx * 3000, dy * 3000);
      expect(m.cursor).toEqual({ x: dx < 0 ? 0 : 1919, y: dy < 0 ? 0 : 1079 });
    }
  });
});
