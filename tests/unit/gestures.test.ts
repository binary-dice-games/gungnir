// MIT License © 2026 Binary Dice Games
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AimFilter, Gestures } from '@gungnir/motion';
import type { GestureSettings } from '@gungnir/motion';

const VIEW = { width: 700, height: 390 };
const SLIDER = 390;

let aim: AimFilter;
let events: { motion: () => void; button: () => void; zoom: () => void };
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

describe('touch mode (DESIGN 4.5)', () => {
  it('moves the area only while that control is held', () => {
    make({ inputMode: 'touch', touchStyle: 'direct', aimWhileTouching: true });
    expect(g.aiming()).toBe(false);
    g.thumbDown({ x: 10, y: 10 }, VIEW);
    g.thumbMove({ x: 80, y: 10 }, VIEW);
    expect(events.motion).not.toHaveBeenCalled();
    g.move(true);
    expect(g.aiming()).toBe(true);
    g.thumbDown({ x: 10, y: 10 }, VIEW);
    g.thumbMove({ x: 80, y: 10 }, VIEW);
    expect(g.travel.x).toBeCloseTo(0.1);
    expect(g.touchAt).toBeNull();
    g.move(false);
    g.thumbMove({ x: 150, y: 10 }, VIEW);
    expect(g.travel.x).toBeCloseTo(0.1);
    g.move(true);
    g.release(1);
    expect(g.aiming()).toBe(false);
  });
});

describe('aiming and the thumb (DESIGN 4.2)', () => {
  it('aims only with the thumb up and no button held', () => {
    expect(g.aiming()).toBe(true);
    g.thumbDown({ x: 10, y: 10 }, VIEW);
    expect(g.aiming()).toBe(false);
    g.button(0, true, 1);
    g.thumbUp();
    expect(g.aiming()).toBe(false);
    g.button(0, false, 2);
    expect(g.aiming()).toBe(true);
  });

  it('goes on aiming with aim while touching', () => {
    make({ aimWhileTouching: true });
    g.thumbDown({ x: 10, y: 10 }, VIEW);
    g.button(0, true, 1);
    expect(g.aiming()).toBe(true);
  });

  it('adds up the thumb travel in parts of the view, over several touches', () => {
    g.thumbDown({ x: 100, y: 100 }, VIEW);
    g.thumbMove({ x: 170, y: 100 }, VIEW);
    g.thumbUp();
    g.thumbDown({ x: 600, y: 300 }, VIEW);
    g.thumbMove({ x: 600, y: 339 }, VIEW);
    expect(g.travel.x).toBeCloseTo(0.1, 9);
    expect(g.travel.y).toBeCloseTo(0.1, 9);
    expect(g.touchAt).toBeNull();
    expect(events.motion).toHaveBeenCalledTimes(4);
  });

  it('gives the thumb position with direct touch, inside the view', () => {
    make({ touchStyle: 'direct' });
    g.thumbDown({ x: 350, y: 195 }, VIEW);
    expect(g.touchAt).toEqual({ x: 0.5, y: 0.5 });
    g.thumbMove({ x: 900, y: -5 }, VIEW);
    expect(g.touchAt).toEqual({ x: 1, y: 0 });
    expect(g.travel).toEqual({ x: 0, y: 0 });
    g.thumbUp();
    expect(g.touchAt).toBeNull();
  });
});

describe('buttons', () => {
  it('reports each change once', () => {
    g.button(0, true, 1);
    g.button(0, true, 1.1);
    g.button(1, true, 1.2);
    g.button(0, false, 1.3);
    expect(vi.mocked(events.button).mock.calls).toEqual([
      [0, true],
      [1, true],
      [0, false],
    ]);
  });

  it('undoes the jolt when pressed while aiming, not while the thumb guides', () => {
    const rewind = vi.spyOn(aim, 'rewind');
    g.thumbDown({ x: 1, y: 1 }, VIEW);
    g.button(0, true, 1);
    expect(rewind).not.toHaveBeenCalled();
    g.button(0, false, 1.1);
    g.thumbUp();
    g.button(0, true, 2);
    g.button(1, true, 2.1);
    expect(rewind).toHaveBeenCalledTimes(1);
  });

  it('lets go of everything', () => {
    g.thumbDown({ x: 1, y: 1 }, VIEW);
    g.button(1, true, 1);
    g.release(2);
    expect(g.held).toEqual([false, false]);
    expect(events.button).toHaveBeenLastCalledWith(1, false);
    expect(g.aiming()).toBe(true);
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
    for (const at of [t, t + 0.2]) {
      g.zoomDown(200, at);
      g.zoomUp(at + 0.05);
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
    g.button(0, true, 0);
    slide(0.5);
    doubleTap(4);
    expect(g.zoom).toBe(1);
  });
});
