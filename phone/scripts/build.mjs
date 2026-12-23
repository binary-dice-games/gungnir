// MIT License © 2026 Binary Dice Games
// Builds the phone page: index.html and phone.js.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const src = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'src');

/**
 * Builds the page into `out` (emptied first).
 * @param {string} out
 * @param {{ trackers?: string[] }} [options] trackers: for the public page, how it finds the
 *   computer; without them the page asks the server it came from
 */
export async function buildPhonePage(out, { trackers = [] } = {}) {
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  await build({
    entryPoints: { phone: join(src, 'main.ts') },
    outdir: out,
    bundle: true,
    minify: true,
    legalComments: 'none',
    logLevel: 'warning',
    format: 'iife',
    target: ['chrome120', 'safari16.4'],
  });
  if (trackers.some((t) => !/^wss?:\/\/[\w.:-]+$/.test(t))) {
    throw new Error('bad tracker address');
  }
  const list = trackers.join(' ');
  const html = readFileSync(join(src, 'index.html'), 'utf8')
    .replace("connect-src 'self'", `connect-src ${list || "'self'"}`)
    .replace('name="gungnir-trackers" content=""', `name="gungnir-trackers" content="${list}"`);
  writeFileSync(join(out, 'index.html'), html);
}
