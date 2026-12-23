// MIT License © 2026 Binary Dice Games
import { release } from 'node:os';
import { join } from 'node:path';
import { BrowserWindow } from 'electron';
import type { Area } from '@gungnir/motion';
import type { OutlineState } from '../shared/bridge';
import { outlineOf, sidesOf } from './displays';
import type { DisplayInfo } from './displays';

/** Whether windows can be left out of captures: macOS, and Windows 10 version 2004 or newer. */
export function canHideFromCapture(platform = process.platform, version = release()): boolean {
  return platform === 'darwin' || (platform === 'win32' && Number(version.split('.')[2]) >= 19041);
}

/** The area's border on the display (spec/01_core_features/DESIGN.md section 4.3). */
export class Outline {
  private window: BrowserWindow | null = null;
  private display: DisplayInfo | null = null;
  private loaded = false;
  private shown: Area | null = null;
  private readonly hidden = canHideFromCapture();

  constructor(private readonly dir: string) {}

  /** Shows the border around `area` of `display`, or nothing. */
  update(area: Area | null, display: DisplayInfo): void {
    if (!area) {
      this.close();
      return;
    }
    if (!this.window || this.display?.id !== display.id) {
      this.close();
      this.open(display);
    } else if (this.display !== display) {
      this.window.setBounds(display.bounds);
    }
    this.display = display;
    this.shown = area;
    this.draw();
  }

  close(): void {
    this.window?.destroy();
    this.window = null;
    this.loaded = false;
  }

  private draw(): void {
    const { window, shown, display } = this;
    if (!window || !shown || !display || !this.loaded) {
      return;
    }
    const outline = outlineOf(shown, display, this.hidden);
    window.webContents.send('message', outline satisfies OutlineState);
    if (process.platform === 'linux') {
      // Without a compositor a transparent window is black: only the border is part of the window.
      window.setShape(sidesOf(outline));
    }
  }

  private open(display: DisplayInfo): void {
    const window = new BrowserWindow({
      ...display.bounds,
      show: false,
      transparent: true,
      backgroundColor: '#00000000',
      frame: false,
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      focusable: false,
      skipTaskbar: true,
      hasShadow: false,
      alwaysOnTop: true,
      enableLargerThanScreen: true,
      webPreferences: {
        preload: join(this.dir, 'preload.js'),
        sandbox: true,
        backgroundThrottling: false,
      },
    });
    this.window = window;
    window.setIgnoreMouseEvents(true);
    window.setAlwaysOnTop(true, 'screen-saver');
    window.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    window.setContentProtection(this.hidden);
    window.webContents.once('did-finish-load', () => {
      if (this.window === window) {
        this.loaded = true;
        this.draw();
        window.showInactive();
      }
    });
    void window.loadFile(join(this.dir, 'outline.html'));
  }
}
