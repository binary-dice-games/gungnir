// MIT License © 2026 Binary Dice Games
import { beforeEach, describe, expect, it } from 'vitest';
import { Contacts } from '@gungnir/motion';
import type { PointerSample } from '@gungnir/motion';

const at = (id: number, x: number, more: Partial<PointerSample> = {}): PointerSample => ({
  id,
  pen: false,
  x,
  y: 0.5,
  pressure: 0.5,
  tiltX: 0,
  tiltY: 0,
  buttons: 1,
  ...more,
});
const pen = (x: number, more: Partial<PointerSample> = {}): PointerSample =>
  at(99, x, { pen: true, ...more });

let c: Contacts;
beforeEach(() => {
  c = new Contacts();
});

describe('Contacts', () => {
  it('follows several fingers on their own', () => {
    c.down(at(1, 0.1));
    c.down(at(2, 0.2));
    c.move(at(2, 0.3));
    c.move(at(3, 0.9)); // began elsewhere
    expect(c.take().f.map((f) => f.x)).toEqual([0.1, 0.3]);
    c.up(at(1, 0.1));
    expect(c.take().f.map((f) => f.x)).toEqual([0.3]);
    c.leave(at(2, 0.3));
    expect(c.active).toBe(false);
  });

  it('gives a finger that touches again a new number', () => {
    c.down(at(1, 0.1));
    const first = c.take().f[0]!.i;
    c.up(at(1, 0.1));
    c.down(at(1, 0.8));
    expect(c.take().f[0]!.i).not.toBe(first);
  });

  it('keeps places on the view and gives screens without pressure one', () => {
    c.down(at(1, 1.4, { y: -1, pressure: 0 }));
    expect(c.take().f[0]).toMatchObject({ x: 1, y: 0, p: 0.5 });
  });

  it('takes at most ten fingers', () => {
    for (let i = 0; i < 12; i++) {
      c.down(at(i, 0.5));
    }
    expect(c.take().f).toHaveLength(10);
  });

  it('sends the whole path of the pen once, then its last place', () => {
    c.down(pen(0.1, { pressure: 0.2 }));
    c.move(pen(0.2, { pressure: 0.4, tiltX: 30.4 }));
    c.move(pen(0.3, { pressure: 0.6 }));
    const { n } = c.take();
    expect(n.map((p) => [p.x, p.p, p.d])).toEqual([
      [0.1, 0.2, true],
      [0.2, 0.4, true],
      [0.3, 0.6, true],
    ]);
    expect(n[1]!.tx).toBe(30);
    expect(c.take().n.map((p) => p.x)).toEqual([0.3]);
  });

  it('knows a pen above the screen, its side button and its eraser', () => {
    c.move(pen(0.1, { pressure: 0, buttons: 0 }));
    expect(c.take().n[0]).toMatchObject({ d: false, p: 0 });
    c.down(pen(0.1, { buttons: 2 }));
    expect(c.take().n[0]).toMatchObject({ d: true, b: true, e: false });
    c.up(pen(0.1, { buttons: 0 }));
    c.down(pen(0.1, { buttons: 32 }));
    expect(c.take().n.at(-1)).toMatchObject({ d: true, e: true });
    c.leave(pen(0.1));
    expect(c.take().n).toEqual([]);
  });

  it('drops the hand that holds the pen', () => {
    c.down(at(1, 0.9));
    c.move(pen(0.1, { buttons: 0 }));
    c.down(at(2, 0.8));
    expect(c.take().f).toEqual([]);
  });
});
