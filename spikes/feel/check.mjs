// MIT License © 2026 Binary Dice Games
/**
 * @file Runs the prototype against a desktop Chrome that plays the phone (simulated touches and
 * sensors), on Linux X11: `xvfb-run -a -s "-screen 0 1920x1080x24" node check.mjs`. Needs Playwright.
 */
import { createRequire } from 'node:module';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDriver } from './driver.mjs';

const require = createRequire(import.meta.url);
const { _electron, chromium } = require('playwright');
const here = dirname(fileURLToPath(import.meta.url));
const out = process.env.SHOTS ?? mkdtempSync(join(tmpdir(), 'feel-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const check = (name, ok, detail = '') => {
  failures += ok ? 0 : 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} ${detail}`);
};
async function until(f, ms = 10_000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(50)) {
    const v = await f();
    if (v) {
      return v;
    }
  }
  return null;
}

const mouse = createDriver();
const app = await _electron.launch({
  executablePath: require('electron'),
  args: [here, '--no-sandbox'],
  env: { ...process.env, NODE_OPTIONS: '', GUNGNIR_DATA: mkdtempSync(join(tmpdir(), 'feel-data-')) },
});
const win = await app.firstWindow();
win.on('console', (m) => m.type() === 'error' && console.log('app:', m.text()));
win.on('pageerror', (e) => console.log('app:', e.message));
const url = await until(() => win.locator('#url').textContent());
await win.screenshot({ path: join(out, 'app.png') });

const browser = await chromium.launch({ args: ['--no-sandbox', '--no-proxy-server'] });
const context = await browser.newContext({
  ignoreHTTPSErrors: true,
  viewport: { width: 844, height: 390 },
  screen: { width: 844, height: 390 },
  deviceScaleFactor: 2,
  hasTouch: true,
  isMobile: true,
  permissions: ['gyroscope', 'accelerometer'],
});
const page = await context.newPage();
page.on('pageerror', (e) => console.log('phone:', e.message));
const cdp = await context.newCDPSession(page);
// Loopback: a container may not reach its own network address.
await page.goto(url.replace(/\/\/[\d.]+/, '//127.0.0.1'));
// Simulated sensors, the phone held upright.
const sensor = (type, x, y, z) =>
  // Given in screen axes; the simulated phone's top points left (screen angle 90).
  cdp.send('Emulation.setSensorOverrideReadings', { type, reading: { xyz: { x: y, y: -x, z } } });
let sensors = true;
try {
  for (const type of ['gyroscope', 'accelerometer', 'linear-acceleration']) {
    await cdp.send('Emulation.setSensorOverrideEnabled', { type, enabled: true, metadata: { available: true } });
  }
  await sensor('accelerometer', 0, 9.8, 0);
  await sensor('linear-acceleration', 0, 0, 0);
} catch (e) {
  sensors = false;
  console.log('sensors cannot be simulated:', e.message);
}
await page.locator('#go').click();
const connected = await until(async () => (await page.locator('#info').textContent()).startsWith('connected'));
check('the phone connects', connected, await page.locator('#info').textContent());
check('secure page', await page.evaluate(() => isSecureContext));
const playing = await until(() => page.evaluate(() => document.getElementById('video').videoWidth));
check('video arrives', playing, await page.evaluate(() => `${video.videoWidth}x${video.videoHeight}`));

const box = async (id) => {
  const b = await page.locator(id).boundingBox();
  return { x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width, h: b.height };
};
const touches = new Map();
const touch = (type) =>
  cdp.send('Input.dispatchTouchEvent', {
    type,
    touchPoints: [...touches].map(([id, p]) => ({ id, x: p.x, y: p.y })),
  });
const down = (id, x, y) => (touches.set(id, { x, y }), touch('touchStart'));
const move = (id, x, y) => (touches.set(id, { x, y }), touch('touchMove'));
// The end of a touch names the lifted finger only.
const up = (id) => {
  const { x, y } = touches.get(id);
  touches.delete(id);
  return cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ id, x, y }] });
};
const settle = () => sleep(150);

const view = await box('#view');
const zoomBar = await box('#zoom');
const left = await box('#left');
const right = await box('#right');

// Fine movement: at zoom 1 the view's width is the area's width.
mouse.move(960, 540);
await settle();
await down(1, view.x, view.y);
await move(1, view.x + 5, view.y);
await settle();
let a = mouse.get();
await move(1, view.x + 5 + view.w / 10, view.y);
await settle();
let b = mouse.get();
const area = Math.min(1920, 1080 * (view.w / view.h));
check('thumb moves the cursor by the same part of the area', Math.abs(b.x - a.x - area / 10) < 2, `${b.x - a.x} px`);
await move(1, view.x + 6 + view.w / 10, view.y);
await settle();
check('one pixel of thumb is not swallowed', mouse.get().x - b.x >= 1, `${mouse.get().x - b.x} px`);
check('no button is pressed by the thumb', mouse.get().buttons === 0);

// Draw: left button held by the other thumb.
await down(2, left.x, left.y);
await settle();
check('left button', mouse.get().buttons === 1);
a = mouse.get();
for (let i = 0; i <= 20; i++) {
  await move(1, view.x + 6 + view.w / 10, view.y + i * 4);
}
await settle();
b = mouse.get();
check('drag', b.y - a.y > 100 && b.buttons === 1, `${b.y - a.y} px`);
await up(2);
await settle();
check('release', mouse.get().buttons === 0);
await up(1);
await down(2, right.x, right.y);
await settle();
check('right button', mouse.get().buttons === 2);
await up(2);

// Zoom: a quarter of the bar is a quarter of the range.
const zoomNow = async () => parseFloat(await page.locator('#zoom-text').textContent());
await down(3, zoomBar.x, zoomBar.y);
await move(3, zoomBar.x, zoomBar.y - 10);
await move(3, zoomBar.x, zoomBar.y - 10 - zoomBar.h / 4);
await up(3);
check('zoom slider', Math.abs((await zoomNow()) - 8 ** 0.25) < 0.06, `${await zoomNow()}x`);
const tap = async () => (await down(3, zoomBar.x, zoomBar.y), up(3));
await tap();
await tap();
await settle();
const z1 = await zoomNow();
await sleep(400);
await tap();
await tap();
await settle();
check('double tap goes between two levels', z1 === 1 && (await zoomNow()) > 1.6, `${z1}x, ${await zoomNow()}x`);

// Aim: simulated sensors, phone upright, turned to the right around the vertical.
/** Turns at a speed in degrees per second. */
const turn = async (x, y, z, ms) => {
  const rad = Math.PI / 180;
  for (const end = Date.now() + ms; Date.now() < end; await sleep(15)) {
    const j = Math.random() * 1e-4;
    await sensor('gyroscope', x * rad + j, y * rad, z * rad);
  }
  await sensor('gyroscope', 0, 0, 0);
};
if (sensors) {
  const live = await until(async () => {
    await turn(0, 0, 0, 100);
    return !(await page.locator('#info').textContent()).includes('no motion');
  });
  check('motion data arrives', live, (await page.locator('#info').textContent()).split('\n')[1]);
  mouse.move(960, 540);
  await turn(0, -5, 0, 300);
  a = mouse.get();
  await turn(0, -20, 0, 500);
  await settle();
  b = mouse.get();
  check('turning right aims right', b.x - a.x > 100 && Math.abs(b.y - a.y) < 10, `${b.x - a.x}, ${b.y - a.y} px`);
  a = b;
  await turn(20, 0, 0, 500);
  await settle();
  b = mouse.get();
  check('tilting up aims up', b.y - a.y < -100 && Math.abs(b.x - a.x) < 10, `${b.x - a.x}, ${b.y - a.y} px`);
  await down(1, view.x, view.y);
  await settle();
  a = mouse.get();
  await turn(0, -30, 0, 400);
  b = mouse.get();
  check('a thumb on the view stops aiming', a.x === b.x && a.y === b.y);
  await up(1);
}

// The lost phone: a held button is released.
await win.locator('#delay').click();
await until(() => win.locator('#delay').isEnabled(), 30_000);
await sleep(1200);
await page.screenshot({ path: join(out, 'phone.png') });
await win.screenshot({ path: join(out, 'app-connected.png') });
const stats = await win.locator('#stats').textContent();
check('video delay is measured', /to phone: \d+ ms/.test(stats));
console.log(stats);
await down(2, left.x, left.y);
await settle();
a = mouse.get().buttons;
await page.close();
await sleep(900);
check('closing the page releases the button', a === 1 && mouse.get().buttons === 0);

await browser.close();
await app.close();
console.log(`pictures in ${out}`);
process.exit(failures ? 1 : 0);
