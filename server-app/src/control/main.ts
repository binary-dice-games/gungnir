// MIT License © 2026 Binary Dice Games
/** @file The window the person sees: QR code, question, state and settings. */
import type { Settings } from '@gungnir/protocol';
import type { Bridge, ControlCommand, ControlState } from '../shared/bridge';
import { qrPath } from '../shared/qr';

const bridge = (window as unknown as { gungnir: Bridge<ControlCommand, ControlState> }).gungnir;

const $ = <T extends Element = HTMLElement>(id: string): T =>
  document.getElementById(id) as unknown as T;

type Field =
  | { key: keyof Settings; text: string; kind: 'switch' }
  | { key: keyof Settings; text: string; kind: 'choice'; choices: [string, string][] }
  | { key: keyof Settings; text: string; kind: 'range'; min: number; max: number; step: number };

const FIELDS: Field[] = [
  {
    key: 'inputMode',
    text: 'The phone or tablet works as',
    kind: 'choice',
    choices: [
      ['mouse', 'a mouse'],
      ['touch', 'touch screen and pen'],
    ],
  },
  { key: 'outline', text: 'Show the area on this screen', kind: 'switch' },
  { key: 'aimWhileTouching', text: 'Turning also moves the cursor while touching', kind: 'switch' },
  {
    key: 'touchStyle',
    text: 'The finger works like',
    kind: 'choice',
    choices: [
      ['touchpad', 'a touchpad'],
      ['direct', 'a touch screen'],
    ],
  },
  { key: 'mirror', text: 'Left-handed layout on the phone', kind: 'switch' },
  { key: 'marker', text: 'Draw a marker at the cursor on the phone', kind: 'switch' },
  {
    key: 'aimDegrees',
    text: 'Degrees across the screen',
    kind: 'range',
    min: 10,
    max: 90,
    step: 1,
  },
  { key: 'aimCutoff', text: 'Quick or smooth aim', kind: 'range', min: 0.2, max: 10, step: 0.1 },
  { key: 'deadZone', text: 'Dead zone for tremor', kind: 'range', min: 0, max: 8, step: 0.1 },
  { key: 'maxZoom', text: 'Largest zoom', kind: 'range', min: 2, max: 16, step: 1 },
  { key: 'fps', text: 'Frames per second', kind: 'range', min: 10, max: 60, step: 5 },
  { key: 'videoWidth', text: 'Video width', kind: 'range', min: 640, max: 2560, step: 160 },
];

/** Builds the settings once; returns what updates their values. */
function buildSettings(): (settings: Settings) => void {
  const updates = FIELDS.map((f) => {
    const label = document.createElement('label');
    const out = document.createElement('output');
    let input: HTMLInputElement | HTMLSelectElement;
    if (f.kind === 'choice') {
      input = document.createElement('select');
      input.append(...f.choices.map(([value, text]) => new Option(text, value)));
    } else {
      input = document.createElement('input');
      input.type = f.kind === 'switch' ? 'checkbox' : 'range';
      if (f.kind === 'range') {
        Object.assign(input, { min: f.min, max: f.max, step: f.step });
      }
    }
    input.id = `set-${f.key}`;
    const value = (): boolean | string | number =>
      f.kind === 'switch'
        ? (input as HTMLInputElement).checked
        : f.kind === 'range'
          ? Number(input.value)
          : input.value;
    input.addEventListener('input', () => {
      out.textContent = f.kind === 'range' ? input.value : '';
      bridge.send({ t: 'settings', change: { [f.key]: value() } });
    });
    const side = document.createElement('span');
    side.append(input, ' ', out);
    label.append(f.text, side);
    $('fields').append(label);
    return (settings: Settings) => {
      if (value() !== settings[f.key]) {
        if (f.kind === 'switch') {
          (input as HTMLInputElement).checked = settings[f.key] as boolean;
        } else {
          input.value = String(settings[f.key]);
        }
      }
      out.textContent = f.kind === 'range' ? String(settings[f.key]) : '';
    };
  });
  return (settings) => updates.forEach((update) => update(settings));
}

let state: ControlState | null = null;
let askedCode = '';
let shownLinks = '';
let shownDisplays = '';
const updateSettings = buildSettings();

const link = (): string | undefined =>
  state?.links[Number($<HTMLSelectElement>('address').value)]?.url;

function showCode(): void {
  const url = link();
  const svg = $<SVGSVGElement>('code');
  svg.style.display = url ? '' : 'none';
  $('copy').hidden = !url;
  const way = state?.way;
  $('network').textContent = url
    ? 'The phone must be on the same network as this computer.'
    : way?.ready
      ? 'This computer is not on a network. Connect it to the one your phone uses.'
      : 'Preparing the code.';
  $('way').hidden = !way?.choice;
  $('way').textContent = way?.offline ? 'Connect over the internet' : 'Connect without internet';
  $('note').hidden = !way?.note;
  $('note').textContent = way?.note ?? '';
  $('warning').hidden = !way?.offline;
  if (url) {
    const { path, side } = qrPath(url);
    svg.setAttribute('viewBox', `0 0 ${side} ${side}`);
    svg.setAttribute('shape-rendering', 'crispEdges');
    svg.firstElementChild!.setAttribute('d', path);
  }
}

function show(s: ControlState): void {
  state = s;
  const { asking, phone } = s;
  const works = s.blocked === null;
  $('blocked').hidden = works;
  $('blocked').textContent = s.blocked;
  $('asking').hidden = !works || !asking;
  $('connect').hidden = !works || asking !== null || phone !== null || s.missing.length > 0;
  $('missing').hidden = !works || s.missing.length === 0;
  for (const el of document.querySelectorAll<HTMLElement>('[data-which]')) {
    el.hidden = !s.missing.includes(el.dataset.which as 'screen');
  }
  $('phone').hidden = !works || asking !== null || phone === null;
  $('settings').hidden = !works || asking !== null;
  if (asking) {
    if (asking.code !== askedCode) {
      // Not clickable at once: the window can open right under a click meant for another one.
      const allow = $<HTMLButtonElement>('allow');
      allow.disabled = true;
      setTimeout(() => (allow.disabled = false), 700);
    }
    $('question').textContent = `Allow this ${asking.name} to control the mouse?`;
    $('safety').textContent = asking.code;
  }
  askedCode = asking?.code ?? '';
  if (phone) {
    const rtt = s.rtt === null ? '' : ` Round trip ${s.rtt} ms.`;
    $('status').textContent = !phone.connected
      ? `Waiting for the ${phone.name} to come back.`
      : s.paused
        ? `Paused. The ${phone.name} does not move the mouse.`
        : `The ${phone.name} ${s.settings.inputMode === 'touch' ? 'touches and draws' : 'controls the mouse'}.${rtt}`;
    $('pause').textContent = s.paused ? 'Resume' : 'Pause';
  }
  $('limits').hidden = s.touchLimits === null;
  $('limits').textContent = s.touchLimits;
  $('error').hidden = s.error === null;
  $('error').textContent = s.error;
  $('fingerprint').textContent = s.fingerprint;

  const links = JSON.stringify([s.links, s.way]);
  if (links !== shownLinks) {
    shownLinks = links;
    $('addresses').hidden = s.links.length < 2;
    $('address').replaceChildren(
      ...s.links.map((l, i) => new Option(`${l.address} (${l.name})`, String(i))),
    );
    showCode();
  }
  const displays = JSON.stringify([s.displays, s.displayId]);
  if (displays !== shownDisplays) {
    shownDisplays = displays;
    $('display').replaceChildren(...s.displays.map((d) => new Option(d.label, String(d.id))));
    $<HTMLSelectElement>('display').value = String(s.displayId);
  }
  updateSettings(s.settings);
}

$('address').addEventListener('change', showCode);
$('copy').addEventListener('click', () => {
  const url = link();
  if (url) {
    bridge.send({ t: 'copy', url });
    $('copy').textContent = 'Copied';
    setTimeout(() => ($('copy').textContent = 'Copy link'), 1500);
  }
});
$('way').addEventListener('click', () => bridge.send({ t: 'way', offline: !state?.way.offline }));
$('allow').addEventListener('click', () => bridge.send({ t: 'answer', allow: true }));
$('deny').addEventListener('click', () => bridge.send({ t: 'answer', allow: false }));
$('pause').addEventListener('click', () => bridge.send({ t: 'pause' }));
$('stop').addEventListener('click', () => bridge.send({ t: 'stop' }));
$('defaults').addEventListener('click', () => bridge.send({ t: 'defaults' }));
$('display').addEventListener('change', () =>
  bridge.send({ t: 'display', id: Number($<HTMLSelectElement>('display').value) }),
);
for (const el of document.querySelectorAll<HTMLElement>('[data-permission]')) {
  el.addEventListener('click', () =>
    bridge.send({ t: 'permission', which: el.dataset.permission as 'accessibility' | 'screen' }),
  );
}

bridge.on(show);
bridge.send({ t: 'ready' });
