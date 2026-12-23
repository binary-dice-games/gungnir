// MIT License © 2026 Binary Dice Games
/** @file The phone's connection to the computer (spec/01_core_features/DESIGN.md section 6). */
import { createSession } from '@gungnir/collab-session';
import type { Session } from '@gungnir/collab-session';
import {
  CHANNEL,
  LocalGuest,
  OFFER_PATH,
  PROTOCOL,
  deviceName,
  safetyCode,
} from '@gungnir/protocol';
import type { Input, Output } from '@gungnir/protocol';

export type Status =
  | { s: 'connecting' }
  /** The computer asks its person; both show `code`. */
  | { s: 'asking'; code: string }
  | { s: 'allowed' }
  | { s: 'lost' }
  | {
      s: 'failed';
      reason: 'unknown-room' | 'unreachable' | 'no-path' | 'protocol' | 'refused' | 'no-webrtc';
    };

export interface ConnectionEvents {
  status(status: Status): void;
  message(m: Output): void;
  video(stream: MediaStream): void;
}

const KEY = 'gungnir-phone';

/**
 * The random id by which the computer recognises this phone after a lost connection or a reload.
 * Only the computer learns it.
 */
function phoneId(): string {
  try {
    const id = sessionStorage.getItem(KEY) ?? newId();
    sessionStorage.setItem(KEY, id);
    return id;
  } catch {
    return newId();
  }
}

const newId = (): string =>
  [...crypto.getRandomValues(new Uint8Array(16))]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

async function post(offer: string): Promise<string | null> {
  const response = await fetch(OFFER_PATH, { method: 'POST', body: offer });
  if (response.status === 403) {
    return null;
  }
  if (!response.ok) {
    throw new Error(`the computer answered ${response.status}`);
  }
  return response.text();
}

export class Connection {
  private session: Session | null = null;
  private host: string | null = null;
  private allowed = false;

  constructor(
    private readonly token: string,
    private readonly events: ConnectionEvents,
  ) {}

  /** Connects, and again whenever the connection is lost, until the computer refuses. */
  async start(): Promise<void> {
    this.session?.close();
    this.events.status({ s: 'connecting' });
    if (typeof RTCPeerConnection !== 'function') {
      this.events.status({ s: 'failed', reason: 'no-webrtc' });
      return;
    }
    const session = await createSession({
      role: 'guest',
      token: this.token,
      peerId: phoneId(),
      protocol: PROTOCOL,
      me: { name: deviceName(navigator.userAgent) },
      rendezvous: [new LocalGuest(post)],
      iceServers: [],
      reconnectMs: 24 * 3600 * 1000,
    });
    this.session = session;
    const mine =
      <T>(f: (event: T) => void) =>
      (event: T): void => {
        if (this.session === session) {
          f(event);
        }
      };
    session.on(
      'track',
      mine((stream) => this.events.video(stream)),
    );
    session.on(
      'state',
      mine((e) => {
        this.allowed = false;
        if (e.state === 'open') {
          void this.opened(session);
        } else if (e.state === 'reconnecting') {
          this.events.status({ s: 'lost' });
        } else if (e.state === 'ended') {
          this.ended(e.reason);
        }
      }),
    );
    session.on(
      'status',
      mine(({ stage }) => {
        if (stage === 'unknown-room' || stage === 'unreachable' || stage === 'no-path') {
          this.events.status({ s: 'failed', reason: stage });
        }
      }),
    );
    session.channel(CHANNEL).on('message', (m) => {
      if (this.session === session) {
        const message = m as Output;
        if (message.k === 'allow') {
          this.allowed = true;
          this.events.status({ s: 'allowed' });
        }
        this.events.message(message);
      }
    });
  }

  /** To the computer; dropped while there is no connection. `fast` messages may be lost. */
  send(m: Input, fast = false): void {
    if (this.session?.state === 'open' && this.host) {
      this.session.channel(CHANNEL).send(m, { to: this.host, fast });
    }
  }

  private async opened(session: Session): Promise<void> {
    this.host = session.host()?.id ?? null;
    const f = this.host ? session.fingerprints(this.host) : null;
    const code = f ? await safetyCode(f.local, f.remote) : '';
    if (this.session === session && !this.allowed) {
      this.events.status({ s: 'asking', code });
    }
  }

  private ended(reason: string | undefined): void {
    if (reason === 'removed' || reason === 'refused') {
      // This id is refused from now on: another try is a new phone to the computer.
      try {
        sessionStorage.removeItem(KEY);
      } catch {
        // no storage: the id is new anyway
      }
      this.events.status({ s: 'failed', reason: 'refused' });
    } else if (reason === 'protocol') {
      this.events.status({ s: 'failed', reason: 'protocol' });
    } else {
      // The computer stopped the session: its next QR code has another token.
      this.events.status({ s: 'failed', reason: 'unknown-room' });
    }
  }
}
