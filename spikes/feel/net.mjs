// MIT License © 2026 Binary Dice Games
/** @file The local HTTPS server of the prototype: the phone page and one POST to connect. */
import { createSocket } from 'node:dgram';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:https';
import { networkInterfaces } from 'node:os';
import { join } from 'node:path';
import { generate } from 'selfsigned';

/** Kept between runs, so the phone accepts it once. */
async function certificate(dir) {
  const file = join(dir, 'feel-certificate.json');
  if (existsSync(file)) {
    return JSON.parse(readFileSync(file, 'utf8'));
  }
  const pems = await generate([{ name: 'commonName', value: 'gungnir prototype' }], {
    keyType: 'ec',
    algorithm: 'sha256',
  });
  const made = { key: pems.private, cert: pems.cert };
  writeFileSync(file, JSON.stringify(made), { mode: 0o600 });
  return made;
}

/** The IPv4 addresses of this computer, the one used to reach the network first. */
export async function addresses() {
  const all = Object.entries(networkInterfaces()).flatMap(([name, list]) =>
    list
      .filter((a) => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.'))
      .map((a) => ({ name, address: a.address })),
  );
  // Connecting a UDP socket sends nothing; it only makes the system choose an address.
  const main = await new Promise((resolve) => {
    const s = createSocket('udp4');
    s.once('error', () => resolve(null));
    s.connect(9, '192.0.2.1', () => {
      resolve(s.address().address);
      s.close();
    });
  });
  return all.sort((a, b) => Number(b.address === main) - Number(a.address === main));
}

const FILES = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/phone.js': ['phone.js', 'text/javascript'],
  '/motion.js': ['motion.js', 'text/javascript'],
};

/**
 * Serves the files of `phoneDir` and passes connection offers that carry `token` to `onOffer`,
 * which resolves to the answer. Resolves to the port.
 */
export async function serve({ dataDir, phoneDir, token, onOffer, port = 47600 }) {
  const server = createServer(await certificate(dataDir), (req, res) => {
    const reply = (status, body = '', type = 'text/plain') => {
      res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' });
      res.end(body);
    };
    const path = new URL(req.url, 'https://x').pathname;
    if (req.method === 'GET' && Object.hasOwn(FILES, path)) {
      const [file, type] = FILES[path];
      return reply(200, readFileSync(join(phoneDir, file)), type);
    }
    if (req.method !== 'POST' || path !== '/offer') {
      return reply(404);
    }
    let body = '';
    req.setEncoding('utf8');
    req.on('data', (part) => {
      body += part;
      if (body.length > 200_000) {
        req.destroy();
      }
    });
    req.on('end', async () => {
      try {
        const m = JSON.parse(body);
        if (m.token !== token) {
          return reply(403, 'wrong token');
        }
        reply(200, JSON.stringify(await onOffer(m.offer)), 'application/json');
      } catch (e) {
        reply(400, String(e.message));
      }
    });
  });
  const listen = (p) =>
    new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(p, '0.0.0.0', () => resolve(server.address().port));
    });
  return listen(port).catch(() => listen(0));
}
