// MIT License © 2026 Binary Dice Games
/** @file The prototype's window: connection, capture and crop, settings and measurements. */
import { PointerModel } from './model.js';

const $ = (id) => document.getElementById(id);
const host = window.host;

// ── Settings ──────────────────────────────────────────────────────────────────

/** key: [group, text, default, min, max, step], or a list of choices, or a boolean. */
const SETTINGS = {
  degrees: ['Aim', 'Degrees across the screen', 40, 10, 90, 1],
  zoomSlow: ['Aim', 'Slower with zoom (0 no, 1 fully)', 0.5, 0, 1, 0.05],
  aimCutoff: ['Aim', 'Smoothness: cutoff Hz (low = smooth)', 1.5, 0.2, 10, 0.1],
  aimBeta: ['Aim', 'Smoothness lost with speed', 0.4, 0, 2, 0.05],
  deadZone: ['Aim', 'Dead zone, degrees per second', 1.5, 0, 8, 0.1],
  fadeMs: ['Aim', 'Fade in after the thumb lifts, ms', 150, 0, 600, 10],
  rewindMs: ['Aim', 'Undone when a button is pressed, ms', 80, 0, 300, 10],
  invertX: ['Aim', 'Invert left and right', false],
  invertY: ['Aim', 'Invert up and down', false],
  touch: ['Thumb', 'Touch style', 'touchpad', ['touchpad', 'direct']],
  gain: ['Thumb', 'Touchpad speed', 1, 0.2, 3, 0.05],
  thumbCutoff: ['Thumb', 'Smoothing: cutoff Hz (0 = off)', 0, 0, 20, 0.5],
  maxZoom: ['Zoom', 'Largest zoom', 8, 2, 16, 1],
  fps: ['Video', 'Frames per second', 60, 10, 60, 5],
  width: ['Video', 'Video width, pixels', 1280, 640, 2560, 160],
  mbps: ['Video', 'Largest bitrate, Mbit/s', 12, 1, 40, 1],
  codec: ['Video', 'Codec', 'auto', ['auto', 'H264', 'VP8', 'VP9', 'AV1']],
  hideCursor: ['Video', 'Leave the mouse pointer out of the video', true],
  marker: ['Phone', 'Draw a marker at the cursor', true],
  mirror: ['Phone', 'Left-handed layout', false],
};
const defaults = Object.fromEntries(Object.entries(SETTINGS).map(([k, s]) => [k, s[2]]));
const cfg = { ...defaults, ...JSON.parse(localStorage.getItem('cfg') ?? '{}') };

function drawSettings() {
  $('settings').textContent = '';
  let group = '';
  for (const [key, [g, text, , min, max, step]] of Object.entries(SETTINGS)) {
    if (g !== group) {
      group = g;
      $('settings').append(Object.assign(document.createElement('h2'), { textContent: g }));
    }
    const label = document.createElement('label');
    const out = document.createElement('span');
    let input;
    if (Array.isArray(min)) {
      input = document.createElement('select');
      input.append(...min.map((v) => new Option(v, v)));
      input.value = cfg[key];
    } else {
      input = document.createElement('input');
      if (typeof cfg[key] === 'boolean') {
        input.type = 'checkbox';
        input.checked = cfg[key];
      } else {
        Object.assign(input, { type: 'range', min, max, step });
        input.value = cfg[key];
        out.textContent = cfg[key];
      }
    }
    input.id = `cfg-${key}`;
    input.addEventListener('input', () => {
      cfg[key] =
        input.type === 'checkbox' ? input.checked : input.type === 'range' ? +input.value : input.value;
      if (input.type === 'range') {
        out.textContent = cfg[key];
      }
      changed(key);
    });
    label.append(text, input, out);
    $('settings').append(label);
  }
}

function changed(key) {
  localStorage.setItem('cfg', JSON.stringify(cfg));
  post(reliable, { k: 'cfg', cfg });
  if (key === 'fps' || key === 'mbps') {
    limitVideo();
  }
  if (key === 'fps' || key === 'hideCursor') {
    capture().catch(showError);
  }
  if (key === 'codec') {
    pc?.close(); // the phone connects again, with the new codec
    ended(pc);
  }
  draw();
}

// ── Capture and crop ──────────────────────────────────────────────────────────

let display = null;
let model = null;
let view = { w: 16, h: 9, ratio: 1 };
let track = null;
let frame = null;
let capturing = 0;
/** What the video shows instead of the area while the delay is measured. */
let forced = null;

const canvas = new OffscreenCanvas(1280, 720);
const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
const generator = new MediaStreamTrackGenerator({ kind: 'video' });
const writer = generator.writable.getWriter();

async function capture() {
  const run = ++capturing;
  track?.stop();
  const stream = await navigator.mediaDevices.getDisplayMedia({
    audio: false,
    video: {
      width: { ideal: display.px.width },
      height: { ideal: display.px.height },
      frameRate: { ideal: cfg.fps, max: cfg.fps },
      cursor: cfg.hideCursor ? 'never' : 'always',
    },
  });
  if (run !== capturing) {
    stream.getTracks().forEach((t) => t.stop());
    return;
  }
  track = stream.getVideoTracks()[0];
  const reader = new MediaStreamTrackProcessor({ track, maxBufferSize: 1 }).readable.getReader();
  while (run === capturing) {
    const { value, done } = await reader.read();
    if (done) {
      break;
    }
    frame?.close();
    frame = value;
    counts.captured++;
    draw();
  }
}

let lastDraw = 0;
let timer = 0;
let repeats = 0;
/** Draws the area into a video frame now, or as soon as the frame rate allows. */
function draw() {
  repeats = 0;
  schedule();
}
function schedule() {
  const wait = lastDraw + 1000 / cfg.fps - 2 - performance.now();
  if (wait <= 0) {
    clearTimeout(timer);
    timer = 0;
    paint();
  } else if (!timer) {
    timer = setTimeout(() => {
      timer = 0;
      paint();
    }, wait);
  }
}
function paint() {
  if (!frame || !model || pc?.connectionState !== 'connected') {
    return;
  }
  lastDraw = performance.now();
  // The size never depends on the zoom, so the encoder is never set up again while zooming.
  const width = Math.round(Math.min(cfg.width, view.w * view.ratio) / 16) * 16;
  const height = Math.round(width / model.aspect / 2) * 2;
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const a = forced ?? model.area;
  const sx = frame.displayWidth / display.px.width;
  const sy = frame.displayHeight / display.px.height;
  ctx.drawImage(frame, a.x * sx, a.y * sy, a.width * sx, a.height * sy, 0, 0, width, height);
  const out = new VideoFrame(canvas, { timestamp: Math.round(performance.now() * 1000) });
  if (writer.desiredSize > 0) {
    writer.write(out).catch(() => {});
  } else {
    out.close(); // the encoder is behind
  }
  counts.drawn++;
}
// A still screen gives no new frames: repeat the last one a few times so its quality settles.
setInterval(() => {
  if (performance.now() - lastDraw > 100 && repeats < 20) {
    repeats++;
    schedule();
  }
}, 100);

// ── Input from the phone ──────────────────────────────────────────────────────

let base = null;
let lastSeq = 0;
let paused = false;
let lastHeard = 0;
let anyHeld = false;

/** Applies the totals of a message: only what is new since the last one counts. */
function applyTotals(m) {
  if (!base || ![m.s, m.ax, m.ay, m.tx, m.ty].every(Number.isFinite) || m.s <= lastSeq) {
    return;
  }
  lastSeq = m.s;
  lastHeard = performance.now();
  const d = { ax: m.ax - base.ax, ay: m.ay - base.ay, tx: m.tx - base.tx, ty: m.ty - base.ty };
  base = m;
  if (paused || forced) {
    return;
  }
  const { x, y } = model.cursor;
  if (d.ax || d.ay) {
    const speed = display.px.width / cfg.degrees / model.zoom ** cfg.zoomSlow;
    model.aim(d.ax * speed, d.ay * speed);
  }
  if (d.tx || d.ty) {
    model.fine(d.tx * cfg.gain, d.ty * cfg.gain);
  }
  if (Number.isFinite(m.px) && Number.isFinite(m.py)) {
    model.touch(m.px, m.py);
  }
  if (model.cursor.x !== x || model.cursor.y !== y) {
    host.move(display.px.x + model.cursor.x, display.px.y + model.cursor.y);
    moved();
  }
}
function moved() {
  const at = model.place();
  post(fast, { k: 's', x: at.x, y: at.y });
  draw();
}

function onMessage(m) {
  if (m.k === 'm') {
    applyTotals(m);
  } else if (m.k === 'b' && (m.b === 0 || m.b === 1)) {
    applyTotals(m);
    if (!paused) {
      anyHeld = m.d === true;
      host.button(m.b, m.d === true);
    }
  } else if (m.k === 'z' && m.z >= 1 && m.z <= 64) {
    model.setZoom(m.z);
    moved();
  } else if (m.k === 'v' && m.w > 0 && m.h > 0 && m.ratio > 0) {
    view = m;
    model.setAspect(m.w / m.h);
    moved();
  } else if (m.k === 'pong') {
    rtts.push(performance.now() - m.t);
    rtts.splice(0, rtts.length - 40);
  } else if (m.k === 'seen') {
    seen?.(m.bright);
  } else if (m.k === 'hello') {
    base = m;
    lastSeq = m.s;
    phone = String(m.ua).slice(0, 200);
    post(reliable, { k: 'cfg', cfg });
  }
}
// A button never stays pressed without a phone that says so.
setInterval(() => {
  if (anyHeld && performance.now() - lastHeard > 500) {
    anyHeld = false;
    host.release();
  }
}, 100);

host.on('mouse-moved', (p) => {
  model.setCursor(p.x - display.px.x, p.y - display.px.y);
  moved();
});
function pause() {
  paused = !paused;
  host.release();
  showStatus();
}
host.on('pause', pause);
$('pause').onclick = pause;

// ── Connection ────────────────────────────────────────────────────────────────

let pc = null;
let fast = null;
let reliable = null;
let phone = '';
const post = (c, m) => c?.readyState === 'open' && c.send(JSON.stringify(m));

function limitVideo() {
  const sender = pc?.getSenders()[0];
  const p = sender?.getParameters();
  if (p?.encodings?.length) {
    p.encodings[0].maxBitrate = cfg.mbps * 1e6;
    p.encodings[0].maxFramerate = cfg.fps;
    p.degradationPreference = 'maintain-resolution';
    sender.setParameters(p).catch(showError);
  }
}

function ended(which) {
  if (which === pc) {
    base = null;
    anyHeld = false;
    host.release();
    showStatus();
  }
}

host.on('offer', async (offer) => {
  try {
    pc?.close();
    ended(pc);
    const mine = (pc = new RTCPeerConnection());
    pc.ondatachannel = ({ channel }) => {
      if (channel.label === 'fast') {
        fast = channel;
      } else {
        reliable = channel;
        channel.onclose = () => ended(mine);
      }
      channel.onmessage = (e) => mine === pc && onMessage(JSON.parse(e.data));
    };
    pc.onconnectionstatechange = () => {
      if (mine === pc && ['failed', 'disconnected'].includes(mine.connectionState)) {
        host.release();
      }
      if (mine === pc && mine.connectionState === 'connected') {
        limitVideo();
        $('qr').hidden = $('url').hidden = true;
        draw();
      }
      showStatus();
    };
    await pc.setRemoteDescription(offer);
    const [video] = pc.getTransceivers();
    video.direction = 'sendonly';
    await video.sender.replaceTrack(generator);
    if (cfg.codec !== 'auto') {
      const all = RTCRtpSender.getCapabilities('video').codecs;
      const wanted = (c) => c.mimeType === `video/${cfg.codec}`;
      video.setCodecPreferences([...all.filter(wanted), ...all.filter((c) => !wanted(c))]);
    }
    await pc.setLocalDescription(await pc.createAnswer());
    await new Promise((resolve) => {
      const done = () => mine.iceGatheringState === 'complete' && resolve();
      mine.onicegatheringstatechange = done;
      setTimeout(resolve, 1500);
      done();
    });
    host.answer({ type: 'answer', sdp: mine.localDescription.sdp });
  } catch (e) {
    showError(e);
  }
});

// ── Measurements ──────────────────────────────────────────────────────────────

const rtts = [];
const counts = { captured: 0, drawn: 0 };
const results = {};
let seen = null;
let previous = null;
const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] ?? 0;

setInterval(() => post(fast, { k: 'ping', t: performance.now(), rtt: median(rtts) }), 250);

setInterval(async () => {
  if (pc?.connectionState !== 'connected') {
    $('stats').textContent = '';
    return;
  }
  const report = [...(await pc.getStats()).values()];
  const video = report.find((s) => s.type === 'outbound-rtp' && s.kind === 'video') ?? {};
  const transport = report.find((s) => s.type === 'transport');
  const pair = report.find((s) => s.id === transport?.selectedCandidatePairId);
  const [local, remote] = [pair?.localCandidateId, pair?.remoteCandidateId].map((id) =>
    report.find((s) => s.id === id),
  );
  const d = (key) => (video[key] ?? 0) - (previous?.[key] ?? 0);
  const encoded = d('framesEncoded');
  Object.assign(results, {
    phone,
    path: `${local?.candidateType} to ${remote?.candidateType}, ${local?.networkType ?? ''} ${local?.protocol}`,
    roundTripMs: +median(rtts).toFixed(1),
    captured: counts.captured,
    drawn: counts.drawn,
    encoded,
    encodeMs: +((1000 * d('totalEncodeTime')) / Math.max(encoded, 1)).toFixed(1),
    mbps: +((8 * d('bytesSent')) / 1e6).toFixed(2),
    size: `${video.frameWidth}x${video.frameHeight}`,
    codec: report.find((s) => s.id === video.codecId)?.mimeType,
    encoder: video.encoderImplementation,
    limitedBy: video.qualityLimitationReason,
    pointerInVideo: track?.getSettings().cursor,
  });
  previous = video;
  counts.captured = counts.drawn = 0;
  const r = results;
  $('stats').textContent = [
    `Round trip ${r.roundTripMs} ms (${r.path})`,
    `Frames per second: ${r.captured} captured, ${r.drawn} drawn, ${r.encoded} encoded in ${r.encodeMs} ms each`,
    `Video ${r.size}, ${r.codec} (${r.encoder}), ${r.mbps} Mbit/s, limited by: ${r.limitedBy}`,
    `Pointer in the video: ${r.pointerInVideo}. Zoom ${model.zoom.toFixed(1)}x`,
    r.videoDelayMs ? `Screen change to phone: ${r.videoDelayMs} ms (median)` : '',
  ].join('\n');
}, 1000);

/** Flashes a patch of this window, streams only that patch, and times when the phone sees it. */
async function measureDelay() {
  const patch = $('patch');
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  $('delay').disabled = true;
  const hidden = $('qr').hidden;
  $('qr').hidden = $('url').hidden = true;
  patch.hidden = false;
  patch.style.background = '#000';
  scrollTo(0, 0);
  await wait(100);
  const r = patch.getBoundingClientRect();
  const scale = display.px.width / display.dip.width;
  forced = {
    x: (screenX + (outerWidth - innerWidth) / 2 + r.x - display.dip.x) * scale,
    y: (screenY + (outerHeight - innerHeight) + r.y - display.dip.y) * scale,
    width: r.width * scale,
    height: r.height * scale,
  };
  draw();
  await wait(700);
  post(reliable, { k: 'delay', on: true });
  await wait(300);
  const times = [];
  for (let i = 0; i < 20; i++) {
    const bright = i % 2 === 0;
    const from = performance.now();
    const time = new Promise((resolve) => {
      seen = (b) => b === bright && resolve(performance.now() - from - median(rtts) / 2);
      setTimeout(resolve, 1500);
    });
    patch.style.background = bright ? '#fff' : '#000';
    const ms = await time;
    if (ms !== undefined) {
      times.push(ms);
    }
    await wait(150 + Math.random() * 100);
  }
  seen = null;
  forced = null;
  post(reliable, { k: 'delay', on: false });
  patch.hidden = true;
  $('qr').hidden = $('url').hidden = hidden;
  results.videoDelayMs = times.length > 9 ? Math.round(median(times)) : 'not measured';
  results.videoDelaySamples = times.length;
  $('delay').disabled = false;
  draw();
}
$('delay').onclick = () => measureDelay().catch(showError);
$('sheet').onclick = () => host.sheet();
$('defaults').onclick = () => {
  Object.assign(cfg, defaults);
  drawSettings();
  changed('fps');
  limitVideo();
};
$('copy').onclick = async () => {
  const sheet = JSON.parse(localStorage.getItem('sheet') ?? '[]');
  await navigator.clipboard.writeText(JSON.stringify({ cfg, results, sheet }, null, 2));
  $('copy').textContent = 'Copied';
  setTimeout(() => ($('copy').textContent = 'Copy settings and results'), 1500);
};
$('toggle-qr').onclick = () => {
  $('qr').hidden = $('url').hidden = !$('qr').hidden;
};

// ── Start ─────────────────────────────────────────────────────────────────────

let error = '';
function showError(e) {
  error = String(e?.message ?? e);
  console.error(e);
  showStatus();
}
function showStatus() {
  const state = pc?.connectionState === 'connected' ? 'Phone connected' : 'Waiting for the phone';
  $('status').textContent = [paused ? 'PAUSED' : state, error].filter(Boolean).join(' - ');
}

async function useDisplay(info, id) {
  display = info.displays.find((d) => d.id === id) ?? info.displays[0];
  await host.setDisplay(display.id);
  const zoom = model?.zoom ?? 1;
  model = new PointerModel(display.px, model?.aspect);
  model.setZoom(zoom);
  const c = await host.cursor();
  model.setCursor(c.x - display.px.x, c.y - display.px.y);
  capture().catch(showError);
}

drawSettings();
const info = await host.info();
$('link').append(...info.links.map((l, i) => new Option(`${l.address} (${l.name})`, i)));
const showLink = () => {
  const link = info.links[$('link').value];
  $('qr').innerHTML = link?.svg ?? 'This computer has no network connection.';
  $('url').textContent = link?.url ?? '';
};
$('link').onchange = showLink;
showLink();
$('display').append(...info.displays.map((d) => new Option(d.label, d.id)));
$('display').value = info.displayId;
$('display').onchange = () => useDisplay(info, +$('display').value).catch(showError);
await useDisplay(info, info.displayId);
showStatus();
