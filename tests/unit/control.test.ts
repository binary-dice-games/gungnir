// MIT License © 2026 Binary Dice Games
import { beforeEach, describe, expect, it } from 'vitest';
import type { FingerState, PenState } from '@gungnir/motion';
import { DEFAULT_SETTINGS } from '@gungnir/protocol';
import type { Output, Totals } from '@gungnir/protocol';
import { Control, SILENCE_MS } from '../../server-app/src/main/control';
import type { DisplayInfo } from '../../server-app/src/main/displays';
import { FakeDriver, FakeTouch } from '../../server-app/src/main/driver/fake';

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

  it('moves the area only while told to, with the cursor at its place in it', () => {
    control.message({ k: 'zoom', z: 4 });
    const before = control.area;
    motion({ ax: 105, tx: 7 });
    expect(driver.at.x).toBe(1900);
    motion({ ax: 200, tx: 7 });
    expect(driver.at.x).toBe(1000 + before.x + before.width - 1);
    expect(control.area).toEqual(before);
    motion({ ax: 190, tx: 7, mv: true });
    expect(control.area.x).toBe(before.x - 200);
    expect(driver.at.x).toBe(1000 + before.x - 200 + before.width - 1);
  });

  it('drags across the display while the area moves under the finger', () => {
    control.message({ k: 'zoom', z: 4 });
    press(true, { ax: 100, tx: 7 });
    motion({ ax: 110, tx: 7.1, mv: true });
    expect(driver.at.x).toBe(1800 + 200 + 40);
    expect(driver.held[0]).toBe(true);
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

describe('touch mode', () => {
  let touch: FakeTouch;
  const finger = (i: number, x: number, y: number): FingerState => ({ i, x, y, p: 0.5 });
  const pen = (x: number, p: number): PenState => ({
    x,
    y: 0.5,
    p,
    tx: 10,
    ty: -5,
    d: p > 0,
    b: false,
    e: false,
  });
  const contacts = (f: FingerState[], n: PenState[] = []): void =>
    control.message({ k: 'touch', s: ++s, f, n });

  beforeEach(() => {
    touch = new FakeTouch();
    control = new Control(
      driver,
      DISPLAY,
      { ...DEFAULT_SETTINGS, inputMode: 'touch' },
      { moved: () => {}, send: (m) => sent.push(m) },
      () => time,
      () => touch,
    );
    control.begin();
    control.message({ k: 'view', w: 800, h: 450, ratio: 2 });
    control.message({ k: 'start', ...totals() });
    control.message({ k: 'zoom', z: 2 });
    touch.log.length = 0;
    driver.log.length = 0;
  });

  it('puts fingers where they are in the area, and leaves the mouse alone', () => {
    const { area } = control;
    contacts([finger(1, 0, 0), finger(2, 1, 0.5)]);
    expect(touch.log).toHaveLength(1);
    const [a, b] = touch.log[0]!.fingers;
    expect(a).toMatchObject({ id: 1, x: 1000 + area.x, y: area.y });
    expect(b!.x).toBeCloseTo(1000 + area.x + 800);
    press(true);
    expect(driver.log).toEqual([]);
  });

  it('draws the whole path of the pen', () => {
    contacts([], [pen(0.1, 0.2), pen(0.2, 0.4)]);
    expect(touch.log.map((l) => l.pen!.pressure)).toEqual([0.2, 0.4]);
    expect(touch.log[0]!.pen).toMatchObject({ tiltX: 10, tiltY: -5, contact: true });
  });

  it('ignores states that arrive late or before the start', () => {
    contacts([]);
    control.message({ k: 'touch', s: s - 1, f: [finger(1, 0, 0)], n: [] });
    expect(touch.log).toEqual([{ fingers: [], pen: null }]);
    control.begin();
    touch.log.length = 0;
    contacts([finger(1, 0, 0)]);
    expect(touch.log).toEqual([]);
  });

  it.each([
    ['silence', () => ((time = SILENCE_MS + 1), control.tick())],
    ['a pause', () => control.setPaused(true)],
    ['the end', () => control.end()],
    ['the other mode', () => control.setSettings(DEFAULT_SETTINGS)],
    ['another display', () => control.setDisplay(DISPLAY)],
  ])('lifts everything on %s', (_name, stop) => {
    contacts([finger(1, 0, 0)], [pen(0.1, 0.5)]);
    stop();
    expect(touch.log.at(-1)).toEqual({ fingers: [], pen: null });
  });

  it('touches nothing while paused', () => {
    control.setPaused(true);
    touch.log.length = 0;
    contacts([finger(1, 0, 0)]);
    expect(touch.log).toEqual([]);
  });

  it('moves the area without the cursor, the picture going with the finger', () => {
    const before = control.area;
    motion({ tx: -0.1 });
    expect(control.area.x - before.x).toBeCloseTo(before.width / 10);
    motion({ tx: 100 });
    expect(control.area.x).toBe(0);
    expect(driver.log).toEqual([]);
  });

  it('goes on from the real cursor when the mouse comes back', () => {
    motion({ tx: 100 });
    control.setSettings(DEFAULT_SETTINGS);
    const { area } = control;
    expect(area.x + area.width).toBeGreaterThan(800);
    motion({ tx: 100.1 });
    expect(driver.at.x).toBeGreaterThan(1800);
  });
});
