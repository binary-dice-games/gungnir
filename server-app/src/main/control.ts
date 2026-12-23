// MIT License © 2026 Binary Dice Games
/**
 * @file Applies the allowed phone's messages to the cursor (spec/01_core_features/DESIGN.md
 * sections 4.2, 5 and 8), without Electron.
 */
import { PointerModel } from '@gungnir/motion';
import type { Area, Point, Size } from '@gungnir/motion';
import type { Input, Output, Settings, Totals } from '@gungnir/protocol';
import { fromSystem, toSystem } from './displays';
import type { DisplayInfo } from './displays';
import type { InputDriver } from './driver/driver';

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
  ) {
    this.model = new PointerModel(display.size);
  }

  get paused(): boolean {
    return this.isPaused;
  }

  get area(): Area {
    return { ...this.model.area };
  }

  /** A phone was allowed or came back: it starts from where the cursor is. */
  begin(): void {
    this.release();
    this.last = null;
    this.takeCursor(this.driver.get());
    this.events.send({ k: 'allow', zoom: this.model.zoom }, false);
    this.events.send({ k: 'cfg', cfg: this.settings }, false);
    this.events.send({ k: 'paused', on: this.isPaused }, false);
    this.changed();
  }

  /** The phone is gone: nothing stays pressed. */
  end(): void {
    this.release();
    this.last = null;
  }

  setSettings(settings: Settings): void {
    this.settings = settings;
    if (this.model.zoom > settings.maxZoom) {
      this.model.setZoom(settings.maxZoom);
      this.changed();
    }
    this.events.send({ k: 'cfg', cfg: settings }, false);
  }

  /** Another display, or the same one with another size. */
  setDisplay(display: DisplayInfo): void {
    this.release();
    const { zoom, aspect } = this.model;
    this.display = display;
    this.model = new PointerModel(display.size, aspect);
    this.model.setZoom(zoom);
    this.takeCursor(this.driver.get());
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
        break;
      case 'motion':
        this.apply(m);
        break;
      case 'button':
        // The movement up to the press first, so a line starts where the thumb was.
        this.apply(m);
        if (!this.isPaused && this.last) {
          this.button(m.b, m.d);
        }
        break;
      case 'zoom':
        this.model.setZoom(Math.min(m.z, this.settings.maxZoom));
        this.changed();
        break;
      case 'view':
        this.view = { width: m.w * m.ratio, height: m.h * m.ratio };
        this.model.setAspect(m.w / m.h);
        this.changed();
        break;
      default:
        break;
    }
  }

  /** To be called every 100 ms or so. */
  tick(): void {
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
    this.button(0, false);
    this.button(1, false);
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
    const [ax, ay] = [m.ax - last.ax, m.ay - last.ay];
    if (ax !== 0 || ay !== 0) {
      const speed = (this.display.size.width / settings.aimDegrees) * model.zoom ** ZOOM_SLOWDOWN;
      model.aim(ax * speed, ay * speed);
    }
    const [tx, ty] = [m.tx - last.tx, m.ty - last.ty];
    if (tx !== 0 || ty !== 0) {
      model.fine(tx, ty);
    }
    if (m.px !== undefined && m.py !== undefined) {
      model.touch({ x: m.px, y: m.py });
    }
    if (model.cursor.x !== before.x || model.cursor.y !== before.y) {
      this.moveCursor();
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
