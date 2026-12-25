// MIT License © 2026 Binary Dice Games
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AimFilter, Gestures, HOLD } from '@gungnir/motion';
import type { GestureSettings } from '@gungnir/motion';

const VIEW = { width: 700, height: 390 };
const SLIDER = 390;

let aim: AimFilter;
let events: { motion: () => void; button: (index: 0 | 1, down: boolean) => void; zoom: () => void };
let g: Gestures;

function make(settings: Partial<GestureSettings> = {}): void {
  aim = new AimFilter();
  events = { motion: vi.fn(), button: vi.fn(), zoom: vi.fn() };
  g = new Gestures(aim, events, {
    aimWhileTouching: false,
    touchStyle: 'touchpad',
    maxZoom: 8,
    ...settings,
  });
}
beforeEach(() => make());

const buttons = (): unknown[][] => vi.mocked(events.button).mock.calls;
const LEFT_CLICK = [
  [0, true],
  [0, false],
];
const RIGHT_CLICK = [
  [1, true],
  [1, false],
];
const at = (x: number, y = 10): { x: number; y: number } => ({ x, y });

describe('touch mode (DESIGN 4.5)', () => {
  it('moves the area only while that control is held', () => {
    make({ inputMode: 'touch', touchStyle: 'direct', aimWhileTouching: true });
    expect(g.aiming(0)).toBe(false);
    g.fingerDown(1, at(10), VIEW, 0);
    g.fingerMove(1, at(80), VIEW, 0.1);
    expect(events.motion).not.toHaveBeenCalled();
    g.fingerUp(1, 0.2);
    g.move(true);
    expect(g.aiming(1)).toBe(true);
    g.fingerDown(1, at(10), VIEW, 1);
    g.fingerDown(2, at(300), VIEW, 1);
    g.fingerMove(1, at(80), VIEW, 1.1);
    expect(g.travel.x).toBeCloseTo(0.1);
    expect(g.touchAt).toBeNull();
    g.move(false);
    g.fingerMove(1, at(150), VIEW, 1.2);
    expect(g.travel.x).toBeCloseTo(0.1);
    g.move(true);
    g.release();
    expect(g.aiming(2)).toBe(false);
    expect(events.button).not.toHaveBeenCalled();
  });
});

describe('the finger on the view (DESIGN 4.2)', () => {
  it('clicks with a tap, trembling or not', () => {
    g.fingerDown(1, at(10), VIEW, 1);
    g.fingerMove(1, at(13), VIEW, 1.05);
    expect(events.button).not.toHaveBeenCalled();
    g.fingerUp(1, 1.1);
    expect(buttons()).toEqual(LEFT_CLICK);
    expect(g.travel).toEqual({ x: 0, y: 0 });
  });

  it('presses before it moves, so a line starts where the finger was', () => {
    let pressedAt = NaN;
    vi.mocked(events.button).mockImplementation(() => (pressedAt = g.travel.x));
    g.fingerDown(1, at(100), VIEW, 1);
    g.fingerMove(1, at(170), VIEW, 1.02);
    expect(buttons()).toEqual([[0, true]]);
    expect(pressedAt).toBe(0);
    expect(g.travel.x).toBeCloseTo(0.1, 9);
    g.fingerUp(1, 2);
    expect(buttons()).toEqual(LEFT_CLICK);
  });

  it('presses when it rests, then follows the smallest movement', () => {
    g.fingerDown(1, at(100), VIEW, 1);
    g.rest(1.1);
    expect(events.button).not.toHaveBeenCalled();
    g.rest(1.01 + HOLD);
    expect(buttons()).toEqual([[0, true]]);
    g.fingerMove(1, at(101), VIEW, 1.3);
    expect(g.travel.x).toBeCloseTo(1 / 700, 9);
  });

  it('is a right click with a second finger, without a left one', () => {
    g.fingerDown(1, at(100), VIEW, 1);
    g.fingerDown(2, at(300), VIEW, 1.05);
    g.fingerMove(1, at(200), VIEW, 1.1);
    g.rest(1.5);
    g.fingerUp(1, 1.6);
    g.fingerUp(2, 1.61);
    expect(buttons()).toEqual(RIGHT_CLICK);
    expect(g.travel.x).toBe(0);
  });

  it('lets go of the left button for a right click under a resting finger', () => {
    g.fingerDown(1, at(100), VIEW, 1);
    g.rest(1.3);
    g.fingerDown(2, at(300), VIEW, 1.4);
    g.fingerUp(2, 1.5);
    g.fingerUp(1, 1.6);
    expect(buttons()).toEqual([...LEFT_CLICK, ...RIGHT_CLICK]);
  });

  it('goes on drawing when another finger touches', () => {
    g.fingerDown(1, at(100), VIEW, 1);
    g.fingerMove(1, at(170), VIEW, 1.1);
    g.fingerDown(2, at(300), VIEW, 1.2);
    g.fingerMove(2, at(400), VIEW, 1.3);
    g.fingerUp(2, 1.4);
    g.fingerMove(1, at(240), VIEW, 1.5);
    expect(buttons()).toEqual([[0, true]]);
    expect(g.travel.x).toBeCloseTo(0.2, 9);
  });

  it('does not click when the system takes the finger away', () => {
    g.fingerDown(1, at(100), VIEW, 1);
    g.fingerUp(1, 1.1, true);
    expect(events.button).not.toHaveBeenCalled();
  });

  it('gives its position with direct touch, inside the view', () => {
    make({ touchStyle: 'direct' });
    g.fingerDown(1, at(350, 195), VIEW, 1);
    expect(g.touchAt).toEqual({ x: 0.5, y: 0.5 });
    g.fingerMove(1, at(900, -5), VIEW, 1.1);
    expect(g.touchAt).toEqual({ x: 1, y: 0 });
    expect(g.travel).toEqual({ x: 0, y: 0 });
    g.fingerUp(1, 1.2);
    expect(g.touchAt).toBeNull();
  });

  it('lets go of everything', () => {
    g.move(true);
    g.fingerDown(1, at(1), VIEW, 1);
    g.fingerDown(2, at(1), VIEW, 1);
    g.release();
    expect(g.held).toEqual([false, false]);
    expect(g.moving).toBe(false);
    expect(g.aiming(1)).toBe(true);
    g.fingerMove(1, at(300), VIEW, 2);
    g.fingerUp(1, 2);
    expect(buttons()).toEqual(RIGHT_CLICK);
  });
});

describe('aiming (DESIGN 4.2)', () => {
  it('stops under a finger', () => {
    expect(g.aiming(0)).toBe(true);
    g.fingerDown(1, at(10), VIEW, 1);
    g.fingerMove(1, at(100), VIEW, 1.1);
    expect(g.aiming(1.1)).toBe(false);
    g.fingerUp(1, 2);
    expect(g.aiming(2)).toBe(true);
  });

  it('stands still for a moment after a tap, for a double click', () => {
    g.fingerDown(1, at(10), VIEW, 1);
    g.fingerUp(1, 1.1);
    expect(g.aiming(1.3)).toBe(false);
    expect(g.aiming(1.5)).toBe(true);
  });

  it('counts for the area while that control is held, also under a finger', () => {
    g.move(true);
    expect(events.motion).toHaveBeenCalledTimes(1);
    g.fingerDown(1, at(10), VIEW, 1);
    expect(g.aiming(1)).toBe(true);
    g.fingerMove(1, at(80), VIEW, 1.1);
    g.move(false);
    expect(g.aiming(1.2)).toBe(false);
    g.fingerMove(1, at(150), VIEW, 1.3);
    expect(buttons()).toEqual([[0, true]]);
    expect(g.travel.x).toBeCloseTo(0.2, 9);
  });

  it('goes on under a finger with aim while touching, but not during a tap', () => {
    make({ aimWhileTouching: true });
    g.fingerDown(1, at(10), VIEW, 1);
    expect(g.aiming(1)).toBe(false);
    g.fingerMove(1, at(80), VIEW, 1.1);
    expect(g.aiming(1.1)).toBe(true);
  });

  it('undoes the jolt of the touch, not between two taps nor while the area moves', () => {
    const rewind = vi.spyOn(aim, 'rewind');
    g.fingerDown(1, at(1), VIEW, 1);
    g.fingerUp(1, 1.1);
    g.fingerDown(1, at(1), VIEW, 1.2);
    g.fingerUp(1, 1.3);
    expect(rewind).toHaveBeenCalledTimes(1);
    g.move(true);
    g.fingerDown(1, at(1), VIEW, 3);
    expect(rewind).toHaveBeenCalledTimes(1);
  });
});

describe('zoom (DESIGN 4.4)', () => {
  /** Slides up by a part of the slider, after getting past the slack. */
  const slide = (part: number, t = 1): void => {
    g.zoomDown(300, t);
    g.zoomMove(290, SLIDER);
    g.zoomMove(290 - part * SLIDER, SLIDER);
    g.zoomUp(t + 1);
  };
  const doubleTap = (t: number): void => {
    for (const start of [t, t + 0.2]) {
      g.zoomDown(200, start);
      g.zoomUp(start + 0.05);
    }
  };

  it('covers the range with the whole slider, by equal ratios', () => {
    slide(1 / 3);
    expect(g.zoom).toBeCloseTo(2, 6);
    slide(1 / 3);
    expect(g.zoom).toBeCloseTo(4, 6);
    slide(5);
    expect(g.zoom).toBe(8);
    slide(-5);
    expect(g.zoom).toBe(1);
  });

  it('goes between the last two levels with a double tap', () => {
    doubleTap(1);
    expect(g.zoom).toBe(4);
    doubleTap(3);
    expect(g.zoom).toBe(1);
    slide(1 / 3, 5);
    doubleTap(7);
    expect(g.zoom).toBeCloseTo(1, 6);
    doubleTap(9);
    expect(g.zoom).toBeCloseTo(2, 6);
  });

  it('ignores a single tap, a slow pair and a trembling finger', () => {
    g.zoomDown(200, 1);
    g.zoomMove(204, SLIDER);
    g.zoomUp(1.1);
    g.zoomDown(200, 3);
    g.zoomUp(3.1);
    expect(events.zoom).not.toHaveBeenCalled();
  });

  it('does not zoom while a button is held', () => {
    g.fingerDown(1, at(1), VIEW, 0);
    g.rest(1);
    slide(0.5);
    doubleTap(4);
    expect(g.zoom).toBe(1);
  });
});
