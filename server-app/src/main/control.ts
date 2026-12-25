// MIT License © 2026 Binary Dice Games
/**
 * @file Applies the allowed phone's messages to the cursor (spec/01_core_features/DESIGN.md
 * sections 4.2, 5 and 8), without Electron.
 */
import { PointerModel } from '@gungnir/motion';
import type { Area, Point, Size } from '@gungnir/motion';
import type { ContactState, PenState } from '@gungnir/motion';
import type { Input, Output, Settings, Totals } from '@gungnir/protocol';
import { fromSystem, toSystem } from './displays';
import type { DisplayInfo } from './displays';
import type { InputDriver } from './driver/driver';
import { MouseTouch } from './driver/touch';
import type { PenAt, TouchDriver } from './driver/touch';

/** A held button is let go when the phone is silent for this long. */
export const SILENCE_MS = 500;
/** How much slower aiming gets with zoom: speed is proportional to zoom to this power. */
const ZOOM_SLOWDOWN = -0.5;
/** The cursor this many units away from where it was put was moved by the real mouse. */
const MOUSE_DISTANCE = 3;

export interface ControlEvents {
  /** The area, the cursor's place in it or the view changed. */
  moved(area: Area, view: Size): void;
  /** To the phone. */
  send(m: Output, fast: boolean): void;
}

export class Control {
  private model: PointerModel;
  /** The view in physical pixels of the phone, which the video need not exceed. */
  private view: Size = { width: 1280, height: 720 };
  private last: Totals | null = null;
  /** Open while a phone is here in touch mode. */
  private touch: TouchDriver | null = null;
  private active = false;
  private lastTouch = 0;
  private touching = false;
  private lastHeard = 0;
  private held: [boolean, boolean] = [false, false];
  /** Where the cursor was put, and where the system said it was right after. */
  private put: Point | null = null;
  private read: Point | null = null;
  private isPaused = false;

  constructor(
    private readonly driver: InputDriver,
    private display: DisplayInfo,
    private settings: Settings,
    private readonly events: ControlEvents,
    private readonly now: () => number = Date.now,
    /** Opens the system's touch and pen input. */
    private readonly openTouch: () => TouchDriver = () => new MouseTouch(driver, null),
  ) {
    this.model = new PointerModel(display.size);
  }

  get paused(): boolean {
    return this.isPaused;
  }

  get area(): Area {
    return { ...this.model.area };
  }

  /** What does not work in touch mode on this computer, while that mode is in use. */
  get touchLimits(): string | null {
    return this.touch?.limits ?? null;
  }

  /** A phone was allowed or came back: it starts from where the cursor is. */
  begin(): void {
    this.release();
    this.last = null;
    this.active = true;
    this.takeCursor(this.driver.get());
    this.enterMode();
    this.events.send({ k: 'allow', zoom: this.model.zoom }, false);
    this.events.send({ k: 'cfg', cfg: this.settings, limits: this.touchLimits }, false);
    this.events.send({ k: 'paused', on: this.isPaused }, false);
    this.changed();
  }

  /** The phone is gone: nothing stays pressed. */
  end(): void {
    this.release();
    this.active = false;
    this.enterMode();
    this.last = null;
  }

  setSettings(settings: Settings): void {
    const mode = settings.inputMode !== this.settings.inputMode;
    if (mode) {
      this.release();
    }
    this.settings = settings;
    if (mode && this.active) {
      if (settings.inputMode === 'mouse') {
        this.takeCursor(this.driver.get());
      }
      this.enterMode();
      this.changed();
    }
    if (this.model.zoom > settings.maxZoom) {
      this.setZoom(settings.maxZoom);
    }
    this.events.send({ k: 'cfg', cfg: settings, limits: this.touchLimits }, false);
  }

  /** Another display, or the same one with another size. */
  setDisplay(display: DisplayInfo): void {
    this.release();
    const { zoom, aspect } = this.model;
    this.display = display;
    this.model = new PointerModel(display.size, aspect);
    this.model.setZoom(zoom);
    this.takeCursor(this.driver.get());
    this.centre();
    this.changed();
  }

  setPaused(on: boolean): void {
    this.isPaused = on;
    this.release();
    this.events.send({ k: 'paused', on }, false);
  }

  /** One message of the allowed phone, already cleaned. */
  message(m: Input): void {
    switch (m.k) {
      case 'start':
        this.lastHeard = this.now();
        this.last = m;
        this.lastTouch = m.s;
        break;
      case 'touch':
        this.contacts(m.s, m);
        break;
      case 'motion':
        this.apply(m);
        break;
      case 'button':
        // The movement up to the press first, so a line starts where the finger was.
        this.apply(m);
        if (!this.isPaused && this.last && this.settings.inputMode === 'mouse') {
          this.button(m.b, m.d);
        }
        break;
      case 'zoom':
        this.setZoom(Math.min(m.z, this.settings.maxZoom));
        break;
      case 'view':
        this.view = { width: m.w * m.ratio, height: m.h * m.ratio };
        this.model.setAspect(m.w / m.h);
        this.centre();
        this.changed();
        break;
      default:
        break;
    }
  }

  /** To be called every 50 ms or so. */
  tick(): void {
    if (this.touch) {
      if (this.touching && this.now() - this.lastHeard > SILENCE_MS) {
        this.release();
      }
      this.touch.refresh();
      return;
    }
    if (this.held.includes(true)) {
      if (this.now() - this.lastHeard > SILENCE_MS) {
        this.release();
      }
      return;
    }
    if (this.last) {
      const at = this.driver.get();
      if (this.mouseMoved(at)) {
        this.takeCursor(at);
        this.changed();
      }
    }
  }

  release(): void {
    if (this.touching) {
      this.touching = false;
      this.touch?.update([], null);
    }
    this.button(0, false);
    this.button(1, false);
  }

  /** Opens or closes the touch input as the mode asks. */
  private enterMode(): void {
    const on = this.active && this.settings.inputMode === 'touch';
    if (on && !this.touch) {
      this.touch = this.openTouch();
    } else if (!on && this.touch) {
      this.touch.close();
      this.touch = null;
    }
    this.centre();
  }

  /** In touch mode the model's cursor is the centre of the area; the system's stays where it is. */
  private centre(): void {
    if (this.touch) {
      this.model.centre();
    }
  }

  private setZoom(zoom: number): void {
    this.model.setZoom(zoom);
    this.centre();
    this.changed();
  }

  /** Everything that touches the phone's view; older states that arrive late are dropped. */
  private contacts(s: number, m: ContactState): void {
    const { touch } = this;
    if (!touch || !this.last || s <= this.lastTouch) {
      return;
    }
    this.lastHeard = this.now();
    this.lastTouch = s;
    if (this.isPaused) {
      return;
    }
    const { area } = this.model;
    const at = (p: Point): Point =>
      toSystem(this.display, {
        x: Math.min(area.x + p.x * area.width, this.display.size.width - 1),
        y: Math.min(area.y + p.y * area.height, this.display.size.height - 1),
      });
    const fingers = m.f.map((f) => ({ ...at(f), id: f.i, pressure: f.p }));
    const pen = (p: PenState): PenAt => ({
      ...at(p),
      pressure: p.p,
      tiltX: p.tx,
      tiltY: p.ty,
      contact: p.d,
      barrel: p.b,
      eraser: p.e,
    });
    for (const p of m.n) {
      touch.update(fingers, pen(p));
    }
    if (m.n.length === 0) {
      touch.update(fingers, null);
    }
    this.touching = fingers.length > 0 || m.n.length > 0;
  }

  private button(index: 0 | 1, down: boolean): void {
    if (this.held[index] !== down) {
      this.held[index] = down;
      this.driver.button(index, down);
    }
  }

  /** Moves by what is new since the last totals; older messages that arrive late are dropped. */
  private apply(m: Totals): void {
    const { last, model, settings } = this;
    if (!last || m.s <= last.s) {
      return;
    }
    this.lastHeard = this.now();
    this.last = m;
    if (this.isPaused) {
      return;
    }
    const before = { ...model.cursor };
    const touch = this.touch !== null;
    const [ax, ay] = [m.ax - last.ax, m.ay - last.ay];
    if (ax !== 0 || ay !== 0) {
      const speed = (this.display.size.width / settings.aimDegrees) * model.zoom ** ZOOM_SLOWDOWN;
      if (touch || m.mv) {
        model.pan(ax * speed, ay * speed);
      } else {
        model.aim(ax * speed, ay * speed);
      }
    }
    const [tx, ty] = [m.tx - last.tx, m.ty - last.ty];
    if (tx !== 0 || ty !== 0) {
      if (touch) {
        // The picture goes with the finger.
        model.pan(-tx * model.area.width, -ty * model.area.height);
      } else {
        model.fine(tx, ty);
      }
    }
    if (!touch && m.px !== undefined && m.py !== undefined) {
      model.touch({ x: m.px, y: m.py });
    }
    if (model.cursor.x !== before.x || model.cursor.y !== before.y) {
      if (!touch) {
        this.moveCursor();
      }
      this.changed();
    }
  }

  private moveCursor(): void {
    const now = this.driver.get();
    if (!this.held.includes(true) && this.mouseMoved(now)) {
      this.takeCursor(now);
      return;
    }
    this.put = toSystem(this.display, this.model.cursor);
    this.driver.move(this.put);
    this.read = this.driver.get();
  }

  /** Whether the cursor, now at `now`, was moved by the real mouse. */
  private mouseMoved(now: Point): boolean {
    // The position read right after a move can be an old one, so either place counts as ours.
    return [this.put, this.read].every(
      (p) => !p || Math.hypot(now.x - p.x, now.y - p.y) > MOUSE_DISTANCE,
    );
  }

  /** The real mouse was moved: go on from there. */
  private takeCursor(at: Point): void {
    this.model.setCursor(fromSystem(this.display, at));
    this.put = null;
    this.read = at;
  }

  private changed(): void {
    this.events.moved(this.area, this.view);
    this.events.send({ k: 'state', ...this.model.place() }, true);
  }
}
