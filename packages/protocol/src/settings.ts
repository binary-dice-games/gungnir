// MIT License © 2026 Binary Dice Games
/**
 * @file The settings: kept by the server, shown on both sides (spec/01_core_features/DESIGN.md
 * sections 4 and 8). The defaults are the values found right in the prototype.
 */

export interface Settings {
  /** The phone moves the mouse, or its fingers and pen are those of the computer. */
  inputMode: 'mouse' | 'touch';
  /** Rotation also moves the cursor while the thumb is on the view or a button is held. */
  aimWhileTouching: boolean;
  touchStyle: 'touchpad' | 'direct';
  /** Zoom at the right edge, for left-handed people. */
  mirror: boolean;
  /** The phone draws its own marker at the cursor. */
  marker: boolean;
  /** Degrees of rotation that cross the whole display at zoom 1. */
  aimDegrees: number;
  /** Cutoff in Hz of the aim filter for slow movement: lower is smoother. */
  aimCutoff: number;
  /** Rotation slower than this many degrees per second is reduced. */
  deadZone: number;
  maxZoom: number;
  /** Shows the area's border on the computer. */
  outline: boolean;
  fps: number;
  /** Largest width of the video in pixels. */
  videoWidth: number;
  /** Connect over the local network only, also when there is internet. */
  offline: boolean;
}

type Rule =
  | { value: boolean }
  | { value: string; of: string[] }
  | { value: number; min: number; max: number };

const RULES: Record<keyof Settings, Rule> = {
  inputMode: { value: 'mouse', of: ['mouse', 'touch'] },
  aimWhileTouching: { value: false },
  touchStyle: { value: 'touchpad', of: ['touchpad', 'direct'] },
  mirror: { value: false },
  marker: { value: true },
  aimDegrees: { value: 40, min: 10, max: 90 },
  aimCutoff: { value: 1.5, min: 0.2, max: 10 },
  deadZone: { value: 1.5, min: 0, max: 8 },
  maxZoom: { value: 8, min: 2, max: 16 },
  outline: { value: true },
  fps: { value: 60, min: 10, max: 60 },
  videoWidth: { value: 1280, min: 640, max: 2560 },
  offline: { value: false },
};

/** The settings the phone may change. */
export const PHONE_SETTINGS = [
  'inputMode',
  'aimWhileTouching',
  'touchStyle',
  'mirror',
  'marker',
] as const;

export const DEFAULT_SETTINGS: Settings = cleanSettings({});

/** Whether `value` is allowed for the setting `key`. */
function valid(rule: Rule, value: unknown): boolean {
  if ('min' in rule) {
    return typeof value === 'number' && value >= rule.min && value <= rule.max;
  }
  return 'of' in rule ? rule.of.includes(value as string) : typeof value === 'boolean';
}

/** Settings from anything: each missing or invalid value is replaced by that of `base`. */
export function cleanSettings(raw: unknown, base?: Settings): Settings {
  const from = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const out = Object.entries(RULES).map(([key, rule]) => {
    const value = Object.hasOwn(from, key) ? from[key] : undefined;
    return [key, valid(rule, value) ? value : (base?.[key as keyof Settings] ?? rule.value)];
  });
  return Object.fromEntries(out) as Settings;
}
