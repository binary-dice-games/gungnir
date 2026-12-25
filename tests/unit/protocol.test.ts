// MIT License © 2026 Binary Dice Games
import { describe, expect, it } from 'vitest';
import { newToken } from '@gungnir/collab-session';
import {
  DEFAULT_SETTINGS,
  cleanInput,
  cleanSettings,
  deviceName,
  phoneLink,
  safetyCode,
  tokenOf,
} from '@gungnir/protocol';

const totals = { s: 3, ax: 1, ay: -2, tx: 0.5, ty: 0 };

const finger = { i: 1, x: 0.5, y: 0.5, p: 0.5 };
const pen = { x: 0.1, y: 0.2, p: 0.3, tx: -40, ty: 5, d: true, b: false, e: false };

describe('messages of the phone', () => {
  it('keeps valid messages, with their known fields only', () => {
    expect(cleanInput({ k: 'motion', ...totals, evil: 1 })).toEqual({ k: 'motion', ...totals });
    expect(cleanInput({ k: 'motion', ...totals, px: 0.2, py: 1 })).toMatchObject({
      px: 0.2,
      py: 1,
    });
    expect(cleanInput({ k: 'motion', ...totals, mv: true })).toMatchObject({ mv: true });
    expect(cleanInput({ k: 'motion', ...totals, mv: 1 })).toEqual({ k: 'motion', ...totals });
    expect(cleanInput({ k: 'button', b: 1, d: true, ...totals })).toMatchObject({ b: 1, d: true });
    const touch = { k: 'touch', s: 4, f: [finger], n: [pen, pen] };
    expect(cleanInput({ ...touch, f: [{ ...finger, evil: 1 }], evil: 1 })).toEqual(touch);
    expect(cleanInput({ k: 'zoom', z: 2 })).toEqual({ k: 'zoom', z: 2 });
    expect(cleanInput({ k: 'view', w: 700, h: 390, ratio: 3 })).toMatchObject({ w: 700, h: 390 });
  });

  it.each([
    null,
    'motion',
    [],
    {},
    { k: 'quit' },
    { k: '__proto__' },
    { k: 'motion' },
    { k: 'motion', ...totals, ax: NaN },
    { k: 'motion', ...totals, ay: Infinity },
    { k: 'motion', ...totals, s: '3' },
    { k: 'button', b: 2, d: true, ...totals },
    { k: 'button', b: 0, d: 1, ...totals },
    { k: 'button', b: 0, d: true },
    { k: 'zoom', z: 0 },
    { k: 'zoom', z: 1e9 },
    { k: 'view', w: 0, h: 390, ratio: 3 },
    { k: 'view', w: 9000, h: 60, ratio: 3 },
    { k: 'touch', s: 1, f: [] },
    { k: 'touch', s: -1, f: [], n: [] },
    { k: 'touch', s: 1, f: [{ ...finger, x: 1.1 }], n: [] },
    { k: 'touch', s: 1, f: [{ ...finger, i: 0.5 }], n: [] },
    { k: 'touch', s: 1, f: [finger, finger], n: [] },
    { k: 'touch', s: 1, f: Array.from({ length: 11 }, (_v, i) => ({ ...finger, i })), n: [] },
    { k: 'touch', s: 1, f: [], n: [{ ...pen, tx: 91 }] },
    { k: 'touch', s: 1, f: [], n: [{ ...pen, d: 1 }] },
    { k: 'touch', s: 1, f: [], n: [null] },
    { k: 'touch', s: 1, f: [], n: Array.from({ length: 65 }, () => pen) },
    { k: 'set' },
    { k: 'set', change: { fps: 10 } },
    { k: 'set', change: { mirror: 'yes' } },
  ])('refuses %j', (m) => {
    expect(cleanInput(m)).toBeNull();
  });

  it('lets the phone change only its own settings', () => {
    expect(cleanInput({ k: 'set', change: { mirror: true, fps: 10, touchStyle: 'no' } })).toEqual({
      k: 'set',
      change: { mirror: true },
    });
  });

  it('survives random input', () => {
    const values = [undefined, null, NaN, -1, 0, 1e308, '', 'x', [], {}, true];
    const kinds = ['start', 'motion', 'button', 'zoom', 'view', 'set', 'pong'];
    let n = 7;
    const pick = <T>(list: T[]): T => list[(n = (n * 48271) % 2147483647) % list.length]!;
    for (let i = 0; i < 3000; i++) {
      const m: Record<string, unknown> = { k: pick(kinds) };
      for (const key of [
        's',
        'ax',
        'ay',
        'tx',
        'ty',
        'px',
        'b',
        'd',
        'z',
        'w',
        'h',
        'change',
        't',
      ]) {
        m[key] = pick(values);
      }
      const out = cleanInput(m);
      for (const v of Object.values(out ?? {})) {
        expect(typeof v === 'number' ? Number.isFinite(v) : true).toBe(true);
      }
    }
  });
});

describe('settings', () => {
  it('replaces what is missing or invalid', () => {
    expect(cleanSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(cleanSettings({ fps: 1e9, aimDegrees: '40', mirror: true, other: 1 })).toEqual({
      ...DEFAULT_SETTINGS,
      mirror: true,
    });
    const base = { ...DEFAULT_SETTINGS, fps: 30 };
    expect(cleanSettings({ fps: 0, marker: false }, base)).toEqual({ ...base, marker: false });
  });

  it('starts with aiming paused while touching', () => {
    expect(DEFAULT_SETTINGS.aimWhileTouching).toBe(false);
  });
});

describe('links and codes', () => {
  it('reads back the token of a link', () => {
    const token = newToken();
    const link = phoneLink('https://192.168.1.20:47600/', token);
    expect(tokenOf(new URL(link).hash)).toBe(token);
    expect(link.split('#')[0]).not.toContain(token);
  });

  it.each(['', '#', '#gungnir=', '#gungnir=short', '#other=AAAAAAAAAAAAAAAAAAAAAA'])(
    'finds no token in %j',
    (fragment) => {
      expect(tokenOf(fragment)).toBeNull();
    },
  );

  it('gives both ends the same safety code', async () => {
    const code = await safetyCode('AA:BB', 'cc:dd');
    expect(code).toMatch(/^\d{3} \d{3}$/);
    expect(await safetyCode('CC:DD', 'aa:bb')).toBe(code);
    expect(await safetyCode('AA:BB', 'CC:DE')).not.toBe(code);
    await expect(safetyCode('', 'x')).rejects.toThrow();
  });

  it('names the phone or tablet', () => {
    expect(deviceName('Mozilla/5.0 (Linux; Android 15) Chrome/140 Mobile')).toBe('Android phone');
    expect(deviceName('Mozilla/5.0 (Linux; Android 15) Chrome/140')).toBe('Android tablet');
    expect(deviceName('Mozilla/5.0 (Macintosh; Intel Mac OS X) Safari', true)).toBe('iPad');
    expect(deviceName('Mozilla/5.0 (Macintosh; Intel Mac OS X) Safari')).toBe('device');
    expect(deviceName('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)')).toBe('iPhone');
    for (const name of ['iPhone', 'iPad', 'Android phone', 'Android tablet', 'device']) {
      expect(deviceName(name)).toBe(name);
    }
    expect(deviceName('<b>hello</b>')).toBe('device');
  });
});
