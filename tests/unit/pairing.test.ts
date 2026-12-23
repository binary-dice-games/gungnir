// MIT License © 2026 Binary Dice Games
import { describe, expect, it } from 'vitest';
import { Pairing } from '../../server-app/src/main/pairing';

const ana = { id: 'a', name: 'Android phone' };
const ben = { id: 'b', name: 'iPhone' };

describe('Pairing', () => {
  it('accepts a phone only after the person allowed it', () => {
    const p = new Pairing();
    expect(p.joined(ana, '111 111')).toBe('ask');
    expect(p.accepts('a')).toBe(false);
    expect(p.answer(true)).toMatchObject(ana);
    expect(p.accepts('a')).toBe(true);
    expect(p.accepts('b')).toBe(false);
  });

  it('refuses a second phone while one is connected or asked about', () => {
    const p = new Pairing();
    p.joined(ana, '');
    expect(p.joined(ben, '')).toBe('refuse');
    p.answer(true);
    expect(p.joined(ben, '')).toBe('refuse');
    p.left('b');
    expect(p.accepts('a')).toBe(true);
  });

  it('lets the allowed phone come back without a question, and nobody else', () => {
    const p = new Pairing();
    p.joined(ana, '');
    p.answer(true);
    p.left('a');
    expect(p.accepts('a')).toBe(false);
    expect(p.joined(ana, '')).toBe('resume');
    expect(p.accepts('a')).toBe(true);
    p.left('a');
    expect(p.joined(ben, '')).toBe('ask');
    p.answer(true);
    expect(p.joined(ana, '')).toBe('refuse');
  });

  it('keeps the allowed phone when another one is turned down', () => {
    const p = new Pairing();
    p.joined(ana, '');
    p.answer(true);
    p.left('a');
    p.joined(ben, '');
    p.answer(false);
    expect(p.joined(ana, '')).toBe('resume');
  });

  it('allows nobody when the phone left before the answer, or after a reset', () => {
    const p = new Pairing();
    p.joined(ana, '');
    p.left('a');
    expect(p.answer(true)).toBeNull();
    expect(p.accepts('a')).toBe(false);
    p.joined(ana, '');
    p.answer(true);
    p.reset();
    expect(p.joined(ana, '')).toBe('ask');
  });
});
