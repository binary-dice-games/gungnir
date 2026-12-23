// MIT License © 2026 Binary Dice Games
import koffi from 'koffi';
import type { Point } from '@gungnir/motion';
import type { InputDriver } from './driver';

const MOVED = 5;
/** Down, up and dragged of the left and the right button. */
const EVENTS = [
  [1, 2, 6],
  [3, 4, 7],
] as const;
const HID_EVENT_TAP = 0;
const CLICK_STATE = 1;
/** Presses closer than this, in ms and points, count as a double click. */
const DOUBLE_CLICK_MS = 500;
const DOUBLE_CLICK_DISTANCE = 4;

/**
 * macOS, through CGEvent. Units are points. Without the Accessibility permission macOS drops the
 * events silently. macOS does not count clicks or tell drags from moves itself, so this does.
 */
export function macosDriver(): InputDriver {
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
  const post = cg.func('void CGEventPost(uint32 tap, void *event)');
  const release = cf.func('void CFRelease(void *ref)');

  const held = [false, false];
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
    post(HID_EVENT_TAP, event);
    release(event);
  };
  return {
    name: 'macos',
    get,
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
