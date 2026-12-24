// MIT License © 2026 Binary Dice Games
/**
 * @file Linux touch and pen: a virtual touchscreen and a virtual pen tablet made through
 * /dev/uinput, which the desktop reads like real ones.
 */
import { closeSync, openSync, writeSync } from 'node:fs';
import koffi from 'koffi';
import type { Point, Size } from '@gungnir/motion';
import { Slots } from './touch';
import type { FingerAt, PenAt, TouchDriver } from './touch';

const DEVICE = '/dev/uinput';
const MAX_FINGERS = 10;
/** The devices' coordinates go from 0 to this over the whole desktop. */
export const RANGE = 65535;
const MAX_PRESSURE = 4096;

const EV_SYN = 0;
const EV_KEY = 1;
const EV_ABS = 3;

const ABS_X = 0x00;
const ABS_Y = 0x01;
const ABS_PRESSURE = 0x18;
const ABS_TILT_X = 0x1a;
const ABS_TILT_Y = 0x1b;
const ABS_MT_SLOT = 0x2f;
const ABS_MT_POSITION_X = 0x35;
const ABS_MT_POSITION_Y = 0x36;
const ABS_MT_TRACKING_ID = 0x39;
const ABS_MT_PRESSURE = 0x3a;

const BTN_TOOL_PEN = 0x140;
const BTN_TOOL_RUBBER = 0x141;
const BTN_TOUCH = 0x14a;
const BTN_STYLUS = 0x14b;

/** ioctl requests of linux/uinput.h */
const UI_DEV_CREATE = 0x5501;
const UI_DEV_DESTROY = 0x5502;
const UI_DEV_SETUP = 0x405c5503;
const UI_ABS_SETUP = 0x401c5504;
const UI_SET_EVBIT = 0x40045564;
const UI_SET_KEYBIT = 0x40045565;
const UI_SET_ABSBIT = 0x40045567;
const UI_SET_PROPBIT = 0x4004556e;
const PROP_DIRECT = 1;

/** Type, code and value of an event. */
export type InputEvent = readonly [number, number, number];

/** The events as `struct input_event` of 64-bit systems, with the final SYN_REPORT. */
export function encodeEvents(events: readonly InputEvent[]): Buffer {
  const all: readonly InputEvent[] = [...events, [EV_SYN, 0, 0]];
  const b = Buffer.alloc(24 * all.length);
  all.forEach(([type, code, value], i) => {
    b.writeUInt16LE(type, 24 * i + 16);
    b.writeUInt16LE(code, 24 * i + 18);
    b.writeInt32LE(value, 24 * i + 20);
  });
  return b;
}

const scale = (v: number, size: number): number =>
  Math.min(Math.max(Math.round((v * RANGE) / Math.max(size - 1, 1)), 0), RANGE);

/** Turns the state of the fingers into events of a multitouch screen (protocol B). */
export class TouchEvents {
  private readonly slots = new Slots(MAX_FINGERS);
  private down = new Set<number>();

  /** The events for `fingers`; empty when nothing changes. */
  next(fingers: readonly FingerAt[], desktop: Size): InputEvent[] {
    const events: InputEvent[] = [];
    for (const id of this.down) {
      if (!fingers.some((f) => f.id === id)) {
        events.push([EV_ABS, ABS_MT_SLOT, this.slots.take(id)], [EV_ABS, ABS_MT_TRACKING_ID, -1]);
        this.slots.release(id);
      }
    }
    const before = this.down;
    this.down = new Set();
    for (const f of fingers) {
      const slot = this.slots.take(f.id);
      if (slot < 0) {
        continue;
      }
      this.down.add(f.id);
      events.push([EV_ABS, ABS_MT_SLOT, slot]);
      if (!before.has(f.id)) {
        events.push([EV_ABS, ABS_MT_TRACKING_ID, f.id & 0xffff]);
      }
      events.push(
        [EV_ABS, ABS_MT_POSITION_X, scale(f.x, desktop.width)],
        [EV_ABS, ABS_MT_POSITION_Y, scale(f.y, desktop.height)],
        [EV_ABS, ABS_MT_PRESSURE, Math.round(f.pressure * MAX_PRESSURE)],
      );
    }
    if (before.size > 0 !== this.down.size > 0) {
      events.push([EV_KEY, BTN_TOUCH, this.down.size > 0 ? 1 : 0]);
    }
    return events;
  }
}

/** The events that take the pen from `before` to `now` (null: not near). */
export function penEvents(before: PenAt | null, now: PenAt | null, desktop: Size): InputEvent[] {
  const tool = (p: PenAt): number => (p.eraser ? BTN_TOOL_RUBBER : BTN_TOOL_PEN);
  const gone: InputEvent[] =
    before && (!now || tool(before) !== tool(now))
      ? [
          [EV_KEY, BTN_TOUCH, 0],
          [EV_KEY, BTN_STYLUS, 0],
          [EV_ABS, ABS_PRESSURE, 0],
          [EV_KEY, tool(before), 0],
          ...(now ? ([[EV_SYN, 0, 0]] as InputEvent[]) : []),
        ]
      : [];
  if (!now) {
    return gone;
  }
  return [
    ...gone,
    [EV_KEY, tool(now), 1],
    [EV_ABS, ABS_X, scale(now.x, desktop.width)],
    [EV_ABS, ABS_Y, scale(now.y, desktop.height)],
    [EV_ABS, ABS_PRESSURE, now.contact ? Math.max(1, Math.round(now.pressure * MAX_PRESSURE)) : 0],
    [EV_ABS, ABS_TILT_X, Math.round(now.tiltX)],
    [EV_ABS, ABS_TILT_Y, Math.round(now.tiltY)],
    [EV_KEY, BTN_STYLUS, now.barrel ? 1 : 0],
    [EV_KEY, BTN_TOUCH, now.contact ? 1 : 0],
  ];
}

/** Code, smallest and largest value, and units per millimetre (per radian for angles). */
type Axis = readonly [number, number, number, number];

/** The names of the devices, as the system lists them. */
export const TOUCH_NAME = 'gungnir touch';
export const PEN_NAME = 'gungnir pen';

/**
 * Linux touch and pen. `desktop` gives the corner and the size of the whole desktop.
 * @throws {Error} when /dev/uinput is missing (`ENOENT`) or not allowed (`EACCES`)
 */
export function uinputTouch(desktop: () => Size & Point): TouchDriver {
  const libc = koffi.load('libc.so.6');
  const ioctl = libc.func('int ioctl(int fd, ulong request, long value)');
  const ioctlData = libc.func('int ioctl(int fd, ulong request, const void *data)');

  const create = (name: string, product: number, keys: number[], axes: Axis[]): number => {
    const fd = openSync(DEVICE, 'w');
    const ok = (result: unknown): void => {
      if ((result as number) < 0) {
        closeSync(fd);
        throw new Error(`cannot make the virtual device "${name}"`);
      }
    };
    ok(ioctl(fd, UI_SET_EVBIT, EV_KEY));
    ok(ioctl(fd, UI_SET_EVBIT, EV_ABS));
    ok(ioctl(fd, UI_SET_PROPBIT, PROP_DIRECT));
    keys.forEach((key) => ok(ioctl(fd, UI_SET_KEYBIT, key)));
    for (const [code, min, max, resolution] of axes) {
      ok(ioctl(fd, UI_SET_ABSBIT, code));
      const setup = Buffer.alloc(28); // struct uinput_abs_setup
      setup.writeUInt16LE(code, 0);
      setup.writeInt32LE(min, 8);
      setup.writeInt32LE(max, 12);
      setup.writeInt32LE(resolution, 24);
      ok(ioctlData(fd, UI_ABS_SETUP, setup));
    }
    const setup = Buffer.alloc(92); // struct uinput_setup
    setup.writeUInt16LE(0x06, 0); // BUS_VIRTUAL
    setup.writeUInt16LE(0x6775, 2);
    setup.writeUInt16LE(product, 4);
    setup.writeUInt16LE(1, 6);
    setup.write(name, 8, 'ascii');
    ok(ioctlData(fd, UI_DEV_SETUP, setup));
    ok(ioctl(fd, UI_DEV_CREATE, 0));
    return fd;
  };

  const touch = create(
    TOUCH_NAME,
    1,
    [BTN_TOUCH],
    [
      [ABS_X, 0, RANGE, 0],
      [ABS_Y, 0, RANGE, 0],
      [ABS_MT_SLOT, 0, MAX_FINGERS - 1, 0],
      [ABS_MT_TRACKING_ID, 0, 65535, 0],
      [ABS_MT_POSITION_X, 0, RANGE, 0],
      [ABS_MT_POSITION_Y, 0, RANGE, 0],
      [ABS_MT_PRESSURE, 0, MAX_PRESSURE, 0],
    ],
  );
  const pen = create(
    PEN_NAME,
    2,
    [BTN_TOOL_PEN, BTN_TOOL_RUBBER, BTN_TOUCH, BTN_STYLUS],
    [
      [ABS_X, 0, RANGE, 200],
      [ABS_Y, 0, RANGE, 200],
      [ABS_PRESSURE, 0, MAX_PRESSURE, 0],
      [ABS_TILT_X, -90, 90, 57],
      [ABS_TILT_Y, -90, 90, 57],
    ],
  );

  const touchEvents = new TouchEvents();
  let penNow: PenAt | null = null;
  const send = (fd: number, events: InputEvent[]): void => {
    if (events.length > 0) {
      writeSync(fd, encodeEvents(events));
    }
  };
  return {
    name: 'uinput',
    limits: null,
    update(fingers, next) {
      const d = desktop();
      const inside = <T extends Point>(p: T): T => ({ ...p, x: p.x - d.x, y: p.y - d.y });
      send(touch, touchEvents.next(fingers.map(inside), d));
      const to = next && inside(next);
      send(pen, penEvents(penNow, to, d));
      penNow = to;
    },
    refresh() {},
    close() {
      this.update([], null);
      for (const fd of [touch, pen]) {
        ioctl(fd, UI_DEV_DESTROY, 0);
        closeSync(fd);
      }
    },
  };
}
