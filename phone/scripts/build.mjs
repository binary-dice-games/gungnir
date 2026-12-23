// MIT License © 2026 Binary Dice Games
// Builds the phone page: index.html and phone.js.
import { copyFileSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const src = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'src');

/**
 * Builds the page into `out` (emptied first).
 * @param {string} out
 */
export async function buildPhonePage(out) {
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
  copyFileSync(join(src, 'index.html'), join(out, 'index.html'));
}
