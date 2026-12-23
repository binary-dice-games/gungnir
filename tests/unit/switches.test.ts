// MIT License © 2026 Binary Dice Games
import { describe, expect, it } from 'vitest';
import { forbiddenSwitches } from '../../server-app/src/main/switches';

describe('command line switches', () => {
  it('refuses the ones that let another program in', () => {
    const bad = [
      '--remote-debugging-port=1',
      '--INSPECT',
      '--js-flags=x',
      '--disable-web-security',
    ];
    expect(forbiddenSwitches(['gungnir', ...bad, '--ozone-platform=x11'])).toEqual(bad);
    expect(forbiddenSwitches(['--inspect', '--no-sandbox'])).toEqual([]);
  });
});
