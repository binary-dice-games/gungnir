// MIT License © 2026 Binary Dice Games
import jsQR from 'jsqr';
import { describe, expect, it } from 'vitest';
import { phoneLink } from '@gungnir/protocol';
import { QUIET, qrModules, qrPath } from '../../server-app/src/shared/qr';

describe('the QR code', () => {
  it('decodes to the longest link', () => {
    const link = phoneLink('https://192.168.100.200:47600/', 'A'.repeat(22));
    const modules = qrModules(link);
    const scale = 4;
    const side = (modules.length + 2 * QUIET) * scale;
    const pixels = new Uint8ClampedArray(side * side * 4);
    for (let y = 0; y < side; y++) {
      for (let x = 0; x < side; x++) {
        const row = modules[Math.floor(y / scale) - QUIET];
        const v = row?.[Math.floor(x / scale) - QUIET] ? 0 : 255;
        pixels.set([v, v, v, 255], (y * side + x) * 4);
      }
    }
    expect(jsQR(pixels, side, side)?.data).toBe(link);
    expect(qrPath(link).side).toBe(modules.length + 2 * QUIET);
  });
});
