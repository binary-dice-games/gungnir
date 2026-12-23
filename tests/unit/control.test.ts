// MIT License © 2026 Binary Dice Games
import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '@gungnir/protocol';
import type { Output, Totals } from '@gungnir/protocol';
import { Control, SILENCE_MS } from '../../server-app/src/main/control';
import type { DisplayInfo } from '../../server-app/src/main/displays';
import { FakeDriver } from '../../server-app/src/main/driver/fake';

const DISPLAY: DisplayInfo = {
  id: 1,
  label: 'Test',
  size: { width: 1600, height: 900 },
  origin: { x: 1000, y: 0 },
  unit: 1,
  bounds: { x: 1000, y: 0, width: 1600, height: 900 },
  scaleFactor: 1,
};

let time: number;
let s: number;
let driver: FakeDriver;
let sent: Output[];
let control: Control;

const totals = (t: Partial<Totals> = {}): Totals => ({ s: ++s, ax: 0, ay: 0, tx: 0, ty: 0, ...t });
const motion = (t: Partial<Totals>): void => control.message({ k: 'motion', ...totals(t) });
const press = (d: boolean, t: Partial<Totals> = {}): void =>
  control.message({ k: 'button', b: 0, d, ...totals(t) });

beforeEach(() => {
  time = 0;
  s = 0;
  sent = [];
  driver = new FakeDriver();
  driver.at = { x: 1800, y: 450 };
  control = new Control(
    driver,
    DISPLAY,
    DEFAULT_SETTINGS,
    { moved: () => {}, send: (m) => sent.push(m) },
    () => time,
  );
  control.begin();
  control.message({ k: 'view', w: 800, h: 450, ratio: 2 });
  control.message({ k: 'start', ...totals({ ax: 100, tx: 7 }) });
  driver.log.length = 0;
});

describe('Control', () => {
  it('moves by what is new since the start, on the display', () => {
    motion({ ax: 101, tx: 7 });
    expect(driver.at).toEqual({ x: 1800 + 1600 / DEFAULT_SETTINGS.aimDegrees, y: 450 });
    motion({ ax: 101, tx: 7.1 });
    expect(driver.at.x).toBe(1840 + 160);
  });

  it('aims slower with zoom, and moves the thumb by parts of the area', () => {
    control.message({ k: 'zoom', z: 4 });
    motion({ ax: 101, tx: 7 });
    expect(driver.at.x).toBe(1820);
    motion({ ax: 101, tx: 7.1 });
    expect(driver.at.x).toBe(1860);
  });

  it('ignores movement before the start and messages that arrive late', () => {
    motion({ ax: 101, tx: 7 });
    control.message({ k: 'motion', ...totals({ ax: 100, tx: 7 }), s: 1 });
    expect(driver.at.x).toBe(1840);
    control.begin();
    motion({ ax: 500, tx: 7 });
    expect(driver.at.x).toBe(1840);
  });

  it('makes up for a lost message', () => {
    motion({ ax: 102, tx: 7 });
    motion({ ax: 103, tx: 7 });
    expect(driver.at.x).toBe(1920);
  });

  it('applies the movement before a press', () => {
    press(true, { ax: 101, tx: 7 });
    press(true, { ax: 101, tx: 7 });
    expect(driver.log).toEqual(['move 1840 450', 'left down']);
  });

  it('lets go when the phone is silent, not while it sends', () => {
    press(true, { ax: 100, tx: 7 });
    for (let i = 0; i < 10; i++) {
      time += 100;
      motion({ ax: 100, tx: 7 });
      control.tick();
    }
    expect(driver.held[0]).toBe(true);
    time += SILENCE_MS + 1;
    control.tick();
    expect(driver.held[0]).toBe(false);
  });

  it('lets go when the phone leaves, on pause and when it comes back', () => {
    for (const stop of [
      () => control.end(),
      () => control.setPaused(true),
      () => control.begin(),
      () => control.setDisplay(DISPLAY),
    ]) {
      control.setPaused(false);
      control.message({ k: 'start', ...totals() });
      press(true);
      expect(driver.held[0]).toBe(true);
      stop();
      expect(driver.held[0]).toBe(false);
    }
  });

  it('does nothing while paused, and does not jump afterwards', () => {
    control.setPaused(true);
    motion({ ax: 300, tx: 7 });
    press(true, { ax: 300, tx: 7 });
    expect(driver.log).toEqual([]);
    control.setPaused(false);
    motion({ ax: 301, tx: 7 });
    expect(driver.at.x).toBe(1840);
  });

  it('goes on from where the real mouse was put', () => {
    motion({ ax: 101, tx: 7 });
    driver.at = { x: 1200, y: 100 };
    motion({ ax: 102, tx: 7 });
    expect(driver.at).toEqual({ x: 1200, y: 100 });
    motion({ ax: 103, tx: 7 });
    expect(driver.at).toEqual({ x: 1240, y: 100 });
  });

  it('brings the area along when the real mouse moves', () => {
    control.message({ k: 'zoom', z: 4 });
    driver.at = { x: 1100, y: 850 };
    control.tick();
    const { x, y, width, height } = control.area;
    expect(x <= 100 && x + width >= 100 && y <= 850 && y + height >= 850).toBe(true);
    motion({ ax: 100, tx: 7.1 });
    expect(driver.at.x).toBe(1140);
  });

  it('keeps a line going when the mouse is bumped', () => {
    press(true, { ax: 100, tx: 7 });
    driver.at = { x: 1200, y: 100 };
    motion({ ax: 101, tx: 7 });
    expect(driver.at).toEqual({ x: 1840, y: 450 });
  });

  it('puts the cursor under the thumb with direct touch', () => {
    motion({ ax: 100, tx: 7, px: 0.25, py: 0.5 });
    expect(driver.at).toEqual({ x: 1400, y: 450 });
  });

  it('tells the phone the zoom, the settings and the place of the cursor', () => {
    expect(sent.map((m) => m.k).slice(0, 3)).toEqual(['allow', 'cfg', 'paused']);
    control.message({ k: 'zoom', z: 20 });
    control.setSettings({ ...DEFAULT_SETTINGS, maxZoom: 2 });
    control.begin();
    expect(sent.findLast((m) => m.k === 'allow')).toEqual({ k: 'allow', zoom: 2 });
    expect(sent.findLast((m) => m.k === 'state')).toMatchObject({ y: 0.5 });
  });
});
