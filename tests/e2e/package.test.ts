// MIT License © 2026 Binary Dice Games
/** @file The packed app: it starts, finds its native module, and lets no other program in. */
import { spawn, spawnSync } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildServerApp } from '../../server-app/scripts/build.mjs';
import { startXvfb } from '../support/xvfb';
import { eventually } from '../support/gungnir-app';

const APP = resolve(import.meta.dirname, '../../server-app');
const require = createRequire(import.meta.url);

describe('the packed app', () => {
  let work: string;
  let executable: string;

  beforeAll(async () => {
    work = mkdtempSync(join(tmpdir(), 'gungnir-package-'));
    await buildServerApp(join(APP, 'dist'));
    const packed = spawnSync(
      process.execPath,
      [
        require.resolve('electron-builder/cli.js'),
        ...['--projectDir', APP, '--config', 'electron-builder.json', '--dir'],
        ...[process.arch === 'arm64' ? '--arm64' : '--x64', '--publish', 'never'],
        `-c.directories.output=${work}`,
      ],
      {
        encoding: 'utf8',
        env: { ...process.env, CSC_IDENTITY_AUTO_DISCOVERY: 'false' },
        timeout: 600_000,
      },
    );
    if (packed.status !== 0) {
      throw new Error(`electron-builder failed:\n${packed.stdout}\n${packed.stderr}`);
    }
    if (process.platform === 'win32') {
      executable = join(work, 'win-unpacked', 'gungnir.exe');
    } else if (process.platform === 'darwin') {
      const dir = readdirSync(work).find((d) => d.startsWith('mac'))!;
      executable = join(work, dir, 'gungnir.app', 'Contents', 'MacOS', 'gungnir');
    } else {
      executable = join(work, 'linux-unpacked', 'gungnir-server');
    }
  }, 660_000);
  afterAll(() => rmSync(work, { recursive: true, force: true, maxRetries: 5 }));

  it('has the fuses that keep Node and other code out', async () => {
    const fuses = require('@electron/fuses') as {
      getCurrentFuseWire(path: string): Promise<Record<number, number>>;
      FuseV1Options: Record<string, number>;
    };
    const wire = await fuses.getCurrentFuseWire(executable);
    const on = (name: string): boolean =>
      String.fromCharCode(wire[fuses.FuseV1Options[name]!]!) === '1';
    expect(on('RunAsNode')).toBe(false);
    expect(on('EnableNodeOptionsEnvironmentVariable')).toBe(false);
    expect(on('EnableNodeCliInspectArguments')).toBe(false);
    expect(on('OnlyLoadAppFromAsar')).toBe(true);
  });

  it('refuses debugging switches', () => {
    const run = spawnSync(executable, ['--remote-debugging-port=0', '--no-sandbox'], {
      timeout: 20_000,
    });
    expect(run.status).toBe(1);
  });

  // On a private X server, where it may use the real driver.
  it.skipIf(process.platform !== 'linux')('starts with its real driver', async () => {
    const xvfb = await startXvfb();
    const data = join(work, 'config', 'gungnir');
    mkdirSync(data, { recursive: true });
    // Tests do not use the internet.
    writeFileSync(join(data, 'settings.json'), JSON.stringify({ offline: true }));
    let app: ChildProcess | undefined;
    try {
      app = spawn(executable, ['--no-sandbox'], {
        env: {
          ...process.env,
          DISPLAY: xvfb.name,
          XDG_CONFIG_HOME: join(work, 'config'),
          XDG_SESSION_TYPE: 'x11',
          WAYLAND_DISPLAY: '',
        },
        stdio: 'ignore',
      });
      // Made only once the driver has loaded.
      await eventually(
        () => existsSync(join(data, 'certificate.json')),
        Boolean,
        'the certificate',
      );
      expect(app.exitCode).toBeNull();
    } finally {
      if (app && app.exitCode === null) {
        const exit = once(app, 'exit');
        app.kill();
        await exit;
      }
      xvfb.stop();
    }
  });
});
