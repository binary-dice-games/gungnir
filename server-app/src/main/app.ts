// MIT License © 2026 Binary Dice Games
/**
 * @file The app: its windows, the local server, and who may do what
 * (spec/01_core_features/DESIGN.md sections 5, 6 and 8).
 */
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import {
  BrowserWindow,
  Menu,
  Tray,
  app,
  clipboard,
  desktopCapturer,
  globalShortcut,
  ipcMain,
  nativeImage,
  net,
  screen,
  session,
  shell,
  systemPreferences,
} from 'electron';
import type { WebContents } from 'electron';
import {
  DEFAULT_SETTINGS,
  cleanInput,
  cleanSettings,
  deviceName,
  phoneLink,
} from '@gungnir/protocol';
import type { Online, Output, Settings } from '@gungnir/protocol';
import type { Area, Size } from '@gungnir/motion';
import type { ControlCommand, ControlState, SessionCommand, SessionReport } from '../shared/bridge';
import { Control } from './control';
import { describeDisplay } from './displays';
import type { DisplayInfo } from './displays';
import { createDriver, createTouchDriver } from './driver';
import type { InputDriver, TouchDriver } from './driver';
import { LocalServer, PORT, addresses, fingerprintOf, loadCertificate } from './local-server';
import type { Certificate } from './local-server';
import { Outline, canHideFromCapture } from './outline';
import { Pairing } from './pairing';
import { readJson, writeJson } from './store';

const SHORTCUT = 'Control+Alt+G';
const ANSWER_MS = 10_000;
/** How long the public page and a tracker may take before the offline way is used. */
const ONLINE_MS = 8000;

export interface AppOptions {
  /** Where the built files are. */
  dir: string;
  /** For tests: moves the cursor instead of the system's driver. */
  driver?: InputDriver;
  /** For tests: takes the touches and the pen. */
  touch?: TouchDriver;
  /** The port to try first; 0 for any. */
  port?: number;
  /** The public page and trackers; null: only the offline way. */
  online: Online | null;
}

export class GungnirApp {
  readonly pairing = new Pairing();
  private readonly dir: string;
  private readonly settingsFile = join(app.getPath('userData'), 'settings.json');
  private settings: Settings = cleanSettings(readJson(this.settingsFile));
  private driver: InputDriver | null = null;
  private blocked: string | null = null;
  private display: DisplayInfo;
  private control: Control | null = null;
  private window: BrowserWindow | null = null;
  private sessionWindow: BrowserWindow | null = null;
  private readonly outline: Outline;
  private tray: Tray | null = null;
  private certificate: Certificate | null = null;
  private server: LocalServer | null = null;
  /** Starts and stops of the server, one after the other. */
  private serverWork: Promise<void> = Promise.resolve();
  private fingerprint = '';
  private way = { offline: true, ready: false, note: null as string | null };
  /** Resolves when the room is announced on a tracker. */
  private announced: () => void = () => {};
  private token = '';
  private links: ControlState['links'] = [];
  private error: string | null = null;
  private readonly offers = new Map<number, (answer: string | null) => void>();
  private offerId = 0;
  private rtts: number[] = [];

  constructor(private readonly options: AppOptions) {
    this.dir = options.dir;
    this.outline = new Outline(this.dir);
    this.display = this.describe(screen.getPrimaryDisplay());
  }

  async start(): Promise<void> {
    try {
      this.driver = this.options.driver ?? createDriver();
    } catch (e) {
      this.blocked = e instanceof Error ? e.message : String(e);
    }
    ipcMain.on('message', (event, message: unknown) => this.received(event.sender, message));
    this.openWindow();
    if (!this.driver) {
      return;
    }
    const { driver } = this;
    this.control = new Control(
      driver,
      this.display,
      this.settings,
      {
        moved: (area, view) => this.moved(area, view),
        send: (m, fast) => this.toPhone(m, fast),
      },
      Date.now,
      () => this.options.touch ?? createTouchDriver(driver),
    );
    this.answerCaptures();
    this.certificate = await loadCertificate(join(app.getPath('userData'), 'certificate.json'));
    this.fingerprint = fingerprintOf(this.certificate);
    this.openSession();
    this.openTray();
    globalShortcut.register(SHORTCUT, () => this.togglePause());
    for (const event of ['display-added', 'display-removed', 'display-metrics-changed'] as const) {
      screen.on(event as 'display-added', () => this.displaysChanged());
    }
    setInterval(() => this.control?.tick(), 50);
    setInterval(() => this.ping(), 250);
    setInterval(() => void this.refresh(), 2000);
  }

  /** Lets go of the mouse; called before the app quits. */
  quit(): void {
    this.control?.end();
  }

  showWindow(): void {
    if (!this.window) {
      this.openWindow();
    }
    this.window?.show();
    this.window?.focus();
  }

  // ── Windows ─────────────────────────────────────────────────────────────────

  private webPreferences(): Electron.WebPreferences {
    return { preload: join(this.dir, 'preload.js'), sandbox: true, backgroundThrottling: false };
  }

  /** Our windows show our pages only. */
  private guard(contents: WebContents): void {
    contents.setWindowOpenHandler(() => ({ action: 'deny' }));
    contents.on('will-navigate', (event) => event.preventDefault());
  }

  private openWindow(): void {
    const window = new BrowserWindow({
      width: 480,
      height: 760,
      minWidth: 340,
      minHeight: 480,
      title: 'gungnir',
      icon: join(this.dir, 'icon.png'),
      webPreferences: this.webPreferences(),
    });
    this.window = window;
    window.removeMenu();
    this.guard(window.webContents);
    // Whoever scans the code can ask for the mouse: do not show it to a whole video call.
    window.setContentProtection(canHideFromCapture());
    window.on('closed', () => {
      this.window = null;
      app.quit();
    });
    void window.loadFile(join(this.dir, 'control.html'));
  }

  private openSession(): void {
    const window = new BrowserWindow({ show: false, webPreferences: this.webPreferences() });
    this.sessionWindow = window;
    this.guard(window.webContents);
    window.webContents.on('render-process-gone', () => {
      // The connection went with it: nothing stays pressed, and the phone finds a new room.
      this.control?.end();
      this.pairing.reset();
      window.destroy();
      this.openSession();
    });
    void window.loadFile(join(this.dir, 'session.html'));
  }

  private openTray(): void {
    try {
      this.tray = new Tray(nativeImage.createFromPath(join(this.dir, 'tray.png')));
    } catch {
      return; // no tray on this desktop: the window stays reachable
    }
    this.tray.setToolTip('gungnir');
    this.tray.on('click', () => this.showWindow());
    this.updateTray();
  }

  private updateTray(): void {
    const phone = this.pairing.allowed;
    this.tray?.setContextMenu(
      Menu.buildFromTemplate([
        { label: phone ? 'Show gungnir' : 'Connect a phone', click: () => this.showWindow() },
        {
          label: this.control?.paused ? 'Resume' : 'Pause',
          enabled: phone !== null,
          click: () => this.togglePause(),
        },
        { label: 'Stop and disconnect', enabled: phone !== null, click: () => this.stopPhone() },
        { type: 'separator' },
        { label: 'Quit', click: () => app.quit() },
      ]),
    );
  }

  // ── Messages of the windows ─────────────────────────────────────────────────

  private received(sender: WebContents, message: unknown): void {
    if (sender === this.sessionWindow?.webContents) {
      this.fromSession(message as SessionReport);
    } else if (sender === this.window?.webContents) {
      this.fromControl(message as ControlCommand);
    }
  }

  private toSession(c: SessionCommand): void {
    if (this.sessionWindow && !this.sessionWindow.isDestroyed()) {
      this.sessionWindow.webContents.send('message', c);
    }
  }

  private toPhone(m: Output, fast: boolean): void {
    const phone = this.pairing.allowed;
    if (phone?.connected) {
      this.toSession({ t: 'send', peer: phone.id, m, fast });
    }
  }

  private fromSession(m: SessionReport): void {
    switch (m.t) {
      case 'ready':
        this.toSession({ t: 'settings', settings: this.settings });
        this.newRoom();
        break;
      case 'announced':
        if (m.token === this.token) {
          this.announced();
        }
        break;
      case 'answer':
        this.offers.get(m.id)?.(m.answer);
        this.offers.delete(m.id);
        break;
      case 'joined':
        this.joined(m.peer, m.name, m.code);
        break;
      case 'left':
        this.left(m.peer);
        break;
      case 'input':
        if (this.pairing.accepts(m.peer)) {
          this.input(m.m);
        }
        break;
      case 'video':
        break;
      case 'error':
        this.error = `Problem with the video or the connection: ${m.message}`;
        this.update();
        break;
    }
  }

  private input(raw: unknown): void {
    const m = cleanInput(raw);
    if (m?.k === 'pong') {
      this.rtts = [...this.rtts.slice(-19), Math.max(0, performance.now() - m.t)];
    } else if (m?.k === 'set') {
      this.change(m.change);
    } else if (m) {
      this.control?.message(m);
    }
  }

  private fromControl(c: ControlCommand): void {
    switch (c.t) {
      case 'ready':
        void this.refresh();
        this.update();
        break;
      case 'answer':
        this.answered(c.allow);
        break;
      case 'stop':
        this.stopPhone();
        break;
      case 'pause':
        this.togglePause();
        break;
      case 'way':
        if (!this.pairing.allowed && !this.pairing.asking) {
          this.change({ offline: c.offline });
          this.newRoom();
        }
        break;
      case 'copy':
        clipboard.writeText(c.url);
        break;
      case 'permission':
        this.askPermission(c.which);
        break;
      case 'settings':
        this.change(c.change);
        break;
      case 'defaults':
        this.change({ ...DEFAULT_SETTINGS, offline: this.settings.offline });
        break;
      case 'display':
        this.useDisplay(c.id);
        break;
    }
  }

  // ── Phones ──────────────────────────────────────────────────────────────────

  /** A new token: the QR code before is worth nothing now, and no phone is known. */
  private newRoom(offline = this.settings.offline, note: string | null = null): void {
    const { online } = this.options;
    const token = (this.token = randomBytes(16).toString('base64url'));
    const useOnline = online !== null && !offline;
    this.pairing.reset();
    this.way = { offline: !useOnline, ready: false, note };
    this.links = [];
    this.update();
    const ready = useOnline ? this.checkOnline(online) : Promise.resolve();
    this.toSession({ t: 'start', token, trackers: useOnline ? online.trackers : [] });
    void Promise.all([ready, this.serve(!useOnline)]).then(
      () => {
        if (token === this.token) {
          this.way.ready = true;
          void this.refresh(true);
        }
      },
      () => {
        if (token !== this.token) {
          return;
        }
        if (useOnline) {
          this.newRoom(
            true,
            'The way over the internet cannot be used now, so this is the other one.',
          );
        } else {
          this.error = 'The local server could not start.';
          this.update();
        }
      },
    );
  }

  /**
   * Resolves when a phone could connect online: the page is there and a tracker knows the room.
   * Rejects when that takes too long.
   */
  private async checkOnline(online: Online): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => reject(new Error('no answer in time')), ONLINE_MS);
    });
    const announced = new Promise<void>((resolve) => (this.announced = resolve));
    const page = net.fetch(online.page, { cache: 'no-store' }).then((response) => {
      if (!response.ok) {
        throw new Error(`the page answered ${response.status}`);
      }
    });
    try {
      await Promise.race([Promise.all([page, announced]), late]);
    } finally {
      clearTimeout(timer);
    }
  }

  /** Starts or stops the local server: it runs only for the offline way. */
  private serve(on: boolean): Promise<void> {
    const work = this.serverWork.then(async () => {
      if (on && !this.server && this.certificate) {
        this.server = await LocalServer.start({
          certificate: this.certificate,
          pageDir: join(this.dir, 'phone'),
          onOffer: (offer) => this.answerOffer(offer),
          port: this.options.port ?? PORT,
        });
      } else if (!on && this.server) {
        const { server } = this;
        this.server = null;
        await server.stop();
      }
    });
    this.serverWork = work.catch(() => {});
    return work;
  }

  private answerOffer(offer: string): Promise<string | null> {
    const id = ++this.offerId;
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.offers.delete(id);
        resolve(null);
      }, ANSWER_MS);
      this.offers.set(id, (answer) => {
        clearTimeout(timer);
        resolve(answer);
      });
      this.toSession({ t: 'offer', id, offer });
    });
  }

  private joined(id: string, userAgentName: string, code: string): void {
    const name = deviceName(userAgentName);
    switch (this.pairing.joined({ id, name }, code)) {
      case 'resume':
        this.connected();
        break;
      case 'ask':
        this.showWindow();
        this.window?.flashFrame(true);
        break;
      case 'refuse':
        this.toSession({ t: 'refuse', peer: id });
        break;
    }
    this.update();
  }

  private answered(allow: boolean): void {
    const phone = this.pairing.answer(allow);
    this.window?.flashFrame(false);
    if (phone && allow) {
      this.connected();
      // Out of the way of what is drawn on. Without a tray it must stay in the task bar.
      if (process.platform === 'linux' || !this.tray) {
        this.window?.minimize();
      } else {
        this.window?.hide();
      }
    } else if (phone) {
      this.toSession({ t: 'refuse', peer: phone.id });
    }
    this.update();
  }

  /** The allowed phone is here: video and input start. */
  private connected(): void {
    const phone = this.pairing.allowed;
    if (phone && this.control) {
      this.error = null;
      this.rtts = [];
      this.toSession({ t: 'allow', peer: phone.id, display: this.display.size });
      this.control.begin();
    }
  }

  private left(id: string): void {
    const was = this.pairing.accepts(id);
    this.pairing.left(id);
    if (was) {
      this.control?.end();
      this.toSession({ t: 'allow', peer: null, display: this.display.size });
    }
    this.update();
  }

  private stopPhone(): void {
    this.control?.end();
    this.control?.setPaused(false);
    this.toSession({ t: 'allow', peer: null, display: this.display.size });
    this.newRoom();
    this.showWindow();
  }

  private togglePause(): void {
    if (this.control && this.pairing.allowed) {
      this.control.setPaused(!this.control.paused);
      this.update();
    }
  }

  private ping(): void {
    this.toPhone({ k: 'ping', t: performance.now(), rtt: this.rtt() ?? 0 }, true);
  }

  private rtt(): number | null {
    const sorted = [...this.rtts].sort((a, b) => a - b);
    const middle = sorted[Math.floor(sorted.length / 2)];
    return middle === undefined ? null : Math.round(middle);
  }

  // ── Area, displays and settings ─────────────────────────────────────────────

  private moved(area: Area, view: Size): void {
    this.toSession({ t: 'area', area, view });
    this.updateOutline(area);
  }

  private updateOutline(area: Area | null = this.control?.area ?? null): void {
    const on =
      this.settings.outline && this.pairing.allowed?.connected === true && !this.control?.paused;
    this.outline.update(on ? area : null, this.display);
  }

  private describe(d: Electron.Display): DisplayInfo {
    return describeDisplay(d, process.platform, (dip) => screen.dipToScreenRect(null, dip));
  }

  private useDisplay(id: number): void {
    const d = screen.getAllDisplays().find((x) => x.id === id) ?? screen.getPrimaryDisplay();
    const next = this.describe(d);
    if (JSON.stringify(next) === JSON.stringify(this.display)) {
      return;
    }
    this.display = next;
    this.control?.setDisplay(next);
    if (this.pairing.allowed?.connected) {
      this.toSession({ t: 'allow', peer: this.pairing.allowed.id, display: next.size });
    }
    this.update();
  }

  private displaysChanged(): void {
    this.useDisplay(this.display.id);
    this.update();
  }

  private change(change: Partial<Settings>): void {
    this.settings = cleanSettings(change, cleanSettings(this.settings));
    writeJson(this.settingsFile, this.settings);
    this.toSession({ t: 'settings', settings: this.settings });
    this.control?.setSettings(this.settings);
    this.update();
  }

  /** Gives the session window the chosen display, and only while a phone is allowed. */
  private answerCaptures(): void {
    const allowed = (): boolean => this.pairing.allowed?.connected === true;
    session.defaultSession.setPermissionRequestHandler((contents, permission, callback) =>
      // 'media' is what capturing a display asks for.
      callback(
        (permission === 'media' || permission === 'display-capture') &&
          contents === this.sessionWindow?.webContents &&
          allowed(),
      ),
    );
    session.defaultSession.setDisplayMediaRequestHandler((request, callback) => {
      const ours = this.sessionWindow?.webContents.mainFrame;
      const { frame } = request;
      if (
        !frame ||
        frame.processId !== ours?.processId ||
        frame.routingId !== ours.routingId ||
        !allowed()
      ) {
        callback({});
        return;
      }
      void desktopCapturer
        .getSources({ types: ['screen'], thumbnailSize: { width: 0, height: 0 } })
        .then((sources) => {
          const index = screen.getAllDisplays().findIndex((d) => d.id === this.display.id);
          const video =
            sources.find((s) => s.display_id === String(this.display.id)) ?? sources[index];
          callback(video ? { video } : {});
        })
        .catch(() => callback({}));
    });
  }

  // ── What the control window shows ───────────────────────────────────────────

  /** Looks at the network again: addresses change when the computer joins another one. */
  private async refresh(force = false): Promise<void> {
    const { online } = this.options;
    const { token } = this;
    if (this.way.ready && (force || !this.pairing.allowed)) {
      const port = this.server?.port;
      let links: ControlState['links'] = [];
      if (!this.way.offline && online) {
        links = [{ address: '', name: '', url: phoneLink(online.page, token) }];
      } else if (port !== undefined) {
        links = (await addresses()).map((a) => ({
          ...a,
          url: phoneLink(`https://${a.address}:${port}/`, token),
        }));
      }
      if (token !== this.token) {
        return;
      }
      this.links = links;
    }
    this.update();
  }

  private missing(): ControlState['missing'] {
    if (process.platform !== 'darwin' || this.options.driver) {
      return [];
    }
    const missing: ControlState['missing'] = [];
    if (!systemPreferences.isTrustedAccessibilityClient(false)) {
      missing.push('accessibility');
    }
    if (systemPreferences.getMediaAccessStatus('screen') !== 'granted') {
      missing.push('screen');
    }
    return missing;
  }

  private askPermission(which: 'accessibility' | 'screen'): void {
    if (process.platform !== 'darwin') {
      return;
    }
    if (which === 'accessibility') {
      systemPreferences.isTrustedAccessibilityClient(true);
      return;
    }
    // Asking for the screens once puts gungnir in the list of System Settings.
    void desktopCapturer.getSources({ types: ['screen'] }).catch(() => []);
    void shell.openExternal(
      'x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture',
    );
  }

  private update(): void {
    const { allowed, asking } = this.pairing;
    const state: ControlState = {
      blocked: this.blocked,
      missing: this.missing(),
      way: { ...this.way, choice: this.options.online !== null },
      links: this.links,
      fingerprint: this.fingerprint,
      asking: asking && { name: asking.name, code: asking.code },
      phone: allowed && { name: allowed.name, connected: allowed.connected },
      paused: this.control?.paused ?? false,
      touchLimits: this.control?.touchLimits ?? null,
      rtt: allowed?.connected ? this.rtt() : null,
      error: this.error,
      settings: this.settings,
      displays: screen.getAllDisplays().map((d) => {
        const { id, label } = this.describe(d);
        return { id, label };
      }),
      displayId: this.display.id,
    };
    this.window?.webContents.send('message', state);
    this.updateOutline();
    this.updateTray();
  }
}
