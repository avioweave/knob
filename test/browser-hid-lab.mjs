// Browser test for the HID lab page (hid.html) (headless Chromium via Playwright).
//   python3 -m http.server 18741   then   node test/browser-hid-lab.mjs http://127.0.0.1:18741/ [out-dir]
// Uses the pretend knob (on-screen buttons -> mock HID reports -> descriptor decoding -> mapping -> picture), the
// lab, Teach, ?mock=1 (pretend knob behind Connect), the Gamepad API fallback and the read-only USB look.
// Prints a pass/fail count and exits non-zero on any failure.
// require() honors NODE_PATH (ESM imports don't), so a shared Playwright install works: NODE_PATH=... node ...
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const base = (process.argv[2] || 'http://127.0.0.1:18741/').replace(/\/?$/, '/');
const out = process.argv[3] || '.';
let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info ? '  ' + info : ''}`); };

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(base).origin });
const page = await context.newPage();
page.setDefaultTimeout(30000);
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const wait = (ms = 150) => page.waitForTimeout(ms);
const values = () => page.evaluate(() => ({ ...window.demo.pretend?.device.values }));

// ---- 1. the page, and the pretend knob
await page.goto(base + 'hid.html');
await page.waitForFunction(() => window.demo);
check('title', (await page.title()) === 'AvioWeave Knob HID lab');
await page.click('#pretend');
await page.waitForSelector('.card .p-inner-cw');
await page.click('.p-inner-cw'); await page.click('.p-inner-cw'); await page.click('.p-outer-ccw');
await wait();
let v = await values();
check('pretend knob: inner +2, outer -1', v.inner === 2 && v.outer === -1, JSON.stringify(v));
const push = await page.$('.p-push');
const box = await push.boundingBox();
await page.mouse.move(box.x + 10, box.y + 10); await page.mouse.down(); await wait();
check('push held', (await values()).push === true);
await page.mouse.up(); await wait();
check('push let go', (await values()).push === false);
const lit = await page.evaluate(() => {
  const c = document.querySelector('.card canvas.picture');
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let colored = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] > 150 && d[i + 2] < 140) colored++;   // yellow outer marker + text
  return colored;
});
check('picture is drawn (yellow marker pixels)', lit > 50, `${lit}`);
check('readout shows buttons', /Buttons held/.test(await page.textContent('.card .readout')));

// ---- 2. the lab
await page.click('.card .describe');
const described = await page.textContent('.card .described');
check('Ask the device: vendor/product', /vendor 0x2341 product 0x8036/.test(described), described.split('\n')[0]);
check('Ask the device: collection and item lines', /collection: usage page 0x0001, usage 0x0005/.test(described) && /bits 0-7: 8x1 bits, data, usages 0x00090001-0x00090008/.test(described));
await page.waitForFunction(() => document.querySelector('.card .raw').textContent.includes('id 1'));
check('raw log shows reports', /id 1 {2}0[0-9a-f]/.test(await page.textContent('.card .raw')));
await page.click('.card .copy'); await wait();
const copied = await page.evaluate(() => window.demo.lastCopy);
const clip = await page.evaluate(() => navigator.clipboard.readText().catch(() => ''));
check('Copy report: descriptor, mapping, raw reports', /== Ask the device/.test(copied) && /inner \(turn\): buttons 1/.test(copied) && /== Raw reports/.test(copied));
check('Copy report reached the clipboard', clip === copied);

// ---- 3. Teach the top (inner) knob with the bottom (outer) knob's buttons, then turn
await page.click('.row-inner .teach');
await wait();
check('Teach prompt', /top \(smaller\) knob one click clockwise/.test(await page.textContent('.card .prompt')));
await page.click('.p-outer-cw'); await wait(); await page.click('.p-outer-ccw'); await wait();
const map = await page.evaluate(() => window.demo.pretend.device.mapping.inner);
check('Teach learned buttons 3 / 4', map.cw === 3 && map.ccw === 4, JSON.stringify(map));
check('Teach says learned', /learned buttons 3/.test(await page.textContent('.card .prompt')));
check('mapping table shows the new buttons', (await page.$eval('.row-inner .f-cw', (s) => s.value)) === '3');
await page.selectOption('.row-inner .f-cw', '1'); await page.selectOption('.row-inner .f-ccw', '2');
check('mapping lists edit the table', (await page.evaluate(() => window.demo.pretend.device.mapping.inner.cw)) === 1);
await page.screenshot({ path: `${out}/knob-demo.png`, fullPage: true });

// ---- 4. ?mock=1: a pretend knob behind Connect (the real code path)
await page.goto(base + 'hid.html?mock=1');
await page.waitForFunction(() => window.demo);
await page.click('#connect');
await page.waitForSelector('.card h3');
check('Connect opens knob 1', /knob 1/.test(await page.textContent('.card h3')));
await page.evaluate(() => window.demo.bus.devices[0].turn('outer', 3));
await wait();
check('mock knob turns the bottom (outer) knob', (await page.evaluate(() => [...window.demo.cards.keys()][0].values.outer)) === 3);
check('log line per click', /knob 1: outer \+1 \(clockwise\)/.test(await page.textContent('#log')));
const filters = await page.evaluate(() => window.demo.bus.requests[0].filters);
check('chooser filter: any game controller', filters.some((f) => f.usagePage === 1 && f.usage === 4) && filters.some((f) => f.usage === 5));
await page.click('#connectAny').catch(() => {});
await wait();
check('Show every HID device asks with no filters', (await page.evaluate(() => window.demo.bus.requests.at(-1).filters.length)) === 0);
check('no feature reads or writes', await page.evaluate(() => window.demo.bus.devices.every((m) => m.counts.featureCalls === 0 && m.counts.outputCalls === 0)));

// read-only USB look, with a pretend vendor-specific device
await page.evaluate(() => {
  window.demo.usb = { requestDevice: async () => ({
    productName: 'Knob', vendorId: 0x16d0, productId: 0x0e8a, deviceClass: 0xff, deviceSubclass: 0xff, deviceProtocol: 0xff,
    configurations: [{ configurationValue: 1, interfaces: [{ interfaceNumber: 0, alternates: [{ alternateSetting: 0, interfaceClass: 0xff, interfaceSubclass: 0, interfaceProtocol: 0,
      endpoints: [{ endpointNumber: 3, direction: 'in', type: 'bulk', packetSize: 16 }] }] }] }],
    open: () => { window.usbOpened = true; } }) };
});
await page.click('#usbProbe');
await wait();
const usb = await page.textContent('#usbOut');
check('USB look: vendor specific, endpoints, not opened', /vendor specific/.test(usb) && /endpoint 3 in bulk/.test(usb) && !(await page.evaluate(() => window.usbOpened)));

// ---- 5. Gamepad API fallback
await page.goto(base + 'hid.html?mock=1&padreveal=1');
await page.waitForFunction(() => window.demo);
await page.click('#useGamepad');
await page.waitForSelector('.card h3');
check('game controller card', /game controller/.test(await page.textContent('.card h3')));
await page.click('.card .describe');
check('game controller: no HID description, says why', /Gamepad API gives no HID description/.test(await page.textContent('.card .described')));

// ---- 6. phone width
await page.setViewportSize({ width: 390, height: 800 });
await page.goto(base + 'hid.html');
await page.waitForFunction(() => window.demo);
await page.click('#pretend');
await page.waitForSelector('.card canvas');
check('phone: picture fits', (await page.$eval('.card canvas', (c) => c.getBoundingClientRect().width)) <= 390);

check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
