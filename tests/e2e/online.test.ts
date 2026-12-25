// MIT License © 2026 Binary Dice Games
/** @file The way over the internet, with a site and a tracker on this machine. */
import type { Browser } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { versionDir } from '../../scripts/build-site.mjs';
import { FakeTracker } from '../support/fake-tracker';
import { TestApp, canRunApp, eventually } from '../support/gungnir-app';
import { TestPhone, launchChrome } from '../support/phone';
import { startSite } from '../support/site';

describe.skipIf(!canRunApp)('connecting online', () => {
  let tracker: FakeTracker;
  let site: Awaited<ReturnType<typeof startSite>>;
  let app: TestApp;
  let browser: Browser;
  let phone: TestPhone;
  let link: string;

  beforeAll(async () => {
    tracker = await FakeTracker.start();
    site = await startSite({ trackers: [tracker.url] });
    [app, browser] = await Promise.all([
      TestApp.launch({ page: `${site.url}${versionDir}/`, trackers: [tracker.url] }),
      launchChrome(),
    ]);
    link = await app.link();
  });
  afterAll(async () => {
    await browser?.close();
    await app?.close();
    await site?.stop();
    await tracker?.stop();
  });

  const allowed = (): Promise<void> => phone.page.locator('#marker').waitFor();
  const click = async (): Promise<void> => {
    const before = (await app.driver()).log.length;
    await phone.down(1, await phone.point('view'));
    await phone.up(1);
    await eventually(
      () => app.driver(),
      (d) => d.log.length >= before + 2 && !d.held[0],
      'the click',
    );
  };

  it('gives the public page in the code, without a certificate to accept', async () => {
    expect(link.startsWith(`${site.url}${versionDir}/#gungnir=`)).toBe(true);
    expect(await (await app.page('control')).locator('#warning').isVisible()).toBe(false);
  });

  it('connects through the tracker after Allow', async () => {
    phone = await TestPhone.open(browser, link);
    await phone.page.locator('#go').click();
    const control = await app.page('control');
    await control.locator('#asking').waitFor();
    const code = await control.locator('#safety').textContent();
    await eventually(
      () => phone.page.locator('#safety').textContent(),
      (t) => t === code,
      'the same code',
    );
    await control.locator('#allow').click();
    await allowed();
    await eventually(
      () => phone.videoWidth(),
      (w) => w >= 640,
      'the video',
    );
    await click();
  });

  it('tells the tracker neither the token nor any address', () => {
    const token = link.split('=')[1]!;
    expect(tracker.seen.length).toBeGreaterThan(1);
    expect(tracker.seen.some((m) => m.includes(token) || /candidate|fingerprint/.test(m))).toBe(
      false,
    );
  });

  it('takes the phone back after a reload', async () => {
    await phone.page.reload();
    await phone.page.locator('#go').click();
    await allowed();
    await click();
    expect(phone.errors).toEqual([]);
  });

  it('changes to the way without internet and back on request', async () => {
    const control = await app.page('control');
    await control.locator('#stop').click();
    await control.locator('#way').click();
    const offline = await eventually(
      () => app.link(),
      (l) => l.startsWith('https:'),
      'the local link',
    );
    expect(await control.locator('#warning').isVisible()).toBe(true);
    const other = await TestPhone.open(browser, offline);
    await other.page.locator('#go').click();
    await control.locator('#asking').waitFor();
    await control.locator('#deny').click();
    await other.context.close();
    await control.locator('#way').click();
    await eventually(
      () => app.link(),
      (l) => l.startsWith(site.url),
      'the public link',
    );
  });
});

describe.skipIf(!canRunApp)('without a working online way', () => {
  it('shows the code of the other way by itself', async () => {
    // Nothing published yet: the page answers 404.
    const tracker = await FakeTracker.start();
    const site = await startSite({ trackers: [tracker.url] });
    const app = await TestApp.launch({ page: `${site.url}v99/`, trackers: [tracker.url] });
    try {
      expect(await app.link()).toMatch(/^https:/);
      const control = await app.page('control');
      expect(await control.locator('#note').textContent()).toContain('internet');
      // A tracker that is gone.
      await app.close();
      const gone = tracker.url;
      await tracker.stop();
      const next = await TestApp.launch({ page: `${site.url}${versionDir}/`, trackers: [gone] });
      try {
        expect(await next.link()).toMatch(/^https:/);
      } finally {
        await next.close();
      }
    } finally {
      await app.close();
      await site.stop();
    }
  });
});
