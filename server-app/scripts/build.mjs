// MIT License © 2026 Binary Dice Games
// Builds the desktop app into a directory: the main process, the preload, the windows' pages and
// the phone page it serves.
//
//   node server-app/scripts/build.mjs [outDir]      default: server-app/dist
import { copyFileSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { buildPhonePage } from '../../phone/scripts/build.mjs';

const app = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(app, 'src');

/**
 * Builds the app into `out` (emptied first), which must be inside `server-app`: the native module
 * `koffi` is not bundled and is found from there.
 * @param {string} out
 */
export async function buildServerApp(out) {
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const common = { bundle: true, legalComments: 'none', logLevel: 'warning', outdir: out };
  await Promise.all([
    build({
      ...common,
      entryPoints: {
        main: join(src, 'main', 'main.ts'),
        preload: join(src, 'preload', 'preload.ts'),
      },
      platform: 'node',
      format: 'cjs',
      target: 'node22',
      external: ['electron', 'koffi'],
    }),
    build({
      ...common,
      entryPoints: {
        control: join(src, 'control', 'main.ts'),
        session: join(src, 'session', 'main.ts'),
        outline: join(src, 'outline', 'main.ts'),
      },
      platform: 'browser',
      format: 'iife',
      target: 'chrome140',
    }),
    buildPhonePage(join(out, 'phone')),
  ]);
  for (const page of ['control.html', 'session.html', 'outline.html']) {
    copyFileSync(join(src, 'pages', page), join(out, page));
  }
  for (const image of ['icon.png', 'tray.png']) {
    copyFileSync(join(app, 'resources', image), join(out, image));
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = resolve(process.argv[2] ?? join(app, 'dist'));
  await buildServerApp(out);
  console.log(`gungnir built in ${out}`);
}
