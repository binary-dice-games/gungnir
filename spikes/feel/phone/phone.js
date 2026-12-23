// MIT License © 2026 Binary Dice Games
/** @file The phone page of the prototype: motion and touches in, video out. */
import { AimFilter, OneEuro, toScreen } from './motion.js';

const $ = (id) => document.getElementById(id);
const now = () => performance.now() / 1000;
const token = location.hash.slice(1);

/** Settings, sent by the computer. */
let cfg = null;
const aim = new AimFilter();
const thumbFilter = { x: new OneEuro(), y: new OneEuro() };

let pc = null;
let fast = null;
let reliable = null;
let seq = 0;
let zoom = 1;
const held = [false, false];
/** Thumb travel in parts of the view, and the thumb on the view, if any. */
const thumb = { x: 0, y: 0, touch: null };
let samples = 0;
let status = 'connecting';
let started = false;
let motionAccess = 'not asked';

const post = (channel, m) => channel?.readyState === 'open' && channel.send(JSON.stringify(m));
const totals = () => {
  const m = { s: ++seq, ax: aim.total.x, ay: aim.total.y, tx: thumb.x, ty: thumb.y };
  if (thumb.touch && cfg?.touch === 'direct') {
    m.px = thumb.touch.at.x;
    m.py = thumb.touch.at.y;
  }
  return m;
};
let lastMotion = 0;
const sendMotion = () => {
  lastMotion = now();
  post(fast, { k: 'm', ...totals() });
};

// ── Motion ────────────────────────────────────────────────────────────────────

const portrait = () => matchMedia('(orientation: portrait)').matches;
// Safari reports gravity with the opposite sign.
const gravitySign = /iPhone|iPad/.test(navigator.userAgent) ? -1 : 1;

let motionTime = null;
function onMotion(e) {
  const r = e.rotationRate;
  const g = e.accelerationIncludingGravity;
  if (r?.alpha == null || !cfg) {
    return;
  }
  const t = e.timeStamp / 1000;
  const dt = motionTime === null ? 0 : t - motionTime;
  motionTime = t;
  if (dt <= 0 || dt > 0.2) {
    return;
  }
  samples++;
  const angle = screen.orientation?.angle ?? 0;
  const active = started && !thumb.touch && !held.includes(true) && !portrait();
  const before = aim.total;
  aim.sample(
    {
      rate: toScreen({ x: r.alpha, y: r.beta, z: r.gamma }, angle),
      gravity: toScreen(
        { x: gravitySign * (g?.x ?? 0), y: gravitySign * (g?.y ?? 0), z: gravitySign * (g?.z ?? 0) },
        angle,
      ),
      t,
      dt,
      active,
    },
    cfg,
  );
  if (aim.total.x !== before.x || aim.total.y !== before.y) {
    sendMotion();
  }
}

// ── Touches ───────────────────────────────────────────────────────────────────

/**
 * Follows the first touch that begins on `el` until it ends. Touch events rather than pointer
 * events: with the start prevented, the browser reports small movements from the first pixel.
 */
function follow(el, { start, move, end }) {
  let id = null;
  const mine = (e) => [...e.changedTouches].find((t) => t.identifier === id);
  el.addEventListener(
    'touchstart',
    (e) => {
      e.preventDefault();
      if (id === null) {
        const t = e.changedTouches[0];
        id = t.identifier;
        start(t, e);
      }
    },
    { passive: false },
  );
  el.addEventListener(
    'touchmove',
    (e) => {
      e.preventDefault();
      const t = mine(e);
      if (t) {
        move?.(t, e);
      }
    },
    { passive: false },
  );
  for (const name of ['touchend', 'touchcancel']) {
    el.addEventListener(name, (e) => {
      if (mine(e)) {
        id = null;
        end?.(e);
      }
    });
  }
}

const inView = (t) => {
  const r = $('view').getBoundingClientRect();
  const part = (v) => Math.min(Math.max(v, 0), 1);
  return { x: part((t.clientX - r.left) / r.width), y: part((t.clientY - r.top) / r.height) };
};

follow($('view'), {
  start(t, e) {
    thumbFilter.x.reset(t.clientX);
    thumbFilter.y.reset(t.clientY);
    thumb.touch = { x: t.clientX, y: t.clientY, t: e.timeStamp / 1000, at: inView(t) };
    sendMotion();
  },
  move(t, e) {
    const time = e.timeStamp / 1000;
    const dt = Math.max(time - thumb.touch.t, 0.001);
    const x = thumbFilter.x.next(t.clientX, dt, cfg?.thumbCutoff ?? 0, 0.05);
    const y = thumbFilter.y.next(t.clientY, dt, cfg?.thumbCutoff ?? 0, 0.05);
    const r = $('view').getBoundingClientRect();
    if (cfg?.touch !== 'direct') {
      thumb.x += (x - thumb.touch.x) / r.width;
      thumb.y += (y - thumb.touch.y) / r.height;
    }
    thumb.touch = { x, y, t: time, at: inView({ clientX: x, clientY: y }) };
    sendMotion();
  },
  end() {
    thumb.touch = null;
  },
});

function press(index, down) {
  if (held[index] === down) {
    return;
  }
  if (down && !thumb.touch && !held.includes(true)) {
    aim.rewind(now(), cfg?.rewindMs ?? 0);
  }
  held[index] = down;
  $(index === 0 ? 'left' : 'right').classList.toggle('held', down);
  $('marker').classList.toggle('held', held.includes(true));
  post(reliable, { k: 'b', b: index, d: down, ...totals() });
}
follow($('left'), { start: () => press(0, true), end: () => press(0, false) });
follow($('right'), { start: () => press(1, true), end: () => press(1, false) });
const releaseAll = () => held.forEach((_, i) => press(i, false));
document.addEventListener('visibilitychange', () => document.hidden && releaseAll());
matchMedia('(orientation: portrait)').addEventListener('change', releaseAll);
// The computer releases the buttons when it hears nothing for a while.
setInterval(() => now() - lastMotion > 0.1 && sendMotion(), 100);

function setZoom(z) {
  zoom = Math.min(Math.max(z, 1), cfg?.maxZoom ?? 8);
  showZoom();
  post(reliable, { k: 'z', z: zoom });
}
function showZoom() {
  $('zoom-text').textContent = `${zoom.toFixed(1)}x`;
  $('level').style.height = `${(100 * Math.log(zoom)) / Math.log(cfg?.maxZoom ?? 8)}%`;
}
let slide = null;
let otherZoom = 4;
let lastTap = -1;
follow($('zoom'), {
  start(t) {
    slide = { y: t.clientY, from: zoom, t: now(), moved: false };
  },
  move(t) {
    const dy = slide.y - t.clientY;
    if (!slide.moved && Math.abs(dy) < 8) {
      return;
    }
    if (!slide.moved) {
      slide.moved = true;
      slide.y = t.clientY;
      return;
    }
    if (!held.includes(true)) {
      setZoom(slide.from * (cfg?.maxZoom ?? 8) ** (dy / $('zoom').clientHeight));
    }
  },
  end() {
    if (slide.moved) {
      if (Math.abs(Math.log(zoom / slide.from)) > 0.2) {
        otherZoom = slide.from;
      }
    } else if (now() - slide.t < 0.25) {
      if (now() - lastTap < 0.35 && !held.includes(true)) {
        const target = otherZoom;
        otherZoom = zoom;
        setZoom(target);
        lastTap = -1;
      } else {
        lastTap = now();
      }
    }
    slide = null;
  },
});

// ── Connection ────────────────────────────────────────────────────────────────

function sendView() {
  const r = $('view').getBoundingClientRect();
  if (!portrait() && r.width > 0) {
    post(reliable, { k: 'v', w: r.width, h: r.height, ratio: devicePixelRatio });
  }
}
new ResizeObserver(sendView).observe($('view'));

function onState(m) {
  const r = $('view').getBoundingClientRect();
  $('marker').style.transform = `translate(${m.x * r.width}px, ${m.y * r.height}px)`;
}

function onMessage(m) {
  if (m.k === 's') {
    onState(m);
  } else if (m.k === 'ping') {
    post(fast, { k: 'pong', t: m.t });
    rtt = m.rtt;
  } else if (m.k === 'cfg') {
    cfg = m.cfg;
    $('marker').hidden = !cfg.marker;
    $('board').classList.toggle('mirror', cfg.mirror);
    zoom = Math.min(zoom, cfg.maxZoom);
    showZoom();
    sendView();
    post(reliable, { k: 'z', z: zoom });
  } else if (m.k === 'delay') {
    watchDelay = m.on;
  }
}

async function connect() {
  pc?.close();
  pc = new RTCPeerConnection();
  const mine = pc;
  pc.addTransceiver('video', { direction: 'recvonly' });
  fast = pc.createDataChannel('fast', { ordered: false, maxRetransmits: 0 });
  reliable = pc.createDataChannel('reliable');
  for (const c of [fast, reliable]) {
    c.onmessage = (e) => onMessage(JSON.parse(e.data));
  }
  pc.ontrack = (e) => {
    // Show each frame at once instead of buffering against jitter.
    e.receiver.jitterBufferTarget = 0;
    e.receiver.playoutDelayHint = 0;
    $('video').srcObject = new MediaStream([e.track]);
    $('video').play().catch(() => {});
  };
  reliable.onopen = () => {
    status = 'connected';
    seq = 0;
    post(reliable, { k: 'hello', ua: navigator.userAgent, ...totals() });
    sendView();
  };
  const again = () => {
    if (pc === mine) {
      status = 'reconnecting';
      setTimeout(() => pc === mine && connect().catch(failed), 1000);
    }
  };
  reliable.onclose = again;
  await pc.setLocalDescription(await pc.createOffer());
  await new Promise((resolve) => {
    const done = () => pc.iceGatheringState === 'complete' && resolve();
    pc.onicegatheringstatechange = done;
    setTimeout(resolve, 1500);
    done();
  });
  const res = await fetch('/offer', {
    method: 'POST',
    body: JSON.stringify({ token, offer: { type: 'offer', sdp: pc.localDescription.sdp } }),
  });
  if (res.status === 403) {
    status = 'scan the new QR code';
    return;
  }
  if (!res.ok) {
    throw new Error(await res.text());
  }
  await pc.setRemoteDescription(await res.json());
  setTimeout(() => {
    if (pc === mine && reliable.readyState !== 'open') {
      status = 'no direct path to the computer';
      again();
    }
  }, 8000);
}
function failed(e) {
  status = `not connected: ${e.message}`;
  setTimeout(() => connect().catch(failed), 2000);
}

// ── Measurements ──────────────────────────────────────────────────────────────

let rtt = 0;
let frames = 0;
let watchDelay = false;
let lastBright = null;
const probe = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true });
const video = $('video');
const onFrame = () => {
  frames++;
  if (watchDelay) {
    // The computer flashes a patch that fills the area; tell it when the flash is on screen here.
    const [w, h] = [video.videoWidth, video.videoHeight];
    probe.drawImage(video, w * 0.4, h * 0.4, w * 0.2, h * 0.2, 0, 0, 1, 1);
    const bright = probe.getImageData(0, 0, 1, 1).data[1] > 128;
    if (bright !== lastBright) {
      lastBright = bright;
      post(fast, { k: 'seen', bright });
    }
  } else {
    lastBright = null;
  }
  video.requestVideoFrameCallback(onFrame);
};
video.requestVideoFrameCallback(onFrame);

setInterval(() => {
  $('info').textContent =
    `${status}  ${rtt.toFixed(0)} ms round trip\n${frames} frames/s  ${samples} motion/s` +
    (samples === 0 ? `\nno motion data (access: ${motionAccess})` : '');
  [frames, samples] = [0, 0];
}, 1000);

// ── Start ─────────────────────────────────────────────────────────────────────

if (!isSecureContext) {
  $('problem').textContent = 'The browser does not treat this page as secure: no motion data.';
}
$('go').addEventListener('click', async () => {
  // iPhones, and newer Chrome, ask the person. Whatever the answer, touch still works.
  if (typeof DeviceMotionEvent?.requestPermission === 'function') {
    motionAccess = await DeviceMotionEvent.requestPermission().catch((e) => e.message);
  }
  // Only now: a listener added before the permission may never get data.
  addEventListener('devicemotion', onMotion);
  started = true;
  $('start').hidden = true;
  document.body.classList.add('started');
  const wake = () => navigator.wakeLock?.request('screen').catch(() => {});
  wake();
  document.addEventListener('visibilitychange', () => !document.hidden && wake());
  try {
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    await screen.orientation.lock('landscape');
  } catch {
    // Not offered here: the page works in the normal window, and asks to be turned.
  }
});
connect().catch(failed);
