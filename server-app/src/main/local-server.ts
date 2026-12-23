// MIT License © 2026 Binary Dice Games
/**
 * @file The local HTTPS server (spec/01_core_features/DESIGN.md section 6.3): the phone page's
 * files and one POST that carries sealed offers and answers, nothing else.
 */
import { X509Certificate } from 'node:crypto';
import { createSocket } from 'node:dgram';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:https';
import type { Server } from 'node:https';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { networkInterfaces } from 'node:os';
import type { NetworkInterfaceInfo } from 'node:os';
import { join } from 'node:path';
import { generate } from 'selfsigned';
import { OFFER_PATH } from '@gungnir/protocol';
import { readJson, writeJson } from './store';

/** Tried first, so that the phone finds the address it already accepted the certificate for. */
export const PORT = 47600;
const MAX_OFFER_BYTES = 100_000;
const TEN_YEARS_MS = 10 * 365 * 24 * 3600 * 1000;

export interface Certificate {
  key: string;
  cert: string;
}

/** The certificate in `file`, made on first use, or again when it is damaged or has expired. */
export async function loadCertificate(file: string): Promise<Certificate> {
  const stored = readJson(file) as Partial<Certificate> | undefined;
  if (typeof stored?.key === 'string' && typeof stored.cert === 'string') {
    try {
      if (new Date(new X509Certificate(stored.cert).validTo).getTime() > Date.now()) {
        return { key: stored.key, cert: stored.cert };
      }
    } catch {
      // damaged: a new one
    }
  }
  const made = await generate([{ name: 'commonName', value: 'gungnir on this computer' }], {
    keyType: 'ec',
    algorithm: 'sha256',
    notAfterDate: new Date(Date.now() + TEN_YEARS_MS),
  });
  const certificate = { key: made.private, cert: made.cert };
  writeJson(file, certificate);
  return certificate;
}

/** The SHA-256 fingerprint browsers show for a certificate. */
export function fingerprintOf(certificate: Certificate): string {
  return new X509Certificate(certificate.cert).fingerprint256;
}

export interface Address {
  name: string;
  address: string;
}

/** The usable IPv4 addresses, `main` first. */
export function usableAddresses(
  interfaces: NodeJS.Dict<NetworkInterfaceInfo[]>,
  main: string | null,
): Address[] {
  return Object.entries(interfaces)
    .flatMap(([name, list]) =>
      (list ?? [])
        .filter((a) => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.'))
        .map((a) => ({ name, address: a.address })),
    )
    .sort((a, b) => Number(b.address === main) - Number(a.address === main));
}

/** This computer's addresses, the one it uses to reach other networks first. */
export async function addresses(): Promise<Address[]> {
  // Connecting a UDP socket sends nothing: it only makes the system choose an address.
  const main = await new Promise<string | null>((resolve) => {
    const socket = createSocket('udp4');
    const done = (address: string | null): void => {
      socket.close();
      resolve(address);
    };
    socket.once('error', () => done(null));
    socket.connect(9, '192.0.2.1', () => done(socket.address().address));
  });
  return usableAddresses(networkInterfaces(), main);
}

const FILES: Record<string, { file: string; type: string }> = {
  '/': { file: 'index.html', type: 'text/html; charset=utf-8' },
  '/phone.js': { file: 'phone.js', type: 'text/javascript; charset=utf-8' },
};

const HEADERS = {
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'no-referrer',
};

export class LocalServer {
  private constructor(
    private readonly server: Server,
    readonly port: number,
  ) {}

  /**
   * Starts serving the page in `pageDir`. `onOffer` gives the answer to an offer, or null when it
   * is not one of the room. Uses `port`, or any free one when it is taken.
   */
  static async start(options: {
    certificate: Certificate;
    pageDir: string;
    onOffer: (offer: string) => Promise<string | null>;
    port?: number;
    host?: string;
  }): Promise<LocalServer> {
    const { certificate, pageDir, onOffer, port = PORT, host = '0.0.0.0' } = options;
    const server = createServer({ ...certificate, minVersion: 'TLSv1.2' }, (req, res) => {
      void respond(req, res, pageDir, onOffer);
    });
    server.requestTimeout = 15_000;
    server.maxConnections = 50;
    const listen = (p: number): Promise<number> =>
      new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(p, host, () => {
          server.off('error', reject);
          resolve((server.address() as AddressInfo).port);
        });
      });
    const used = await listen(port).catch(() => listen(0));
    return new LocalServer(server, used);
  }

  async stop(): Promise<void> {
    this.server.closeAllConnections();
    await new Promise<void>((resolve) => this.server.close(() => resolve()));
  }
}

async function respond(
  req: IncomingMessage,
  res: ServerResponse,
  pageDir: string,
  onOffer: (offer: string) => Promise<string | null>,
): Promise<void> {
  const reply = (status: number, body: string | Buffer = '', type = 'text/plain'): void => {
    res.writeHead(status, { ...HEADERS, 'content-type': type });
    res.end(body);
  };
  const path = (req.url ?? '').split('?')[0]!;
  try {
    if (Object.hasOwn(FILES, path)) {
      const { file, type } = FILES[path]!;
      return req.method === 'GET'
        ? reply(200, readFileSync(join(pageDir, file)), type)
        : reply(405);
    }
    if (path !== OFFER_PATH) {
      return reply(404);
    }
    if (req.method !== 'POST') {
      return reply(405);
    }
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of req as AsyncIterable<Buffer>) {
      size += chunk.length;
      if (size > MAX_OFFER_BYTES) {
        reply(413);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    }
    const answer = await onOffer(Buffer.concat(chunks).toString('utf8'));
    return answer === null ? reply(403) : reply(200, answer);
  } catch {
    if (!res.headersSent) {
      reply(500);
    }
  }
}
