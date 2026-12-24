// MIT License © 2026 Binary Dice Games
/** @file What the main process and its windows tell each other. */
import type { Output, Settings } from '@gungnir/protocol';
import type { Area, Size } from '@gungnir/motion';

/** To the session window. */
export type SessionCommand =
  /**
   * A new room; the one before, if any, ends. The phone comes through `trackers`, or, without
   * any, through the local server.
   */
  | { t: 'start'; token: string; trackers: string[] }
  /** A sealed offer from the local server, to be answered with the same `id`. */
  | { t: 'offer'; id: number; offer: string }
  /** The only phone that gets video, or null. The display is captured only while there is one. */
  | { t: 'allow'; peer: string | null; display: Size }
  | { t: 'refuse'; peer: string }
  | { t: 'send'; peer: string; m: Output; fast: boolean }
  | { t: 'area'; area: Area; view: Size }
  | { t: 'settings'; settings: Settings };

/** From the session window. */
export type SessionReport =
  | { t: 'ready' }
  /** The room of `token` is announced on a tracker. */
  | { t: 'announced'; token: string }
  | { t: 'answer'; id: number; answer: string | null }
  | { t: 'joined'; peer: string; name: string; code: string }
  | { t: 'left'; peer: string }
  /** Not checked: whatever the phone sent. */
  | { t: 'input'; peer: string; m: unknown }
  | { t: 'video'; frames: number; size: string }
  | { t: 'error'; message: string };

/** What the control window shows. */
export interface ControlState {
  /** Set when gungnir cannot work here; nothing else is shown then. */
  blocked: string | null;
  /** The permissions macOS still needs. */
  missing: ('accessibility' | 'screen')[];
  /** How a phone connects now, and whether that can be changed. */
  way: { offline: boolean; choice: boolean; ready: boolean; note: string | null };
  links: { address: string; name: string; url: string }[];
  fingerprint: string;
  asking: { name: string; code: string } | null;
  phone: { name: string; connected: boolean } | null;
  paused: boolean;
  /** What does not work in touch mode here. */
  touchLimits: string | null;
  rtt: number | null;
  error: string | null;
  settings: Settings;
  displays: { id: number; label: string }[];
  displayId: number;
}

/** From the control window. */
export type ControlCommand =
  | { t: 'ready' }
  | { t: 'answer'; allow: boolean }
  | { t: 'stop' }
  | { t: 'pause' }
  /** Connect with or without internet from now on. */
  | { t: 'way'; offline: boolean }
  | { t: 'copy'; url: string }
  | { t: 'permission'; which: 'accessibility' | 'screen' }
  | { t: 'settings'; change: Partial<Settings> }
  | { t: 'defaults' }
  | { t: 'display'; id: number };

/** The area's border in CSS pixels of the display, or null for none. */
export type OutlineState = Area | null;

/** What each preload exposes as `window.gungnir`. */
export interface Bridge<Out, In> {
  send(message: Out): void;
  on(listener: (message: In) => void): void;
}
