// MIT License © 2026 Binary Dice Games
/**
 * @file The phone page (spec/01_core_features/DESIGN.md section 4): sensors and touches to the
 * computer, video of the area back.
 */
import { AimFilter, Contacts, Gestures, HOLD, toScreenAxes } from '@gungnir/motion';
import type { PointerSample, Size } from '@gungnir/motion';
import { DEFAULT_SETTINGS, PHONE_SETTINGS, tokenOf } from '@gungnir/protocol';
import type { Output, Settings, Totals } from '@gungnir/protocol';
import { Connection } from './connection';
import type { Status } from './connection';
import { followTouch, followTouches } from './touch';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;

/** The computer lets go of the buttons when it hears nothing: this often it hears something. */
const HEARTBEAT_MS = 100;

const FAILURES: Record<Extract<Status, { s: 'failed' }>['reason'], string> = {
  'unknown-room': 'This code is no longer valid. Scan the code gungnir shows now on the computer.',
  unreachable:
    'The computer does not answer. Is gungnir running, and is the phone on the same network?',
  'no-tracker':
    'The services that introduce the phone to the computer cannot be reached. Click Connect ' +
    'without internet on the computer and scan the new code.',
  'no-path':
    'This network does not let the phone and the computer talk to each other. Guest networks ' +
    'often do that: use another one, or the hotspot of the phone. If the browser asked for access ' +
    'to devices on your network, allow it.',
  protocol:
    'The phone page and gungnir on the computer have different versions. Reload this page; if ' +
    'that does not help, update gungnir.',
  refused: 'The computer did not allow this phone.',
  'no-webrtc': 'This browser cannot connect to the computer. Use Chrome or Safari.',
};

let settings: Settings = DEFAULT_SETTINGS;
let status: Status = { s: 'connecting' };
let started = false;
let paused = false;
/** What does not work in touch mode on this computer; shown for a while. */
let limits: string | null = null;
let limitsShown = false;
let limitsTimer: ReturnType<typeof setTimeout> | undefined;
let motionAccess = 'not asked';
let motionSamples = 0;
let rtt = 0;

// ── Input ─────────────────────────────────────────────────────────────────────

const aim = new AimFilter();
let sequence = 0;
let lastSent = 0;
/** The next movement follows a press, which it must not overtake on the fast channel. */
let afterButton = false;

const totals = (): Totals => ({
  s: ++sequence,
  ax: aim.total.x,
  ay: aim.total.y,
  tx: gestures.travel.x,
  ty: gestures.travel.y,
  ...(gestures.touchAt ? { px: gestures.touchAt.x, py: gestures.touchAt.y } : {}),
  ...(gestures.moving ? { mv: true } : {}),
});

const sendMotion = (): void => {
  lastSent = performance.now();
  connection?.send({ k: 'motion', ...totals() }, !afterButton);
  afterButton = false;
};

const gestures: Gestures = new Gestures(
  aim,
  {
    motion: sendMotion,
    button(index, down) {
      $('marker').classList.toggle('held', gestures.held.includes(true));
      connection?.send({ k: 'button', b: index, d: down, ...totals() });
      afterButton = true;
    },
    zoom(level) {
      showZoom();
      connection?.send({ k: 'zoom', z: level });
    },
  },
  settings,
);

// In touch mode, fingers and pen on the view are those of the computer.
const contacts = new Contacts();
let flush: ReturnType<typeof setTimeout> | null = null;
const touchMode = (): boolean => settings.inputMode === 'touch';

/** Sends what touches the view. Presses and lifts must arrive; movement must be quick. */
function sendContacts(sure: boolean): void {
  if (flush !== null) {
    clearTimeout(flush);
    flush = null;
  }
  lastSent = performance.now();
  connection?.send({ k: 'touch', s: ++sequence, ...contacts.take() }, !sure);
}

const now = (): number => performance.now() / 1000;
const portrait = matchMedia('(orientation: portrait)');
/** Whether the board is in use: on screen, the right way up, nothing over it. */
const inUse = (): boolean =>
  started &&
  !document.hidden &&
  !portrait.matches &&
  $('settings').hidden &&
  status.s === 'allowed';

const viewSize = (): Size => {
  const { width, height } = $('view').getBoundingClientRect();
  return { width, height };
};
const inView = (t: Touch): { x: number; y: number } => {
  const r = $('view').getBoundingClientRect();
  return { x: t.clientX - r.left, y: t.clientY - r.top };
};
followTouches($('view'), {
  start(t, time) {
    gestures.fingerDown(t.identifier, inView(t), viewSize(), time);
    // A little later than needed, because timers may be early.
    setTimeout(() => gestures.rest(now()), HOLD * 1000 + 5);
  },
  move: (t, time) => gestures.fingerMove(t.identifier, inView(t), viewSize(), time),
  end: (t, time, cancelled) => gestures.fingerUp(t.identifier, time, cancelled),
});
followTouch($('move'), {
  start() {
    if (touchMode()) {
      contacts.clear();
      sendContacts(true);
    }
    gestures.move(true);
    $('move').classList.add('held');
  },
  end() {
    gestures.move(false);
    $('move').classList.remove('held');
  },
});
followTouch($('mode'), {
  start: () =>
    connection?.send({ k: 'set', change: { inputMode: touchMode() ? 'mouse' : 'touch' } }),
  end: () => {},
});
const sampleOf = (e: PointerEvent): PointerSample => {
  const r = $('view').getBoundingClientRect();
  return {
    id: e.pointerId,
    pen: e.pointerType === 'pen',
    x: (e.clientX - r.left) / r.width,
    y: (e.clientY - r.top) / r.height,
    pressure: e.pressure,
    tiltX: e.tiltX,
    tiltY: e.tiltY,
    buttons: e.buttons,
  };
};
/** Pointers on the view that count: in touch mode, while the area is not being moved. */
function onPointer(types: string[], handle: (e: PointerEvent) => void): void {
  for (const type of types) {
    $('view').addEventListener(type, (event) => {
      const e = event as PointerEvent;
      const onButton = e.target instanceof Element && e.target.closest('button') !== null;
      if (touchMode() && inUse() && !gestures.moving && !onButton && e.pointerType !== 'mouse') {
        handle(e);
      }
    });
  }
}
onPointer(['pointerdown'], (e) => {
  contacts.down(sampleOf(e));
  sendContacts(true);
});
// Raw updates do not wait for the next picture of the screen.
onPointer(['onpointerrawupdate' in window ? 'pointerrawupdate' : 'pointermove'], (e) => {
  const path = e.getCoalescedEvents?.() ?? [];
  (path.length > 0 ? path : [e]).forEach((x) => contacts.move(sampleOf(x)));
  // The other fingers' events follow at once: one message for all.
  flush ??= setTimeout(() => sendContacts(false), 0);
});
onPointer(['pointerup'], (e) => {
  contacts.up(sampleOf(e));
  sendContacts(true);
});
onPointer(['pointercancel', 'pointerleave'], (e) => {
  contacts.leave(sampleOf(e));
  sendContacts(true);
});
// A pen's side button asks for a menu.
document.addEventListener('contextmenu', (e) => e.preventDefault());
followTouch($('zoom'), {
  start: (t, time) => gestures.zoomDown(t.clientY, time),
  move: (t) => gestures.zoomMove(t.clientY, $('zoom').clientHeight),
  end: (_t, time) => gestures.zoomUp(time),
});

// Safari gives gravity with the opposite sign.
const GRAVITY_SIGN = /iPhone|iPad|Macintosh/.test(navigator.userAgent) ? -1 : 1;
let motionTime: number | null = null;

function onMotion(e: DeviceMotionEvent): void {
  const { rotationRate: r, accelerationIncludingGravity: g } = e;
  if (r?.alpha == null || r.beta == null || r.gamma == null) {
    return;
  }
  motionSamples++;
  const t = e.timeStamp / 1000;
  const dt = motionTime === null ? 0 : t - motionTime;
  motionTime = t;
  if (dt <= 0 || dt > 0.2) {
    return; // the first sample, or the first after a pause
  }
  const angle = screen.orientation?.angle ?? 0;
  const before = aim.total;
  aim.sample(
    {
      rate: toScreenAxes({ x: r.alpha, y: r.beta, z: r.gamma }, angle),
      gravity: toScreenAxes(
        {
          x: GRAVITY_SIGN * (g?.x ?? 0),
          y: GRAVITY_SIGN * (g?.y ?? 0),
          z: GRAVITY_SIGN * (g?.z ?? 0),
        },
        angle,
      ),
      t,
      dt,
      active: inUse() && gestures.aiming(t),
    },
    settings,
  );
  if (aim.total.x !== before.x || aim.total.y !== before.y) {
    sendMotion();
  }
}

setInterval(() => {
  // A hidden page is silent on purpose: the computer then lets go of the buttons.
  if (!document.hidden && performance.now() - lastSent >= HEARTBEAT_MS) {
    if (touchMode()) {
      sendContacts(!contacts.active);
    } else {
      sendMotion();
    }
  }
}, HEARTBEAT_MS);

/** Lets go of everything when the board goes out of use. */
function released(): void {
  if (!inUse()) {
    gestures.release();
    contacts.clear();
    if (touchMode()) {
      sendContacts(true);
    }
  }
  show();
}
document.addEventListener('visibilitychange', released);
portrait.addEventListener('change', released);

// ── Connection ────────────────────────────────────────────────────────────────

function sendView(): void {
  const { width, height } = viewSize();
  if (!portrait.matches && width > 0 && height > 0) {
    connection?.send({ k: 'view', w: width, h: height, ratio: devicePixelRatio });
  }
}
new ResizeObserver(sendView).observe($('view'));

function onMessage(m: Output): void {
  switch (m.k) {
    case 'allow':
      gestures.release();
      gestures.zoom = m.zoom;
      showZoom();
      connection?.send({ k: 'start', ...totals() });
      sendView();
      break;
    case 'cfg':
      if (m.cfg.inputMode !== settings.inputMode) {
        gestures.release();
        contacts.clear();
      }
      if (m.limits !== limits) {
        limits = m.limits;
        limitsShown = true;
        clearTimeout(limitsTimer);
        limitsTimer = setTimeout(() => {
          limitsShown = false;
          show();
        }, 8000);
      }
      settings = m.cfg;
      gestures.settings = settings;
      gestures.zoom = Math.min(gestures.zoom, settings.maxZoom);
      showSettings();
      break;
    case 'paused':
      paused = m.on;
      show();
      break;
    case 'state': {
      const { width, height } = viewSize();
      $('marker').style.transform = `translate(${m.x * width}px, ${m.y * height}px)`;
      break;
    }
    case 'ping':
      rtt = m.rtt;
      connection?.send({ k: 'pong', t: m.t }, true);
      break;
  }
}

const token = tokenOf(location.hash);
const trackers =
  document.querySelector<HTMLMetaElement>('meta[name=gungnir-trackers]')?.content ?? '';
const connection = token
  ? new Connection(token, trackers.split(' ').filter(Boolean), {
      status(next) {
        status = next;
        released();
      },
      message: onMessage,
      video(stream) {
        const video = $<HTMLVideoElement>('video');
        video.srcObject = stream;
        void video.play().catch(() => {});
      },
    })
  : null;

// ── What is on screen ─────────────────────────────────────────────────────────

function showZoom(): void {
  $('zoom-text').textContent = `${gestures.zoom.toFixed(1)}x`;
  $('level').style.height = `${(100 * Math.log(gestures.zoom)) / Math.log(settings.maxZoom)}%`;
}

function showSettings(): void {
  $('board').classList.toggle('mirror', settings.mirror);
  const touch = touchMode();
  $('mode').setAttribute('aria-checked', String(touch));
  $('mode-mouse').classList.toggle('on', !touch);
  $('mode-touch').classList.toggle('on', touch);
  for (const key of PHONE_SETTINGS) {
    const input = $<HTMLInputElement>(`set-${key}`);
    const value = settings[key];
    if (typeof value === 'boolean') {
      input.checked = value;
    } else {
      input.value = value;
    }
  }
  showZoom();
  show();
}

function show(): void {
  const allowed = status.s === 'allowed';
  $('start').hidden = started;
  $('wait').hidden = !started || allowed || status.s === 'lost';
  $('turn').hidden = !(started && allowed && portrait.matches);
  $('marker').hidden = !allowed || !settings.marker || touchMode();
  $('safety').textContent = status.s === 'asking' ? status.code : '';
  $('again').hidden = !(status.s === 'failed' && ['refused', 'protocol'].includes(status.reason));
  $('message').textContent =
    status.s === 'asking'
      ? 'Click Allow on the computer if it shows the same code.'
      : status.s === 'failed'
        ? FAILURES[status.reason]
        : 'Connecting to the computer.';
  const note =
    status.s === 'lost'
      ? 'Connection lost. Trying again.'
      : paused
        ? 'Paused on the computer.'
        : limits && limitsShown
          ? limits
          : motionAccess === 'denied'
            ? 'No access to motion: only touch works. Allow it in the browser settings of this page.'
            : '';
  $('note').hidden = note === '';
  $('note').textContent = note;
}

for (const key of PHONE_SETTINGS) {
  const input = $<HTMLInputElement>(`set-${key}`);
  input.addEventListener('change', () => {
    const value = input.type === 'checkbox' ? input.checked : input.value;
    connection?.send({ k: 'set', change: { [key]: value } });
  });
}
$('open').addEventListener('click', () => {
  $('settings').hidden = false;
  released();
});
$('close').addEventListener('click', () => {
  $('settings').hidden = true;
  released();
});
$('again').addEventListener('click', () => (status.s === 'failed' ? void connect() : undefined));

setInterval(() => {
  $('about').textContent =
    `Round trip ${rtt} ms. Motion: ${motionSamples} samples per second` +
    `${motionSamples === 0 ? ` (access: ${motionAccess})` : ''}.`;
  motionSamples = 0;
}, 1000);

// ── Start ─────────────────────────────────────────────────────────────────────

async function connect(): Promise<void> {
  if (!connection) {
    status = { s: 'failed', reason: 'unknown-room' };
    show();
    return;
  }
  await connection.start();
}

/** iPhones and newer Chrome ask the person, and only after a tap. Touch works without it too. */
async function askForMotion(): Promise<string> {
  const events = globalThis.DeviceMotionEvent as
    (typeof DeviceMotionEvent & { requestPermission?: () => Promise<string> }) | undefined;
  if (typeof events?.requestPermission !== 'function') {
    return events ? 'granted' : 'denied';
  }
  return events.requestPermission().catch(() => 'denied');
}

$('go').addEventListener('click', () => {
  void (async () => {
    motionAccess = await askForMotion();
    // Only now: a listener added before the permission may never get data.
    addEventListener('devicemotion', onMotion);
    started = true;
    show();
    const stayAwake = (): void =>
      void navigator.wakeLock?.request('screen').catch(() => {
        // refused, for example to save the battery
      });
    stayAwake();
    document.addEventListener('visibilitychange', () => !document.hidden && stayAwake());
    try {
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      await (screen.orientation as ScreenOrientation & { lock(to: string): Promise<void> }).lock(
        'landscape',
      );
    } catch {
      // Not offered here (iPhone): the page works in the browser's window.
    }
  })();
});
showSettings();
void connect();
