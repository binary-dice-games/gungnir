// MIT License © 2026 Binary Dice Games
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { _electron } from 'playwright-core';
import type { ElectronApplication, Page } from 'playwright-core';
import type { FingerAt, PenAt } from '../../server-app/src/main/driver/touch';
import type { Area, Point } from '@gungnir/motion';
import type { Online } from '@gungnir/protocol';
import { buildServerApp } from '../../server-app/scripts/build.mjs';
import { startXvfb } from './xvfb';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

/**
 * Whether the app may run here. It captures the screen, so on a person's computer it runs only on
 * a private X server; elsewhere only on CI machines. macOS gives CI no screen permission.
 */
export const canRunApp =
  process.platform === 'linux' || (process.platform === 'win32' && Boolean(process.env.CI));

/** What `main.ts` leaves for tests. */
interface Hook {
  __gungnir: {
    driver: { at: Point; held: [boolean, boolean]; log: string[] };
    touch: { log: { fingers: FingerAt[]; pen: PenAt | null }[] };
    app: { control: { area: Area }; links: { url: string }[] };
  };
}

/** The real app with a driver that moves nothing. */
export class TestApp {
  private constructor(
    readonly electron: ElectronApplication,
    private readonly cleanups: (() => void)[],
  ) {}

  /** `online`: the page and trackers for the online way; without it there is only the offline one. */
  static async launch(online?: Online): Promise<TestApp> {
    // Inside server-app, so that the app finds its native module.
    const release = join(root, 'server-app', 'release');
    mkdirSync(release, { recursive: true });
    const dir = mkdtempSync(join(release, 'test-'));
    const data = mkdtempSync(join(tmpdir(), 'gungnir-data-'));
    const remove = (path: string) => (): void =>
      rmSync(path, { recursive: true, force: true, maxRetries: 5 });
    const cleanups = [remove(dir), remove(data)];
    try {
      await buildServerApp(dir);
      const env = Object.fromEntries(
        Object.entries(process.env).filter(([k, v]) => v !== undefined && k !== 'NODE_OPTIONS'),
      ) as Record<string, string>;
      if (process.platform === 'linux') {
        const xvfb = await startXvfb();
        cleanups.unshift(xvfb.stop);
        env.DISPLAY = xvfb.name;
        delete env.WAYLAND_DISPLAY;
      }
      const electron = await _electron.launch({
        executablePath: createRequire(import.meta.url)('electron') as string,
        // Chromium's sandbox needs privileges that containers lack.
        args: [...(process.platform === 'linux' ? ['--no-sandbox'] : []), join(dir, 'main.js')],
        env: {
          ...env,
          GUNGNIR_TEST_DATA: data,
          GUNGNIR_TEST_ONLINE: JSON.stringify(online ?? null),
        },
        timeout: 60_000,
      });
      return new TestApp(electron, cleanups);
    } catch (e) {
      cleanups.forEach((f) => f());
      throw e;
    }
  }

  /** The page of one of the app's windows, waiting for it. */
  async page(name: 'control' | 'session' | 'outline'): Promise<Page> {
    const find = (): Page | undefined =>
      this.electron.windows().find((w) => w.url().endsWith(`/${name}.html`));
    const end = Date.now() + 20_000;
    while (!find()) {
      if (Date.now() > end) {
        throw new Error(`no ${name} window`);
      }
      await new Promise((r) => setTimeout(r, 20));
    }
    return find()!;
  }

  /** Whether the outline window exists. */
  hasOutline(): boolean {
    return this.electron.windows().some((w) => w.url().endsWith('/outline.html'));
  }

  driver(): Promise<{ at: Point; held: [boolean, boolean]; log: string[] }> {
    return this.electron.evaluate(() => {
      const { at, held, log } = (globalThis as unknown as Hook).__gungnir.driver;
      return { at, held, log };
    });
  }

  /** Every state of fingers and pen that the computer got. */
  touch(): Promise<Hook['__gungnir']['touch']['log']> {
    return this.electron.evaluate(() => (globalThis as unknown as Hook).__gungnir.touch.log);
  }

  /** Puts the cursor somewhere, as the real mouse would. */
  async moveMouse(at: Point): Promise<void> {
    await this.electron.evaluate((_e, p) => {
      (globalThis as unknown as Hook).__gungnir.driver.at = p;
    }, at);
  }

  area(): Promise<Area> {
    return this.electron.evaluate(() => (globalThis as unknown as Hook).__gungnir.app.control.area);
  }

  /** The link in the QR code, over loopback: a container may not reach its own address. */
  async link(): Promise<string> {
    const control = await this.page('control');
    await control.locator('#code').waitFor();
    // Not through the clipboard: tests that run at the same time share it.
    const url = await this.electron.evaluate(
      () => (globalThis as unknown as Hook).__gungnir.app.links[0]!.url,
    );
    return url.replace(/\/\/[\d.]+:/, '//127.0.0.1:');
  }

  async close(): Promise<void> {
    await this.electron.close().catch(() => {});
    this.cleanups.forEach((f) => f());
  }
}

/** Waits until `read` gives a value that satisfies `ok`, and returns it. */
export async function eventually<T>(
  read: () => Promise<T> | T,
  ok: (value: T) => unknown,
  what: string,
  timeoutMs = 15_000,
): Promise<T> {
  const end = Date.now() + timeoutMs;
  for (;;) {
    const value = await read();
    if (ok(value)) {
      return value;
    }
    if (Date.now() > end) {
      throw new Error(`timed out waiting for ${what}; last value: ${JSON.stringify(value)}`);
    }
    await new Promise((r) => setTimeout(r, 20));
  }
}
