// MIT License © 2026 Binary Dice Games
import { mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { request } from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  LocalServer,
  addresses,
  fingerprintOf,
  loadCertificate,
  usableAddresses,
} from '../../server-app/src/main/local-server';
import type { Certificate } from '../../server-app/src/main/local-server';

let dir: string;
let file: string;
let certificate: Certificate;
let server: LocalServer;
const offers: string[] = [];

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'gungnir-server-'));
  file = join(dir, 'data', 'certificate.json');
  writeFileSync(join(dir, 'index.html'), '<p>page</p>');
  writeFileSync(join(dir, 'phone.js'), 'script');
  writeFileSync(join(dir, 'secret.txt'), 'secret');
  certificate = await loadCertificate(file);
  server = await LocalServer.start({
    certificate,
    pageDir: dir,
    port: 0,
    host: '127.0.0.1',
    onOffer: async (offer) => {
      offers.push(offer);
      return offer === 'good' ? 'answer' : null;
    },
  });
});
afterAll(async () => {
  await server?.stop();
  rmSync(dir, { recursive: true, force: true });
});

function ask(
  path: string,
  method = 'GET',
  body = '',
): Promise<{ status: number; text: string; type: string }> {
  return new Promise((resolve, reject) => {
    const req = request(
      // `ca` makes Node check that the certificate is the one we made.
      {
        host: '127.0.0.1',
        port: server.port,
        path,
        method,
        ca: certificate.cert,
        checkServerIdentity: () => undefined,
      },
      (res) => {
        let text = '';
        res.on('data', (d: Buffer) => (text += d.toString()));
        res.on('end', () =>
          resolve({ status: res.statusCode!, text, type: res.headers['content-type'] ?? '' }),
        );
      },
    );
    req.on('error', reject);
    req.end(body);
  });
}

describe('LocalServer', () => {
  it('serves the page', async () => {
    expect(await ask('/')).toEqual({
      status: 200,
      text: '<p>page</p>',
      type: 'text/html; charset=utf-8',
    });
    expect((await ask('/phone.js')).text).toBe('script');
  });

  it('serves nothing else', async () => {
    for (const path of [
      '/secret.txt',
      '/../secret.txt',
      '/%2e%2e/x',
      '/data/certificate.json',
      '/constructor',
      '//',
    ]) {
      expect((await ask(path)).status, path).toBe(404);
    }
    expect((await ask('/', 'POST')).status).toBe(405);
    expect((await ask('/offer')).status).toBe(405);
  });

  it('carries an offer and its answer, and refuses others', async () => {
    expect(await ask('/offer', 'POST', 'good')).toMatchObject({ status: 200, text: 'answer' });
    expect(await ask('/offer', 'POST', 'bad')).toMatchObject({ status: 403, text: '' });
  });

  it('refuses a body that is too large', async () => {
    const before = offers.length;
    const status = await ask('/offer', 'POST', 'x'.repeat(300_000)).then(
      (r) => r.status,
      () => 413, // the connection was cut while still sending
    );
    expect(status).toBe(413);
    expect(offers.length).toBe(before);
  });

  it('takes another port when the wanted one is in use', async () => {
    const second = await LocalServer.start({
      certificate,
      pageDir: dir,
      port: server.port,
      host: '127.0.0.1',
      onOffer: async () => null,
    });
    expect(second.port).not.toBe(server.port);
    await second.stop();
  });
});

describe('the certificate', () => {
  it('is kept, and only the user can read its key', async () => {
    expect(await loadCertificate(file)).toEqual(certificate);
    expect(fingerprintOf(certificate)).toMatch(/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/);
    if (process.platform !== 'win32') {
      expect(statSync(file).mode & 0o777).toBe(0o600);
    }
  });

  it('is made again when the file is damaged', async () => {
    const damaged = join(dir, 'damaged.json');
    writeFileSync(damaged, JSON.stringify({ key: 'x', cert: 'y' }));
    const made = await loadCertificate(damaged);
    expect(made.cert).toContain('BEGIN CERTIFICATE');
    expect(await loadCertificate(damaged)).toEqual(made);
  });
});

describe('the addresses', () => {
  it('are the usable ones, the main one first', async () => {
    const a = (address: string, internal = false, family = 'IPv4'): never =>
      ({ address, internal, family }) as never;
    const list = usableAddresses(
      {
        lo: [a('127.0.0.1', true)],
        vpn: [a('10.8.0.2')],
        off: [a('169.254.3.4')],
        wifi: [a('fe80::1', false, 'IPv6'), a('192.168.1.20')],
      },
      '192.168.1.20',
    );
    expect(list.map((x) => x.address)).toEqual(['192.168.1.20', '10.8.0.2']);
    expect(Array.isArray(await addresses())).toBe(true);
  });
});
