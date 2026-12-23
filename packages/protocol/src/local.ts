// MIT License © 2026 Binary Dice Games
/**
 * @file The local rendezvous (spec/01_core_features/DESIGN.md section 6.3): the phone posts a
 * sealed offer to the computer, which replies with a sealed answer. Both are sealed with the key
 * derived from the room's token, as over the trackers.
 */
import { makeAnswer, makeOffer, sealMessage, unsealMessage } from '@gungnir/collab-session';
import type { RendezvousContext } from '@gungnir/collab-session';

const GATHER_MS = 1500;
/** Before another try: the network is down, or the connection did not open. */
const RETRY_MS = 1500;
/** How long an answered connection may take to open. */
const OPEN_MS = 8000;

interface Sealed {
  p: string;
  kind: 'offer' | 'answer';
  sdp: string;
}

async function unseal(ctx: RendezvousContext, text: string, kind: string): Promise<string | null> {
  const m = (await unsealMessage(ctx.keys, text)) as Partial<Sealed> | null;
  return m && m.p === ctx.protocol && m.kind === kind && typeof m.sdp === 'string' ? m.sdp : null;
}

const seal = (ctx: RendezvousContext, kind: Sealed['kind'], sdp: string): Promise<string> =>
  sealMessage(ctx.keys, { p: ctx.protocol, kind, sdp } satisfies Sealed);

/** The computer's side: `answer` is called with each offer that reaches the local server. */
export class LocalHost {
  private ctx: RendezvousContext | null = null;

  start(ctx: RendezvousContext): void {
    this.ctx = ctx;
  }

  stop(): void {
    this.ctx = null;
  }

  /** The sealed answer to a sealed offer, or null when it is not one of this room. */
  async answer(offer: string): Promise<string | null> {
    const ctx = this.ctx;
    const sdp = ctx && (await unseal(ctx, offer, 'offer'));
    if (!ctx || !sdp) {
      return null;
    }
    const made = await makeAnswer(ctx.pcConfig, sdp, GATHER_MS, ctx.media);
    ctx.link(made.link);
    return seal(ctx, 'answer', made.sdp);
  }
}

/**
 * The phone's side. `post` delivers an offer and resolves to the answer, or to null when the
 * computer does not know the room (another token); it rejects when the computer is not reached.
 * Status stages: `unknown-room`, `unreachable`, `answer` (the connection is opening), `no-path`.
 */
export class LocalGuest {
  private ctx: RendezvousContext | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private busy = false;

  constructor(private readonly post: (offer: string) => Promise<string | null>) {}

  start(ctx: RendezvousContext): void {
    this.ctx = ctx;
    void this.connect();
  }

  stop(): void {
    this.ctx = null;
    clearTimeout(this.timer);
  }

  /** The link was lost: looks for the computer again. */
  retry(): void {
    void this.connect();
  }

  private again(ms: number): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.connect(), ms);
  }

  private async connect(): Promise<void> {
    const ctx = this.ctx;
    if (!ctx || this.busy || !ctx.wantsLinks()) {
      return;
    }
    this.busy = true;
    clearTimeout(this.timer);
    let made: Awaited<ReturnType<typeof makeOffer>> | null = null;
    try {
      made = await makeOffer(ctx.pcConfig, GATHER_MS, ctx.media);
      const reply = await this.post(await seal(ctx, 'offer', made.sdp));
      const sdp = reply === null ? null : await unseal(ctx, reply, 'answer');
      if (this.ctx !== ctx) {
        made.link.close();
        return;
      }
      if (sdp === null) {
        made.link.close();
        ctx.status('unknown-room');
        this.again(RETRY_MS);
        return;
      }
      await made.pc.setRemoteDescription({ type: 'answer', sdp });
      ctx.status('answer');
      ctx.link(made.link);
      const { link } = made;
      this.timer = setTimeout(() => {
        if (this.ctx === ctx && ctx.wantsLinks()) {
          link.close();
          ctx.status('no-path');
          void this.connect();
        }
      }, OPEN_MS);
    } catch {
      made?.link.close();
      ctx.status('unreachable');
      this.again(RETRY_MS);
    } finally {
      this.busy = false;
    }
  }
}
