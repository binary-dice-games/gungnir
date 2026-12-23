// MIT License © 2026 Binary Dice Games
/**
 * @file The messages between phone and server (spec/01_core_features/DESIGN.md section 6.4). What
 * the phone sends is never trusted: the server takes only what `cleanInput` returns.
 */
import { PHONE_SETTINGS, cleanSettings } from './settings';
import type { Settings } from './settings';

/** The one channel of the session both sides use. */
export const CHANNEL = 'gungnir';

/** Travel since the page was loaded: a lost message is made up for by the next one. */
export interface Totals {
  /** Grows with every message. */
  s: number;
  /** Aim, in degrees to the right and down. */
  ax: number;
  ay: number;
  /** Thumb, in widths and heights of the view. */
  tx: number;
  ty: number;
  /** With direct touch: where the thumb is, 0 to 1 of the view. */
  px?: number;
  py?: number;
}

export type Input =
  | ({ k: 'start' } & Totals)
  | ({ k: 'motion' } & Totals)
  | ({ k: 'button'; b: 0 | 1; d: boolean } & Totals)
  | { k: 'zoom'; z: number }
  | { k: 'view'; w: number; h: number; ratio: number }
  | { k: 'set'; change: Partial<Settings> }
  | { k: 'pong'; t: number };

export type Output =
  | { k: 'allow'; zoom: number }
  | { k: 'cfg'; cfg: Settings }
  | { k: 'paused'; on: boolean }
  /** The cursor's place in the area, 0 to 1. */
  | { k: 'state'; x: number; y: number }
  | { k: 'ping'; t: number; rtt: number };

const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const within = (v: unknown, lo: number, hi: number): v is number =>
  isNumber(v) && v >= lo && v <= hi;

function totals(m: Record<string, unknown>): Totals | null {
  const { s, ax, ay, tx, ty, px, py } = m;
  if (
    !within(s, 0, Number.MAX_SAFE_INTEGER) ||
    ![ax, ay, tx, ty].every((v) => within(v, -1e9, 1e9))
  ) {
    return null;
  }
  const out = { s, ax, ay, tx, ty } as Totals;
  return within(px, 0, 1) && within(py, 0, 1) ? { ...out, px, py } : out;
}

/** A message of the phone with only its known fields, or null when it is not a valid one. */
export function cleanInput(raw: unknown): Input | null {
  if (typeof raw !== 'object' || raw === null) {
    return null;
  }
  const m = raw as Record<string, unknown>;
  switch (m.k) {
    case 'start':
    case 'motion': {
      const t = totals(m);
      return t && { k: m.k, ...t };
    }
    case 'button': {
      const t = totals(m);
      return t && (m.b === 0 || m.b === 1) && typeof m.d === 'boolean'
        ? { k: 'button', b: m.b, d: m.d, ...t }
        : null;
    }
    case 'zoom':
      return within(m.z, 1, 64) ? { k: 'zoom', z: m.z } : null;
    case 'view':
      return within(m.w, 50, 10_000) &&
        within(m.h, 50, 10_000) &&
        within(m.w / m.h, 0.2, 5) &&
        within(m.ratio, 0.5, 8)
        ? { k: 'view', w: m.w, h: m.h, ratio: m.ratio }
        : null;
    case 'set': {
      // An invalid value is replaced by the default, so only a valid one stays the same.
      const all = cleanSettings(m.change);
      const given = (typeof m.change === 'object' && m.change) || {};
      const change = Object.fromEntries(
        PHONE_SETTINGS.filter(
          (key) => Object.hasOwn(given, key) && all[key] === (given as Partial<Settings>)[key],
        ).map((key) => [key, all[key]]),
      );
      return Object.keys(change).length > 0 ? { k: 'set', change } : null;
    }
    case 'pong':
      return isNumber(m.t) ? { k: 'pong', t: m.t } : null;
    default:
      return null;
  }
}
