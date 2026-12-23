// MIT License © 2026 Binary Dice Games
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ONLINE, PROTOCOL } from '@gungnir/protocol';
import { versionDir } from '../../scripts/build-site.mjs';
import { startSite } from '../support/site';

describe('the public site', () => {
  const archive = mkdtempSync(join(tmpdir(), 'gungnir-archive-'));
  let site: Awaited<ReturnType<typeof startSite>>;
  const read = (path: string): string => readFileSync(join(site.dir, path), 'utf8');

  beforeAll(async () => {
    for (const v of ['v0', versionDir]) {
      mkdirSync(join(archive, v));
      writeFileSync(join(archive, v, 'index.html'), 'old');
    }
    site = await startSite({ archive });
  });
  afterAll(async () => {
    await site?.stop();
    rmSync(archive, { recursive: true, force: true });
  });

  it('has the page where the QR codes of this version point', async () => {
    expect(versionDir).toBe(`v${PROTOCOL.split('/')[1]}`);
    expect(ONLINE.page.endsWith(`/${versionDir}/`)).toBe(true);
    const response = await fetch(`${site.url}${versionDir}/`);
    expect(response.status).toBe(200);
    expect(await response.text()).toContain('phone.js');
    expect(read(`${versionDir}/phone.js`)).toContain(PROTOCOL);
  });

  it('lets the page reach the trackers and nothing else', () => {
    const list = ONLINE.trackers.join(' ');
    expect(read('index.html')).toContain(`name="gungnir-trackers" content="${list}"`);
    expect(read('index.html')).toContain(`connect-src ${list};`);
  });

  it('keeps the pages of older versions, and never an old one for this version', () => {
    expect(read('v0/index.html')).toBe('old');
    expect(read(`${versionDir}/index.html`)).toBe(read('index.html'));
  });

  it('answers unknown addresses with its own page', async () => {
    const response = await fetch(`${site.url}v99/`);
    expect(response.status).toBe(404);
    expect(await response.text()).toContain('newest version');
  });
});
