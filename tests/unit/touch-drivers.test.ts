// MIT License © 2026 Binary Dice Games
import { beforeEach, describe, expect, it } from 'vitest';
import { FakeDriver } from '../../server-app/src/main/driver/fake';
import { MouseTouch, Slots } from '../../server-app/src/main/driver/touch';
import type { FingerAt, PenAt } from '../../server-app/src/main/driver/touch';
import { TouchEvents, encodeEvents, penEvents } from '../../server-app/src/main/driver/uinput';
import { INFO_SIZE, penInfo, touchInfo } from '../../server-app/src/main/driver/windows-touch';

const finger = (id: number, x: number, y = 0): FingerAt => ({ id, x, y, pressure: 0.5 });
const pen = (more: Partial<PenAt> = {}): PenAt => ({
  x: 10,
  y: 20,
  pressure: 0.5,
  tiltX: 30,
  tiltY: -10,
  contact: true,
  barrel: false,
  eraser: false,
  ...more,
});

describe('the mouse in place of touch and pen', () => {
  let mouse: FakeDriver;
  let touch: MouseTouch;
  beforeEach(() => {
    mouse = new FakeDriver();
    touch = new MouseTouch(mouse, 'limits');
  });
  const buttons = (): string[] => mouse.log.filter((l) => /up|down/.test(l));

  it('drags with the first finger only', () => {
    touch.update([finger(1, 5)], null);
    touch.update([finger(1, 6), finger(2, 90)], null);
    expect(mouse.at).toMatchObject({ x: 6 });
    touch.update([finger(2, 90)], null);
    touch.update([finger(2, 91)], null);
    expect(mouse.at).toMatchObject({ x: 6 });
    expect(buttons()).toEqual(['left down', 'left up']);
    touch.update([], null);
    touch.update([finger(3, 50)], null);
    expect(buttons()).toEqual(['left down', 'left up', 'left down']);
  });

  it('hovers, draws and right-clicks with the pen', () => {
    touch.update([], pen({ contact: false }));
    expect(mouse.at).toMatchObject({ x: 10, y: 20 });
    expect(buttons()).toEqual([]);
    touch.update([], pen());
    touch.update([], pen({ contact: false }));
    touch.update([], pen({ barrel: true }));
    touch.close();
    expect(buttons()).toEqual(['left down', 'left up', 'right down', 'right up']);
  });
});

describe('Slots', () => {
  it('gives the lowest free number and refuses more than there are', () => {
    const slots = new Slots(2);
    expect([slots.take(7), slots.take(8), slots.take(9), slots.take(8)]).toEqual([0, 1, -1, 1]);
    slots.release(7);
    expect(slots.take(9)).toBe(0);
  });
});

describe('Windows structures', () => {
  const desktop = { x: -100, y: 0, width: 300, height: 200 };

  it('describe a finger, from the corner of the desktop', () => {
    const b = touchInfo(3, finger(1, 5.4, 7), 'down', desktop);
    expect(b).toHaveLength(INFO_SIZE);
    expect(b.readUInt32LE(0)).toBe(2);
    expect(b.readUInt32LE(12)).toBe(3);
    expect(b.readUInt32LE(20)).toBe(0x10006);
    expect([b.readInt32LE(40), b.readInt32LE(44)]).toEqual([105, 7]);
    expect(b.readUInt32LE(148)).toBe(512);
    expect(touchInfo(3, finger(1, 5), 'up', desktop).readUInt32LE(20)).toBe(0x40000);
  });

  it('take the pen near, down, along, up and away', () => {
    const [near, down] = [pen({ contact: false }), pen()];
    const flags = (a: PenAt | null, b: PenAt | null): number | undefined =>
      penInfo(a, b, desktop)?.readUInt32LE(20);
    expect(flags(null, null)).toBeUndefined();
    expect(flags(null, near)).toBe(0x20002);
    expect(flags(near, down)).toBe(0x10006);
    expect(flags(down, down)).toBe(0x20006);
    expect(flags(down, near)).toBe(0x40002);
    expect(flags(near, null)).toBe(0x20000);
    expect(flags(down, null)).toBe(0x40000);
  });

  it('carry pressure, tilt, side button and eraser', () => {
    const b = penInfo(null, pen({ barrel: true, eraser: true }), desktop)!;
    expect(b.readUInt32LE(104)).toBe(7);
    expect(b.readUInt32LE(112)).toBe(512);
    expect([b.readInt32LE(120), b.readInt32LE(124)]).toEqual([30, -10]);
  });
});

describe('Linux events', () => {
  const desktop = { width: 101, height: 101 };

  it('follow the multitouch protocol', () => {
    const t = new TouchEvents();
    expect(t.next([finger(5, 100, 50)], desktop)).toEqual([
      [3, 0x2f, 0],
      [3, 0x39, 5],
      [3, 0x35, 65535],
      [3, 0x36, 32768],
      [3, 0x3a, 2048],
      [1, 0x14a, 1],
    ]);
    const second = t.next([finger(5, 100, 50), finger(6, 0)], desktop);
    expect(second.filter(([, code]) => code === 0x39)).toEqual([[3, 0x39, 6]]);
    expect(t.next([finger(6, 0)], desktop).slice(0, 2)).toEqual([
      [3, 0x2f, 0],
      [3, 0x39, -1],
    ]);
    expect(t.next([], desktop).at(-1)).toEqual([1, 0x14a, 0]);
    expect(t.next([], desktop)).toEqual([]);
  });

  it('take the pen near, down and away', () => {
    expect(penEvents(null, pen(), desktop)).toContainEqual([1, 0x14a, 1]);
    expect(penEvents(null, pen({ contact: false }), desktop)).toContainEqual([3, 0x18, 0]);
    expect(penEvents(pen(), null, desktop).at(-1)).toEqual([1, 0x140, 0]);
    expect(penEvents(null, null, desktop)).toEqual([]);
    const turned = penEvents(pen(), pen({ eraser: true }), desktop);
    const [out, report, near] = [
      [1, 0x140, 0],
      [0, 0, 0],
      [1, 0x141, 1],
    ].map((e) => turned.findIndex((x) => x.join() === e.join()));
    expect(out).toBeGreaterThan(-1);
    expect(report).toBeGreaterThan(out!);
    expect(near).toBeGreaterThan(report!);
  });

  it('end with a report', () => {
    const b = encodeEvents([[3, 0x18, -2]]);
    expect(b).toHaveLength(48);
    expect([b.readUInt16LE(16), b.readUInt16LE(18), b.readInt32LE(20)]).toEqual([3, 0x18, -2]);
    expect(b.subarray(24).every((v) => v === 0)).toBe(true);
  });
});
