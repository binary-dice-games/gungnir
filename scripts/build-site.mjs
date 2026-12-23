// MIT License © 2026 Binary Dice Games
// Builds the site for GitHub Pages: the phone page of the online way.
//
//   node scripts/build-site.mjs [outDir]      default: site
//
// The page is at the root and under /v<N>/, N being the version of the protocol, which is where
// the app's QR codes point. Pages of older versions are kept in site-archive/v<N>/, because each
// deploy replaces the whole site.
import { copyFileSync, cpSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPhonePage } from '../phone/scripts/build.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const online = JSON.parse(
  readFileSync(join(root, 'packages', 'protocol', 'src', 'online.json'), 'utf8'),
);

/** The folder of this build's protocol, `v1` for `gungnir/1`. */
export const versionDir = `v${online.protocol.split('/')[1]}`;

/**
 * Builds the site into `out` (emptied first).
 * @param {string} out
 * @param {{ trackers?: string[], archive?: string }} [options] other ones for tests
 */
export async function buildSite(
  out,
  { trackers = online.trackers, archive = join(root, 'site-archive') } = {},
) {
  await buildPhonePage(out, { trackers });
  const page = ['index.html', 'phone.js'].map((name) => [name, readFileSync(join(out, name))]);
  if (existsSync(archive)) {
    cpSync(archive, out, { recursive: true, filter: (from) => basename(from) !== versionDir });
  }
  cpSync(join(out, 'index.html'), join(out, versionDir, 'index.html'));
  for (const [name, data] of page) {
    writeFileSync(join(out, versionDir, name), data);
  }
  copyFileSync(join(root, 'phone', 'src', 'site', '404.html'), join(out, '404.html'));
  writeFileSync(join(out, '.nojekyll'), '');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = resolve(process.argv[2] ?? join(root, 'site'));
  await buildSite(out);
  console.log(`site built in ${out}`);
}
