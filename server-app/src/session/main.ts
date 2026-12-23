// MIT License © 2026 Binary Dice Games
/**
 * @file The session window (hidden): the room the phone joins, and the video of the area. It
 * decides nothing: the main process says who gets video, and checks every message of a phone.
 */
import { createSession } from '@gungnir/collab-session';
import type { Session } from '@gungnir/collab-session';
import { CHANNEL, DEFAULT_SETTINGS, LocalHost, PROTOCOL, safetyCode } from '@gungnir/protocol';
import type { Settings } from '@gungnir/protocol';
import type { Size } from '@gungnir/motion';
import type { Bridge, SessionCommand, SessionReport } from '../shared/bridge';
import { AreaStream } from './area-stream';

const bridge = (window as unknown as { gungnir: Bridge<SessionReport, SessionCommand> }).gungnir;

const MAX_BITRATE = 12_000_000;

const video = new AreaStream();
let session: Session | null = null;
let local: LocalHost | null = null;
/** The phones in the room and their codes. */
let peers = new Map<string, string>();
let updates: Promise<void> = Promise.resolve();
let settings: Settings = DEFAULT_SETTINGS;
let capturing: Size | null = null;

const fail = (e: unknown): void =>
  bridge.send({ t: 'error', message: e instanceof Error ? e.message : String(e) });

async function start(token: string, trackers: string[]): Promise<void> {
  session?.close();
  session = null;
  peers = new Map();
  const online = trackers.length > 0;
  const rendezvous = new LocalHost();
  local = online ? null : rendezvous;
  const s = await createSession({
    role: 'host',
    token,
    protocol: PROTOCOL,
    me: { name: 'gungnir' },
    rendezvous: [online ? { kind: 'torrent', urls: trackers } : rendezvous],
    // No STUN and no TURN: only devices of the same network connect.
    iceServers: [],
    isolateGuests: true,
    forwardFrames: false,
  });
  session = s;
  s.setMedia(video.stream);
  limitVideo();
  s.on('status', ({ stage }) => {
    if (stage === 'tracker' && s === session) {
      bridge.send({ t: 'announced', token });
    }
  });
  s.on('peers', () => {
    updates = updates.then(() => updatePeers(s)).catch(fail);
  });
  s.channel(CHANNEL).on('message', (m, peer) => {
    if (s === session) {
      bridge.send({ t: 'input', peer, m });
    }
  });
}

/**
 * Reports who joined and who left. A phone that reloaded its page can be back before its old
 * connection is seen to end: the new code tells, and it counts as left and joined.
 */
async function updatePeers(s: Session): Promise<void> {
  const guests = s === session ? s.peers().filter((p) => p.role === 'guest') : [];
  for (const id of [...peers.keys()]) {
    if (!guests.some((p) => p.id === id)) {
      peers.delete(id);
      bridge.send({ t: 'left', peer: id });
    }
  }
  for (const p of guests) {
    const f = s.fingerprints(p.id);
    const code = f && (await safetyCode(f.local, f.remote));
    if (s !== session) {
      return;
    }
    if (code && peers.get(p.id) !== code) {
      if (peers.has(p.id)) {
        bridge.send({ t: 'left', peer: p.id });
      }
      peers.set(p.id, code);
      bridge.send({ t: 'joined', peer: p.id, name: p.name, code });
    }
  }
}

function limitVideo(): void {
  session?.mediaParams({ fps: settings.fps, maxBitrate: MAX_BITRATE });
}

async function allow(peer: string | null, display: Size): Promise<void> {
  session?.setVideoPeer(peer);
  if (!peer) {
    capturing = null;
    video.stop();
    return;
  }
  capturing = display;
  await video.start(display);
}

async function run(c: SessionCommand): Promise<void> {
  switch (c.t) {
    case 'start':
      return start(c.token, c.trackers);
    case 'offer': {
      const answer = (await local?.answer(c.offer).catch(() => null)) ?? null;
      bridge.send({ t: 'answer', id: c.id, answer });
      return;
    }
    case 'allow':
      return allow(c.peer, c.display);
    case 'refuse':
      session?.remove(c.peer);
      return;
    case 'send':
      session?.channel(CHANNEL).send(c.m, { to: c.peer, fast: c.fast });
      return;
    case 'area':
      video.setArea(c.area, c.view);
      return;
    case 'settings': {
      const rate = c.settings.fps !== settings.fps;
      settings = c.settings;
      video.configure(settings.fps, settings.videoWidth);
      limitVideo();
      if (rate && capturing) {
        await video.start(capturing);
      }
      return;
    }
  }
}

bridge.on((c) => void run(c).catch(fail));
let frames = 0;
setInterval(() => {
  if (capturing) {
    bridge.send({ t: 'video', frames: video.frames - frames, size: video.size });
    frames = video.frames;
  }
}, 1000);
bridge.send({ t: 'ready' });
