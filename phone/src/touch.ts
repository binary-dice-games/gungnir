// MIT License © 2026 Binary Dice Games

export interface TouchHandlers {
  start(touch: Touch, time: number): void;
  move?(touch: Touch, time: number): void;
  /** `cancelled`: the system took the finger away. */
  end(touch: Touch, time: number, cancelled: boolean): void;
}

/** Follows the first finger that goes down on `element` until it lifts, as `followTouches`. */
export function followTouch(element: HTMLElement, handlers: TouchHandlers): void {
  let id: number | null = null;
  followTouches(element, {
    start(touch, time) {
      if (id === null) {
        id = touch.identifier;
        handlers.start(touch, time);
      }
    },
    move(touch, time) {
      if (touch.identifier === id) {
        handlers.move?.(touch, time);
      }
    },
    end(touch, time, cancelled) {
      if (touch.identifier === id) {
        id = null;
        handlers.end(touch, time, cancelled);
      }
    },
  });
}

/**
 * Follows every finger that goes down on `element` until it lifts, wherever it slides. Times in
 * seconds. Touch events rather than pointer events: when their start is prevented, browsers report
 * movement from the first pixel instead of after a threshold.
 */
export function followTouches(element: HTMLElement, handlers: TouchHandlers): void {
  const options = { passive: false };
  element.addEventListener(
    'touchstart',
    (e) => {
      if (e.target instanceof Element && e.target.closest('button')) {
        return;
      }
      e.preventDefault();
      for (const touch of e.changedTouches) {
        handlers.start(touch, e.timeStamp / 1000);
      }
    },
    options,
  );
  element.addEventListener(
    'touchmove',
    (e) => {
      e.preventDefault();
      for (const touch of e.changedTouches) {
        handlers.move?.(touch, e.timeStamp / 1000);
      }
    },
    options,
  );
  for (const type of ['touchend', 'touchcancel'] as const) {
    element.addEventListener(type, (e) => {
      for (const touch of e.changedTouches) {
        handlers.end(touch, e.timeStamp / 1000, type === 'touchcancel');
      }
    });
  }
}
