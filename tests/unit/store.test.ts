// MIT License © 2026 Binary Dice Games
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, cleanSettings } from '@gungnir/protocol';
import { readJson, writeJson } from '../../server-app/src/main/store';

const dir = mkdtempSync(join(tmpdir(), 'gungnir-store-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('stored settings', () => {
  it('come back as they were written', () => {
    const file = join(dir, 'new', 'settings.json');
    const settings = {
      ...DEFAULT_SETTINGS,
      aimWhileTouching: true,
      outline: false,
      aimDegrees: 55,
    };
    writeJson(file, settings);
    writeJson(file, settings);
    expect(cleanSettings(readJson(file))).toEqual(settings);
  });

  it('fall back to the defaults when missing, damaged or invalid', () => {
    const file = join(dir, 'settings.json');
    expect(cleanSettings(readJson(file))).toEqual(DEFAULT_SETTINGS);
    writeFileSync(file, '{ "aim');
    expect(cleanSettings(readJson(file))).toEqual(DEFAULT_SETTINGS);
    writeFileSync(file, '{ "aimDegrees": "fast", "mirror": true }');
    expect(cleanSettings(readJson(file))).toEqual({ ...DEFAULT_SETTINGS, mirror: true });
  });
});
