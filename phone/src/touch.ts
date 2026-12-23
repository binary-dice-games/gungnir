// MIT License © 2026 Binary Dice Games

export interface TouchHandlers {
  start(touch: Touch, time: number): void;
  move?(touch: Touch, time: number): void;
  end(time: number): void;
}

/**
 * Follows the first finger that goes down on `element` until it lifts, wherever it slides. Times in
 * seconds. Touch events rather than pointer events: when their start is prevented, browsers report
 * movement from the first pixel instead of after a threshold.
 */
export function followTouch(element: HTMLElement, handlers: TouchHandlers): void {
  let id: number | null = null;
  const ours = (e: TouchEvent): Touch | undefined =>
    [...e.changedTouches].find((t) => t.identifier === id);
  const options = { passive: false };
  element.addEventListener(
    'touchstart',
    (e) => {
      if (e.target instanceof Element && e.target.closest('button')) {
        return;
      }
      e.preventDefault();
      const touch = e.changedTouches[0];
      if (id === null && touch) {
        id = touch.identifier;
        handlers.start(touch, e.timeStamp / 1000);
      }
    },
    options,
  );
  element.addEventListener(
    'touchmove',
    (e) => {
      e.preventDefault();
      const touch = ours(e);
      if (touch) {
        handlers.move?.(touch, e.timeStamp / 1000);
      }
    },
    options,
  );
  for (const type of ['touchend', 'touchcancel'] as const) {
    element.addEventListener(type, (e) => {
      if (ours(e)) {
        id = null;
        handlers.end(e.timeStamp / 1000);
      }
    });
  }
}
