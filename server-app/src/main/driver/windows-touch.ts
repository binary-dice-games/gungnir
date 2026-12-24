// MIT License © 2026 Binary Dice Games
/**
 * @file Windows touch and pen through synthetic pointer devices (Windows 10 version 1809 or
 * newer). The structures are written byte by byte, in their layout on 64-bit systems.
 */
import koffi from 'koffi';
import type { Point } from '@gungnir/motion';
import { Slots } from './touch';
import type { FingerAt, PenAt, TouchDriver } from './touch';

const PT_TOUCH = 2;
const PT_PEN = 3;
const MAX_FINGERS = 10;
const FEEDBACK_DEFAULT = 1;
const [VIRTUAL_LEFT, VIRTUAL_TOP, VIRTUAL_WIDTH, VIRTUAL_HEIGHT] = [76, 77, 78, 79] as const;

/** POINTER_FLAGS */
const IN_RANGE = 0x2;
const IN_CONTACT = 0x4;
const DOWN = 0x10000;
const UPDATE = 0x20000;
const UP = 0x40000;

/** PEN_FLAGS */
const BARREL = 1;
const INVERTED = 2;
const ERASER = 4;

const MAX_PRESSURE = 1024;

/** sizeof(POINTER_TYPE_INFO), and where its parts are. */
export const INFO_SIZE = 152;
const INFO = 8;
const DETAILS = INFO + 96;

export interface Desktop extends Point {
  width: number;
  height: number;
}

export type Phase = 'down' | 'move' | 'up';

/** The first part, the same for touch and pen. Places count from the desktop's top left corner. */
function pointerInfo(
  b: Buffer,
  type: number,
  id: number,
  flags: number,
  at: Point,
  d: Desktop,
): void {
  b.writeUInt32LE(type, 0);
  b.writeUInt32LE(type, INFO);
  b.writeUInt32LE(id, INFO + 4);
  b.writeUInt32LE(flags, INFO + 12);
  const inside = (v: number, size: number): number =>
    Math.min(Math.max(Math.round(v), 0), size - 1);
  b.writeInt32LE(inside(at.x - d.x, d.width), INFO + 32);
  b.writeInt32LE(inside(at.y - d.y, d.height), INFO + 36);
}

/** A POINTER_TYPE_INFO for a finger. */
export function touchInfo(slot: number, finger: FingerAt, phase: Phase, d: Desktop): Buffer {
  const b = Buffer.alloc(INFO_SIZE);
  const flags = phase === 'up' ? UP : (phase === 'down' ? DOWN : UPDATE) | IN_RANGE | IN_CONTACT;
  pointerInfo(b, PT_TOUCH, slot, flags, finger, d);
  // TOUCH_MASK_CONTACTAREA, ORIENTATION and PRESSURE
  b.writeUInt32LE(7, DETAILS + 4);
  const [x, y] = [b.readInt32LE(INFO + 32), b.readInt32LE(INFO + 36)];
  [x - 2, y - 2, x + 2, y + 2].forEach((v, i) => b.writeInt32LE(v, DETAILS + 8 + 4 * i));
  b.writeUInt32LE(90, DETAILS + 40);
  b.writeUInt32LE(Math.round(finger.pressure * MAX_PRESSURE), DETAILS + 44);
  return b;
}

/**
 * The POINTER_TYPE_INFO that takes the pen from `before` to `now` (null: not near), or null when
 * there is nothing to say. A lift happens where the pen was.
 */
export function penInfo(before: PenAt | null, now: PenAt | null, d: Desktop): Buffer | null {
  const at = before?.contact && !now?.contact ? before : (now ?? before);
  if (!at) {
    return null;
  }
  let flags = now ? IN_RANGE : 0;
  if (now?.contact) {
    flags |= IN_CONTACT | (before?.contact ? UPDATE : DOWN);
  } else {
    flags |= before?.contact ? UP : UPDATE;
  }
  const b = Buffer.alloc(INFO_SIZE);
  pointerInfo(b, PT_PEN, 0, flags, at, d);
  const contact = now?.contact === true;
  const pen = (at.barrel ? BARREL : 0) | (at.eraser ? INVERTED | (contact ? ERASER : 0) : 0);
  b.writeUInt32LE(pen, DETAILS);
  // PEN_MASK_PRESSURE, TILT_X and TILT_Y
  b.writeUInt32LE(1 | 4 | 8, DETAILS + 4);
  b.writeUInt32LE(contact ? Math.round(at.pressure * MAX_PRESSURE) : 0, DETAILS + 8);
  b.writeInt32LE(Math.round(at.tiltX), DETAILS + 16);
  b.writeInt32LE(Math.round(at.tiltY), DETAILS + 20);
  return b;
}

/**
 * Windows touch and pen.
 * @throws {Error} on versions of Windows without them
 */
export function windowsTouch(): TouchDriver {
  const user32 = koffi.load('user32.dll');
  const createDevice = user32.func(
    'void * __stdcall CreateSyntheticPointerDevice(uint32 type, uint32 maxCount, uint32 mode)',
  );
  const destroyDevice = user32.func('void __stdcall DestroySyntheticPointerDevice(void *device)');
  const injectInput = user32.func(
    'bool __stdcall InjectSyntheticPointerInput(void *device, const void *info, uint32 count)',
  );
  const lastError = koffi.load('kernel32.dll').func('uint32 __stdcall GetLastError()');
  let refused = 0;
  /** Passes on `count` structures. Windows refuses them, for example, over its lock screen. */
  const inject = (device: unknown, info: Buffer, count: number): boolean => {
    if (injectInput(device, info, count)) {
      refused = 0;
      return true;
    }
    const error = lastError() as number;
    if (error !== refused) {
      refused = error;
      console.warn(`Windows refused touch or pen input (error ${error})`);
    }
    return false;
  };
  const metric = user32.func('int __stdcall GetSystemMetrics(int index)');
  const touch: unknown = createDevice(PT_TOUCH, MAX_FINGERS, FEEDBACK_DEFAULT);
  const pen: unknown = createDevice(PT_PEN, 1, FEEDBACK_DEFAULT);
  if (!touch || !pen) {
    throw new Error('no synthetic pointer devices');
  }

  const desktop = (): Desktop => ({
    x: metric(VIRTUAL_LEFT) as number,
    y: metric(VIRTUAL_TOP) as number,
    width: metric(VIRTUAL_WIDTH) as number,
    height: metric(VIRTUAL_HEIGHT) as number,
  });
  const slots = new Slots(MAX_FINGERS);
  const down = new Map<number, FingerAt>();
  let penNow: PenAt | null = null;

  const moveFingers = (fingers: readonly FingerAt[], d: Desktop): void => {
    const infos: Buffer[] = [];
    for (const [id, last] of [...down]) {
      if (!fingers.some((f) => f.id === id)) {
        infos.push(touchInfo(slots.take(id), last, 'up', d));
        slots.release(id);
        down.delete(id);
      }
    }
    // Lifts on their own: a finger that takes the place of another one is not a jump.
    if (infos.length > 0) {
      const rest = [...down.values()].map((f) => touchInfo(slots.take(f.id), f, 'move', d));
      inject(touch, Buffer.concat([...infos, ...rest]), infos.length + rest.length);
    }
    const next = fingers.filter((f) => slots.take(f.id) >= 0);
    if (next.length === 0) {
      return;
    }
    const frame = next.map((f) =>
      touchInfo(slots.take(f.id), f, down.has(f.id) ? 'move' : 'down', d),
    );
    if (inject(touch, Buffer.concat(frame), frame.length)) {
      next.forEach((f) => down.set(f.id, f));
    } else {
      // Windows forgot the contacts, for example when the displays changed: they start again.
      down.clear();
      next.forEach((f) => slots.release(f.id));
    }
  };
  const movePen = (next: PenAt | null, d: Desktop): void => {
    const info = penInfo(penNow, next, d);
    if (info) {
      penNow = inject(pen, info, 1) ? next : null;
    }
  };

  return {
    name: 'windows',
    limits: null,
    update(fingers, next) {
      const d = desktop();
      if (fingers.length > 0 || down.size > 0) {
        moveFingers(fingers, d);
      }
      movePen(next, d);
    },
    refresh() {
      const d = desktop();
      if (down.size > 0) {
        moveFingers([...down.values()], d);
      }
      if (penNow) {
        movePen(penNow, d);
      }
    },
    close() {
      this.update([], null);
      destroyDevice(touch);
      destroyDevice(pen);
    },
  };
}
