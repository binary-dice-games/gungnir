// MIT License © 2026 Binary Dice Games
import koffi from 'koffi';
import type { Point } from '@gungnir/motion';
import type { InputDriver } from './driver';
import { MouseTouch } from './touch';
import type { FingerAt, PenAt } from './touch';

const MOVED = 5;
/** Down, up and dragged of the left and the right button. */
const EVENTS = [
  [1, 2, 6],
  [3, 4, 7],
] as const;
const HID_EVENT_TAP = 0;
const CLICK_STATE = 1;
/** Fields that make a mouse event one of a pen tablet. */
const PRESSURE = 2;
const SUBTYPE = 7;
const POINT_PRESSURE = 19;
const POINT_TILT_X = 20;
const POINT_TILT_Y = 21;
const SUBTYPE_TABLET_POINT = 1;
/** The event of a pen that comes near or leaves, and its fields. */
const PROXIMITY = 24;
const PROXIMITY_POINTER_TYPE = 37;
const PROXIMITY_ENTER = 38;
const POINTER_PEN = 1;
const POINTER_ERASER = 3;

export interface MacosDriver extends InputDriver {
  /** From now on, mouse events carry the pressure and tilt of this pen; null: of none. */
  pen(state: PenAt | null): void;
}
/** Presses closer than this, in ms and points, count as a double click. */
const DOUBLE_CLICK_MS = 500;
const DOUBLE_CLICK_DISTANCE = 4;

/**
 * macOS, through CGEvent. Units are points. Without the Accessibility permission macOS drops the
 * events silently. macOS does not count clicks or tell drags from moves itself, so this does.
 */
export function macosDriver(): MacosDriver {
  const cg = koffi.load(
    '/System/Library/Frameworks/ApplicationServices.framework/ApplicationServices',
  );
  const cf = koffi.load('/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation');
  koffi.struct('CGPoint', { x: 'double', y: 'double' });
  const create = cg.func('void *CGEventCreate(void *source)');
  const location = cg.func('CGPoint CGEventGetLocation(void *event)');
  const createMouse = cg.func(
    'void *CGEventCreateMouseEvent(void *source, uint32 type, CGPoint at, uint32 button)',
  );
  const setField = cg.func(
    'void CGEventSetIntegerValueField(void *event, uint32 field, int64 value)',
  );
  const setDouble = cg.func(
    'void CGEventSetDoubleValueField(void *event, uint32 field, double value)',
  );
  const setType = cg.func('void CGEventSetType(void *event, uint32 type)');
  const post = cg.func('void CGEventPost(uint32 tap, void *event)');
  const release = cf.func('void CFRelease(void *ref)');

  const held = [false, false];
  let pen: PenAt | null = null;
  let last = { index: -1, t: 0, x: 0, y: 0, count: 0 };

  const get = (): Point => {
    const event = create(null);
    const p = location(event) as Point;
    release(event);
    return { x: p.x, y: p.y };
  };
  const send = (type: number, at: Point, index: number, clicks: number): void => {
    const event = createMouse(null, type, at, index);
    if (clicks > 0) {
      setField(event, CLICK_STATE, clicks);
    }
    if (pen) {
      const pressure = pen.contact ? pen.pressure : 0;
      setField(event, SUBTYPE, SUBTYPE_TABLET_POINT);
      setDouble(event, PRESSURE, pressure);
      setDouble(event, POINT_PRESSURE, pressure);
      setDouble(event, POINT_TILT_X, pen.tiltX / 90);
      setDouble(event, POINT_TILT_Y, -pen.tiltY / 90);
    }
    post(HID_EVENT_TAP, event);
    release(event);
  };
  return {
    name: 'macos',
    get,
    pen(state) {
      const near = (p: PenAt, enter: boolean): void => {
        const event = create(null);
        setType(event, PROXIMITY);
        setField(event, PROXIMITY_POINTER_TYPE, p.eraser ? POINTER_ERASER : POINTER_PEN);
        setField(event, PROXIMITY_ENTER, enter ? 1 : 0);
        post(HID_EVENT_TAP, event);
        release(event);
      };
      if (pen && (!state || state.eraser !== pen.eraser)) {
        near(pen, false);
        pen = null;
      }
      if (state && !pen) {
        near(state, true);
      }
      pen = state;
    },
    move(p) {
      const index = held.indexOf(true);
      send(index < 0 ? MOVED : EVENTS[index as 0 | 1][2], p, Math.max(index, 0), 0);
    },
    button(index, down) {
      const at = get();
      if (down) {
        const t = Date.now();
        const again =
          last.index === index &&
          t - last.t < DOUBLE_CLICK_MS &&
          Math.hypot(at.x - last.x, at.y - last.y) < DOUBLE_CLICK_DISTANCE;
        last = { index, t, ...at, count: again ? last.count + 1 : 1 };
      }
      held[index] = down;
      send(EVENTS[index][down ? 0 : 1], at, index, last.count);
    },
  };
}

/** macOS: a pen with pressure and tilt; no way for programs to touch, so a finger is the mouse. */
export class MacosTouch extends MouseTouch {
  override readonly name = 'macos';

  constructor(private readonly driver: MacosDriver) {
    super(
      driver,
      'macOS has no touch input: the pen works with pressure, and one finger works as the mouse.',
    );
  }

  override update(fingers: readonly FingerAt[], pen: PenAt | null): void {
    if (pen) {
      this.driver.pen(pen);
    }
    super.update(fingers, pen);
    if (!pen) {
      this.driver.pen(null);
    }
  }
}
